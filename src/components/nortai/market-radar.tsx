"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Bell,

  ExternalLink,
  Flame,
  Loader2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import type { BriefAgent, BriefItem, BriefTone, HotPool, MarketRadar, MemeCoin, Mover, PoolTrade } from "@/markets/radar";
import { nortaiApi } from "@/lib/nortai-client";
import { cn } from "@/lib/utils";
import { Mascot, type MascotName } from "./mascot";
import { Reveal, Typewriter, useInView, usePrefersReducedMotion } from "./motion";
import { LiveCandles } from "./candle-chart";

/* ------------------------------------------------------------- formatting */

export function fmtPrice(v: number | null): string {
  if (v === null) return "—";
  if (v >= 1000) return `$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  if (v >= 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toPrecision(3)}`;
}

export function fmtUsd(v: number | null): string {
  if (v === null) return "—";
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(1)}k`;
  return `$${v.toFixed(a < 10 ? 2 : 0)}`;
}

export function fmtPct(v: number | null): string {
  if (v === null) return "—";
  const r = Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
  return `${v > 0 ? "+" : ""}${r}%`;
}

function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  return `${Math.round(s / 3600)}h`;
}

const AGENT_MASCOT: Record<BriefAgent, MascotName> = {
  price: "price",
  peg: "peg",
  liquidity: "liquidity",
  market: "market",
  super: "nortai",
};
const AGENT_LABEL: Record<BriefAgent, string> = {
  price: "Price agent",
  peg: "Peg agent",
  liquidity: "Liquidity agent",
  market: "Market agent",
  super: "nortAI",
};
const AGENT_TINT: Record<BriefAgent, string> = {
  price: "bg-[#e9f0fc]",
  peg: "bg-[#f1ebfb]",
  liquidity: "bg-[#fdf0e3]",
  market: "bg-[#fcebea]",
  super: "bg-emerald-soft",
};
export const TONE_TEXT: Record<BriefTone, string> = {
  clear: "text-emerald-accent",
  caution: "text-amber-accent",
  problem: "text-crimson-accent",
  info: "text-muted-foreground",
};
export const TONE_DOT: Record<BriefTone, string> = {
  clear: "bg-emerald-accent",
  caution: "bg-amber-accent",
  problem: "bg-crimson-accent",
  info: "bg-border-strong",
};

/** A coin's logo, or its first letter when there's no picture. Remote images, so a plain img. */
export function CoinLogo({ src, symbol, size = 28 }: { src: string | null; symbol: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <span
        className="flex shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[11px] font-semibold text-muted-foreground"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        {symbol.slice(0, 1)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className="shrink-0 rounded-full bg-muted object-cover"
      style={{ width: size, height: size }}
    />
  );
}

/** Scrolls to the element a brief item points at and pulses it. */
export function spotlight(ref: BriefItem["ref"]) {
  if (!ref) return;
  const id = ref.kind === "coin" ? `coin-${ref.id}` : ref.kind === "pool" ? `pool-${ref.id}` : ref.id;
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.remove("spotlight");
  void (el as HTMLElement).offsetWidth;
  el.classList.add("spotlight");
}

/* ==========================================================================
   NORTAI'S BRIEF — the super agent, with each agent's line underneath
   ========================================================================== */

function MoodGauge({ mood }: { mood: MarketRadar["brief"]["mood"] }) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const angle = { risk_off: -62, mixed: 0, risk_on: 62, quiet: -90 }[mood];
  const label = { risk_off: "Risk off", mixed: "Mixed", risk_on: "Risk on", quiet: "Quiet" }[mood];
  return (
    <div ref={ref} className="flex flex-col items-center">
      <div className="relative h-[86px] w-[172px]" aria-hidden="true">
        <svg viewBox="0 0 172 86" className="absolute inset-0 h-full w-full">
          <path d="M 10 86 A 76 76 0 0 1 162 86" fill="none" stroke="var(--crimson-soft)" strokeWidth="14" />
          <path d="M 10 86 A 76 76 0 0 1 162 86" fill="none" stroke="var(--crimson-accent)" strokeWidth="14" strokeDasharray="80 400" opacity="0.75" />
          <path d="M 10 86 A 76 76 0 0 1 162 86" fill="none" stroke="var(--amber-accent)" strokeWidth="14" strokeDasharray="0 80 79 400" opacity="0.75" />
          <path d="M 10 86 A 76 76 0 0 1 162 86" fill="none" stroke="var(--emerald-accent)" strokeWidth="14" strokeDasharray="0 159 80 400" opacity="0.85" />
        </svg>
        <div
          className="needle absolute bottom-0 left-1/2 h-[70px] w-[3px] -translate-x-1/2 rounded-full bg-foreground"
          style={{ transform: `translateX(-50%) rotate(${inView ? angle : -90}deg)` }}
        />
        <span className="absolute bottom-[-5px] left-1/2 size-3 -translate-x-1/2 rounded-full bg-foreground" />
      </div>
      <div className="mt-2 text-[15px] font-semibold text-foreground">{label}</div>
      <div className="text-[12px] text-muted-foreground">nortAI&apos;s read of the market</div>
    </div>
  );
}

export function BriefSection({ radar, loading }: { radar: MarketRadar | null; loading: boolean }) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const items = radar?.brief.items.filter((i) => i.agent !== "super") ?? [];
  return (
    <section id="brief" aria-labelledby="brief-title" className="scroll-mt-24">
      <div
        ref={ref}
        className="overflow-hidden rounded-[22px] border border-emerald-border bg-card"
      >
        <div className="grid gap-6 bg-emerald-soft/60 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div className="flex min-w-0 gap-4">
            <div className={cn("hidden shrink-0 sm:block", inView && "anim-bob")}>
              <Mascot name="nortai" size={120} className="h-auto w-[96px]" />
            </div>
            <div className="min-w-0">
              <div className="type-eyebrow">nortAI · the super agent</div>
              <h2 id="brief-title" className="type-title mt-2 text-foreground">
                Today&apos;s brief
              </h2>
              <p className="mt-3 min-h-[3.2em] text-[17px] leading-snug text-foreground">
                {radar ? (
                  <Typewriter text={radar.brief.headline} start={inView} speed={14} />
                ) : loading ? (
                  <span className="inline-flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" /> nortAI is reading the market…
                  </span>
                ) : (
                  <span className="text-muted-foreground">The market radar isn&apos;t switched on for this server yet.</span>
                )}
              </p>
            </div>
          </div>
          {radar && <MoodGauge mood={radar.brief.mood} />}
        </div>

        {radar && (
          <>
            <ol className="grid gap-px border-t border-emerald-border bg-border sm:grid-cols-2" aria-label="What each agent sees">
              {items.map((it, i) => (
                <li key={i} className={cn("bg-card", items.length % 2 === 1 && i === items.length - 1 && "sm:col-span-2")}>
                  <button
                    type="button"
                    onClick={() => spotlight(it.ref)}
                    className={cn(
                      "group flex h-full w-full gap-3 p-4 text-left transition-colors hover:bg-muted/50 cursor-pointer sm:p-5",
                      inView && "anim-rise",
                    )}
                    style={{ animationDelay: `${600 + i * 160}ms` }}
                  >
                    <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full", AGENT_TINT[it.agent])}>
                      <Mascot name={AGENT_MASCOT[it.agent]} size={38} decorative />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-[12px]">
                        <span className="font-semibold text-foreground">{AGENT_LABEL[it.agent]}</span>
                        <span className={cn("size-1.5 rounded-full", TONE_DOT[it.tone])} aria-hidden="true" />
                        <span className={cn("font-medium", TONE_TEXT[it.tone])}>
                          {{ clear: "Looks fine", caution: "Careful", problem: "Warning", info: "Note" }[it.tone]}
                        </span>
                      </span>
                      <span className="mt-1 block text-[14.5px] font-medium leading-snug text-foreground">{it.title}</span>
                      {it.detail && <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{it.detail}</span>}
                      {it.ref && (
                        <span className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-medium text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                          Show me <ArrowUpRight className="size-3" aria-hidden="true" />
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="flex flex-col gap-3 border-t border-border p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
              {radar.brief.ai ? (
                <div className="flex min-w-0 gap-2.5">
                  <Sparkles className="mt-0.5 size-4 shrink-0 text-emerald-accent" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-foreground">
                      In nortAI&apos;s words <span className="font-normal text-muted-foreground">· AI · {radar.brief.ai.model}</span>
                    </div>
                    <p className="mt-1 text-[14px] leading-relaxed text-foreground">
                      <Typewriter text={radar.brief.ai.text} start={inView} speed={12} />
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-[12.5px] text-muted-foreground">
                  Written by nortAI&apos;s rules from CoinGecko data, so the same data always gives the same brief.
                </p>
              )}
              <p className="shrink-0 font-mono text-[11px] text-muted-foreground" title={radar.input_hash}>
                inputs {radar.input_hash.slice(0, 10)}…
              </p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* ==========================================================================
   MOVERS — gainers, losers, meme coins
   ========================================================================== */

type MoversTab = "gainers" | "losers" | "memes";

function MoverRow({
  m,
  max,
  index,
  side,
  selected,
  onSelect,
}: {
  m: Mover;
  max: number;
  index: number;
  side: "up" | "down";
  selected: boolean;
  onSelect: () => void;
}) {
  const v = m.change_24h_pct ?? 0;
  const w = Math.max(4, Math.min(100, (Math.abs(v) / max) * 100));
  const up = side === "up";
  return (
    <li id={`coin-${m.id}`} className="anim-rise rounded-xl" style={{ animationDelay: `${index * 55}ms` }}>
     <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "grid w-full grid-cols-[22px_minmax(0,1fr)_minmax(0,1.3fr)_64px] items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors cursor-pointer sm:grid-cols-[22px_minmax(0,1fr)_92px_minmax(0,1.6fr)_74px] sm:px-3",
        selected ? "bg-muted" : "hover:bg-muted/50",
      )}
    >
      <span className="font-mono text-[11.5px] text-muted-foreground">{index + 1}</span>
      <span className="flex min-w-0 items-center gap-2.5">
        <CoinLogo src={m.image} symbol={m.symbol} />
        <span className="min-w-0">
          <span className="block truncate font-mono text-[13.5px] font-semibold text-foreground">{m.symbol}</span>
          <span className="block truncate text-[12px] text-muted-foreground">{m.name}</span>
        </span>
      </span>
      <span className="hidden text-right font-mono text-[12.5px] tabular-nums text-foreground sm:block">{fmtPrice(m.price_usd)}</span>
      <span className="relative h-6" title={`${fmtUsd(m.volume_24h_usd)} traded in 24h`}>
        <span
          className={cn("absolute inset-y-0 left-0 rounded-md bar-grow", up ? "bg-emerald-accent/80" : "bg-crimson-accent/80")}
          style={{ width: `${w}%`, animationDelay: `${150 + index * 55}ms` }}
          aria-hidden="true"
        />
        <span className="absolute inset-y-0 left-2 flex items-center font-mono text-[11px] font-medium text-white mix-blend-normal">
          {w > 30 ? fmtUsd(m.volume_24h_usd) : ""}
        </span>
      </span>
      <span className={cn("text-right font-mono text-[13.5px] font-semibold tabular-nums", up ? "text-emerald-accent" : "text-crimson-accent")}>
        {fmtPct(m.change_24h_pct)}
      </span>
     </button>
    </li>
  );
}

function Sparkline({ points, up, delay = 0 }: { points: number[]; up: boolean; delay?: number }) {
  const W = 160;
  const H = 46;
  if (points.length < 2) return <div style={{ height: H }} />;
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const span = hi - lo || 1;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * W, H - 3 - ((p - lo) / span) * (H - 6)] as const);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${d} L${W},${H} L0,${H} Z`;
  const color = up ? "var(--emerald-accent)" : "var(--crimson-accent)";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[46px] w-full" aria-hidden="true">
      <path d={area} fill={color} opacity="0.08" />
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className="spark-draw"
        style={{ ["--len" as string]: 600, animationDelay: `${delay}ms` }}
      />
      <circle cx={xy[xy.length - 1]![0]} cy={xy[xy.length - 1]![1]} r="2.6" fill={color} className="fade-in" style={{ animationDelay: `${delay + 1200}ms` }} />
    </svg>
  );
}

