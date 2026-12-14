"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Droplets,
  Gauge,
  Link2,
  Loader2,
  MinusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { CouncilVerification } from "@/council/record";
import type {
  AgentFinding,
  AgentName,
  CouncilRun,
  FindingTone,
  SuperDecision,
  Venue,
  VenueStatus,
} from "@/council/types";
import {
  describeError,
  NortaiApiError,
  nortaiApi,
  shortHash,
  type CouncilStatusResponse,
} from "@/lib/nortai-client";
import { cn } from "@/lib/utils";
import { AccentDot, GlassPanel, SectionHeader } from "./glass";

const DEFAULT_SYMBOLS = ["NVDA", "TSLA", "AAPL", "GOOGL", "AMZN"] as const;
const VENUE_LABEL: Record<Venue, string> = { solana: "Solana", robinhood_chain: "Robinhood Chain" };

type Tone = FindingTone | "unavailable";

const TONE_STYLE: Record<Tone, { box: string; text: string; Icon: typeof CheckCircle2; label: string }> = {
  clear: { box: "border-emerald-border bg-emerald-soft/60", text: "text-emerald-accent", Icon: CheckCircle2, label: "Checks out" },
  caution: { box: "border-amber-border bg-amber-soft/60", text: "text-amber-accent", Icon: AlertTriangle, label: "Needs care" },
  problem: { box: "border-crimson-border bg-crimson-soft/60", text: "text-crimson-accent", Icon: XCircle, label: "Fails checks" },
  no_data: { box: "border-border bg-card/70", text: "text-muted-foreground", Icon: MinusCircle, label: "No data" },
  unavailable: { box: "border-border bg-card/70", text: "text-muted-foreground", Icon: MinusCircle, label: "Not listed" },
};

const STATUS_TONE: Record<VenueStatus, Tone> = { pass: "clear", care: "caution", fail: "problem", unlisted: "no_data" };

const AGENT_INFO: Record<AgentName | "super", { name: string; Icon: typeof Clock; reads: string; checks: string }> = {
  price: {
    name: "Price agent",
    Icon: Clock,
    reads: "CoinGecko on-chain token prices and last trade time on Solana",
    checks: "How old the price is, and the gap between chains when you check both.",
  },
  peg: {
    name: "Peg agent",
    Icon: Link2,
    reads: "The token price next to nortAI's signed price for the real stock",
    checks: "How far the token sits above or below one share, allowing for closed markets.",
  },
  liquidity: {
    name: "Liquidity agent",
    Icon: Droplets,
    reads: "Pool reserves and 24-hour volume from CoinGecko's on-chain data",
    checks: "Whether there's enough in the pools to trade without the price moving a lot.",
  },
  market: {
    name: "Market agent",
    Icon: Activity,
    reads: "nortAI's session clocks, trading halts and corporate actions",
    checks: "Whether the stock market is open, halted, or mid split or dividend.",
  },
  super: {
    name: "Super agent",
    Icon: Sparkles,
    reads: "Every finding from the four agents",
    checks: "Writes one plain verdict per token, and an optional AI summary that is hashed into the record.",
  },
};

function ToneIcon({ tone, className }: { tone: Tone; className?: string }) {
  const t = TONE_STYLE[tone];
  return <t.Icon className={cn("size-4 shrink-0", t.text, className)} aria-hidden="true" />;
}

function venueOf(f: AgentFinding): string {
  return f.venue === "both" ? "Across chains" : VENUE_LABEL[f.venue];
}

