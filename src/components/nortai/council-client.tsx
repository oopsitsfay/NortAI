"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Anchor,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  ExternalLink,
  Gauge,
  Hash,
  Loader2,
  MinusCircle,
  Pause,
  Plus,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X as XIcon,
  XCircle,
} from "lucide-react";
import type { CouncilVerification } from "@/council/record";
import {
  DEFAULT_COUNCIL_THRESHOLDS as T,
  type AgentFinding,
  type AgentName,
  type CouncilEntry,
  type CouncilRun,
  type FindingTone,
  type SuperDecision,
  type Venue,
  type VenueStatus,
} from "@/council/types";
import {
  describeError,
  NortaiApiError,
  nortaiApi,
  shortHash,
  type CouncilStatusResponse,
} from "@/lib/nortai-client";
import { cn } from "@/lib/utils";
import { Mascot, type MascotName } from "./mascot";
import { TokenSearch, useStockTokens } from "./token-picker";
import { TradeGuardrail } from "./trade-guardrail";
import { CountUp, Reveal, Typewriter, useInView, usePrefersReducedMotion } from "./motion";
import { BriefSection, fmtPct, fmtPrice, MoversSection, PoolsSection } from "./market-radar";
import { ToolsSection } from "./tools-section";
import type { MarketRadar } from "@/markets/radar";

const DEFAULT_SYMBOLS = ["NVDA", "TSLA", "AAPL", "GOOGL", "AMZN"] as const;
/** The council takes up to 10 tickers per run. */
const MAX_PICKED = 10;
const VENUE_LABEL: Record<Venue, string> = { solana: "Solana", robinhood_chain: "Robinhood Chain" };

type Tone = FindingTone | "unavailable";

const TONE_STYLE: Record<
  Tone,
  { bar: string; pill: string; text: string; ring: string; Icon: typeof CheckCircle2; label: string }
> = {
  clear: { bar: "bg-emerald-accent", pill: "bg-emerald-soft text-emerald-accent", text: "text-emerald-accent", ring: "border-emerald-border", Icon: CheckCircle2, label: "Checks out" },
  caution: { bar: "bg-amber-accent", pill: "bg-amber-soft text-amber-accent", text: "text-amber-accent", ring: "border-amber-border", Icon: AlertTriangle, label: "Needs care" },
  problem: { bar: "bg-crimson-accent", pill: "bg-crimson-soft text-crimson-accent", text: "text-crimson-accent", ring: "border-crimson-border", Icon: XCircle, label: "Fails checks" },
  no_data: { bar: "bg-border-strong", pill: "bg-muted text-muted-foreground", text: "text-muted-foreground", ring: "border-border", Icon: MinusCircle, label: "No data" },
  unavailable: { bar: "bg-border-strong", pill: "bg-muted text-muted-foreground", text: "text-muted-foreground", ring: "border-border", Icon: MinusCircle, label: "Not listed" },
};

const STATUS_TONE: Record<VenueStatus, Tone> = { pass: "clear", care: "caution", fail: "problem", unlisted: "no_data" };

type AgentKey = AgentName | "super";

const AGENT_INFO: Record<
  AgentKey,
  { name: string; short: string; mascot: MascotName; tint: string; role: string; reads: string; checks: string; rules: string[] }
> = {
  price: {
    name: "Price agent",
    short: "Price",
    mascot: "price",
    tint: "bg-[#e9f0fc]",
    role: "Is the price fresh?",
    reads: "CoinGecko on-chain token prices and last trade time on Solana",
    checks: "How old the price is, and the gap between chains when you check both.",
    rules: [
      `Care when the last trade is over ${T.priceCautionAgeSec / 60} min old`,
      `Fails when it's over ${T.priceStaleAgeSec / 3600} h old`,
      `Care at a ${T.crossChainCautionBps / 100}% gap between chains, fails at ${T.crossChainProblemBps / 100}%`,
    ],
  },
  peg: {
    name: "Peg agent",
    short: "Peg",
    mascot: "peg",
    tint: "bg-[#f1ebfb]",
    role: "Is it worth one share?",
    reads: "The token price next to nortAI's signed price for the real stock",
    checks: "How far the token sits above or below one share, allowing for closed markets.",
    rules: [
      `Care at a ${T.pegCautionBps / 100}% gap to the real stock`,
      `Fails at ${T.pegProblemBps / 100}%`,
      "Softened while the stock market is closed",
    ],
  },
  liquidity: {
    name: "Liquidity agent",
    short: "Liquidity",
    mascot: "liquidity",
    tint: "bg-[#fdf0e3]",
    role: "Can you actually trade it?",
    reads: "Pool reserves and 24-hour volume from CoinGecko's on-chain data",
    checks: "Whether there's enough in the pools to trade without the price moving a lot.",
    rules: [
      `Care under $${T.reserveCautionUsd / 1000}k in pools, fails under $${T.reserveProblemUsd / 1000}k`,
      `Care under $${T.volumeCautionUsd / 1000}k traded in 24h, fails under $${T.volumeProblemUsd / 1000}k`,
    ],
  },
  market: {
    name: "Market agent",
    short: "Market",
    mascot: "market",
    tint: "bg-[#fcebea]",
    role: "Is the real market open?",
    reads: "nortAI's session clocks, trading halts and corporate actions",
    checks: "Whether the stock market is open, halted, or mid split or dividend.",
    rules: ["Reads three separate market clocks", "Flags halts", "Flags splits and dividends in progress"],
  },
  super: {
    name: "nortAI, the super agent",
    short: "nortAI",
    mascot: "nortai",
    tint: "bg-emerald-soft",
    role: "What's the verdict?",
    reads: "Every finding from the four agents",
    checks: "Writes one plain verdict per token, and an optional AI summary that is hashed into the record.",
    rules: ["Worst finding sets the tone", "One sentence per token", "AI summary is labelled and hashed"],
  },
};

const AGENT_ORDER: AgentKey[] = ["price", "peg", "liquidity", "market", "super"];
const SPEAKERS: AgentName[] = ["price", "peg", "liquidity", "market"];

/** Lines the stage plays before the first run comes back, so it never sits empty. */
const PLACEHOLDER_LINES: Record<AgentName, string> = {
  price: "reading the last trade…",
  peg: "comparing with one real share…",
  liquidity: "measuring the pools…",
  market: "checking the market clocks…",
};

function venueOf(f: AgentFinding): string {
  return f.venue === "both" ? "Across chains" : VENUE_LABEL[f.venue];
}

