"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Gauge,
  Link2,
  Loader2,
  MinusCircle,
  RefreshCw,
  ShieldCheck,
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
import { Mascot, type MascotName } from "./brand-mark";
import { Panel, SectionHeader } from "./panel";

const DEFAULT_SYMBOLS = ["NVDA", "TSLA", "AAPL", "GOOGL", "AMZN"] as const;
const VENUE_LABEL: Record<Venue, string> = { solana: "Solana", robinhood_chain: "Robinhood Chain" };

type Tone = FindingTone | "unavailable";

const TONE_STYLE: Record<Tone, { bar: string; pill: string; text: string; Icon: typeof CheckCircle2; label: string }> = {
  clear: { bar: "bg-emerald-accent", pill: "bg-emerald-soft text-emerald-accent", text: "text-emerald-accent", Icon: CheckCircle2, label: "Checks out" },
  caution: { bar: "bg-amber-accent", pill: "bg-amber-soft text-amber-accent", text: "text-amber-accent", Icon: AlertTriangle, label: "Needs care" },
  problem: { bar: "bg-crimson-accent", pill: "bg-crimson-soft text-crimson-accent", text: "text-crimson-accent", Icon: XCircle, label: "Fails checks" },
  no_data: { bar: "bg-border-strong", pill: "bg-muted text-muted-foreground", text: "text-muted-foreground", Icon: MinusCircle, label: "No data" },
  unavailable: { bar: "bg-border-strong", pill: "bg-muted text-muted-foreground", text: "text-muted-foreground", Icon: MinusCircle, label: "Not listed" },
};

const STATUS_TONE: Record<VenueStatus, Tone> = { pass: "clear", care: "caution", fail: "problem", unlisted: "no_data" };

type AgentKey = AgentName | "super";

const AGENT_INFO: Record<AgentKey, { name: string; mascot: MascotName; tint: string; reads: string; checks: string }> = {
  price: {
    name: "Price agent",
    mascot: "price",
    tint: "bg-[#e9f0fc]",
    reads: "CoinGecko on-chain token prices and last trade time on Solana",
    checks: "How old the price is, and the gap between chains when you check both.",
  },
  peg: {
    name: "Peg agent",
    mascot: "peg",
    tint: "bg-[#f1ebfb]",
    reads: "The token price next to nortAI's signed price for the real stock",
    checks: "How far the token sits above or below one share, allowing for closed markets.",
  },
  liquidity: {
    name: "Liquidity agent",
    mascot: "liquidity",
    tint: "bg-[#fdf0e3]",
    reads: "Pool reserves and 24-hour volume from CoinGecko's on-chain data",
    checks: "Whether there's enough in the pools to trade without the price moving a lot.",
  },
  market: {
    name: "Market agent",
    mascot: "market",
    tint: "bg-[#fcebea]",
    reads: "nortAI's session clocks, trading halts and corporate actions",
    checks: "Whether the stock market is open, halted, or mid split or dividend.",
  },
  super: {
    name: "nortAI, the super agent",
    mascot: "nortai",
    tint: "bg-emerald-soft",
    reads: "Every finding from the four agents",
    checks: "Writes one plain verdict per token, and an optional AI summary that is hashed into the record.",
  },
};

const AGENT_ORDER: AgentKey[] = ["price", "peg", "liquidity", "market", "super"];

function venueOf(f: AgentFinding): string {
  return f.venue === "both" ? "Across chains" : VENUE_LABEL[f.venue];
}

function TonePill({ tone }: { tone: Tone }) {
  const t = TONE_STYLE[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] font-semibold", t.pill)}>
      <t.Icon className="size-3.5" aria-hidden="true" />
      {t.label}
    </span>
  );
}