function DecisionCard({ decision, findings }: { decision: SuperDecision; findings: AgentFinding[] }) {
  const [open, setOpen] = useState(false);
  const t = TONE_STYLE[decision.tone];
  return (
    <article className={cn("rounded-2xl border p-4 sm:p-5", t.box)} aria-label={`${decision.symbol} council verdict`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ToneIcon tone={decision.tone} />
            <span className="font-mono text-[15px] font-semibold text-foreground">{decision.symbol}</span>
            <span className={cn("text-[12px] font-medium", t.text)}>{t.label}</span>
          </div>
          <p className="mt-2 text-[14px] leading-snug text-foreground">{decision.line}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {decision.venues.map((v) => {
            const vt = TONE_STYLE[STATUS_TONE[v.status]];
            return (
              <span
                key={v.venue}
                className={cn("inline-flex items-center gap-1 rounded-full border bg-card/80 px-2.5 py-0.5 text-[11.5px] font-medium", vt.text)}
                title={v.reasons.join("; ") || undefined}
              >
                {VENUE_LABEL[v.venue]} · {v.status}
              </span>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
      >
        {open ? "Hide" : "Show"} what each agent found
        <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>

      {open && (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {findings.map((f, i) => (
            <li key={`${f.agent}-${f.venue}-${i}`} className="rounded-xl border border-border bg-card/85 p-3">
              <div className="flex items-center gap-2">
                <ToneIcon tone={f.tone} />
                <span className="text-[13px] font-semibold text-foreground">{AGENT_INFO[f.agent].name}</span>
                <span className="text-[11.5px] text-muted-foreground">{venueOf(f)}</span>
              </div>
              <p className="mt-1 text-[13px] font-medium text-foreground">{f.headline}</p>
              <ul className="mt-1.5 space-y-0.5">
                {f.reasoning.map((r, j) => (
                  <li key={j} className="text-[12.5px] leading-snug text-muted-foreground">
                    {r}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

export function CouncilClient() {
  const [symbols, setSymbols] = useState<string[]>([...DEFAULT_SYMBOLS]);
  const [withRobinhood, setWithRobinhood] = useState(false);
  const [run, setRun] = useState<CouncilRun | null>(null);
  const [status, setStatus] = useState<CouncilStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<CouncilVerification | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const load = useCallback(
    async (fresh: boolean) => {
      setLoading(true);
      setError(null);
      setVerification(null);
      setVerifyError(null);
      try {
        const venues: Venue[] = withRobinhood ? ["solana", "robinhood_chain"] : ["solana"];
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
    [symbols, withRobinhood],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const verify = async () => {
    if (!run) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      setVerification(await nortaiApi.verifyCouncil(run));
    } catch (err) {
      setVerifyError(describeError(err));
    } finally {
      setVerifying(false);
    }
  };

  const toggleSymbol = (s: string) =>
    setSymbols((cur) => (cur.includes(s) ? (cur.length > 1 ? cur.filter((x) => x !== s) : cur) : [...cur, s]));

  const keyMissing = status !== null && !status.coingecko.key_set;

  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 pt-10 pb-16 sm:px-6 sm:pt-14 lg:px-8 space-y-8 sm:space-y-10">
      {/* 1 · HERO */}
      <section aria-labelledby="hero-title" className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-7 min-w-0 space-y-6">
          <div className="type-eyebrow">Agent council · Stock tokens on Solana · CoinGecko data</div>
          <h1 id="hero-title" className="type-display text-foreground">
            Five{" "}
            <span className="font-editorial font-normal tracking-[-0.015em] text-emerald-accent">agents</span>{" "}
            check every stock token before you trust its price
            <AccentDot />
          </h1>
          <p className="type-lede max-w-[560px]">
            Four specialist agents read CoinGecko&apos;s market and on-chain data for xStocks on Solana. A super
            agent turns their findings into one plain verdict, and nortAI signs every step into a hash-linked record
            that anyone can re-check.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="#council"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground shadow-sm hover:opacity-90 transition-opacity"
            >
              See today&apos;s verdicts
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
            <a
              href="#agents"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card/85 px-6 text-[14px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors"
            >
              Meet the agents
            </a>
          </div>
        </div>

        <div className="lg:col-span-5 min-w-0">
          <ol className="card-elevated rounded-3xl p-5 sm:p-6 space-y-3" aria-label="How a council run works">
            {[
              ["Gather", "CoinGecko markets and on-chain pools, plus nortAI's signed stock price."],
              ["Check", "Price, peg, liquidity and market agents each write their reasoning."],
              ["Decide", "The super agent writes one line per token, with an optional AI summary."],
              ["Seal", "Every input and finding is hashed, chained and signed with EIP-712."],
            ].map(([k, v], i) => (
              <li key={k} className="flex gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-card font-mono text-[11px] text-muted-foreground">
                  {i + 1}
                </span>
                <div>
                  <div className="text-[14px] font-semibold text-foreground">{k}</div>
                  <p className="text-[13px] leading-snug text-muted-foreground">{v}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 2 · LIVE COUNCIL */}
      <GlassPanel id="council" aria-labelledby="council-title">
        <SectionHeader
          id="council-title"
          eyebrow="Live council"
          title="Today's verdicts"
          description="Pick the tokens to check. Solana is checked by default; add Robinhood Chain to compare the same stock on both chains."
          action={
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={loading}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
              Run again
            </button>
          }
        />

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {DEFAULT_SYMBOLS.map((s) => {
            const on = symbols.includes(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => toggleSymbol(s)}
                className={cn(
                  "rounded-full border px-3 py-1 font-mono text-[12.5px] font-medium transition-colors cursor-pointer",
                  on ? "border-foreground bg-foreground text-background" : "border-border bg-card/70 text-muted-foreground hover:text-foreground",
                )}
              >
                {s}
              </button>
            );
          })}
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          <span className="rounded-full border border-emerald-border bg-emerald-soft px-3 py-1 text-[12.5px] font-medium text-emerald-accent">
            Solana
          </span>
          <button
            type="button"
            aria-pressed={withRobinhood}
            onClick={() => setWithRobinhood((v) => !v)}
            className={cn(
              "rounded-full border px-3 py-1 text-[12.5px] font-medium transition-colors cursor-pointer",
              withRobinhood ? "border-foreground bg-foreground text-background" : "border-border bg-card/70 text-muted-foreground hover:text-foreground",
            )}
          >
            + Robinhood Chain
          </button>
        </div>

        {keyMissing && (
          <p className="mt-5 rounded-xl border border-amber-border bg-amber-soft/60 px-4 py-3 text-[13.5px] text-foreground">
            CoinGecko data isn&apos;t connected on this server yet, so the agents have no prices to read. Set
            COINGECKO_API_KEY on the host to switch it on.
          </p>
        )}

        <div className="mt-6 space-y-3" aria-live="polite">
          {loading && !run && (
            <div className="flex items-center gap-2 text-[14px] text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> The council is checking…
            </div>
          )}
          {error && (
            <p className="rounded-xl border border-crimson-border bg-crimson-soft/60 px-4 py-3 text-[13.5px] text-foreground">{error}</p>
          )}
          {run &&
            run.decisions.map((d) => (
              <DecisionCard key={d.symbol} decision={d} findings={run.findings.filter((f) => f.symbol === d.symbol)} />
            ))}
        </div>

        {run && (
          <div className="mt-6 rounded-2xl border border-border bg-card/80 p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-emerald-accent" aria-hidden="true" />
              <span className="text-[14px] font-semibold text-foreground">Super agent summary</span>
              {run.summary && (
                <span className="text-[11.5px] text-muted-foreground">
                  AI model · {run.summary.provider} · {run.summary.model}
                </span>
              )}
            </div>
            {run.summary ? (
              <>
                <p className="mt-2 text-[14px] leading-relaxed text-foreground whitespace-pre-line">{run.summary.text}</p>
                <p className="mt-2 font-mono text-[11.5px] text-muted-foreground">
                  text hash {shortHash(run.summary.text_hash)} · input hash {shortHash(run.summary.input_hash)}
                </p>
              </>
            ) : (
              <p className="mt-2 text-[13.5px] text-muted-foreground">
                No AI summary on this run{run.summary_note ? ` (${run.summary_note})` : ""}. The verdict lines above come
                from fixed rules, so they don&apos;t need one.
              </p>
            )}
          </div>
        )}
      </GlassPanel>

      {/* 3 · THE AGENTS */}
      <GlassPanel id="agents" aria-labelledby="agents-title">
        <SectionHeader
          id="agents-title"
          eyebrow="The council"
          title="Four specialists and one super agent"
          description="Each agent is a small, fixed set of rules, so the same inputs always give the same finding. That's what lets anyone re-run them from the record."
        />
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {(["price", "peg", "liquidity", "market", "super"] as const).map((a) => {
            const info = AGENT_INFO[a];
            return (
              <div
                key={a}
                className={cn(
                  "rounded-2xl border p-4",
                  a === "super" ? "border-emerald-border bg-emerald-soft/50" : "border-border bg-card/80",
                )}
              >
                <info.Icon className="size-5 text-emerald-accent" aria-hidden="true" />
                <div className="mt-3 text-[14px] font-semibold text-foreground">{info.name}</div>
                <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">
                  <span className="font-medium text-foreground">Reads:</span> {info.reads}.
                </p>
                <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">{info.checks}</p>
              </div>
            );
          })}
        </div>
      </GlassPanel>

      {/* 4 · RECORD + VERIFY */}
      <GlassPanel id="record" aria-labelledby="record-title">
        <SectionHeader
          id="record-title"
          eyebrow="Tamper-proof record"
          title="Every step is hashed, chained and signed"
          description="The inputs each agent read, every finding, the super agent's verdict and the AI summary are hash-linked in order. Verifying re-checks every hash and the signature, then re-runs all five agents from the logged inputs."
          action={
            <button
              type="button"
              onClick={() => void verify()}
              disabled={!run || verifying}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-card px-4 text-[13px] font-medium text-foreground disabled:opacity-60 cursor-pointer"
            >
              {verifying ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <ShieldCheck className="size-3.5" aria-hidden="true" />}
              Verify this run
            </button>
          }
        />
        {run ? (
          <dl className="mt-6 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { k: "Run", v: shortHash(run.run_id, 8, 4) },
              { k: "Head hash", v: shortHash(run.head_hash) },
              { k: "Entries", v: String(run.entries.length) },
              { k: "Signed by", v: run.signature ? shortHash(run.signature.signer) : "Not signed" },
            ].map((item) => (
              <div key={item.k}>
                <dt className="type-eyebrow">{item.k}</dt>
                <dd className="mt-1 font-mono text-[14px] font-semibold text-foreground tabular-nums">{item.v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-6 text-[13.5px] text-muted-foreground">Run the council to see its record.</p>
        )}

        {verifyError && <p className="mt-4 text-[13.5px] text-crimson-accent">{verifyError}</p>}
        {verification && (
          <div
            className={cn(
              "mt-5 rounded-2xl border p-4",
              verification.valid ? "border-emerald-border bg-emerald-soft/50" : "border-crimson-border bg-crimson-soft/50",
            )}
            aria-live="polite"
          >
            <div className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
              {verification.valid ? (
                <CheckCircle2 className="size-4 text-emerald-accent" aria-hidden="true" />
              ) : (
                <XCircle className="size-4 text-crimson-accent" aria-hidden="true" />
              )}
              {verification.valid
                ? "Record checks out: every hash, link and signature matches, and the agents gave the same answers."
                : "Record doesn't check out."}
            </div>
            <ul className="mt-3 grid gap-1 sm:grid-cols-2">
              {verification.checks.map((c) => (
                <li key={c.name} className="flex items-start gap-1.5 text-[12.5px] text-muted-foreground">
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

        <p className="mt-5 text-[12.5px] text-muted-foreground">
          Agents and tools can do the same through{" "}
          <span className="font-mono text-foreground">GET /v1/council</span>,{" "}
          <span className="font-mono text-foreground">POST /v1/council/verify</span> and the MCP tools{" "}
          <span className="font-mono text-foreground">run_stock_token_council</span> and{" "}
          <span className="font-mono text-foreground">verify_council_run</span>.
        </p>
      </GlassPanel>

      {/* 5 · ROBINHOOD CHAIN BUILD */}
      <GlassPanel id="robinhood" aria-labelledby="robinhood-title">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 min-w-0">
            <div className="type-eyebrow">The full nortAI build · Robinhood Chain 4663</div>
            <h2 id="robinhood-title" className="type-title mt-2 text-foreground">
              nortAI on Robinhood Chain
              <AccentDot />
            </h2>
            <p className="type-body mt-3 max-w-[560px]">
              The original nortAI: session-aware, signed market state for all 212 official stock tokens on
              Robinhood Chain. It&apos;s also where the council gets its real-stock prices and market clocks.
            </p>
            <Link
              href="/robinhood"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground shadow-sm hover:opacity-90 transition-opacity"
            >
              Enter the Robinhood Chain build
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          <ul className="lg:col-span-5 grid gap-2 text-[13.5px]">
            {[
              [Gauge, "Three market clocks", "Regular, extended and 24/5 sessions, read at the moment you ask."],
              [ShieldCheck, "Signed proof receipts", "EIP-712 proofs pinned to a block, with a plain verdict line."],
              [Activity, "Agent sessions", "Session-aware agents with a hash-chained transcript of every step."],
              [Link2, "Exact normalisation", "18-decimal multipliers for splits and dividends, applied exactly."],
            ].map(([Icon, k, v]) => {
              const I = Icon as typeof Gauge;
              return (
                <li key={k as string} className="flex gap-3 rounded-xl border border-border bg-card/80 p-3">
                  <I className="mt-0.5 size-4 shrink-0 text-emerald-accent" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-foreground">{k as string}</div>
                    <p className="text-[12.5px] leading-snug text-muted-foreground">{v as string}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </GlassPanel>
    </main>
  );
}
