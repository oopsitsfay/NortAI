"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, Bot, Check, Copy, Loader2, RefreshCw, Search, ShieldCheck, ShieldAlert, Sparkles, Star, X } from "lucide-react";
import type { BriefTone } from "@/markets/radar";
import type { RugLevel, TokenAgent, TokenCheck, TokenNetwork, TokenSearchResult } from "@/markets/token-check";
import { describeError, nortaiApi } from "@/lib/nortai-client";
import { cn } from "@/lib/utils";
import { LiveCandles } from "./candle-chart";
import { CoinLogo, fmtPct, fmtPrice, fmtUsd, TONE_DOT, TONE_TEXT } from "./market-radar";
import { Mascot, type MascotName } from "./mascot";
import { useInView } from "./motion";

/* ------------------------------------------------------------------ constants */

const NETWORKS: { id: TokenNetwork; label: string }[] = [
  { id: "solana", label: "Solana" },
  { id: "base", label: "Base" },
  { id: "eth", label: "Ethereum" },
  { id: "bsc", label: "BNB Chain" },
];
const NETWORK_LABEL = Object.fromEntries(NETWORKS.map((n) => [n.id, n.label])) as Record<TokenNetwork, string>;

const SOLANA_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EVM_RE = /^0x[0-9a-fA-F]{40}$/;

export const AGENT: Record<TokenAgent, { label: string; mascot: MascotName; tint: string }> = {
  safety: { label: "Safety agent", mascot: "peg", tint: "bg-[#f1ebfb]" },
  liquidity: { label: "Liquidity agent", mascot: "liquidity", tint: "bg-[#fdf0e3]" },
  market: { label: "Market agent", mascot: "market", tint: "bg-[#fcebea]" },
  price: { label: "Price agent", mascot: "price", tint: "bg-[#e9f0fc]" },
  super: { label: "nortAI", mascot: "nortai", tint: "bg-emerald-soft" },
};

export const LEVEL: Record<RugLevel, { label: string; stroke: string; text: string; soft: string }> = {
  low: { label: "Lower risk", stroke: "var(--emerald-accent)", text: "text-emerald-accent", soft: "bg-emerald-soft border-emerald-border" },
  medium: { label: "Some risk", stroke: "var(--amber-accent)", text: "text-amber-accent", soft: "bg-amber-soft border-amber-border" },
  high: { label: "High risk", stroke: "var(--crimson-accent)", text: "text-crimson-accent", soft: "bg-crimson-soft border-crimson-border" },
  unknown: { label: "Not enough data", stroke: "var(--border-strong)", text: "text-muted-foreground", soft: "bg-muted border-border" },
};
const LEVEL_RANK: Record<RugLevel, number> = { unknown: 0, low: 1, medium: 2, high: 3 };

const TONE_WORD: Record<BriefTone, string> = { clear: "Looks fine", caution: "Careful", problem: "Warning", info: "Note" };

function short(a: string): string {
  return a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a;
}

/* ------------------------------------------------------------------ saved lists */

export interface SavedToken {
  network: TokenNetwork;
  address: string;
  symbol: string;
  image: string | null;
  level: RugLevel;
  score: number | null;
  checked_at: string;
  /** Set when a re-check found the risk went up since it was saved. */
  worse?: boolean;
}

const WATCH_KEY = "nortai:watchlist:v1";
const RECENT_KEY = "nortai:recent-checks:v1";

function readList(key: string): SavedToken[] {
  try {
    const raw = window.localStorage.getItem(key);
    const v = raw ? (JSON.parse(raw) as SavedToken[]) : [];
    return Array.isArray(v) ? v.filter((t) => t && typeof t.address === "string" && typeof t.network === "string") : [];
  } catch {
    return [];
  }
}