function MemeCard({ m, index, selected, onSelect }: { m: MemeCoin; index: number; selected: boolean; onSelect: () => void }) {
  const up = (m.change_24h_pct ?? 0) >= 0;
  const first = m.sparkline[0];
  const last = m.sparkline[m.sparkline.length - 1];
  const weekUp = first !== undefined && last !== undefined ? last >= first : up;
  return (
    <li id={`coin-${m.id}`} className="anim-rise" style={{ animationDelay: `${index * 60}ms` }}>
     <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn("pressable block w-full rounded-2xl border bg-card p-3.5 text-left cursor-pointer", selected ? "border-foreground" : "border-border")}
     >
      <div className="flex items-center gap-2.5">
        <CoinLogo src={m.image} symbol={m.symbol} size={30} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-mono text-[13.5px] font-semibold text-foreground">{m.symbol}</div>
          <div className="truncate text-[11.5px] text-muted-foreground">{m.name}</div>
        </div>
        <div className="text-right">
          <div className="font-mono text-[12.5px] tabular-nums text-foreground">{fmtPrice(m.price_usd)}</div>
          <div className={cn("font-mono text-[12px] font-semibold tabular-nums", up ? "text-emerald-accent" : "text-crimson-accent")}>
            {fmtPct(m.change_24h_pct)}
          </div>
        </div>
      </div>
      <div className="mt-2.5">
        <Sparkline points={m.sparkline} up={weekUp} delay={200 + index * 60} />
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-muted-foreground">
        <span>7 days</span>
        <span>
          1h <span className={cn("font-mono font-medium", (m.change_1h_pct ?? 0) >= 0 ? "text-emerald-accent" : "text-crimson-accent")}>{fmtPct(m.change_1h_pct)}</span>
          {" · "}cap {fmtUsd(m.market_cap_usd)}
        </span>
      </div>
     </button>
    </li>
  );
}