function timeAgo(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.round(m / 60)} h ago`;
}

function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function TonePill({ tone, className }: { tone: Tone; className?: string }) {
  const t = TONE_STYLE[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] font-semibold", t.pill, className)}>
      <t.Icon className="size-3.5" aria-hidden="true" />
      {t.label}
    </span>
  );
}

function ToneDot({ tone, className }: { tone: Tone; className?: string }) {
  return <span className={cn("inline-block size-2 rounded-full", TONE_STYLE[tone].bar, className)} aria-hidden="true" />;
}

/* ==========================================================================
   1 · HERO STAGE — the council "in session"
   Each agent takes a turn: it hops, says its finding in a bubble, and nortAI
   types the verdict once all four have spoken. Then the next token.
   ========================================================================== */

function CouncilStage({ run }: { run: CouncilRun | null }) {
  const reduced = usePrefersReducedMotion();
  const [stageRef, visible] = useInView<HTMLDivElement>("0px");
  const [symIndex, setSymIndex] = useState(0);
  const [turn, setTurn] = useState(0); // 0..3 agents speak, 4 = nortAI verdict
  const [paused, setPaused] = useState(false);

  const decisions = run?.decisions ?? [];
  const decision = decisions.length ? decisions[symIndex % decisions.length] : null;
  const symbol = decision?.symbol ?? DEFAULT_SYMBOLS[symIndex % DEFAULT_SYMBOLS.length];

  const findingFor = (agent: AgentName) =>
    run?.findings.find((f) => f.symbol === symbol && f.agent === agent && (f.venue === "solana" || f.venue === "both"));

  useEffect(() => {
    if (!visible || paused || reduced) return;
    const dwell = turn === 4 ? 5200 : 1700;
    const id = window.setTimeout(() => {
      if (turn === 4) {
        setTurn(0);
        setSymIndex((i) => i + 1);
      } else setTurn((t) => t + 1);
    }, dwell);
    return () => window.clearTimeout(id);
  }, [turn, visible, paused, reduced]);

  // With reduced motion, show the whole round at once.
  const shownTurn = reduced ? 4 : turn;

  const seat: Record<AgentName, string> = {
    price: "left-[4%] top-[8%]",
    peg: "right-[4%] top-[8%]",
    liquidity: "left-[4%] bottom-[30%]",
    market: "right-[4%] bottom-[30%]",
  };

  return (
    <figure
      ref={stageRef}
      className="relative overflow-hidden rounded-[22px] border border-border bg-card"
      aria-label="The council checking one token at a time"
    >
      {/* Stage header: which token is on the table */}
      <div className="relative z-10 flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap font-mono text-[11.5px] tracking-[0.1em] text-muted-foreground">
          <span className="live-dot size-1.5 rounded-full bg-emerald-accent" aria-hidden="true" />
          <span className="hidden sm:inline">IN SESSION</span>
        </div>
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Token on the table">
          {(decisions.length ? decisions.map((d) => d.symbol) : [...DEFAULT_SYMBOLS]).map((s, i, all) => {
            const on = s === symbol;
            return (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  setSymIndex(i % all.length);
                  setTurn(0);
                }}
                className={cn(
                  "rounded-md px-2 py-0.5 font-mono text-[11.5px] font-medium transition-colors cursor-pointer",
                  on ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="ml-1 shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            aria-label={paused ? "Play the council" : "Pause the council"}
          >
            {paused ? <Play className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div className="paper-dots relative h-[420px] sm:h-[460px]">
        {/* The four specialists, each in a seat around nortAI */}
        {SPEAKERS.map((a, i) => {
          const info = AGENT_INFO[a];
          const f = findingFor(a);
          const speaking = shownTurn === i;
          const spoken = shownTurn > i;
          const tone: Tone = f?.tone ?? "no_data";
          const right = a === "peg" || a === "market";
          return (
            <div key={a} className={cn("absolute flex w-[46%] flex-col", right ? "items-end" : "items-start", seat[a])}>
              <div
                key={`${symbol}-${a}-${speaking}`}
                className={cn(speaking ? "anim-hop" : "anim-bob")}
                style={speaking ? undefined : { animationDelay: `${i * 0.45}s` }}
              >
                <Mascot name={info.mascot} size={88} className="h-auto w-[64px] sm:w-[84px]" />
              </div>
              <div
                className={cn(
                  "relative z-10 mt-1.5 max-w-[min(100%,180px)] rounded-xl border bg-card px-2.5 py-1.5 text-[12px] leading-snug shadow-[0_8px_20px_-16px_rgb(12_16_15/0.4)] transition-opacity duration-300",
                  speaking || spoken ? "opacity-100" : "opacity-0",
                  speaking ? cn("anim-pop", TONE_STYLE[tone].ring) : "border-border",
                  right ? "rounded-tr-sm text-right" : "rounded-tl-sm",
                )}
                aria-hidden={!(speaking || spoken)}
              >
                <div className={cn("flex items-center gap-1.5 font-semibold text-foreground", right && "justify-end")}>
                  <ToneDot tone={tone} className="size-1.5" />
                  {info.short}
                </div>
                <div className="text-muted-foreground">{f?.headline ?? PLACEHOLDER_LINES[a]}</div>
              </div>
            </div>
          );
        })}

        {/* nortAI in the middle, and the verdict it writes */}
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center px-4 pb-4 sm:px-6 sm:pb-6">
          <div className={cn(shownTurn === 4 ? "anim-hop" : "anim-bob")} key={`nortai-${symbol}-${shownTurn === 4}`}>
            <Mascot name="nortai" size={150} className="h-auto w-[104px] sm:w-[128px]" />
          </div>
          <div
            className={cn(
              "mt-2 w-full max-w-[460px] rounded-2xl border bg-card p-3.5 transition-all duration-500 sm:p-4",
              decision ? TONE_STYLE[decision.tone].ring : "border-border",
              shownTurn === 4 ? "translate-y-0 opacity-100" : "translate-y-2 opacity-60",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[15px] font-semibold tracking-tight text-foreground">{symbol}</span>
              {decision && shownTurn === 4 ? (
                <TonePill tone={decision.tone} className="anim-pop" />
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground">
                  <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                  {run ? "listening…" : "gathering data…"}
                </span>
              )}
            </div>
            <p className="mt-1.5 min-h-[2.6em] text-[13.5px] leading-snug text-foreground">
              {decision && shownTurn === 4 ? (
                <Typewriter text={decision.line} />
              ) : (
                <span className="text-muted-foreground">nortAI waits for all four agents before it writes a verdict.</span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Turn progress: five pips, one per speaker */}
      <div className="flex items-center gap-1.5 border-t border-border px-4 py-2.5 sm:px-5">
        {[...SPEAKERS, "super" as const].map((a, i) => (
          <span
            key={a}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors duration-500",
              shownTurn > i ? "bg-foreground" : shownTurn === i ? "bg-emerald-accent" : "bg-border",
            )}
            aria-hidden="true"
          />
        ))}
        <span className="ml-2 font-mono text-[11px] text-muted-foreground">
          {shownTurn < 4 ? AGENT_INFO[SPEAKERS[shownTurn] ?? "super"].short : "Verdict"}
        </span>
      </div>
    </figure>
  );
}

/* ==========================================================================
   2 · TICKER — every verdict on one endless strip
   ========================================================================== */

type TickItem = { key: string; tone: Tone | "up" | "down"; symbol: string; text: string };

function VerdictTicker({ run, radar }: { run: CouncilRun | null; radar: MarketRadar | null }) {
  const items: TickItem[] = [];
  const movers = [...(radar?.gainers.slice(0, 5) ?? []), ...(radar?.losers.slice(0, 5) ?? []), ...(radar?.memes.slice(0, 6) ?? [])];
  const verdicts = run?.decisions ?? [];
  // Interleave stock token verdicts with market moves so both stay on screen.
  for (let i = 0; i < Math.max(movers.length, verdicts.length); i++) {
    const m = movers[i];
    if (m) {
      const up = (m.change_24h_pct ?? 0) >= 0;
      items.push({ key: `m-${m.id}`, tone: up ? "up" : "down", symbol: m.symbol, text: `${fmtPrice(m.price_usd)}  ${fmtPct(m.change_24h_pct)}` });
    }
    const d = verdicts[i];
    if (d) items.push({ key: `v-${d.symbol}`, tone: d.tone, symbol: d.symbol, text: d.line });
  }
  if (!items.length) return null;
  const row = (dup: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={dup || undefined}>
      {items.map((it) => (
        <li key={`${dup}-${it.key}`} className="flex items-center gap-2.5 whitespace-nowrap px-5 text-[13px]">
          {it.tone === "up" || it.tone === "down" ? (
            it.tone === "up" ? (
              <TrendingUp className="size-3.5 text-emerald-accent" aria-hidden="true" />
            ) : (
              <TrendingDown className="size-3.5 text-crimson-accent" aria-hidden="true" />
            )
          ) : (
            <ToneDot tone={it.tone} />
          )}
          <span className="font-mono font-semibold text-foreground">{it.symbol}</span>
          <span
            className={cn(
              it.tone === "up" ? "font-mono text-emerald-accent" : it.tone === "down" ? "font-mono text-crimson-accent" : "text-muted-foreground",
            )}
          >
            {it.text}
          </span>
          <span className="pl-5 text-border-strong" aria-hidden="true">
            /
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="marquee relative overflow-hidden border-y border-border bg-card py-3" aria-label="Latest moves and verdicts">
      <div className="marquee-track flex w-max">
        {row(false)}
        {row(true)}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-card to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-card to-transparent" />
    </div>
  );
}

/* ==========================================================================
   3 · HOW A RUN WORKS — an auto-playing four-slide stepper
   ========================================================================== */

const STEPS = [
  { key: "Gather", Icon: Database, text: "CoinGecko markets and on-chain pools, plus nortAI's signed real-stock price." },
  { key: "Check", Icon: Gauge, text: "The price, peg, liquidity and market agents each write down their reasoning." },
  { key: "Decide", Icon: Sparkles, text: "nortAI writes one plain line per token, with an optional AI summary." },
  { key: "Seal", Icon: Hash, text: "Every input and finding is hashed, chained and signed with EIP-712." },
] as const;

const STEP_MS = 4800;

function StepVisual({ step, run }: { step: number; run: CouncilRun | null }) {
  const d = run?.decisions[0];
  if (step === 0) {
    const sources = [
      ["CoinGecko · on-chain token price", "solana"],
      ["CoinGecko · pools and 24h volume", "solana"],
      ["CoinGecko · xStocks category", "markets"],
      ["nortAI · signed stock price", "EIP-712"],
    ];
    return (
      <ul className="space-y-2">
        {sources.map(([name, tag], i) => (
          <li
            key={name}
            className="anim-rise flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5"
            style={{ animationDelay: `${i * 140}ms` }}
          >
            <span className="flex items-center gap-2 text-[13px] text-foreground">
              <Database className="size-3.5 text-muted-foreground" aria-hidden="true" />
              {name}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">{tag}</span>
          </li>
        ))}
      </ul>
    );
  }
  if (step === 1) {
    return (
      <div className="grid grid-cols-2 gap-2">
        {SPEAKERS.map((a, i) => {
          const f = run?.findings.find((x) => x.agent === a && x.symbol === d?.symbol);
          return (
            <div
              key={a}
              className="anim-rise flex items-center gap-2.5 rounded-lg border border-border bg-card p-2.5"
              style={{ animationDelay: `${i * 160}ms` }}
            >
              <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", AGENT_INFO[a].tint)}>
                <Mascot name={AGENT_INFO[a].mascot} size={34} decorative />
              </span>
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-foreground">{AGENT_INFO[a].short}</div>
                <div className="truncate text-[11.5px] text-muted-foreground">{f?.headline ?? PLACEHOLDER_LINES[a]}</div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  if (step === 2) {
    return (
      <div className="anim-rise flex gap-3 rounded-xl border border-emerald-border bg-card p-4">
        <Mascot name="nortai" size={56} decorative />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[14px] font-semibold">{d?.symbol ?? "NVDA"}</span>
            {d && <TonePill tone={d.tone} />}
          </div>
          <p className="mt-1.5 text-[13.5px] leading-snug text-foreground">
            <Typewriter key={d?.line} text={d?.line ?? "Solana checks out: price fresh, within 0.3% of one share, deep pools."} />
          </p>
        </div>
      </div>
    );
  }
  const blocks = (run?.entries ?? []).slice(0, 5);
  const fake = ["run_header", "agent_inputs", "agent_finding", "super_decision", "ai_summary"];
  return (
    <div className="flex items-center gap-0 overflow-hidden">
      {(blocks.length ? blocks : fake.map((k, i) => ({ seq: i, kind: k, entry_hash: "0x" + "a3f9c1e07b".slice(i) + "…" }))).map(
        (e, i) => (
          <React.Fragment key={i}>
            {i > 0 && (
              <span
                className="h-0.5 w-4 shrink-0 bg-border-strong sm:w-6"
                style={{ animation: `link-on 300ms ${i * 260}ms both` }}
                aria-hidden="true"
              />
            )}
            <div
              className="anim-rise min-w-0 shrink-0 rounded-lg border border-border bg-card px-2.5 py-2"
              style={{ animationDelay: `${i * 260}ms` }}
            >
              <div className="font-mono text-[10.5px] text-muted-foreground">#{(e as { seq: number }).seq}</div>
              <div className="font-mono text-[11px] font-semibold text-foreground">
                {String((e as { kind: string }).kind).replace("_", " ")}
              </div>
              <div className="font-mono text-[10.5px] text-emerald-accent">
                {shortHash((e as { entry_hash: string }).entry_hash, 6, 0)}
              </div>
            </div>
          </React.Fragment>
        ),
      )}
    </div>
  );
}

function RunStepper({ run }: { run: CouncilRun | null }) {
  const [step, setStep] = useState(0);
  const [hold, setHold] = useState(false);
  const [ref, visible] = useInView<HTMLDivElement>();
  const reduced = usePrefersReducedMotion();
  const playing = visible && !hold && !reduced;

  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => setStep((s) => (s + 1) % STEPS.length), STEP_MS);
    return () => window.clearTimeout(id);
  }, [step, playing]);

  return (
    <div
      ref={ref}
      className="grid overflow-hidden rounded-[22px] border border-border bg-card lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
    >
      <div className="p-5 sm:p-8">
        <div className="type-eyebrow">How a run works</div>
        <h2 className="type-title mt-2 text-foreground">Four steps, every time.</h2>
        <ol className="mt-6 space-y-1" role="tablist" aria-label="Steps of a council run">
          {STEPS.map((s, i) => {
            const on = i === step;
            return (
              <li key={s.key}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setStep(i)}
                  className={cn(
                    "relative w-full overflow-hidden rounded-xl px-4 py-3 text-left transition-colors cursor-pointer",
                    on ? "bg-muted" : "hover:bg-muted/60",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-md font-mono text-[11.5px] font-semibold transition-colors",
                        on ? "bg-foreground text-background" : "border border-border text-muted-foreground",
                      )}
                    >
                      0{i + 1}
                    </span>
                    <span className={cn("text-[15px] font-semibold", on ? "text-foreground" : "text-muted-foreground")}>
                      {s.key}
                    </span>
                  </div>
                  <div className="grow-rows" data-open={on}>
                    <div>
                      <p className="pl-10 pt-1.5 text-[13.5px] leading-snug text-muted-foreground">{s.text}</p>
                    </div>
                  </div>
                  {on && (
                    <span
                      key={`${step}-${playing}`}
                      className={cn("absolute inset-x-0 bottom-0 h-0.5 bg-emerald-accent", playing ? "anim-fill" : "opacity-0")}
                      style={{ animationDuration: `${STEP_MS}ms` }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="paper-dots flex min-h-[300px] items-center border-t border-border p-5 sm:p-8 lg:border-l lg:border-t-0">
        <div key={step} className="w-full" role="tabpanel" aria-label={STEPS[step]?.key}>
          <StepVisual step={step} run={run} />
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   4 · VERDICT CARDS — press a card and the council answers inside it
   ========================================================================== */

function ToneTally({ run }: { run: CouncilRun }) {
  const counts = { clear: 0, caution: 0, problem: 0, unavailable: 0 };
  run.decisions.forEach((d) => (counts[d.tone] += 1));
  const total = run.decisions.length || 1;
  const parts: { tone: Tone; n: number }[] = [
    { tone: "clear", n: counts.clear },
    { tone: "caution", n: counts.caution },
    { tone: "problem", n: counts.problem },
    { tone: "unavailable", n: counts.unavailable },
  ];
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="flex h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
        {parts.map((p) =>
          p.n ? (
            <span key={p.tone} className={cn("h-full transition-[width] duration-700", TONE_STYLE[p.tone].bar)} style={{ width: `${(p.n / total) * 100}%` }} />
          ) : null,
        )}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {parts.map((p) => (
          <div key={p.tone}>
            <dt className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <ToneDot tone={p.tone} />
              {TONE_STYLE[p.tone].label}
            </dt>
            <dd className="mt-0.5 text-[22px] font-semibold tracking-tight text-foreground">
              <CountUp value={p.n} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* ==========================================================================
   4 · VERDICT SLIDESHOW — one stock token at a time, with what each agent found
   ========================================================================== */

/** How long each token stays on screen before the next slides in. */
const SLIDE_MS = 8000;

/** A slideshow that moves on its own while on screen, pauses on hover or focus, and takes arrows, tabs, keys and swipes. */
function Slideshow<T>({
  items,
  resetKey,
  label,
  tabsLabel,
  itemNoun,
  slideKey,
  slideLabel,
  liveText,
  renderTab,
  renderSlide,
}: {
  items: T[];
  resetKey: string;
  label: string;
  tabsLabel: string;
  itemNoun: string;
  slideKey: (item: T) => string;
  slideLabel: (item: T) => string;
  liveText: (item: T) => string;
  renderTab: (item: T, active: boolean) => { label: string; content: React.ReactNode };
  renderSlide: (item: T, i: number, active: boolean) => React.ReactNode;
}) {
  const n = items.length;
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [visible, setVisible] = useState(false);
  const reduced = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const swipeX = useRef<number | null>(null);

  // New content starts from its first slide.
  useEffect(() => setIndex(0), [resetKey]);

  // Only move while the slideshow is on screen.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(Boolean(e?.isIntersecting)), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const playing = !reduced && !stopped && !hovered && visible && n > 1;
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % n), SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [playing, index, n]);

  const go = (i: number) => setIndex(((i % n) + n) % n);
  const shown = items[Math.min(index, n - 1)];

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") (e.preventDefault(), go(index + 1));
        if (e.key === "ArrowLeft") (e.preventDefault(), go(index - 1));
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setHovered(false)}
      className="rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {/* Tabs: the active one fills up until the next slide. */}
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label={tabsLabel}>
          {items.map((item, i) => {
            const active = i === index;
            const tab = renderTab(item, active);
            return (
              <button
                key={slideKey(item)}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={tab.label}
                onClick={() => go(i)}
                className={cn(
                  "relative inline-flex shrink-0 items-center gap-1.5 overflow-hidden rounded-lg border px-2.5 py-1.5 font-mono text-[12.5px] font-medium transition-colors cursor-pointer",
                  active ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.content}
                {active && playing && (
                  <span
                    key={`${resetKey}-${index}`}
                    className="anim-fill absolute inset-x-0 bottom-0 h-0.5 bg-emerald-accent"
                    style={{ animationDuration: `${SLIDE_MS}ms` }}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setStopped((v) => !v)}
            aria-label={stopped ? "Play the slideshow" : "Pause the slideshow"}
            className="flex size-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {stopped ? <Play className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label={`Previous ${itemNoun}`}
            className="flex size-8 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted cursor-pointer"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label={`Next ${itemNoun}`}
            className="flex size-8 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted cursor-pointer"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* The track: every slide side by side, moved one width at a time. Swipe on touch screens. */}
      <div
        className="mt-3 overflow-hidden rounded-2xl"
        style={{ touchAction: "pan-y" }}
        onPointerDown={(e) => (swipeX.current = e.clientX)}
        onPointerUp={(e) => {
          if (swipeX.current === null) return;
          const dx = e.clientX - swipeX.current;
          swipeX.current = null;
          if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
        }}
        onPointerCancel={() => (swipeX.current = null)}
      >
        <div
          className="flex"
          style={{
            transform: `translateX(-${index * 100}%)`,
            transition: reduced ? "none" : "transform 700ms var(--ease-out)",
          }}
        >
          {items.map((item, i) => (
            <div
              key={`${resetKey}-${slideKey(item)}`}
              className="w-full shrink-0"
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${n}: ${slideLabel(item)}`}
              aria-hidden={i !== index}
              inert={i !== index}
            >
              {renderSlide(item, i, i === index)}
            </div>
          ))}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {shown ? liveText(shown) : ""}
      </p>
    </div>
  );
}