/** A short list kept in this browser (no account needed). */
function useSavedList(key: string, max: number) {
  const [items, setItems] = useState<SavedToken[]>([]);
  useEffect(() => setItems(readList(key)), [key]);
  const write = useCallback(
    (next: SavedToken[]) => {
      const capped = next.slice(0, max);
      setItems(capped);
      try {
        window.localStorage.setItem(key, JSON.stringify(capped));
      } catch {
        // storage full or blocked: keep it for this visit only
      }
    },
    [key, max],
  );
  const upsert = useCallback(
    (t: SavedToken, toFront = true) => {
      const rest = readList(key).filter((x) => !(x.network === t.network && x.address === t.address));
      write(toFront ? [t, ...rest] : [...rest, t]);
    },
    [key, write],
  );
  const update = useCallback(
    (t: SavedToken) => write(readList(key).map((x) => (x.network === t.network && x.address === t.address ? t : x))),
    [key, write],
  );
  const remove = useCallback(
    (network: TokenNetwork, address: string) => write(readList(key).filter((x) => !(x.network === network && x.address === address))),
    [key, write],
  );
  return { items, upsert, update, remove };
}

function toSaved(c: TokenCheck): SavedToken {
  return {
    network: c.facts.network,
    address: c.facts.address,
    symbol: c.facts.symbol ?? short(c.facts.address),
    image: c.facts.image,
    level: c.rug.level,
    score: c.rug.score,
    checked_at: c.checked_at,
  };
}

/* ------------------------------------------------------------------ pieces */