function DecisionRow({ decision, findings }: { decision: SuperDecision; findings: AgentFinding[] }) {
  const [open, setOpen] = useState(false);
  const t = TONE_STYLE[decision.tone];
  return (
    <article className="relative overflow-hidden rounded-xl border border-border bg-card" aria-label={`${decision.symbol} council verdict`}>
      <span className={cn("absolute inset-y-0 left-0 w-1", t.bar)} aria-hidden="true" />
      <div className="grid gap-3 p-4 pl-5 sm:grid-cols-[120px_1fr_auto] sm:items-center sm:gap-5 sm:p-5 sm:pl-6">
        <div className="flex items-center gap-2 sm:block">
          <div className="font-mono text-[18px] font-semibold tracking-tight text-foreground">{decision.symbol}</div>
          <div className="sm:mt-1">
            <TonePill tone={decision.tone} />
          </div>
        </div>
        <p className="text-[14.5px] leading-snug text-foreground">{decision.line}</p>
        <div className="flex flex-wrap gap-1.5 sm:justify-end">
          {decision.venues.map((v) => {
            const vt = TONE_STYLE[STATUS_TONE[v.status]];
            return (
              <span
                key={v.venue}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-0.5 text-[12px] font-medium text-foreground"
                title={v.reasons.join("; ") || undefined}
              >
                <span className={cn("size-1.5 rounded-full", vt.bar)} aria-hidden="true" />
                {VENUE_LABEL[v.venue]} · {v.status}
              </span>
            );
          })}
        </div>
      </div>

      <div className="border-t border-border px-5 py-2.5 sm:px-6">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
        >
          {open ? "Hide" : "Show"} what each agent found
          <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden="true" />
        </button>
      </div>

      {open && (
        <ul className="grid gap-px border-t border-border bg-border sm:grid-cols-2">
          {findings.map((f, i) => {
            const info = AGENT_INFO[f.agent];
            const ft = TONE_STYLE[f.tone];
            return (
              <li key={`${f.agent}-${f.venue}-${i}`} className="flex gap-3 bg-card p-4">
                <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg", info.tint)}>
                  <Mascot name={info.mascot} size={36} decorative />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-[13px] font-semibold text-foreground">{info.name}</span>
                    <span className="text-[11.5px] text-muted-foreground">{venueOf(f)}</span>
                    <span className={cn("text-[11.5px] font-semibold", ft.text)}>{ft.label}</span>
                  </div>
                  <p className="mt-1 text-[13px] font-medium text-foreground">{f.headline}</p>
                  <ul className="mt-1 space-y-0.5">
                    {f.reasoning.map((r, j) => (
                      <li key={j} className="text-[12.5px] leading-snug text-muted-foreground">
                        {r}
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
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
    <main className="mx-auto w-full max-w-[1180px] px-4 pt-10 pb-12 sm:px-6 sm:pt-16 lg:px-8 space-y-6 sm:space-y-8">
      {/* 1 · HERO */}
      <section aria-labelledby="hero-title" className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-6 min-w-0 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[11.5px] font-medium tracking-[0.08em] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-emerald-accent" aria-hidden="true" />
            AGENT COUNCIL · STOCK TOKENS ON SOLANA
          </div>
          <h1 id="hero-title" className="type-display text-foreground">
            Five agents check every stock token before you trust its price.
          </h1>
          <p className="type-lede max-w-[540px]">
            Four specialist agents read CoinGecko&apos;s market and on-chain data for xStocks on Solana. nortAI, the
            super agent, turns their findings into one plain verdict, and every step is signed into a record anyone
            can re-check.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="#council"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-[14px] font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              See today&apos;s verdicts
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
            <a
              href="#agents"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-border-strong bg-card px-5 text-[14px] font-medium text-foreground hover:bg-muted transition-colors"
            >
              Meet the agents
            </a>
          </div>
        </div>

        {/* The council, in person */}
        <div className="lg:col-span-6 min-w-0">
          <figure className="rounded-2xl border border-border bg-card p-5 sm:p-7">
            <div className="flex items-end justify-center gap-1 sm:gap-2">
              {(["price", "peg", "super", "liquidity", "market"] as AgentKey[]).map((a) => {
                const info = AGENT_INFO[a];
                const big = a === "super";
                return (
                  <div key={a} className="flex min-w-0 flex-1 flex-col items-center">
                    <Mascot
                      name={info.mascot}
                      size={big ? 168 : 104}
                      className={cn("h-auto", big ? "w-[min(100%,168px)]" : "w-[min(100%,104px)]")}
                    />
                  </div>
                );
              })}
            </div>
            <figcaption className="mt-5 grid grid-cols-5 gap-1 border-t border-border pt-4 text-center sm:gap-2">
              {(["price", "peg", "super", "liquidity", "market"] as AgentKey[]).map((a) => (
                <span key={a} className={cn("text-[11.5px] font-medium sm:text-[12.5px]", a === "super" ? "text-emerald-accent font-semibold" : "text-muted-foreground")}>
                  {a === "super" ? "nortAI" : AGENT_INFO[a].name.replace(" agent", "")}
                </span>
              ))}
            </figcaption>
          </figure>
        </div>
      </section>

      {/* 2 · HOW A RUN WORKS */}
      <section aria-label="How a council run works">
        <ol className="grid overflow-hidden rounded-2xl border border-border bg-card sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Gather", "CoinGecko markets and on-chain pools, plus nortAI's signed stock price."],
            ["Check", "The price, peg, liquidity and market agents each write their reasoning."],
            ["Decide", "nortAI writes one line per token, with an optional AI summary."],
            ["Seal", "Every input and finding is hashed, chained and signed with EIP-712."],
          ].map(([k, v], i) => (
            <li
              key={k}
              className={cn(
                "p-5 sm:p-6",
                i > 0 && "border-t border-border sm:border-t-0",
                i % 2 === 1 && "sm:border-l sm:border-border",
                i >= 2 && "sm:border-t lg:border-t-0",
                i === 2 && "lg:border-l lg:border-border",
              )}
            >
              <div className="font-mono text-[12px] font-medium text-muted-foreground">0{i + 1}</div>
              <div className="mt-2 text-[16px] font-semibold text-foreground">{k}</div>
              <p className="mt-1 text-[13.5px] leading-snug text-muted-foreground">{v}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* 3 · LIVE COUNCIL */}
      <Panel id="council" aria-labelledby="council-title">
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
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-[13.5px] font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-4" aria-hidden="true" />}
              Run again
            </button>
          }
        />

        <div className="mt-6 flex flex-wrap items-center gap-2 border-y border-border py-3">
          <span className="mr-1 type-eyebrow">Tokens</span>
          {DEFAULT_SYMBOLS.map((s) => {
            const on = symbols.includes(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => toggleSymbol(s)}
                className={cn(
                  "rounded-md border px-2.5 py-1 font-mono text-[12.5px] font-medium transition-colors cursor-pointer",
                  on ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {s}
              </button>
            );
          })}
          <span className="mx-2 h-5 w-px bg-border" aria-hidden="true" />
          <span className="type-eyebrow mr-1">Chains</span>
          <span className="rounded-md bg-emerald-soft px-2.5 py-1 text-[12.5px] font-semibold text-emerald-accent">Solana</span>
          <button
            type="button"
            aria-pressed={withRobinhood}
            onClick={() => setWithRobinhood((v) => !v)}
            className={cn(
              "rounded-md border px-2.5 py-1 text-[12.5px] font-medium transition-colors cursor-pointer",
              withRobinhood ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            + Robinhood Chain
          </button>
        </div>

        {keyMissing && (
          <p className="mt-5 rounded-lg border border-amber-border bg-amber-soft px-4 py-3 text-[13.5px] text-foreground">
            CoinGecko data isn&apos;t connected on this server yet, so the agents have no prices to read. Set
            COINGECKO_API_KEY on the host to switch it on.
          </p>
        )}

        <div className="mt-5 space-y-3" aria-live="polite">
          {loading && !run && (
            <div className="flex items-center gap-2 text-[14px] text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> The council is checking…
            </div>
          )}
          {error && (
            <p className="rounded-lg border border-crimson-border bg-crimson-soft px-4 py-3 text-[13.5px] text-foreground">{error}</p>
          )}
          {run &&
            run.decisions.map((d) => (
              <DecisionRow key={d.symbol} decision={d} findings={run.findings.filter((f) => f.symbol === d.symbol)} />
            ))}
        </div>

        {run && (
          <div className="mt-5 flex gap-4 rounded-xl border border-emerald-border bg-emerald-soft p-4 sm:p-5">
            <Mascot name="nortai" size={56} decorative className="hidden sm:block" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-[14px] font-semibold text-foreground">nortAI&apos;s summary</span>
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
                <p className="mt-1 text-[13.5px] text-muted-foreground">
                  No AI summary on this run{run.summary_note ? ` (${run.summary_note})` : ""}. The verdict lines above
                  come from fixed rules, so they don&apos;t need one.
                </p>
              )}
            </div>
          </div>
        )}
      </Panel>

      {/* 4 · THE AGENTS */}
      <Panel id="agents" aria-labelledby="agents-title">
        <SectionHeader
          id="agents-title"
          eyebrow="The council"
          title="Four specialists and nortAI"
          description="Each agent is a small, fixed set of rules, so the same inputs always give the same finding. That's what lets anyone re-run them from the record."
        />
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {AGENT_ORDER.map((a) => {
            const info = AGENT_INFO[a];
            const isSuper = a === "super";
            return (
              <div
                key={a}
                className={cn(
                  "flex flex-col overflow-hidden rounded-xl border bg-card",
                  isSuper ? "border-emerald-border" : "border-border",
                )}
              >
                <div className={cn("flex h-[132px] items-end justify-center", info.tint)}>
                  <Mascot name={info.mascot} size={120} className="translate-y-2" />
                </div>
                <div className="flex-1 border-t border-border p-4">
                  <div className={cn("text-[14.5px] font-semibold", isSuper ? "text-emerald-accent" : "text-foreground")}>
                    {info.name}
                  </div>
                  <p className="mt-1.5 text-[12.5px] leading-snug text-muted-foreground">
                    <span className="font-medium text-foreground">Reads:</span> {info.reads}.
                  </p>
                  <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">{info.checks}</p>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* 5 · RECORD + VERIFY */}
      <section
        id="record"
        aria-labelledby="record-title"
        className="scroll-mt-24 rounded-2xl bg-primary p-5 text-primary-foreground sm:p-8 lg:p-10"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 max-w-[720px]">
            <div className="font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-white/60">Tamper-proof record</div>
            <h2 id="record-title" className="type-title mt-2">
              Every step is hashed, chained and signed
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-white/70">
              The inputs each agent read, every finding, nortAI&apos;s verdict and the AI summary are hash-linked in
              order. Verifying re-checks every hash and the signature, then re-runs all five agents from the logged
              inputs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void verify()}
            disabled={!run || verifying}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-white px-4 text-[13.5px] font-medium text-foreground hover:bg-white/90 disabled:opacity-60 cursor-pointer"
          >
            {verifying ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="size-4" aria-hidden="true" />}
            Verify this run
          </button>
        </div>

        {run ? (
          <dl className="mt-8 grid overflow-hidden rounded-xl border border-white/15 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { k: "Run", v: shortHash(run.run_id, 8, 4) },
              { k: "Head hash", v: shortHash(run.head_hash) },
              { k: "Entries", v: String(run.entries.length) },
              { k: "Signed by", v: run.signature ? shortHash(run.signature.signer) : "Not signed" },
            ].map((item, i) => (
              <div key={item.k} className={cn("p-4", i > 0 && "border-t border-white/15 sm:border-t-0", i % 2 === 1 && "sm:border-l sm:border-white/15", i >= 2 && "sm:border-t lg:border-t-0", i === 2 && "lg:border-l lg:border-white/15")}>
                <dt className="font-mono text-[11.5px] uppercase tracking-[0.12em] text-white/55">{item.k}</dt>
                <dd className="mt-1 font-mono text-[15px] font-semibold tabular-nums">{item.v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-6 text-[13.5px] text-white/65">Run the council to see its record.</p>
        )}

        {verifyError && <p className="mt-4 text-[13.5px] text-[#ff9b9b]">{verifyError}</p>}
        {verification && (
          <div className="mt-5 rounded-xl bg-white p-4 text-foreground" aria-live="polite">
            <div className="flex items-center gap-2 text-[14px] font-semibold">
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

        <p className="mt-6 text-[12.5px] text-white/60">
          Agents and tools can do the same through <span className="font-mono text-white">GET /v1/council</span>,{" "}
          <span className="font-mono text-white">POST /v1/council/verify</span> and the MCP tools{" "}
          <span className="font-mono text-white">run_stock_token_council</span> and{" "}
          <span className="font-mono text-white">verify_council_run</span>.
        </p>
      </section>

      {/* 6 · ROBINHOOD CHAIN BUILD */}
      <Panel id="robinhood" aria-labelledby="robinhood-title">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6 min-w-0">
            <div className="type-eyebrow">The full nortAI build · Robinhood Chain 4663</div>
            <h2 id="robinhood-title" className="type-title mt-2 text-foreground">
              nortAI on Robinhood Chain
            </h2>
            <p className="type-body mt-3 max-w-[520px]">
              The original nortAI: session-aware, signed market state for all 212 official stock tokens on Robinhood
              Chain. It&apos;s also where the council gets its real-stock prices and market clocks.
            </p>
            <Link
              href="/robinhood"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-[14px] font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              Enter the Robinhood Chain build
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          <ul className="lg:col-span-6 grid overflow-hidden rounded-xl border border-border sm:grid-cols-2">
            {[
              [Gauge, "Three market clocks", "Regular, extended and 24/5 sessions, read at the moment you ask."],
              [ShieldCheck, "Signed proof receipts", "EIP-712 proofs pinned to a block, with a plain verdict line."],
              [Activity, "Agent sessions", "Session-aware agents with a hash-chained transcript of every step."],
              [Link2, "Exact normalisation", "18-decimal multipliers for splits and dividends, applied exactly."],
            ].map(([Icon, k, v], i) => {
              const I = Icon as typeof Gauge;
              return (
                <li
                  key={k as string}
                  className={cn(
                    "flex gap-3 p-4",
                    i > 0 && "border-t border-border",
                    i === 1 && "sm:border-t-0 sm:border-l",
                    i === 3 && "sm:border-l",
                  )}
                >
                  <I className="mt-0.5 size-4 shrink-0 text-emerald-accent" aria-hidden="true" />
                  <div>
                    <div className="text-[14px] font-semibold text-foreground">{k as string}</div>
                    <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">{v as string}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </Panel>
    </main>
  );
}