function VerdictSlides({
  runId,
  decisions,
  findingsBySymbol,
}: {
  runId: string;
  decisions: SuperDecision[];
  findingsBySymbol: Map<string, AgentFinding[]>;
}) {
  return (
    <Slideshow
      items={decisions}
      resetKey={runId}
      label="Stock token verdicts"
      tabsLabel="Choose a token"
      itemNoun="token"
      slideKey={(d) => d.symbol}
      slideLabel={(d) => d.symbol}
      liveText={(d) => `${d.symbol}: ${d.line}`}
      renderTab={(d) => {
        return {
          label: `${d.symbol}: ${TONE_STYLE[d.tone].label}`,
          content: (
            <>
              <span className={cn("size-1.5 rounded-full", TONE_STYLE[d.tone].bar)} aria-hidden="true" />
              {d.symbol}
            </>
          ),
        };
      }}
      renderSlide={(d, _i, active) => (
        <VerdictSlide decision={d} findings={findingsBySymbol.get(d.symbol) ?? []} active={active} />
      )}
    />
  );
}

function VerdictSlide({ decision, findings, active }: { decision: SuperDecision; findings: AgentFinding[]; active: boolean }) {
  const t = TONE_STYLE[decision.tone];
  return (
    <article className={cn("relative h-full overflow-hidden rounded-2xl border bg-card", t.ring)}>
      <span className={cn("absolute inset-x-0 top-0 h-1", t.bar)} aria-hidden="true" />
      <div className="flex flex-col gap-3 p-5 pt-6 sm:flex-row sm:items-start sm:justify-between sm:p-6 sm:pt-7">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[26px] font-semibold tracking-tight text-foreground">{decision.symbol}</span>
            <TonePill tone={decision.tone} />
          </div>
          <p className="mt-2 max-w-[640px] text-[15.5px] leading-snug text-foreground">{decision.line}</p>
        </div>
        <div className="flex flex-wrap gap-1.5 sm:justify-end">
          {decision.venues.map((v) => {
            const vt = TONE_STYLE[STATUS_TONE[v.status]];
            return (
              <span
                key={v.venue}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-0.5 text-[12px] font-medium text-foreground"
              >
                <span className={cn("size-1.5 rounded-full", vt.bar)} aria-hidden="true" />
                {VENUE_LABEL[v.venue]} · {v.status}
              </span>
            );
          })}
        </div>
      </div>

      {/* What each agent found; replays each time the slide comes in. */}
      <ol key={active ? "on" : "off"} className="grid gap-3 border-t border-border bg-surface p-4 sm:grid-cols-2 sm:p-5" aria-label={`What each agent found for ${decision.symbol}`}>
        {findings.map((f, i) => {
          const info = AGENT_INFO[f.agent];
          const ft = TONE_STYLE[f.tone];
          return (
            <li key={`${f.agent}-${f.venue}-${i}`} className={cn("flex gap-3", active && "anim-rise")} style={{ animationDelay: `${150 + i * 140}ms` }}>
              <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", info.tint)}>
                <Mascot name={info.mascot} size={34} decorative />
              </span>
              <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-border bg-card p-3.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[13px] font-semibold text-foreground">{info.name}</span>
                  <span className="text-[11.5px] text-muted-foreground">{venueOf(f)}</span>
                  <span className={cn("ml-auto text-[11.5px] font-semibold", ft.text)}>{ft.label}</span>
                </div>
                <p className="mt-1 text-[13.5px] font-medium text-foreground">{f.headline}</p>
                {f.reasoning[0] && <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">{f.reasoning[0]}</p>}
              </div>
            </li>
          );
        })}
        <li className={cn("flex gap-3 sm:col-span-2", active && "anim-rise")} style={{ animationDelay: `${150 + findings.length * 140}ms` }}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-soft">
            <Mascot name="nortai" size={34} decorative />
          </span>
          <div className={cn("min-w-0 flex-1 rounded-2xl rounded-tl-sm border bg-card p-3.5", t.ring)}>
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-semibold text-foreground">nortAI · verdict</span>
              <TonePill tone={decision.tone} className="ml-auto" />
            </div>
            <p className="mt-1 text-[14px] text-foreground">{decision.line}</p>
          </div>
        </li>
      </ol>
    </article>
  );
}

function SkeletonCards() {
  return (
    <div>
      <div className="flex gap-1.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-8 w-16 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
      <div className="mt-3 rounded-2xl border border-border bg-card p-5">
        <div className="h-6 w-28 animate-pulse rounded bg-muted" />
        <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-muted" />
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {SPEAKERS.map((a) => (
            <div key={a} className="h-20 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   5 · AGENT SLIDES — one agent at a time: who it is, what it reads, its rules
   ========================================================================== */

function AgentSlides() {
  return (
    <Slideshow
      items={AGENT_ORDER}
      resetKey="agents"
      label="The council's agents"
      tabsLabel="Choose an agent"
      itemNoun="agent"
      slideKey={(a) => a}
      slideLabel={(a) => AGENT_INFO[a].name}
      liveText={(a) => `${AGENT_INFO[a].name}: ${AGENT_INFO[a].role}`}
      renderTab={(a, active) => {
        const info = AGENT_INFO[a];
        return {
          label: info.name,
          content: (
            <>
              <span className={cn("flex size-5 items-center justify-center rounded-full", info.tint, active && "ring-1 ring-background/40")}>
                <Mascot name={info.mascot} size={18} decorative />
              </span>
              <span className="font-sans">{info.short}</span>
            </>
          ),
        };
      }}
      renderSlide={(a, i, active) => <AgentSlide agent={a} index={i} active={active} />}
    />
  );
}

function AgentSlide({ agent, index, active }: { agent: AgentKey; index: number; active: boolean }) {
  const info = AGENT_INFO[agent];
  const isSuper = agent === "super";
  return (
    <article
      className={cn(
        "grid h-full overflow-hidden rounded-2xl border bg-card sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]",
        isSuper ? "border-emerald-border" : "border-border",
      )}
    >
      {/* The character */}
      <div className={cn("relative flex h-[170px] items-end justify-center overflow-hidden sm:h-auto sm:min-h-[300px]", info.tint)}>
        <span className="absolute left-4 top-3.5 font-mono text-[11px] text-foreground/50">
          0{index + 1} / 0{AGENT_ORDER.length}
        </span>
        <div
          key={active ? "on" : "off"}
          className={cn(active && "anim-rise")}
          style={{ animationDelay: "120ms" }}
        >
          <Mascot name={info.mascot} size={220} className="h-auto w-[140px] translate-y-3 sm:w-[210px] sm:translate-y-4" />
        </div>
      </div>

      {/* What it does and the rules it follows */}
      <div key={active ? "on" : "off"} className="flex flex-col p-5 sm:p-7">
        <div className={cn("text-[20px] font-semibold tracking-tight sm:text-[22px]", isSuper ? "text-emerald-accent" : "text-foreground")}>
          {info.name}
        </div>
        <p className="mt-1 text-[15px] text-foreground">“{info.role}”</p>
        <p className="mt-2 text-[13.5px] leading-snug text-muted-foreground">{info.checks}</p>

        <div className="mt-4 type-eyebrow !text-[10.5px]">Reads</div>
        <p className="mt-0.5 text-[13.5px] leading-snug text-foreground">{info.reads}.</p>

        <div className="mt-4 type-eyebrow !text-[10.5px]">Rules</div>
        <ul className="mt-1.5 space-y-1.5">
          {info.rules.map((r, ri) => (
            <li
              key={r}
              className={cn("flex gap-2 text-[13.5px] leading-snug text-foreground", active && "anim-rise")}
              style={{ animationDelay: `${200 + ri * 120}ms` }}
            >
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-accent" aria-hidden="true" />
              {r}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

/* ==========================================================================
   6 · RECORD — the hash chain, and a verify that ticks through every check
   ========================================================================== */

const KIND_LABEL: Record<CouncilEntry["kind"], string> = {
  run_header: "Run header",
  agent_inputs: "Inputs",
  agent_finding: "Finding",
  super_decision: "Verdict",
  trade_check: "Trade check",
  ai_summary: "AI summary",
};

function HashChain({ run, lit }: { run: CouncilRun; lit: number }) {
  const scroller = useRef<HTMLDivElement | null>(null);
  return (
    <div className="relative">
      <div ref={scroller} className="flex snap-x gap-0 overflow-x-auto pb-3 [scrollbar-width:thin]" tabIndex={0} aria-label="Entries in this run's record">
        {run.entries.map((e, i) => {
          const on = i < lit;
          return (
            <React.Fragment key={e.seq}>
              {i > 0 && (
                <span
                  className={cn("mt-[34px] h-0.5 w-5 shrink-0 transition-colors duration-300", on ? "bg-emerald-accent" : "bg-white/15")}
                  aria-hidden="true"
                />
              )}
              <div
                className={cn(
                  "w-[148px] shrink-0 snap-start rounded-xl border p-3 transition-colors duration-300",
                  on ? "border-emerald-accent/70 bg-white/[0.06]" : "border-white/15 bg-white/[0.03]",
                )}
              >
                <div className="flex items-center justify-between font-mono text-[10.5px] text-white/50">
                  <span>#{e.seq}</span>
                  {e.agent && <span>{e.agent}</span>}
                </div>
                <div className="mt-1 text-[12.5px] font-semibold text-white">
                  {KIND_LABEL[e.kind]}
                  {e.symbol ? <span className="font-mono font-normal text-white/60"> · {e.symbol}</span> : null}
                </div>
                <div className={cn("mt-1 font-mono text-[11px]", on ? "text-[#6ee7b7]" : "text-white/55")}>{shortHash(e.entry_hash, 8, 4)}</div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

/** nortAI's own short take on a run, from the verdicts alone, for when no AI model is set up. */
function ruleSummary(run: CouncilRun): string {
  const by = (t: SuperDecision["tone"]) => run.decisions.filter((d) => d.tone === t).map((d) => d.symbol);
  const fail = by("problem");
  const care = by("caution");
  const ok = by("clear");
  const none = by("unavailable");
  const reasons = new Map<string, number>();
  run.decisions.forEach((d) => d.venues.forEach((v) => v.reasons.forEach((r) => reasons.set(r, (reasons.get(r) ?? 0) + 1))));
  const top = [...reasons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([r]) => r);
  const parts: string[] = [];
  if (fail.length) parts.push(`${fail.join(", ")} ${fail.length > 1 ? "fail" : "fails"} the checks.`);
  if (care.length) parts.push(`${care.length === run.decisions.length ? "Every token" : care.join(", ")} ${care.length > 1 ? "need" : "needs"} care${top.length ? `, mostly for ${top.join(" and ")}` : ""}.`);
  if (ok.length) parts.push(`${ok.join(", ")} ${ok.length > 1 ? "check" : "checks"} out.`);
  if (none.length) parts.push(`${none.join(", ")} ${none.length > 1 ? "aren't" : "isn't"} listed on Solana.`);
  return parts.join(" ") || "Nothing to report on this run.";
}

/* ==========================================================================
   PAGE
   ========================================================================== */

export function CouncilClient() {
  const [symbols, setSymbols] = useState<string[]>([...DEFAULT_SYMBOLS]);
  const [radar, setRadar] = useState<MarketRadar | null>(null);
  const [radarLoading, setRadarLoading] = useState(true);
  const [run, setRun] = useState<CouncilRun | null>(null);
  const [status, setStatus] = useState<CouncilStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<CouncilVerification | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [lit, setLit] = useState(0);
  const [shownChecks, setShownChecks] = useState(0);
  const now = useNow();
  const tokenList = useStockTokens();
  const [adding, setAdding] = useState(false);

  const load = useCallback(
    async (fresh: boolean) => {
      setLoading(true);
      setError(null);
      setVerification(null);
      setVerifyError(null);
      setLit(0);
      try {
        const venues: Venue[] = ["solana"];
        const next = await nortaiApi.getCouncil({ symbols, venues, fresh });
        setRun(next);
      } catch (err) {
        if (err instanceof NortaiApiError && err.code === "council_unavailable") {
          setError("The agent council isn't switched on for this server yet.");
        } else {
          setError(describeError(err));
        }
      } finally {
        setLoading(false);
      }
      nortaiApi.getCouncilStatus().then(setStatus, () => undefined);
    },
    [symbols],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  // The market radar: movers, meme coins, hot pools and nortAI's brief. Refreshes every two minutes.
  useEffect(() => {
    let stop = false;
    const pull = () =>
      nortaiApi
        .getMarkets()
        .then((r) => !stop && setRadar(r))
        .catch(() => undefined)
        .finally(() => !stop && setRadarLoading(false));
    void pull();
    const id = window.setInterval(() => document.visibilityState === "visible" && void pull(), 120_000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, []);

  const verify = async () => {
    if (!run) return;
    setVerifying(true);
    setVerifyError(null);
    setVerification(null);
    setLit(0);
    setShownChecks(0);
    try {
      setVerification(await nortaiApi.verifyCouncil(run));
    } catch (err) {
      setVerifyError(describeError(err));
    } finally {
      setVerifying(false);
    }
  };

  // After verifying, light the chain link by link, then tick the checks in one by one.
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    if (!verification || !run) return;
    const total = run.entries.length;
    if (reduced) {
      setLit(total);
      setShownChecks(verification.checks.length);
      return;
    }
    if (lit < total) {
      const id = window.setTimeout(() => setLit((n) => n + 1), Math.max(25, 900 / total));
      return () => window.clearTimeout(id);
    }
    if (shownChecks < verification.checks.length) {
      const id = window.setTimeout(() => setShownChecks((n) => n + 1), 140);
      return () => window.clearTimeout(id);
    }
  }, [verification, run, lit, shownChecks, reduced]);

  const removeSymbol = (s: string) => setSymbols((cur) => (cur.length > 1 ? cur.filter((x) => x !== s) : cur));
  const addSymbol = (s: string) => setSymbols((cur) => (cur.includes(s) || cur.length >= MAX_PICKED ? cur : [...cur, s]));

  const keyMissing = status !== null && !status.coingecko.key_set;
  const findingsBySymbol = useMemo(() => {
    const m = new Map<string, AgentFinding[]>();
    run?.findings.forEach((f) => m.set(f.symbol, [...(m.get(f.symbol) ?? []), f]));
    return m;
  }, [run]);

  const verifyDone = verification && lit >= (run?.entries.length ?? 0) && shownChecks >= verification.checks.length;

  return (
    <main className="w-full pb-16">
      {/* 1 · HERO */}
      <section aria-labelledby="hero-title" className="mx-auto w-full max-w-[1180px] px-4 pt-10 sm:px-6 sm:pt-16 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="min-w-0 space-y-6 lg:col-span-6">
            <Reveal>
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-3 text-[12.5px] text-muted-foreground">
                <span className="rounded-full bg-foreground px-2 py-0.5 font-mono text-[10.5px] font-semibold tracking-[0.08em] text-background">
                  LIVE
                </span>
                {run ? (
                  <span>
                    Last run {timeAgo(run.checked_at, now)} · {run.decisions.length} tokens · {run.entries.length} signed entries
                  </span>
                ) : (
                  <span>Agent council · stock tokens on Solana</span>
                )}
              </div>
            </Reveal>
            <Reveal delay={80}>
              <h1 id="hero-title" className="type-display text-foreground">
                Stock tokens,{" "}
                <span className="text-muted-foreground">checked against the real stock.</span>
              </h1>
            </Reveal>
            <Reveal delay={160}>
              <p className="type-lede max-w-[540px]">
                A tokenized stock should track the real share. Five rule-based agents check its price, its gap to one
                share, its liquidity and the market session it&apos;s in, then sign every answer into a record
                {status?.anchor?.enabled ? " anchored on Solana" : ""}. You, or your own trading agent, can re-check it
                before you trade.
              </p>
            </Reveal>
            <Reveal delay={240}>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#council"
                  className="group inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-5 text-[14.5px] font-medium text-primary-foreground transition-transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  See the verdicts
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </a>
                <a
                  href="#record"
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-border-strong bg-card px-5 text-[14.5px] font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Check the record
                </a>
              </div>
            </Reveal>
            <Reveal delay={320}>
              <dl className="grid max-w-[520px] grid-cols-3 divide-x divide-border border-t border-border pt-5">
                {[
                  ["Stock tokens", run?.decisions.length ?? 0],
                  ["Signed entries", run?.entries.length ?? 0],
                  ["Agents", 5],
                ].map(([k, v]) => (
                  <div key={k as string} className="px-4 first:pl-0">
                    <dd className="text-[28px] font-semibold tracking-tight text-foreground">
                      <CountUp value={v as number} />
                    </dd>
                    <dt className="text-[12.5px] text-muted-foreground">{k}</dt>
                  </div>
                ))}
              </dl>
            </Reveal>
          </div>

          <Reveal delay={150} className="min-w-0 lg:col-span-6">
            <CouncilStage run={run} />
          </Reveal>
        </div>
      </section>

      {/* 2 · TICKER */}
      <div className="mt-12 sm:mt-16">
        <VerdictTicker run={run} radar={radar} />
      </div>

      <div className="mx-auto w-full max-w-[1180px] space-y-6 px-4 pt-12 sm:space-y-8 sm:px-6 sm:pt-16 lg:px-8">
        {/* 3 · HOW A RUN WORKS */}
        <Reveal as="section">
          <RunStepper run={run} />
        </Reveal>

        {/* 4 · LIVE COUNCIL */}
        <section id="council" aria-labelledby="council-title" className="scroll-mt-24 rounded-[22px] border border-border bg-card p-5 sm:p-8 lg:p-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 max-w-[640px]">
              <div className="type-eyebrow">Stock tokens · live council</div>
              <h2 id="council-title" className="type-title mt-2 text-foreground">
                Stock token verdicts
              </h2>
              <p className="type-body mt-3">
                Tokenized stocks (xStocks) on Solana, checked against the real stock. One token at a time: what each agent found, then nortAI's verdict. Swipe or use the arrows to move through them.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={loading}
              className="group inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 text-[13.5px] font-medium text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4 transition-transform duration-500 group-hover:rotate-180" aria-hidden="true" />
              )}
              Run the council again
            </button>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-border bg-surface p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="type-eyebrow mr-1 !text-[11px]">Tokens</span>
              {symbols.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1 rounded-lg border border-foreground bg-foreground py-1 pl-2.5 pr-1 font-mono text-[12.5px] font-medium text-background"
                >
                  {s}
                  <button
                    type="button"
                    onClick={() => removeSymbol(s)}
                    disabled={symbols.length <= 1}
                    aria-label={`Remove ${s}`}
                    className="flex size-5 items-center justify-center rounded-md text-background/70 hover:bg-background/15 hover:text-background disabled:hidden cursor-pointer"
                  >
                    <XIcon className="size-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
              {symbols.length < MAX_PICKED &&
                (adding ? (
                  <TokenSearch
                    tokens={tokenList}
                    exclude={symbols}
                    autoFocus
                    onPick={addSymbol}
                    onClose={() => setAdding(false)}
                    className="w-[220px]"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setAdding(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border-strong bg-card px-2.5 py-1 text-[12.5px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    Add token{tokenList.length ? ` · ${tokenList.length} live` : ""}
                  </button>
                ))}
            </div>
            <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-soft px-2.5 py-1 text-[12.5px] font-semibold text-emerald-accent">
              <span className="size-1.5 rounded-full bg-emerald-accent" aria-hidden="true" /> xStocks on Solana
            </span>
          </div>

          {keyMissing && (
            <p className="mt-5 rounded-xl border border-amber-border bg-amber-soft px-4 py-3 text-[13.5px] text-foreground">
              CoinGecko data isn&apos;t connected on this server yet, so the agents have no prices to read. Set
              COINGECKO_API_KEY on the host to switch it on.
            </p>
          )}

          <div className="mt-5 space-y-4" aria-live="polite" aria-busy={loading}>
            {error && <p className="rounded-xl border border-crimson-border bg-crimson-soft px-4 py-3 text-[13.5px] text-foreground">{error}</p>}
            {run && <ToneTally run={run} />}
            {loading && !run ? (
              <SkeletonCards />
            ) : (
              run && (
                <div className={cn("transition-opacity", loading && "opacity-50")}>
                  <VerdictSlides runId={run.run_id} decisions={run.decisions} findingsBySymbol={findingsBySymbol} />
                </div>
              )
            )}
          </div>

          {run && (
            <div className="mt-5 flex gap-4 rounded-2xl border border-emerald-border bg-emerald-soft p-4 sm:p-5">
              <Mascot name="nortai" size={64} decorative className="hidden anim-bob sm:block" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[14px] font-semibold text-foreground">nortAI&apos;s summary</span>
                  {run.summary && (
                    <span className="rounded-md bg-card px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      AI · {run.summary.model}
                    </span>
                  )}
                </div>
                {run.summary ? (
                  <>
                    <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed text-foreground">
                      <Typewriter text={run.summary.text} speed={12} />
                    </p>
                    <p className="mt-2 font-mono text-[11.5px] text-muted-foreground">
                      text hash {shortHash(run.summary.text_hash)} · input hash {shortHash(run.summary.input_hash)}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-[14px] leading-relaxed text-foreground">
                    <Typewriter text={ruleSummary(run)} speed={12} />
                    <span className="mt-1 block text-[12px] text-muted-foreground">Written by nortAI&apos;s rules from the verdicts above.</span>
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        {/* 4b · PRE-TRADE GUARDRAIL: what other agents call */}
        <TradeGuardrail />

        {/* 5 · THE AGENTS */}
        <section id="agents" aria-labelledby="agents-title" className="scroll-mt-24 pt-4">
          <Reveal className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-[640px]">
              <div className="type-eyebrow">The council</div>
              <h2 id="agents-title" className="type-title mt-2 text-foreground">
                Four specialists and nortAI
              </h2>
              <p className="type-body mt-3">
                Each agent is a small, fixed set of rules, so the same inputs always give the same finding. Meet them one at
                a time: who they are, what they read and the rules they follow.
              </p>
            </div>
          </Reveal>
          <Reveal className="mt-6">
            <AgentSlides />
          </Reveal>
        </section>

        {/* 6 · RECORD + VERIFY */}
        <Reveal
          as="section"
          className="relative scroll-mt-24 overflow-hidden rounded-[22px] bg-primary p-5 text-primary-foreground sm:p-8 lg:p-10"
        >
          <div id="record" className="absolute -top-24" aria-hidden="true" />
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between" aria-labelledby="record-title">
            <div className="min-w-0 max-w-[680px]">
              <div className="font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-white/60">Tamper-proof record</div>
              <h2 id="record-title" className="type-title mt-2">
                Every step is hashed, chained and signed.
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-white/70">
                Each entry carries the hash of the one before it. Press verify and nortAI re-checks every hash and the
                signature, then re-runs all five agents from the logged inputs.
                {status?.anchor?.enabled &&
                  " Each run's head hash is also written to Solana, so the record can't be quietly rewritten later."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void verify()}
              disabled={!run || verifying}
              className="group inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-white px-5 text-[14px] font-medium text-foreground transition-transform hover:-translate-y-0.5 disabled:opacity-60 cursor-pointer"
            >
              {verifying ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="size-4" aria-hidden="true" />}
              {verification ? "Verify again" : "Verify this run"}
            </button>
          </div>

          {run ? (
            <>
              <dl className="mt-8 grid overflow-hidden rounded-xl border border-white/15 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { k: "Run", v: shortHash(run.run_id, 8, 4) },
                  { k: "Head hash", v: shortHash(run.head_hash) },
                  { k: "Entries", v: String(run.entries.length) },
                  { k: "Signed by", v: run.signature ? shortHash(run.signature.signer) : "Not signed" },
                ].map((item, i) => (
                  <div
                    key={item.k}
                    className={cn(
                      "p-4",
                      i > 0 && "border-t border-white/15 sm:border-t-0",
                      i % 2 === 1 && "sm:border-l sm:border-white/15",
                      i >= 2 && "sm:border-t lg:border-t-0",
                      i === 2 && "lg:border-l lg:border-white/15",
                    )}
                  >
                    <dt className="font-mono text-[11.5px] uppercase tracking-[0.12em] text-white/55">{item.k}</dt>
                    <dd className="mt-1 font-mono text-[15px] font-semibold tabular-nums">{item.v}</dd>
                  </div>
                ))}
              </dl>
              {run.anchor ? (
                <a
                  href={run.anchor.explorer_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-white/15 px-4 py-3 text-[13px] text-white/80 transition-colors hover:bg-white/5"
                >
                  <Anchor className="size-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span className="font-medium text-white">
                    Anchored on Solana{run.anchor.cluster === "devnet" ? " devnet" : ""}
                  </span>
                  <span className="font-mono text-white/70">tx {shortHash(run.anchor.tx_signature, 6, 6)}</span>
                  <span className="text-white/55">· its memo holds this run&apos;s head hash</span>
                  <ExternalLink className="ml-auto size-3.5 shrink-0 text-white/60" aria-hidden="true" />
                </a>
              ) : (
                status?.anchor?.enabled &&
                run.anchor_note && <p className="mt-3 text-[12.5px] text-white/60">{run.anchor_note}</p>
              )}
              {status && (status.signer_persistent === false || status.storage === "memory_only") && (
                <p className="mt-3 rounded-lg border border-amber-border/60 bg-amber-soft/20 px-3 py-2 text-[12.5px] text-white/80">
                  {status.signer_persistent === false && "This server signs with a temporary key, so its signer address changes when it restarts. "}
                  {status.storage === "memory_only" && "Runs are kept in memory only, so older runs can't be looked up after a restart."}
                </p>
              )}
              <div className="mt-6">
                <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.12em] text-white/50">
                  <span>The chain · scroll →</span>
                  {verification && (
                    <span className="tabular-nums">
                      {Math.min(lit, run.entries.length)}/{run.entries.length} linked
                    </span>
                  )}
                </div>
                <HashChain run={run} lit={lit} />
              </div>
            </>
          ) : (
            <p className="mt-6 text-[13.5px] text-white/65">Run the council to see its record.</p>
          )}

          {verifyError && <p className="mt-4 text-[13.5px] text-[#ff9b9b]">{verifyError}</p>}
          {verification && (
            <div className="mt-5 rounded-2xl bg-white p-4 text-foreground sm:p-5" aria-live="polite">
              <div className="flex items-center gap-2 text-[14.5px] font-semibold">
                {!verifyDone ? (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />
                ) : verification.valid ? (
                  <CheckCircle2 className="size-4 text-emerald-accent anim-pop" aria-hidden="true" />
                ) : (
                  <XCircle className="size-4 text-crimson-accent anim-pop" aria-hidden="true" />
                )}
                {!verifyDone
                  ? "Checking every link…"
                  : verification.valid
                    ? verification.anchor?.status === "confirmed"
                      ? "Record checks out: every hash, link and signature matches, the agents gave the same answers, and Solana holds the head hash."
                      : "Record checks out: every hash, link and signature matches, and the agents gave the same answers."
                    : "Record doesn't check out."}
              </div>
              {verifyDone && verification.anchor && verification.anchor.status !== "confirmed" && (
                <p className="mt-2 text-[12.5px] text-muted-foreground">
                  Solana anchor: {verification.anchor.detail}
                  {verification.anchor.status === "pending" && ". Verify again in a few seconds."}
                </p>
              )}
              <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {verification.checks.slice(0, shownChecks).map((c) => (
                  <li key={c.name} className="anim-rise flex items-start gap-1.5 text-[12.5px] text-muted-foreground">
                    {c.passed ? (
                      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-accent" aria-hidden="true" />
                    ) : (
                      <XCircle className="mt-0.5 size-3.5 shrink-0 text-crimson-accent" aria-hidden="true" />
                    )}
                    <span>
                      <span className="font-mono">{c.name}</span>
                      {c.detail ? ` · ${c.detail}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-6 text-[12.5px] text-white/60">
            Agents and tools can do the same through <span className="font-mono text-white">GET /v1/council</span>,{" "}
            <span className="font-mono text-white">POST /v1/council/verify</span> and the MCP tools{" "}
            <span className="font-mono text-white">run_stock_token_council</span> and{" "}
            <span className="font-mono text-white">verify_council_run</span>.
          </p>
        </Reveal>

        {/* 7 · MORE FROM THE AGENTS: tools on the same CoinGecko data */}
        <ToolsSection />

        {/* 8 · THE MARKET RADAR */}
        <BriefSection radar={radar} loading={radarLoading} />
        <MoversSection radar={radar} loading={radarLoading} />
        <PoolsSection radar={radar} loading={radarLoading} />

        {/* 9 · CLOSING CTA */}
        <Reveal as="section" className="relative overflow-hidden rounded-[22px] border border-border bg-card px-5 py-12 text-center sm:px-10 sm:py-16">
          <div className="flex items-end justify-center gap-1 sm:gap-3" aria-hidden="true">
            {(["price", "peg", "super", "liquidity", "market"] as AgentKey[]).map((a, i) => (
              <div key={a} className="anim-bob" style={{ animationDelay: `${i * 0.3}s` }}>
                <Mascot name={AGENT_INFO[a].mascot} size={a === "super" ? 120 : 80} decorative className={a === "super" ? "w-[84px] sm:w-[112px] h-auto" : "w-[52px] sm:w-[72px] h-auto"} />
              </div>
            ))}
          </div>
          <h2 className="type-title mx-auto mt-6 max-w-[620px] text-foreground">Don&apos;t trade blind. Ask the council.</h2>
          <p className="type-body mx-auto mt-3 max-w-[520px]">
            Run the council in your browser, or call it from your own agent over the API and MCP.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <a href="#council" className="group inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-5 text-[14px] font-medium text-primary-foreground transition-transform hover:-translate-y-0.5">
              Run the council
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </a>
            <a href="/openapi.json" target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center gap-2 rounded-xl border border-border-strong bg-card px-5 text-[14px] font-medium text-foreground hover:bg-muted">
              Read the API spec
            </a>
          </div>
        </Reveal>
      </div>
    </main>
  );
}