function CoinChartPanel({ coin }: { coin: Mover }) {
  const up = (coin.change_24h_pct ?? 0) >= 0;
  return (
    <div className="mb-6 overflow-hidden rounded-2xl border border-border bg-white">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <CoinLogo src={coin.image} symbol={coin.symbol} size={34} />
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold text-foreground">
              {coin.name} <span className="font-mono text-[13px] font-medium text-muted-foreground">{coin.symbol}</span>
            </div>
            <div className="text-[12px] text-muted-foreground">Hourly candles · last 30 hours · hover for each hour</div>
          </div>
        </div>
        <div className="ml-auto text-right">
          <div className="font-mono text-[20px] font-semibold tabular-nums text-foreground">{fmtPrice(coin.price_usd)}</div>
          <div className={cn("font-mono text-[13px] font-semibold tabular-nums", up ? "text-[#35b552]" : "text-[#d8412f]")}>{fmtPct(coin.change_24h_pct)} 24h</div>
        </div>
      </div>
      <div className="px-1 pb-1 pt-2 sm:px-3">
        <LiveCandles
          load={() => nortaiApi.getCoinCandles(coin.id, 30)}
          deps={[coin.id]}
          refreshMs={120_000}
          height={340}
          label={`${coin.symbol} hourly candles, last 30 hours`}
        />
      </div>
    </div>
  );
}