export function ScoreRing({ score, level, size = 132 }: { score: number | null; level: RugLevel; size?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = window.setTimeout(() => setShown(score ?? 0), 60);
    return () => window.clearTimeout(id);
  }, [score]);
  const r = 52;
  const c = 2 * Math.PI * r;
  const L = LEVEL[level];
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Rug-risk score ${score ?? "unknown"} out of 100: ${L.label}`}>
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--border)" strokeWidth="10" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={L.stroke}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown / 100)}
          style={{ transition: "stroke-dashoffset 1.1s cubic-bezier(.22,1,.36,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={cn("font-mono font-semibold leading-none tabular-nums", L.text)}
          style={{ fontSize: Math.round(size * 0.24) }}
        >
          {score ?? "?"}
        </span>
        <span className="mt-1 text-[10px] font-medium text-muted-foreground">{size >= 110 ? "safety / 100" : "/ 100"}</span>
      </div>
    </div>
  );
}

function Fact({ label, value, tone }: { label: string; value: string; tone: BriefTone }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2.5">
      <div className="text-[11.5px] text-muted-foreground">{label}</div>
      <div className="mt-0.5 flex items-center gap-1.5 text-[14px] font-semibold text-foreground">
        <span className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT[tone])} aria-hidden="true" />
        {value}
      </div>
    </div>
  );
}

function yesNo(v: boolean | null, bad: boolean): { value: string; tone: BriefTone } {
  if (v === null) return { value: "No data", tone: "info" };
  return { value: v ? "On" : "Off", tone: v === bad ? "problem" : "clear" };
}

function CopyAddress({ address }: { address: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(address).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1400);
        });
      }}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[12px] text-muted-foreground hover:bg-muted hover:text-foreground"
      title="Copy the contract address"
    >
      {short(address)}
      {done ? <Check className="size-3 text-emerald-accent" aria-hidden="true" /> : <Copy className="size-3" aria-hidden="true" />}
      <span className="sr-only">{done ? "Copied" : "Copy address"}</span>
    </button>
  );
}

function HolderBar({ check }: { check: TokenCheck }) {
  const holders = check.top_holders.filter((h) => h.percentage !== null);
  if (holders.length === 0) return null;
  const total = holders.reduce((a, h) => a + (h.percentage ?? 0), 0);
  const creator = check.facts.creator_address?.toLowerCase();
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h4 className="text-[13px] font-semibold text-foreground">Top {holders.length} holders</h4>
        <span className="font-mono text-[12px] text-muted-foreground">{total.toFixed(1)}% of supply</span>
      </div>
      <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        {holders.map((h, i) => (
          <span
            key={h.address}
            className="bar-grow h-full border-r border-card last:border-r-0"
            style={{
              width: `${h.percentage}%`,
              background: h.address.toLowerCase() === creator ? "var(--crimson-accent)" : `color-mix(in oklab, var(--emerald-accent) ${90 - i * 7}%, white)`,
              animationDelay: `${i * 60}ms`,
            }}
          />
        ))}
      </div>
      <ol className="mt-3 grid gap-x-6 gap-y-1 text-[12.5px] sm:grid-cols-2">
        {holders.slice(0, 6).map((h) => (
          <li key={h.address} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="w-4 font-mono text-muted-foreground">{h.rank}</span>
              <span className="truncate font-mono text-foreground">{short(h.address)}</span>
              {h.address.toLowerCase() === creator && <span className="rounded bg-crimson-soft px-1 text-[10.5px] font-semibold text-crimson-accent">creator</span>}
              {h.label && h.address.toLowerCase() !== creator && <span className="truncate text-muted-foreground">{h.label}</span>}
            </span>
            <span className="shrink-0 font-mono tabular-nums text-foreground">{h.percentage!.toFixed(2)}%</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ result */

function CheckResult({
  check,
  watched,
  onWatch,
  onRecheck,
  rechecking,
}: {
  check: TokenCheck;
  watched: boolean;
  onWatch: () => void;
  onRecheck: () => void;
  rechecking: boolean;
}) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const f = check.facts;
  const L = LEVEL[check.rug.level];
  const findings = check.findings.filter((x) => x.agent !== "super");
  const order: TokenAgent[] = ["safety", "liquidity", "market", "price"];
  const mainPool = check.pools[0] ?? null;
  const top10 = f.top10_pct;

  if (!check.found) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-amber-border bg-amber-soft p-5">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-accent" aria-hidden="true" />
        <div>
          <p className="text-[14.5px] font-medium text-foreground">{check.rug.headline}</p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Tried {NETWORK_LABEL[f.network]} for <span className="font-mono">{short(f.address)}</span>. A 0x address can be on Base, Ethereum or BNB Chain: pick the right one above.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={ref} className="overflow-hidden rounded-[22px] border border-border bg-card anim-pop">
      {/* Header: token and verdict */}
      <div className={cn("grid gap-5 border-b p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center", L.soft)}>
        <div className="flex min-w-0 gap-4">
          <ScoreRing score={check.rug.score} level={check.rug.level} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <CoinLogo src={f.image} symbol={f.symbol ?? "?"} size={26} />
              <span className="text-[18px] font-semibold text-foreground">{f.symbol ?? short(f.address)}</span>
              {f.name && f.name !== f.symbol && <span className="truncate text-[14px] text-muted-foreground">{f.name}</span>}
              <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{NETWORK_LABEL[f.network]}</span>
            </div>
            <div className={cn("mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold", L.text)}>
              {check.rug.level === "high" ? <ShieldAlert className="size-4" aria-hidden="true" /> : <ShieldCheck className="size-4" aria-hidden="true" />}
              {L.label}
            </div>
            <p className="mt-1 text-[16px] leading-snug text-foreground">{check.rug.headline}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted-foreground">
              <CopyAddress address={f.address} />
              <span>{fmtPrice(f.price_usd)}</span>
              {mainPool && <span className={cn((mainPool.change_pct.h24 ?? 0) >= 0 ? "text-emerald-accent" : "text-crimson-accent")}>{fmtPct(mainPool.change_pct.h24)} 24h</span>}
              {f.fdv_usd !== null && <span>FDV {fmtUsd(f.fdv_usd)}</span>}
            </div>
          </div>
        </div>
        <div className="flex gap-2 lg:flex-col">
          <button
            type="button"
            onClick={onWatch}
            aria-pressed={watched}
            className={cn(
              "pressable inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-medium",
              watched ? "border-amber-border bg-amber-soft text-amber-accent" : "border-border-strong bg-card text-foreground hover:bg-muted",
            )}
          >
            <Star className={cn("size-4", watched && "fill-current")} aria-hidden="true" />
            {watched ? "Saved" : "Save"}
          </button>
          <Link
            href={`/agent?watch=${f.network}:${f.address}`}
            className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl bg-foreground px-3 text-[13px] font-medium text-background hover:opacity-90"
          >
            <Bot className="size-4" aria-hidden="true" />
            Have my agent watch it
          </Link>
          <button
            type="button"
            onClick={onRecheck}
            disabled={rechecking}
            className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-card px-3 text-[13px] font-medium text-foreground hover:bg-muted disabled:opacity-60"
          >
            <RefreshCw className={cn("size-4", rechecking && "animate-spin")} aria-hidden="true" />
            Re-check
          </button>
        </div>
      </div>

      {/* Safety facts */}
      <div className="grid grid-cols-2 gap-2 border-b border-border p-4 sm:grid-cols-4 sm:p-5">
        <Fact label="Mint authority" {...yesNo(f.mint_authority, true)} />
        <Fact label="Freeze authority" {...yesNo(f.freeze_authority, true)} />
        <Fact label="Honeypot" value={f.honeypot === null ? "No data" : f.honeypot ? "Flagged" : "Not flagged"} tone={f.honeypot === null ? "info" : f.honeypot ? "problem" : "clear"} />
        <Fact
          label="Creator holds"
          value={f.creator_holding_pct === null ? "No data" : `${f.creator_holding_pct.toFixed(2)}%`}
          tone={
            f.creator_holding_pct === null
              ? "info"
              : f.creator_holding_pct >= 10
                ? "problem"
                : f.creator_holding_pct >= 3 || (check.creator?.sells ?? 0) > 0
                  ? "caution"
                  : "clear"
          }
        />
        <Fact label="Top 10 hold" value={top10 === null ? "No data" : `${top10.toFixed(1)}%`} tone={top10 === null ? "info" : top10 >= 60 ? "problem" : top10 >= 35 ? "caution" : "clear"} />
        <Fact label="Holders" value={f.holders_count === null ? "No data" : f.holders_count.toLocaleString("en-US")} tone={f.holders_count === null ? "info" : f.holders_count < 100 ? "caution" : "clear"} />
        <Fact
          label="Liquidity"
          value={fmtUsd(f.liquidity_usd)}
          tone={f.liquidity_usd === null ? "caution" : f.liquidity_usd < 10_000 ? "problem" : f.liquidity_usd < 50_000 ? "caution" : "clear"}
        />
        <Fact label="Trust score" value={f.gt_score === null ? "No data" : `${f.gt_score.toFixed(0)}/100`} tone={f.gt_score === null ? "info" : f.gt_score < 30 ? "caution" : f.gt_score >= 70 ? "clear" : "info"} />
      </div>

      {/* What each agent found */}
      <div className="grid gap-px bg-border lg:grid-cols-2">
        {order
          .filter((a) => findings.some((x) => x.agent === a))
          .map((a, ai) => (
            <div key={a} className={cn("bg-card p-4 sm:p-5", inView && "anim-rise")} style={{ animationDelay: `${200 + ai * 140}ms` }}>
              <div className="flex items-center gap-2.5">
                <span className={cn("flex size-9 items-center justify-center rounded-full", AGENT[a].tint)}>
                  <Mascot name={AGENT[a].mascot} size={32} decorative />
                </span>
                <span className="text-[13px] font-semibold text-foreground">{AGENT[a].label}</span>
              </div>
              <ul className="mt-3 space-y-2.5">
                {findings
                  .filter((x) => x.agent === a)
                  .map((x, i) => (
                    <li key={i} className="flex gap-2.5">
                      <span className={cn("mt-[7px] size-1.5 shrink-0 rounded-full", TONE_DOT[x.tone])} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="sr-only">{TONE_WORD[x.tone]}: </span>
                        <span className="block text-[14px] font-medium leading-snug text-foreground">{x.title}</span>
                        {x.detail && <span className="block text-[12.5px] leading-snug text-muted-foreground">{x.detail}</span>}
                      </span>
                      {x.penalty > 0 && <span className={cn("ml-auto shrink-0 font-mono text-[11.5px]", TONE_TEXT[x.tone])}>−{x.penalty}</span>}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
      </div>

      {/* Holders, creator, chart */}
      <div className="grid gap-6 border-t border-border p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="space-y-5">
          <HolderBar check={check} />
          {check.creator && (
            <div className="rounded-xl border border-border bg-muted/40 p-3 text-[12.5px]">
              <div className="font-semibold text-foreground">Creator wallet · <span className="font-mono font-normal">{short(check.creator.address)}</span></div>
              <p className="mt-1 text-muted-foreground">
                In the last {check.creator.trades_checked} trades on the main pool:{" "}
                <span className={check.creator.sells > 0 ? "font-semibold text-crimson-accent" : "text-foreground"}>
                  {check.creator.sells} sell{check.creator.sells === 1 ? "" : "s"} ({fmtUsd(check.creator.sold_usd)})
                </span>{" "}
                and {check.creator.buys} buy{check.creator.buys === 1 ? "" : "s"} ({fmtUsd(check.creator.bought_usd)}).
              </p>
            </div>
          )}
          {(f.socials.websites.length > 0 || f.socials.twitter || f.socials.telegram) && (
            <div className="flex flex-wrap gap-2 text-[12.5px]">
              {f.socials.websites.slice(0, 1).map((w) => (
                <a key={w} href={w} target="_blank" rel="noopener noreferrer nofollow" className="rounded-full border border-border px-2.5 py-1 text-muted-foreground hover:text-foreground">
                  Website
                </a>
              ))}
              {f.socials.twitter && (
                <a href={`https://x.com/${encodeURIComponent(f.socials.twitter)}`} target="_blank" rel="noopener noreferrer nofollow" className="rounded-full border border-border px-2.5 py-1 text-muted-foreground hover:text-foreground">
                  X @{f.socials.twitter}
                </a>
              )}
              {f.socials.telegram && (
                <a href={`https://t.me/${encodeURIComponent(f.socials.telegram)}`} target="_blank" rel="noopener noreferrer nofollow" className="rounded-full border border-border px-2.5 py-1 text-muted-foreground hover:text-foreground">
                  Telegram
                </a>
              )}
            </div>
          )}
        </div>
        {mainPool && (
          <div className="min-w-0">
            <div className="mb-2 flex items-baseline justify-between text-[12.5px]">
              <span className="font-semibold text-foreground">{mainPool.name}</span>
              <span className="text-muted-foreground">{mainPool.dex ?? ""} · 1h candles</span>
            </div>
            <LiveCandles
              load={() => nortaiApi.getPoolCandles(mainPool.address, 30, f.network)}
              deps={[mainPool.address, f.network]}
              height={220}
              label={`${f.symbol ?? "Token"} hourly candles`}
            />
          </div>
        )}
      </div>

      {/* AI and provenance */}
      <div className="flex flex-col gap-3 border-t border-border p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
        {check.ai ? (
          <div className="flex min-w-0 gap-2.5">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-emerald-accent" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-[12px] font-semibold text-foreground">
                In nortAI&apos;s words <span className="font-normal text-muted-foreground">· AI · {check.ai.model}</span>
              </div>
              <p className="mt-1 text-[14px] leading-relaxed text-foreground">{check.ai.text}</p>
            </div>
          </div>
        ) : (
          <p className="max-w-[560px] text-[12.5px] text-muted-foreground">
            Scored by nortAI&apos;s fixed rules from CoinGecko on-chain data. A lower-risk score means none of the checked warning signs showed up, not that a token is safe. Not financial advice.
          </p>
        )}
        <p className="shrink-0 font-mono text-[11px] text-muted-foreground" title={check.input_hash}>
          {check.stale && <span className="mr-2 rounded bg-amber-soft px-1 text-amber-accent">older data</span>}
          inputs {check.input_hash.slice(0, 10)}…
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ section */