export function MoversSection({ radar, loading }: { radar: MarketRadar | null; loading: boolean }) {
  const [tab, setTab] = useState<MoversTab>("gainers");
  const tabs: { key: MoversTab; label: string; Icon: typeof TrendingUp; count: number }[] = [
    { key: "gainers", label: "Top gainers", Icon: TrendingUp, count: radar?.gainers.length ?? 0 },
    { key: "losers", label: "Top losers", Icon: TrendingDown, count: radar?.losers.length ?? 0 },
    { key: "memes", label: "Meme coins", Icon: Flame, count: radar?.memes.length ?? 0 },
  ];
  const list = tab === "gainers" ? radar?.gainers : tab === "losers" ? radar?.losers : undefined;
  const max = Math.max(1, ...(list ?? []).map((m) => Math.abs(m.change_24h_pct ?? 0)));
  const memesUp = radar?.memes.filter((m) => (m.change_24h_pct ?? 0) >= 0).length ?? 0;
  const [picked, setPicked] = useState<string | null>(null);
  const pool: Mover[] = tab === "memes" ? radar?.memes ?? [] : list ?? [];
  const selected = pool.find((m) => m.id === picked) ?? pool[0] ?? null;
  const chartRef = useRef<HTMLDivElement | null>(null);
  const select = (id: string) => {
    setPicked(id);
    const el = chartRef.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section id="markets" aria-labelledby="markets-title" className="scroll-mt-24 rounded-[22px] border border-border bg-card p-5 sm:p-8 lg:p-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-[620px]">
          <div className="type-eyebrow">Market radar · 24 hours</div>
          <h2 id="markets-title" className="type-title mt-2 text-foreground">
            What&apos;s moving
          </h2>
          <p className="type-body mt-3">
            The biggest gainers and losers among the top 1,000 coins, and the largest meme coins with their week drawn
            in. Press any coin to chart it.
          </p>
        </div>
        <div className="flex rounded-xl border border-border bg-surface p-1" role="tablist" aria-label="Which movers">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`tab-${t.key}`}
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-all cursor-pointer",
                tab === t.key ? "bg-foreground text-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <t.Icon className="size-3.5" aria-hidden="true" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6" id="memes" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {!radar ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-11 animate-pulse rounded-xl bg-muted" />
            ))}
            {!loading && <p className="text-[13.5px] text-muted-foreground">No market data on this server yet.</p>}
          </div>
        ) : tab === "memes" ? (
          <>
            <div ref={chartRef} className="scroll-mt-24">{selected && <CoinChartPanel coin={selected} />}</div>
            <div className="mb-4 flex items-center gap-3 rounded-xl bg-surface px-4 py-3">
              <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-crimson-accent/70" aria-hidden="true">
                <span className="bar-grow h-full bg-emerald-accent" style={{ width: `${(memesUp / Math.max(1, radar.memes.length)) * 100}%` }} />
              </div>
              <span className="shrink-0 text-[13px] text-foreground">
                <b>{memesUp}</b> up · <b>{radar.memes.length - memesUp}</b> down today
              </span>
            </div>
            <ul key="memes" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {radar.memes.map((m, i) => (
                <MemeCard key={m.id} m={m} index={i} selected={selected?.id === m.id} onSelect={() => select(m.id)} />
              ))}
            </ul>
          </>
        ) : (
          <>
            <div ref={chartRef} className="scroll-mt-24">{selected && <CoinChartPanel coin={selected} />}</div>
            <div className="mb-1 hidden grid-cols-[22px_minmax(0,1fr)_92px_minmax(0,1.6fr)_74px] gap-3 px-3 text-[11.5px] text-muted-foreground sm:grid">
              <span />
              <span>Coin</span>
              <span className="text-right">Price</span>
              <span>Move, bar sized to the biggest (volume inside)</span>
              <span className="text-right">24h</span>
            </div>
            <ol key={tab} className="divide-y divide-border">
              {(list ?? []).map((m, i) => (
                <MoverRow
                  key={m.id}
                  m={m}
                  max={max}
                  index={i}
                  side={tab === "gainers" ? "up" : "down"}
                  selected={selected?.id === m.id}
                  onSelect={() => select(m.id)}
                />
              ))}
            </ol>
          </>
        )}
      </div>
    </section>
  );
}