function SavedChips({
  title,
  items,
  onOpen,
  onRemove,
}: {
  title: string;
  items: SavedToken[];
  onOpen: (t: SavedToken) => void;
  onRemove?: (t: SavedToken) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[12px] font-medium text-muted-foreground">{title}</span>
      {items.map((t) => (
        <span
          key={`${t.network}:${t.address}`}
          className={cn(
            "group inline-flex items-center rounded-full border bg-card text-[12.5px]",
            t.worse ? "border-crimson-border ring-2 ring-crimson-soft" : "border-border",
          )}
        >
          <button type="button" onClick={() => onOpen(t)} className="inline-flex items-center gap-1.5 py-1 pl-1.5 pr-2.5" title={`${t.symbol} on ${NETWORK_LABEL[t.network]}: ${LEVEL[t.level].label}`}>
            <CoinLogo src={t.image} symbol={t.symbol} size={18} />
            <span className="font-medium text-foreground">{t.symbol}</span>
            <span className={cn("font-mono text-[11px]", LEVEL[t.level].text)}>{t.score ?? "?"}</span>
            {t.worse && <span className="text-[11px] font-semibold text-crimson-accent">risk up</span>}
          </button>
          {onRemove && (
            <button type="button" onClick={() => onRemove(t)} className="mr-1 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Remove ${t.symbol} from saved`}>
              <X className="size-3" aria-hidden="true" />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

/** Link to a token's check on the rug check page. */
export function checkHref(network: TokenNetwork, address: string): string {
  return `/check?t=${network}:${address}`;
}

const WHAT_WE_CHECK: { agent: TokenAgent; title: string; body: string }[] = [
  { agent: "safety", title: "Contract and creator", body: "Can the creator still print or freeze tokens? Is it a honeypot? How much does the creator hold, and did they just sell?" },
  { agent: "liquidity", title: "Liquidity", body: "How much money sits in the pools, how that compares with the token's value, and whether it's still on a launchpad." },
  { agent: "market", title: "Trading", body: "How old the main pool is, whether sellers outnumber buyers, and whether the price just crashed." },
  { agent: "super", title: "One score", body: "nortAI adds it up into a 0-100 safety score and shows exactly which reasons cost points." },
];

/**
 * The rug check. `page` is the full tool on /check: search, results, watchlist. `teaser` is the short
 * version on the home page: the search box only, and any check opens on the /check page.
 */
export function TokenCheckSection({ variant = "page" }: { variant?: "page" | "teaser" }) {
  const teaser = variant === "teaser";
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [network, setNetwork] = useState<TokenNetwork | "auto">("auto");
  const [results, setResults] = useState<TokenSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [check, setCheck] = useState<TokenCheck | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const watch = useSavedList(WATCH_KEY, 12);
  const recent = useSavedList(RECENT_KEY, 6);
  const searchSeq = useRef(0);
  const resultRef = useRef<HTMLDivElement>(null);

  const trimmed = query.trim();
  const isSol = SOLANA_RE.test(trimmed);
  const isEvm = EVM_RE.test(trimmed);
  const isAddress = isSol || isEvm;

  const run = useCallback(
    async (net: TokenNetwork, address: string, opts: { scroll?: boolean } = {}) => {
      setLoading(true);
      setError(null);
      setResults([]);
      try {
        const c = await nortaiApi.checkToken(net, address);
        setCheck(c);
        if (c.found) {
          recent.upsert(toSaved(c));
          if (watch.items.some((w) => w.network === net && w.address === address)) watch.update(toSaved(c));
        }
        if (typeof window !== "undefined") window.history.replaceState(null, "", checkHref(net, address));
        if (opts.scroll) window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
      } catch (err) {
        setError(describeError(err));
      } finally {
        setLoading(false);
      }
    },
    [recent, watch],
  );

  /** On the home page, open the check on its own page; on the page, run it here. */
  const open = useCallback(
    (net: TokenNetwork, address: string) => {
      if (teaser) router.push(checkHref(net, address));
      else void run(net, address, { scroll: true });
    },
    [teaser, router, run],
  );

  // Open a shared link: /check?t=solana:<address> (or the older /#check=solana:<address>).
  useEffect(() => {
    if (teaser) {
      const old = /^#check=(solana|base|eth|bsc):([A-Za-z0-9]{32,44})$/.exec(window.location.hash);
      if (old) router.replace(checkHref(old[1] as TokenNetwork, old[2]!));
      return;
    }
    const t = new URLSearchParams(window.location.search).get("t") ?? "";
    const m = /^(solana|base|eth|bsc):([A-Za-z0-9]{32,44})$/.exec(t);
    if (m) {
      setQuery(m[2]!);
      void run(m[1] as TokenNetwork, m[2]!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-check watched tokens once per visit and flag any whose risk went up.
  const rechecked = useRef(false);
  useEffect(() => {
    if (teaser || rechecked.current || watch.items.length === 0) return;
    rechecked.current = true;
    const list = watch.items.slice(0, 6);
    void (async () => {
      for (const t of list) {
        try {
          const c = await nortaiApi.checkToken(t.network, t.address, { ai: false });
          if (!c.found) continue;
          const next = toSaved(c);
          watch.update({ ...next, worse: LEVEL_RANK[next.level] > LEVEL_RANK[t.level] || t.worse === true });
        } catch {
          // leave it as it was
        }
      }
    })();
  }, [watch]);

  // Search by name or symbol as you type (not for addresses).
  useEffect(() => {
    if (isAddress || trimmed.length < 2) {
      setResults([]);
      return;
    }
    const seq = ++searchSeq.current;
    const id = window.setTimeout(() => {
      setSearching(true);
      nortaiApi
        .searchTokens(trimmed, network === "auto" ? undefined : network)
        .then((r) => seq === searchSeq.current && setResults(r.results))
        .catch(() => seq === searchSeq.current && setResults([]))
        .finally(() => seq === searchSeq.current && setSearching(false));
    }, 320);
    return () => window.clearTimeout(id);
  }, [trimmed, isAddress, network]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAddress) {
      const net: TokenNetwork = network !== "auto" ? network : isSol ? "solana" : "base";
      if (isSol && net !== "solana") return setError("That looks like a Solana address. Pick Solana or Auto.");
      if (isEvm && net === "solana") return setError("That's a 0x address. Pick Base, Ethereum or BNB Chain.");
      open(net, trimmed);
    } else if (results[0]) {
      open(results[0].network, results[0].address);
    } else if (trimmed.length >= 2) {
      setError("Paste a contract address, or type a name and pick a token from the list.");
    }
  };

  const watched = check ? watch.items.some((w) => w.network === check.facts.network && w.address === check.facts.address) : false;
  const examples = useMemo(
    () => [
      { label: "BONK", network: "solana" as const, address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
      { label: "BRETT", network: "base" as const, address: "0x532f27101965dd16442e59d40670faf5ebb142e4" },
    ],
    [],
  );

  return (
    <section
      id="check"
      aria-labelledby="check-title"
      className={cn("scroll-mt-24", teaser && "rounded-[22px] border border-border bg-card p-5 sm:p-8")}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="type-eyebrow">Rug check · any token</div>
          {React.createElement(
            teaser ? "h2" : "h1",
            { id: "check-title", className: cn("mt-2 text-foreground", teaser ? "type-title" : "type-display") },
            "Paste a contract. The council checks it.",
          )}
          <p className="type-body mt-2 max-w-[620px]">
            Mint and freeze authority, honeypot flag, creator wallet and sells, holder spread, liquidity and fresh-pool risk, on Solana, Base, Ethereum and BNB Chain.
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="relative mt-5" role="search">
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative flex min-w-0 flex-1 items-center">
            <span className="sr-only">Contract address or token name</span>
            <Search className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setError(null);
              }}
              placeholder="Paste a contract or search a token"
              spellCheck={false}
              autoComplete="off"
              className="h-12 w-full rounded-xl border border-border-strong bg-card pl-10 pr-10 font-mono text-[14px] text-foreground placeholder:font-sans placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            {searching && <Loader2 className="absolute right-3.5 size-4 animate-spin text-muted-foreground" aria-hidden="true" />}
          </label>
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="check-network">
              Network
            </label>
            <select
              id="check-network"
              value={network}
              onChange={(e) => setNetwork(e.target.value as TokenNetwork | "auto")}
              className="h-12 rounded-xl border border-border-strong bg-card px-3 text-[14px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="auto">Auto</option>
              {NETWORKS.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={loading || trimmed.length < 2}
              className="pressable inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-primary px-5 text-[14px] font-medium text-primary-foreground disabled:opacity-60"
            >
              {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="size-4" aria-hidden="true" />}
              Check
            </button>
          </div>
        </div>

        {results.length > 0 && !isAddress && (
          <ul className="absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-[340px] overflow-auto rounded-xl border border-border bg-card p-1 shadow-lg anim-pop" role="listbox" aria-label="Matching tokens">
            {results.map((r) => (
              <li key={`${r.network}:${r.address}`}>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => {
                    setQuery(r.address);
                    open(r.network, r.address);
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-muted"
                >
                  <CoinLogo src={r.image} symbol={r.symbol} size={26} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium text-foreground">
                      {r.symbol} <span className="font-normal text-muted-foreground">{r.name}</span>
                    </span>
                    <span className="block font-mono text-[11.5px] text-muted-foreground">
                      {NETWORK_LABEL[r.network]} · {short(r.address)}
                    </span>
                  </span>
                  <span className="text-right text-[12px] text-muted-foreground">
                    <span className="block text-foreground">{fmtPrice(r.price_usd)}</span>
                    liq {fmtUsd(r.liquidity_usd)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>

      <div className="mt-3 space-y-2">
        <SavedChips title="Saved" items={watch.items} onOpen={(t) => (setQuery(t.address), open(t.network, t.address))} onRemove={(t) => watch.remove(t.network, t.address)} />
        <SavedChips title="Recent" items={recent.items.filter((r) => !watch.items.some((w) => w.network === r.network && w.address === r.address))} onOpen={(t) => (setQuery(t.address), open(t.network, t.address))} />
        {watch.items.length === 0 && recent.items.length === 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-medium text-muted-foreground">Try</span>
            {examples.map((x) => (
              <button
                key={x.label}
                type="button"
                onClick={() => (setQuery(x.address), open(x.network, x.address))}
                className="rounded-full border border-border bg-card px-2.5 py-1 font-medium text-foreground hover:bg-muted"
              >
                {x.label} <span className="text-muted-foreground">· {NETWORK_LABEL[x.network]}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {teaser ? (
        <div className="mt-5 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
          {error ? (
            <p className="flex items-center gap-2 text-[13.5px] text-crimson-accent">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" /> {error}
            </p>
          ) : (
            <p className="text-[13px] text-muted-foreground">Results open on their own page, with the score, every reason, holders and the chart.</p>
          )}
          <Link href="/check" className="group inline-flex shrink-0 items-center gap-1.5 text-[13.5px] font-medium text-foreground hover:text-emerald-accent">
            Open the rug check <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>
      ) : (
      <div ref={resultRef} className="mt-6 scroll-mt-24" aria-live="polite">
        {!check && !loading && !error && (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="What the council checks">
            {WHAT_WE_CHECK.map((w, i) => (
              <li key={w.agent} className="anim-rise rounded-2xl border border-border bg-card p-4" style={{ animationDelay: `${i * 90}ms` }}>
                <span className={cn("flex size-11 items-center justify-center rounded-full", AGENT[w.agent].tint)}>
                  <Mascot name={AGENT[w.agent].mascot} size={38} decorative />
                </span>
                <div className="mt-3 text-[12px] font-medium text-muted-foreground">{AGENT[w.agent].label}</div>
                <div className="text-[15px] font-semibold text-foreground">{w.title}</div>
                <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{w.body}</p>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p className="flex items-center gap-2 rounded-xl border border-crimson-border bg-crimson-soft px-4 py-3 text-[13.5px] text-crimson-accent">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        )}
        {loading && !check && (
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-5 text-[14px] text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> The council is checking the contract, holders, pools and trades…
          </div>
        )}
        {check && (
          <div className={cn(loading && "opacity-60 transition-opacity")}>
            <CheckResult
              key={`${check.facts.network}:${check.facts.address}:${check.checked_at}`}
              check={check}
              watched={watched}
              rechecking={loading}
              onRecheck={() => void run(check.facts.network, check.facts.address)}
              onWatch={() => (watched ? watch.remove(check.facts.network, check.facts.address) : watch.upsert(toSaved(check)))}
            />
          </div>
        )}
      </div>
      )}
    </section>
  );
}