/* ==========================================================================
   POOLS — every hot Solana pool as a tank of liquidity
   ========================================================================== */

function seeded(i: number, k: number): number {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function PoolTank({ pool, level, height = 132 }: { pool: HotPool; level: number; height?: number }) {
  const reduced = usePrefersReducedMotion();
  const buys = pool.txns.m5.buys;
  const sells = pool.txns.m5.sells;
  const total = buys + sells;
  const nb = Math.min(9, Math.ceil(buys / 3));
  const ns = Math.min(7, Math.ceil(sells / 3));
  const speed = Math.max(1.6, 4.2 - total / 25);
  const liquid = `${Math.round(level * 100)}%`;
  const turnover = pool.reserve_usd && pool.volume_usd.h24 ? pool.volume_usd.h24 / pool.reserve_usd : null;
  const color = turnover !== null && turnover >= 60 ? "#ef6a5b" : turnover !== null && turnover >= 15 ? "#e8a33d" : "#2fae84";
  return (
    <div className="tank rounded-xl border border-border bg-surface" style={{ height }} aria-hidden="true">
      <div className="tank-liquid" style={{ height: liquid, background: `linear-gradient(to bottom, ${color}cc, ${color})` }}>
        {!reduced && (
          <>
            <svg className="tank-wave slow" viewBox="0 0 200 16" preserveAspectRatio="none">
              <path d="M0 8 Q 12.5 0 25 8 T 50 8 T 75 8 T 100 8 T 125 8 T 150 8 T 175 8 T 200 8 V16 H0 Z" fill={`${color}aa`} />
            </svg>
            <svg className="tank-wave" viewBox="0 0 200 16" preserveAspectRatio="none">
              <path d="M0 8 Q 12.5 16 25 8 T 50 8 T 75 8 T 100 8 T 125 8 T 150 8 T 175 8 T 200 8 V16 H0 Z" fill={`${color}cc`} />
            </svg>
          </>
        )}
        {Array.from({ length: nb }).map((_, i) => (
          <span
            key={`b${i}`}
            className="bubble bg-white/80"
            style={{
              left: `${8 + seeded(i, 1) * 84}%`,
              width: 4 + seeded(i, 2) * 5,
              height: 4 + seeded(i, 2) * 5,
              animationDuration: `${speed + seeded(i, 3)}s`,
              animationDelay: `${seeded(i, 4) * speed}s`,
              ["--rise" as string]: `${height * level}px`,
            }}
          />
        ))}
      </div>
      {Array.from({ length: ns }).map((_, i) => (
        <span
          key={`s${i}`}
          className="drop bg-crimson-accent/70"
          style={{
            left: `${10 + seeded(i, 7) * 80}%`,
            animationDuration: `${speed * 0.8 + seeded(i, 8)}s`,
            animationDelay: `${seeded(i, 9) * speed}s`,
            ["--fall" as string]: `${height * (1 - level) + 6}px`,
          }}
        />
      ))}
      <div className="absolute inset-x-0 top-0 flex justify-between px-2.5 pt-2 font-mono text-[10.5px] text-foreground/60">
        <span>{fmtUsd(pool.reserve_usd)} pool</span>
        {turnover !== null && <span>{Math.round(turnover)}× turned</span>}
      </div>
    </div>
  );
}

function poolLevels(pools: HotPool[]): Map<string, number> {
  const logs = pools.map((p) => Math.log10(Math.max(1000, p.reserve_usd ?? 1000)));
  const lo = Math.min(...logs);
  const hi = Math.max(...logs);
  return new Map(pools.map((p, i) => [p.address, 0.2 + 0.68 * ((logs[i]! - lo) / (hi - lo || 1))]));
}

function PoolCard({ pool, level, index, onOpen }: { pool: HotPool; level: number; index: number; onOpen: () => void }) {
  const b = pool.txns.m5.buys;
  const s = pool.txns.m5.sells;
  const buyShare = b + s ? b / (b + s) : 0.5;
  const ch = pool.change_pct.h1;
  return (
    <Reveal delay={index * 60} className="h-full">
      <button
        id={`pool-${pool.address}`}
        type="button"
        onClick={onOpen}
        className="pressable flex h-full w-full flex-col rounded-2xl border border-border bg-card p-3.5 text-left cursor-pointer"
        aria-label={`${pool.name} pool: open live trades`}
      >
        <div className="flex items-center gap-2.5">
          <CoinLogo src={pool.base_image} symbol={pool.base_symbol} size={30} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13.5px] font-semibold text-foreground">{pool.name}</div>
            <div className="truncate text-[11.5px] text-muted-foreground">{pool.dex ?? "Solana DEX"}</div>
          </div>
          <span className={cn("font-mono text-[12.5px] font-semibold tabular-nums", (ch ?? 0) >= 0 ? "text-emerald-accent" : "text-crimson-accent")}>
            {fmtPct(ch)}
            <span className="ml-0.5 font-normal text-muted-foreground">1h</span>
          </span>
        </div>
        <div className="mt-3">
          <PoolTank pool={pool} level={level} />
        </div>
        <div className="mt-3">
          <div className="flex h-1.5 overflow-hidden rounded-full bg-crimson-accent/70" aria-hidden="true">
            <span className="bar-grow h-full bg-emerald-accent" style={{ width: `${buyShare * 100}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[11.5px] text-muted-foreground">
            <span>
              <b className="text-emerald-accent">{b}</b> buys · <b className="text-crimson-accent">{s}</b> sells, 5 min
            </span>
            <span>{fmtUsd(pool.volume_usd.h24)} 24h</span>
          </div>
        </div>
        <span className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-muted-foreground">
          <Activity className="size-3" aria-hidden="true" /> Press for live trades
        </span>
      </button>
    </Reveal>
  );
}

/* Live trades for one pool, in a pop-out sheet. The liquidity agent calls each trade as it lands. */

function useTrades(address: string | null, intervalMs = 10_000) {
  const [trades, setTrades] = useState<PoolTrade[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const seen = useRef<Set<string>>(new Set());

  useEffect(() => {
    seen.current = new Set();
    setTrades([]);
    setFresh(new Set());
    setError(null);
    if (!address) return;
    let stop = false;
    const pull = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const r = await nortaiApi.getPoolTrades(address);
        if (stop) return;
        const first = seen.current.size === 0;
        const incoming = r.trades.filter((t) => !seen.current.has(t.tx_hash));
        incoming.forEach((t) => seen.current.add(t.tx_hash));
        if (incoming.length) {
          setTrades((cur) => [...incoming, ...cur].slice(0, 60));
          setFresh(first ? new Set() : new Set(incoming.map((t) => t.tx_hash)));
        }
        setError(null);
      } catch {
        if (!stop) setError("Couldn't reach the trades feed just now.");
      }
    };
    void pull();
    const id = window.setInterval(pull, intervalMs);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [address, intervalMs]);

  return { trades, fresh, error };
}

export function PoolSheet({ pool, level, onClose }: { pool: HotPool; level: number; onClose: () => void }) {
  const { trades, fresh, error } = useTrades(pool.address);
  const now = useClock();
  const latest = trades[0];
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const buyVol = trades.filter((t) => t.kind === "buy").reduce((a, t) => a + (t.volume_usd ?? 0), 0);
  const sellVol = trades.filter((t) => t.kind === "sell").reduce((a, t) => a + (t.volume_usd ?? 0), 0);
  const share = buyVol + sellVol ? buyVol / (buyVol + sellVol) : 0.5;
  const turnover = pool.reserve_usd && pool.volume_usd.h24 ? pool.volume_usd.h24 / pool.reserve_usd : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="pool-sheet-title">
      <button type="button" className="fade-in absolute inset-0 bg-foreground/30 cursor-default" onClick={onClose} aria-label="Close" tabIndex={-1} />
      <div className="sheet-in relative flex h-full w-full max-w-[460px] flex-col overflow-y-auto bg-card shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-card px-5 py-4">
          <CoinLogo src={pool.base_image} symbol={pool.base_symbol} size={34} />
          <div className="min-w-0 flex-1">
            <h3 id="pool-sheet-title" className="truncate text-[16px] font-semibold text-foreground">
              {pool.name}
            </h3>
            <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <span className="live-dot size-1.5 rounded-full bg-emerald-accent" aria-hidden="true" /> Live trades · {pool.dex ?? "Solana"}
            </div>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer" aria-label="Close live trades">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* The liquidity agent calls the latest trade */}
          <div className="flex items-end gap-3">
            <div key={latest?.tx_hash ?? "idle"} className={latest ? "anim-hop" : "anim-bob"}>
              <Mascot name="liquidity" size={72} className="h-auto w-[64px]" />
            </div>
            <div key={`b-${latest?.tx_hash ?? "idle"}`} className="anim-pop mb-3 rounded-2xl rounded-bl-sm border border-border bg-card px-3 py-2 text-[13px] shadow-sm">
              {latest ? (
                <>
                  <span className={cn("font-semibold", latest.kind === "buy" ? "text-emerald-accent" : "text-crimson-accent")}>
                    {latest.kind === "buy" ? "Buy" : "Sell"} {fmtUsd(latest.volume_usd)}
                  </span>{" "}
                  <span className="text-muted-foreground">at {fmtPrice(latest.price_usd)}, {ago(latest.at, now)} ago.</span>
                  {turnover !== null && turnover >= 15 && (
                    <span className="block text-amber-accent">This pool turned over {Math.round(turnover)}× in 24h: thin for its trading.</span>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">Watching the pool for trades…</span>
              )}
            </div>
          </div>

          <PoolTank pool={pool} level={level} height={150} />

          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ["Price", fmtPrice(pool.price_usd)],
              ["24h", fmtPct(pool.change_pct.h24)],
              ["FDV", fmtUsd(pool.fdv_usd)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-surface px-2 py-2.5">
                <dt className="text-[11.5px] text-muted-foreground">{k}</dt>
                <dd className="mt-0.5 font-mono text-[13.5px] font-semibold tabular-nums text-foreground">{v}</dd>
              </div>
            ))}
          </dl>

          <div>
            <div className="flex items-center justify-between text-[12px] text-muted-foreground">
              <span>Buy vs sell, last {trades.length} trades</span>
              <span className="font-mono">{Math.round(share * 100)}% buys</span>
            </div>
            <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-crimson-accent/75">
              <span className="h-full bg-emerald-accent transition-[width] duration-700" style={{ width: `${share * 100}%` }} />
            </div>
          </div>

          <div className="-mx-2 rounded-xl bg-white p-1">
            <div className="mb-1 px-2 text-[12px] text-muted-foreground">Hourly candles and volume · last 30 hours</div>
            <LiveCandles
              load={() => nortaiApi.getPoolCandles(pool.address, 30)}
              deps={[pool.address]}
              refreshMs={60_000}
              height={280}
              label={`${pool.name} hourly candles with volume, last 30 hours`}
            />
          </div>

          <div>
            <div className="mb-2 text-[12px] font-semibold text-foreground">Trades</div>
            {error && <p className="mb-2 text-[12.5px] text-crimson-accent">{error}</p>}
            {!trades.length && !error && (
              <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading trades…
              </div>
            )}
            <ul className="divide-y divide-border" aria-live="polite">
              {trades.slice(0, 30).map((t, i) => (
                <li
                  key={t.tx_hash}
                  className={cn("grid grid-cols-[56px_minmax(0,1fr)_auto_44px] items-center gap-2 py-2 text-[12.5px]", fresh.has(t.tx_hash) ? "flash anim-rise" : i < 12 && "anim-rise")}
                  style={!fresh.has(t.tx_hash) && i < 12 ? { animationDelay: `${i * 40}ms` } : undefined}
                >
                  <span
                    className={cn(
                      "inline-flex w-fit items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold",
                      t.kind === "buy" ? "bg-emerald-soft text-emerald-accent" : "bg-crimson-soft text-crimson-accent",
                    )}
                  >
                    {t.kind === "buy" ? <ArrowUpRight className="size-3" aria-hidden="true" /> : <ArrowDownRight className="size-3" aria-hidden="true" />}
                    {t.kind}
                  </span>
                  <span className="truncate font-mono text-muted-foreground">{t.trader.slice(0, 4)}…{t.trader.slice(-4)}</span>
                  <span className="text-right font-mono font-medium tabular-nums text-foreground">{fmtUsd(t.volume_usd)}</span>
                  <span className="text-right font-mono text-[11.5px] text-muted-foreground">{ago(t.at, now)}</span>
                </li>
              ))}
            </ul>
          </div>

          <a
            href={`https://www.geckoterminal.com/solana/pools/${pool.address}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground hover:text-foreground"
          >
            Open the pool on GeckoTerminal <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}

function useClock(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

export function PoolsSection({ radar, loading }: { radar: MarketRadar | null; loading: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const pools = radar?.pools ?? [];
  const levels = useMemo(() => poolLevels(pools), [pools]);
  const openPool = pools.find((p) => p.address === open) ?? null;
  const close = useCallback(() => setOpen(null), []);

  return (
    <section id="pools" aria-labelledby="pools-title" className="scroll-mt-24">
      <Reveal className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-[640px]">
          <div className="type-eyebrow">Hot pools · Solana</div>
          <h2 id="pools-title" className="type-title mt-2 text-foreground">
            Where the trading is
          </h2>
          <p className="type-body mt-3">
            Each tank is a trending pool. Its level is how much it holds, bubbles rise with every few buys and drops fall
            with sells. Amber and red mean it trades far more than it holds. Press one to watch its trades land.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-[12px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#2fae84]" /> Healthy</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#e8a33d]" /> Over 15× turned</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#ef6a5b]" /> Over 60×</span>
        </div>
      </Reveal>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {pools.length
          ? pools.map((p, i) => <PoolCard key={p.address} pool={p} level={levels.get(p.address) ?? 0.5} index={i} onOpen={() => setOpen(p.address)} />)
          : Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-[290px] animate-pulse rounded-2xl border border-border bg-card">
                {!loading && i === 0 && <p className="p-4 text-[13px] text-muted-foreground">No pool data yet.</p>}
              </div>
            ))}
      </div>
      {openPool && <PoolSheet pool={openPool} level={levels.get(openPool.address) ?? 0.5} onClose={close} />}
    </section>
  );
}

/* ==========================================================================
   ACTIVITY DOCK — a pop-out of what the agents and the pools are doing
   ========================================================================== */

interface ActivityEvent {
  id: string;
  at: number;
  agent: BriefAgent;
  tone: BriefTone;
  text: string;
  ref: BriefItem["ref"];
}

export function ActivityDock({ radar }: { radar: MarketRadar | null }) {
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [unread, setUnread] = useState(0);
  const [peek, setPeek] = useState<ActivityEvent | null>(null);
  const seen = useRef<Set<string>>(new Set());
  const now = useClock(5000);
  const watch = radar?.pools[0];

  const push = useCallback((evs: ActivityEvent[], quiet = false) => {
    const fresh = evs.filter((e) => !seen.current.has(e.id));
    if (!fresh.length) return;
    fresh.forEach((e) => seen.current.add(e.id));
    setEvents((cur) => [...fresh, ...cur].slice(0, 40));
    if (!quiet) {
      setUnread((u) => u + fresh.length);
      setPeek(fresh[0]!);
    }
  }, []);

  // The brief's items arrive as the agents' first activity.
  useEffect(() => {
    if (!radar) return;
    const at = Date.parse(radar.checked_at);
    push(
      radar.brief.items.map((it, i) => ({
        id: `brief-${radar.input_hash}-${i}`,
        at: at - i,
        agent: it.agent,
        tone: it.tone,
        text: it.detail ? `${it.title}. ${it.detail}` : it.title,
        ref: it.ref,
      })),
    );
  }, [radar, push]);

  // Then big trades in the hottest pool, as the liquidity agent spots them.
  useEffect(() => {
    if (!watch) return;
    let stop = false;
    let firstPull = true;
    const pull = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const r = await nortaiApi.getPoolTrades(watch.address);
        if (stop) return;
        const big = r.trades.filter((t) => (t.volume_usd ?? 0) >= 250).slice(0, 6);
        push(
          big.map((t) => ({
            id: t.tx_hash,
            at: Date.parse(t.at),
            agent: "liquidity" as const,
            tone: t.kind === "buy" ? ("clear" as const) : ("caution" as const),
            text: `${t.kind === "buy" ? "Buy" : "Sell"} of ${fmtUsd(t.volume_usd)} in ${watch.name}.`,
            ref: { kind: "pool" as const, id: watch.address },
          })),
          firstPull,
        );
        firstPull = false;
      } catch {
        /* the dock stays quiet when the feed is down */
      }
    };
    void pull();
    const id = window.setInterval(pull, 15_000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [watch, push]);

  useEffect(() => {
    if (!peek || open) return;
    const id = window.setTimeout(() => setPeek(null), 4200);
    return () => window.clearTimeout(id);
  }, [peek, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!radar) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open && (
        <div className="dock-in w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" role="dialog" aria-label="Agent activity">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-foreground">
              <span className="live-dot size-1.5 rounded-full bg-emerald-accent" aria-hidden="true" /> Agent activity
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted cursor-pointer" aria-label="Close activity">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <ul className="max-h-[min(60vh,440px)] divide-y divide-border overflow-y-auto" aria-live="polite">
            {[...events].sort((a, b) => b.at - a.at).map((e, i) => (
              <li key={e.id} className="anim-rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    spotlight(e.ref);
                  }}
                  className="flex w-full gap-2.5 px-4 py-3 text-left hover:bg-muted/50 cursor-pointer"
                >
                  <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", AGENT_TINT[e.agent])}>
                    <Mascot name={AGENT_MASCOT[e.agent]} size={28} decorative />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                      <span className={cn("size-1.5 rounded-full", TONE_DOT[e.tone])} aria-hidden="true" />
                      {AGENT_LABEL[e.agent]} · {ago(new Date(e.at).toISOString(), now)} ago
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-foreground">{e.text}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!open && peek && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setUnread(0);
            setPeek(null);
          }}
          className="dock-in flex max-w-[min(86vw,320px)] items-start gap-2.5 rounded-2xl border border-border bg-card p-3 text-left shadow-xl cursor-pointer"
          aria-live="polite"
        >
          <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", AGENT_TINT[peek.agent])}>
            <Mascot name={AGENT_MASCOT[peek.agent]} size={28} decorative />
          </span>
          <span className="min-w-0">
            <span className="block text-[11.5px] font-semibold text-foreground">{AGENT_LABEL[peek.agent]}</span>
            <span className="line-clamp-2 text-[12.5px] leading-snug text-muted-foreground">{peek.text}</span>
          </span>
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          setUnread(0);
          setPeek(null);
        }}
        aria-expanded={open}
        aria-label={`Agent activity${unread ? `, ${unread} new` : ""}`}
        className="pressable relative flex size-14 items-center justify-center rounded-full border border-border bg-card shadow-xl cursor-pointer"
      >
        <Mascot name="nortai" size={48} decorative className={cn(!open && unread > 0 && "anim-bob")} />
        {unread > 0 && !open && (
          <span className="anim-pop absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-crimson-accent px-1 text-[11px] font-semibold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
        {open && <Bell className="absolute bottom-0 right-0 size-4 rounded-full bg-foreground p-0.5 text-background" aria-hidden="true" />}
      </button>
    </div>
  );
}

