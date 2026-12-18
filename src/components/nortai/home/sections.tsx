"use client";

// The home page's own sections in the "night ledger" design. Everything shown here is live: the hero console
// replays the latest signed council run, the tape lists the stock tokens CoinGecko has right now, and the live
// box reads the public usage counters. Nothing here starts a fresh (paid) check on its own.
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Check, Copy, ExternalLink, MessageCircle, Radar, ShieldCheck, Wallet } from "lucide-react";
import type { AgentFinding, AgentName, CouncilRun, SuperDecision } from "@/council/types";
import type { UsageSnapshot } from "@/store/usage";
import { shortHash } from "@/lib/nortai-client";
import { cn } from "@/lib/utils";
import { Mascot, type MascotName } from "../mascot";
import { Reveal, usePrefersReducedMotion } from "../motion";
import { useStockTokens } from "../token-picker";

export const MCP_URL = "https://nortai.vercel.app/mcp";

const AGENT_COLOR: Record<AgentName, string> = { price: "#4C8DFF", peg: "#A46BFF", liquidity: "#FF9A3D", market: "#FF5A5A" };
const AGENT_ORDER: AgentName[] = ["price", "peg", "liquidity", "market"];

type Tone = SuperDecision["tone"] | AgentFinding["tone"];
const TONE: Record<Tone, { label: string; c: string }> = {
  clear: { label: "CLEAR", c: "#19D38F" },
  caution: { label: "CAUTION", c: "#F5B23C" },
  problem: { label: "PROBLEM", c: "#FF5D73" },
  no_data: { label: "NO DATA", c: "#5C7369" },
  unavailable: { label: "NO DATA", c: "#5C7369" },
};

function ToneBadge({ tone, className }: { tone: Tone; className?: string }) {
  const t = TONE[tone];
  return (
    <span className={cn("shrink-0 rounded-md px-2 py-1 font-mono text-[10.5px] font-bold tracking-[0.1em]", className)} style={{ background: `${t.c}24`, color: t.c }}>
      {t.label}
    </span>
  );
}

function ago(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} d ago`;
}

/** Section opener: mono eyebrow, a big headline (serif italic for the second half), an optional lede. */
export function SecHead({ eyebrow, title, lede, id, className }: { eyebrow: string; title: React.ReactNode; lede?: React.ReactNode; id?: string; className?: string }) {
  return (
    <div className={cn("grid items-end gap-6 lg:grid-cols-[1.1fr_1fr] lg:gap-16", className)}>
      <div>
        <Reveal>
          <span className="eyebrow-line">{eyebrow}</span>
        </Reveal>
        <Reveal delay={80}>
          <h2 id={id} className="h-sec mt-5 text-foreground">
            {title}
          </h2>
        </Reveal>
      </div>
      {lede && (
        <Reveal delay={160}>
          <p className="max-w-[520px] text-[17px] leading-relaxed text-muted-foreground lg:justify-self-end">{lede}</p>
        </Reveal>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- hero */

/** Replays the latest signed council run, one token at a time: each agent's finding, then nort's verdict. */
function LiveConsole({ run, error }: { run: CouncilRun | null; error: string | null }) {
  const reduced = usePrefersReducedMotion();
  const decisions = run?.decisions ?? [];
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
  }, [run?.run_id]);
  useEffect(() => {
    if (reduced || decisions.length < 2) return;
    const id = window.setInterval(() => document.visibilityState === "visible" && setI((n) => (n + 1) % decisions.length), 7000);
    return () => window.clearInterval(id);
  }, [decisions.length, reduced]);

  const d = decisions[i];
  const rows = useMemo(() => {
    if (!run || !d) return [];
    return AGENT_ORDER.map((a) => run.findings.find((f) => f.symbol === d.symbol && f.agent === a)).filter((f): f is AgentFinding => !!f);
  }, [run, d]);
  const verdict = d ? TONE[d.tone] : null;

  return (
    <div className="relative overflow-hidden rounded-[22px] border border-border-strong bg-[linear-gradient(180deg,rgba(16,34,27,.92),rgba(8,19,15,.96))] shadow-[0_40px_120px_-40px_rgba(25,211,143,.35)]">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3 font-mono text-[11.5px] text-[var(--faint)]">
        <span className="size-2.5 rounded-full bg-[#1E3229]" />
        <span className="size-2.5 rounded-full bg-[#1E3229]" />
        <span className="size-2.5 rounded-full bg-[#1E3229]" />
        <span className="ml-2">nort · council</span>
        <span className="ml-auto flex items-center gap-1.5">
          <span className="live-dot size-1.5 rounded-full bg-emerald-accent" />
          {run ? `latest run · ${ago(run.checked_at)}` : "loading the latest run"}
        </span>
      </div>
      <div className="p-4 sm:p-5" aria-live="polite">
        {!run ? (
          error ? (
            <p className="py-10 text-center text-[14px] text-muted-foreground">{error}</p>
          ) : (
            <div className="space-y-2.5">
              {[0, 1, 2, 3, 4].map((k) => (
                <div key={k} className="h-11 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          )
        ) : (
          d && (
            <div key={`${run.run_id}-${d.symbol}`}>
              <div className="mb-3 flex items-center gap-2 font-mono text-[15px] text-foreground">
                <span className="text-emerald-accent">›</span> council <span className="font-semibold">{d.symbol}x</span>
                <span className="text-[12px] text-muted-foreground">on Solana</span>
                {decisions.length > 1 && <span className="ml-auto text-[11px] text-[var(--faint)]">{i + 1}/{decisions.length}</span>}
              </div>
              <ul className="space-y-2">
                {rows.map((f, k) => (
                  <li
                    key={f.agent}
                    className="row-in flex items-center gap-3 rounded-xl border border-border bg-[rgba(182,245,216,.025)] px-3 py-2.5"
                    style={{ animationDelay: reduced ? "0ms" : `${k * 380}ms` }}
                  >
                    <span className="size-2 shrink-0 rounded-full" style={{ background: AGENT_COLOR[f.agent], boxShadow: `0 0 10px ${AGENT_COLOR[f.agent]}` }} />
                    <span className="w-[74px] shrink-0 font-mono text-[11.5px] text-muted-foreground">{f.agent}</span>
                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-foreground first-letter:uppercase">{f.headline}</span>
                    <ToneBadge tone={f.tone} />
                  </li>
                ))}
              </ul>
              {verdict && (
                <div
                  className="row-in verdict-glow mt-3 flex items-start gap-3 rounded-2xl p-4"
                  style={{ animationDelay: reduced ? "0ms" : `${rows.length * 380 + 200}ms`, background: `${verdict.c}12`, ["--glow-c" as string]: `${verdict.c}55` }}
                >
                  <span className="shrink-0 rounded-lg px-2.5 py-1.5 font-mono text-[12px] font-bold tracking-[0.12em] text-[#04110C]" style={{ background: verdict.c }}>
                    {verdict.label}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] leading-snug text-foreground">{d.line}</p>
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">{d.rules_version} · super agent</p>
                  </div>
                </div>
              )}
            </div>
          )
        )}
      </div>
      {run && (
        <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3 font-mono text-[11px] text-muted-foreground sm:px-5">
          <span className="rounded-full border border-border px-2.5 py-1">{run.signature ? "✓ signed · EIP-712" : "unsigned"}</span>
          <span className="rounded-full border border-border px-2.5 py-1">⛓ {run.entries.length} entries · head {shortHash(run.head_hash)}</span>
          {run.anchor && (
            <a href={run.anchor.explorer_url} target="_blank" rel="noopener noreferrer" className="sol-border inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-foreground">
              ◎ anchored · {shortHash(run.anchor.tx_signature, 5, 4)}
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export function Hero({ run, error }: { run: CouncilRun | null; error: string | null }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(MCP_URL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked: the URL is still on screen */
    }
  };
  const mascots: MascotName[] = ["price", "peg", "nortai", "liquidity", "market"];
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden pb-10 pt-14 sm:pt-20">
      <div className="aurora" aria-hidden="true">
        <span className="a1" />
        <span className="a2" />
        <span className="a3" />
      </div>
      <div className="grid-bg" aria-hidden="true" />
      <div className="relative mx-auto grid w-full max-w-[1260px] items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1.02fr_1fr] lg:gap-14 lg:px-8">
        <div className="min-w-0">
          <Reveal>
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/60 py-1 pl-1 pr-3 text-[13px] text-muted-foreground">
              <span className="rounded-full bg-emerald-accent px-2 py-0.5 font-mono text-[10.5px] font-bold tracking-[0.08em] text-[#04110C]">MCP</span>
              Any agent can plug in. No key, no sign-up.
            </div>
          </Reveal>
          <Reveal delay={80}>
            <h1 id="hero-title" className="h-hero mt-6 text-foreground">
              Your agent&apos;s <span className="h-serif text-[var(--mint)]">second opinion.</span>
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="mt-7 max-w-[560px] text-[19px] leading-relaxed text-muted-foreground">
              A council of agents checks a trade <b className="font-medium text-foreground">before your agent makes it</b>, then gives one
              plain answer: <b className="font-medium text-foreground">allow, caution or block</b>. Every answer is signed and anchored on
              Solana, so anyone can check it later.
            </p>
          </Reveal>
          <Reveal delay={240}>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#for-agents" className="group inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground shadow-[0_12px_40px_-12px_rgba(25,211,143,.8)] transition-transform hover:-translate-y-0.5">
                Plug in your agent <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </a>
              <a href="#guardrail" className="inline-flex h-12 items-center rounded-full border border-border-strong px-6 text-[15px] font-medium text-foreground transition-colors hover:bg-muted">
                Try a trade check
              </a>
            </div>
          </Reveal>
          <Reveal delay={320}>
            <button type="button" onClick={() => void copy()} className="mt-6 inline-flex items-center gap-3 rounded-xl border border-border bg-card/50 px-3.5 py-2 font-mono text-[13px] text-muted-foreground transition-colors hover:text-foreground cursor-pointer" aria-label="Copy the MCP URL">
              <span>mcp</span>
              <span className="text-foreground">nortai.vercel.app/mcp</span>
              {copied ? <Check className="size-3.5 text-emerald-accent" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            </button>
          </Reveal>
        </div>
        <Reveal delay={200} className="min-w-0">
          <div className="mb-[-14px] flex items-end justify-center gap-1 sm:gap-3" aria-hidden="true">
            {mascots.map((m, k) => (
              <div key={m} className="anim-bob" style={{ animationDelay: `${-k * 0.7}s` }}>
                <Mascot name={m} size={m === "nortai" ? 120 : 96} decorative className={cn("h-auto drop-shadow-[0_14px_18px_rgba(0,0,0,.45)]", m === "nortai" ? "w-[78px] sm:w-[110px]" : "w-[58px] sm:w-[84px]")} />
              </div>
            ))}
          </div>
          <LiveConsole run={run} error={error} />
        </Reveal>
      </div>
    </section>
  );
}

/** The stock tokens CoinGecko lists on Solana right now, with their 24h move. */
export function TokenTape() {
  const tokens = useStockTokens();
  const items = tokens.slice(0, 18);
  if (!items.length) return <div className="h-[58px] border-y border-border" aria-hidden="true" />;
  const row = (dup: boolean) =>
    items.map((t) => (
      <span key={`${dup ? "b" : "a"}-${t.ticker}`} className="flex items-center gap-2 whitespace-nowrap px-6 font-mono text-[13px]" aria-hidden={dup || undefined}>
        <span className="text-foreground">{t.token}</span>
        {t.change_24h_pct !== null && (
          <span className={t.change_24h_pct >= 0 ? "text-emerald-accent" : "text-crimson-accent"}>
            {t.change_24h_pct >= 0 ? "+" : ""}
            {t.change_24h_pct.toFixed(1)}%
          </span>
        )}
        <span className="text-[var(--faint)]">/</span>
      </span>
    ));
  return (
    <div className="marquee relative overflow-hidden border-y border-border bg-card/30 py-4 [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]" aria-label="Stock tokens on Solana, 24h change">
      <div className="marquee-track flex w-max">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- how it works */

const STEPS = [
  { n: "01", t: "Ask", d: <>Your agent sends <code className="font-mono text-foreground">check_trade</code>: side, token, size. Over MCP or REST.</> },
  { n: "02", t: "Read", d: "Live CoinGecko prices and pools, plus a real Jupiter quote for the size." },
  { n: "03", t: "Council", d: "Price, peg, liquidity and market agents each judge one thing." },
  { n: "04", t: "Decide", d: "The super agent and the guardrail give one answer: allow, caution or block." },
  { n: "05", t: "Prove", d: "Signed, chained to the last run, and anchored on Solana." },
];

export function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="mx-auto w-full max-w-[1260px] scroll-mt-24 px-4 py-24 sm:px-6 sm:py-32 lg:px-8">
      <SecHead
        id="how-title"
        eyebrow="How a check works"
        title={
          <>
            One question in. <span className="h-serif">One answer out,</span> with proof.
          </>
        }
        lede="Agents shouldn't burn their context on raw market data. nort does the reading and the maths, and hands back something small and finished."
      />
      <div className="relative mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-5 lg:gap-6">
        <div className="pointer-events-none absolute left-0 right-0 top-[38px] hidden h-px overflow-hidden bg-border lg:block" aria-hidden="true">
          <div className="runner h-px w-1/3 bg-gradient-to-r from-transparent via-emerald-accent to-transparent" />
        </div>
        {STEPS.map((s, k) => (
          <Reveal key={s.n} delay={k * 90} className="relative">
            <div className="flex size-[76px] items-center justify-center rounded-2xl border border-border-strong bg-card font-mono text-[14px] text-emerald-accent">{s.n}</div>
            <h3 className="font-display mt-6 text-[24px] font-semibold tracking-[-0.03em] text-foreground">{s.t}</h3>
            <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">{s.d}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- any token */

const EXAMPLES = [
  {
    sym: "$BRETT",
    chain: "base",
    score: 100,
    c: "#0E9F6E",
    ca: "0x532f27101965dd16442e59d40670faf5ebb142e4",
    points: ["Not a honeypot", "No mint or freeze", "Creator holds 0%", "Verified on CoinGecko"],
  },
  {
    sym: "$CELEBRATE",
    chain: "base",
    score: 64,
    c: "#D48A0C",
    ca: "0x6A9b3f2c2B88b0417aedAa8C6A7F0363879CcCcC",
    points: ["Top 10 hold 71%", "About $20k liquidity", "+495% in 24h", "No socials"],
  },
];

function ScoreRing({ score, c }: { score: number; c: string }) {
  const r = 52;
  const C = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 128 128" className="size-[124px] shrink-0" aria-label={`Score ${score} out of 100`}>
      <circle cx="64" cy="64" r={r} stroke="rgba(10,20,18,.08)" strokeWidth="12" fill="none" />
      <circle cx="64" cy="64" r={r} stroke={c} strokeWidth="12" fill="none" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - score / 100)} transform="rotate(-90 64 64)" />
      <text x="64" y="72" textAnchor="middle" className="fill-foreground" style={{ font: "700 34px var(--font-display)", letterSpacing: "-0.04em" }}>
        {score}
      </text>
    </svg>
  );
}

export function AnyToken() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = q.trim();
    if (v) router.push(`/chat?q=${encodeURIComponent(`check ${v}`)}`);
  };
  const tools = [
    { href: "/#markets", icon: Radar, t: "Market radar", d: "Gainers, losers, memes and hot Solana pools, with nort's brief." },
    { href: "/chat", icon: MessageCircle, t: "Chat with the agents", d: "Ask in plain words. Follow-ups keep the context." },
    { href: "/agent", icon: Wallet, t: "Wallet watch", d: "Scan what a wallet holds and get told when a token's risk changes." },
  ];
  return (
    <section id="tokens" aria-labelledby="tokens-title" className="mx-auto w-full max-w-[1260px] scroll-mt-24 px-4 pb-24 pt-10 sm:px-6 lg:px-8">
      <SecHead
        id="tokens-title"
        eyebrow="Beyond stocks"
        title={
          <>
            Any token. <span className="h-serif">Any chain</span> it trades on.
          </>
        }
        lede="Paste a contract address from Solana, Base, Ethereum or BNB Chain. nort checks it for rug signs and gives a score out of 100, with every reason written out."
      />
      <div className="mt-14 grid gap-4 lg:grid-cols-3">
        {EXAMPLES.map((x, k) => (
          <Reveal key={x.sym} delay={k * 90}>
            <Link href={`/check?t=${x.chain}:${x.ca}`} className="group block h-full rounded-[22px] border border-border bg-card p-6 transition-transform hover:-translate-y-1">
              <div className="flex items-center justify-between">
                <span className="font-display text-[24px] font-semibold tracking-[-0.03em] text-foreground">{x.sym}</span>
                <span className="rounded-full border border-border px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">{x.chain}</span>
              </div>
              <div className="mt-4 flex items-center gap-5">
                <ScoreRing score={x.score} c={x.c} />
                <ul className="space-y-1.5 text-[13.5px] text-foreground">
                  {x.points.map((p) => (
                    <li key={p} className="flex items-center gap-2">
                      <span className="size-2 rounded-full" style={{ background: x.c }} />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 font-mono text-[11px] text-muted-foreground">
                <span className="truncate">{x.ca}</span>
                <span className="shrink-0 text-foreground group-hover:underline">check live →</span>
              </div>
              <p className="mt-1 font-mono text-[10.5px] text-muted-foreground">score when checked on Dec 18</p>
            </Link>
          </Reveal>
        ))}
        <Reveal delay={180}>
          <form onSubmit={submit} className="flex h-full flex-col rounded-[22px] bg-[#0A1915] p-6 text-[#EAF5EF]">
            <div className="flex items-center justify-between gap-3">
              <span className="font-display text-[24px] font-semibold tracking-[-0.03em]">Your token</span>
              <span className="rounded-full border border-white/15 px-2.5 py-0.5 font-mono text-[11px] text-white/60">solana · base · eth · bnb</span>
            </div>
            <p className="mt-3 text-[14px] leading-relaxed text-white/65">
              Mint and freeze authority, honeypot flag, creator wallet and its sells, top holders, liquidity, pool age, buy and sell flow.
            </p>
            <label htmlFor="any-token" className="sr-only">
              Contract address or token name
            </label>
            <div className="mt-auto flex gap-2 pt-6">
              <input
                id="any-token"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="contract address or name"
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-3.5 py-3 font-mono text-[13px] text-white placeholder:text-white/40"
              />
              <button type="submit" className="shrink-0 rounded-xl bg-[#19D38F] px-4 font-semibold text-[#04110C] cursor-pointer" aria-label="Check this token">
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </Reveal>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {tools.map((t, k) => (
          <Reveal key={t.t} delay={k * 90}>
            <Link href={t.href} className="group flex h-full gap-4 rounded-[20px] bg-[rgba(10,20,18,.045)] p-5 transition-colors hover:bg-[rgba(10,20,18,.07)]">
              <t.icon className="mt-0.5 size-5 shrink-0 text-emerald-accent" aria-hidden="true" />
              <span>
                <span className="flex items-center gap-1.5 text-[16px] font-semibold text-foreground">
                  {t.t}
                  <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
                <span className="mt-1 block text-[13.5px] leading-snug text-muted-foreground">{t.d}</span>
              </span>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- for agents */

const SNIPPETS: { tab: string; lines: React.ReactNode }[] = [
  {
    tab: "Claude Code",
    lines: (
      <>
        <span className="text-[var(--faint)]"># add nort to Claude Code</span>
        {"\n"}
        <span className="text-emerald-accent">$</span> claude mcp add --transport http nortai {MCP_URL}
        {"\n\n"}
        <span className="text-[var(--faint)]"># then just ask</span>
        {"\n"}
        <span className="text-emerald-accent">›</span> should my agent buy $10k of NVDAx?
      </>
    ),
  },
  {
    tab: "Claude.ai",
    lines: (
      <>
        <span className="text-[var(--faint)]"># Settings → Connectors → Add custom connector</span>
        {"\n\n"}Name <span className="text-emerald-accent">nort</span>
        {"\n"}URL{"  "}
        <span className="text-emerald-accent">{MCP_URL}</span>
        {"\n\n"}
        <span className="text-[var(--faint)]"># no key, no sign-up</span>
      </>
    ),
  },
  {
    tab: "Cursor & others",
    lines: (
      <>
        <span className="text-[var(--faint)]">{"// any MCP client that speaks streamable HTTP"}</span>
        {"\n"}
        {"{"}
        {"\n  "}&quot;mcpServers&quot;: {"{"}
        {"\n    "}&quot;nort&quot;: {"{"} &quot;url&quot;: &quot;<span className="text-emerald-accent">{MCP_URL}</span>&quot; {"}"}
        {"\n  }"}
        {"\n}"}
      </>
    ),
  },
  {
    tab: "REST",
    lines: (
      <>
        <span className="text-[var(--faint)]"># the same answer over plain HTTP</span>
        {"\n"}
        <span className="text-emerald-accent">$</span> curl -X POST https://nortai.vercel.app/v1/council/check-trade \{"\n"}
        {"    "}-H &apos;content-type: application/json&apos; \{"\n"}
        {"    "}-d &apos;{"{"}&quot;symbol&quot;:&quot;NVDA&quot;,&quot;side&quot;:&quot;buy&quot;,&quot;amount_usd&quot;:10000{"}"}&apos;
      </>
    ),
  },
];

const TOOL_CHIPS = ["check_trade", "run_stock_token_council", "check_token", "search_tokens", "list_solana_stock_tokens", "get_market_radar", "ask_nortai", "verify_council_run"];

export function ForAgents() {
  const [tab, setTab] = useState(0);
  return (
    <section id="for-agents" aria-labelledby="agents-mcp-title" className="mx-auto w-full max-w-[1260px] scroll-mt-24 px-4 py-24 sm:px-6 sm:py-32 lg:px-8">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <Reveal>
            <span className="eyebrow-line">For agents</span>
          </Reveal>
          <Reveal delay={80}>
            <h2 id="agents-mcp-title" className="h-sec mt-5 text-foreground">
              Plug in <span className="h-serif">in one line.</span>
            </h2>
          </Reveal>
          <Reveal delay={160}>
            <p className="mt-6 max-w-[540px] text-[17px] leading-relaxed text-muted-foreground">
              nort is an MCP server. Add the URL to Claude, Cursor or any agent and the tools show up. No key, no sign-up. Prefer plain
              HTTP? The same answers are a REST call away, described in the{" "}
              <a href="/openapi.json" className="text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground" target="_blank" rel="noopener noreferrer">
                OpenAPI spec
              </a>{" "}
              and{" "}
              <a href="/llms.txt" className="text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground" target="_blank" rel="noopener noreferrer">
                llms.txt
              </a>
              .
            </p>
          </Reveal>
          <Reveal delay={240}>
            <div className="mt-7 flex flex-wrap gap-2">
              {TOOL_CHIPS.map((t) => (
                <span key={t} className="rounded-full border border-border px-3 py-1.5 font-mono text-[12px] text-[var(--mint)]">
                  {t}
                </span>
              ))}
            </div>
          </Reveal>
        </div>
        <Reveal delay={120} className="min-w-0">
          <div className="relative">
            <div className="absolute -inset-10 rounded-full bg-[radial-gradient(closest-side,rgba(25,211,143,.18),transparent)]" aria-hidden="true" />
            <div className="relative overflow-hidden rounded-[22px] border border-border-strong bg-[#030806]">
              <div className="flex gap-1 overflow-x-auto border-b border-border p-2" role="tablist" aria-label="How to connect">
                {SNIPPETS.map((s, k) => (
                  <button
                    key={s.tab}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    onClick={() => setTab(k)}
                    className={cn(
                      "whitespace-nowrap rounded-lg px-3.5 py-2 font-mono text-[12.5px] transition-colors cursor-pointer",
                      tab === k ? "bg-emerald-soft text-emerald-accent" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {s.tab}
                  </button>
                ))}
              </div>
              <pre key={tab} className="anim-rise min-h-[230px] whitespace-pre-wrap break-all p-6 font-mono text-[13.5px] leading-[1.9] text-foreground">
                {SNIPPETS[tab]!.lines}
              </pre>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- live */

const nf = new Intl.NumberFormat("en-US");

function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const reduced = usePrefersReducedMotion();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (reduced) {
      setV(to);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1400);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, reduced]);
  return (
    <>
      {nf.format(v)}
      {suffix}
    </>
  );
}

export function LiveNumbers() {
  const [s, setS] = useState<UsageSnapshot | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stop = false;
    fetch("/v1/stats", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: UsageSnapshot) => !stop && setS(j))
      .catch(() => !stop && setFailed(true));
    return () => {
      stop = true;
    };
  }, []);
  const total = s?.calls.total ?? 0;
  const mcp = s?.calls.by_source.mcp ?? 0;
  const kpis = s
    ? [
        { v: total, suf: "", l: "API and MCP calls since launch" },
        { v: total ? Math.round((mcp / total) * 100) : 0, suf: "%", l: "came through MCP" },
        { v: s.callers.outside_total, suf: "", l: "distinct callers from outside the site" },
        { v: s.anchors.sent, suf: "", l: "council runs anchored on Solana" },
      ]
    : [];
  const clients = s?.mcp_clients.filter((c) => c.name !== "other").slice(0, 5) ?? [];
  return (
    <section id="live" aria-labelledby="live-title" className="mx-auto w-full max-w-[1260px] scroll-mt-24 px-4 pb-24 sm:px-6 sm:pb-32 lg:px-8">
      <SecHead
        id="live-title"
        eyebrow="Live"
        title={
          <>
            Counted <span className="h-serif">in the open.</span>
          </>
        }
        lede="Every call to the API and to MCP is counted on a public page. Real traffic only, from zero. No IPs stored."
      />
      <Reveal delay={120}>
        <div className="grad-border mt-14 rounded-[26px] p-6 sm:p-9">
          {failed ? (
            <p className="text-[15px] text-muted-foreground">The counters didn&apos;t load just now. They&apos;re on the stats page.</p>
          ) : (
            <dl className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {(s ? kpis : [0, 1, 2, 3].map(() => null)).map((k, i) => (
                <div key={i} className={cn("min-w-0", i > 0 && "lg:border-l lg:border-border lg:pl-8")}>
                  <dd className={cn("font-display text-[56px] font-semibold leading-none tracking-[-0.05em] text-foreground sm:text-[68px]", i === 3 && "bg-gradient-to-r from-[#9945FF] to-[#4C8DFF] bg-clip-text text-transparent")}>
                    {k ? <CountUp to={k.v} suffix={k.suf} /> : <span className="inline-block h-14 w-28 animate-pulse rounded-lg bg-muted align-middle" />}
                  </dd>
                  <dt className="mt-3 text-[14px] text-muted-foreground">{k?.l ?? " "}</dt>
                </div>
              ))}
            </dl>
          )}
          <div className="mt-8 flex flex-col gap-3 border-t border-border pt-5 font-mono text-[12px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span className="flex flex-wrap items-center gap-2">
              <span className="live-dot size-1.5 rounded-full bg-emerald-accent" />
              {clients.length ? <>used from {clients.map((c) => c.name).join(", ")}</> : "live counters"}
            </span>
            <Link href="/stats" className="text-emerald-accent hover:underline">
              See it all at /stats →
            </Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

/* ---------------------------------------------------------------- next + CTA */

const NEXT = [
  { k: "Push", t: "Alerts to your agent", d: "nort tells your agent when a token's risk changes, so it stops asking." },
  { k: "Pay per call", t: "x402", d: "Agents pay for each check on their own, no account needed." },
  { k: "Venues", t: "Ondo, Backpack and more", d: "More places tokenized stocks trade, checked the same way." },
  { k: "History", t: "History bands", d: "How today's price and drift compare with the token's own past." },
];

export function ComingNext() {
  return (
    <section aria-labelledby="next-title" className="mx-auto w-full max-w-[1260px] px-4 pb-24 sm:px-6 lg:px-8">
      <Reveal>
        <span className="eyebrow-line !text-[var(--amber-accent)]">Coming next</span>
      </Reveal>
      <Reveal delay={80}>
        <h2 id="next-title" className="h-sec mt-5 text-foreground">
          Where nort <span className="h-serif">goes next.</span>
        </h2>
      </Reveal>
      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {NEXT.map((n, k) => (
          <Reveal key={n.k} delay={k * 80}>
            <div className="h-full rounded-[20px] border border-dashed border-border-strong p-6">
              <div className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-[var(--amber-accent)]">{n.k}</div>
              <h3 className="font-display mt-3 text-[21px] font-semibold tracking-[-0.03em] text-foreground">{n.t}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">{n.d}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

export function FinalCta() {
  const mascots: MascotName[] = ["price", "peg", "nortai", "liquidity", "market"];
  return (
    <section aria-labelledby="cta-title" className="relative overflow-hidden px-4 py-28 text-center sm:py-36">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_50%_60%,rgba(25,211,143,.16),transparent_70%)]" aria-hidden="true" />
      <div className="relative">
        <div className="flex items-end justify-center gap-1" aria-hidden="true">
          {mascots.map((m, k) => (
            <div key={m} className="anim-bob" style={{ animationDelay: `${-k}s` }}>
              <Mascot name={m} size={m === "nortai" ? 120 : 96} decorative className={m === "nortai" ? "h-auto w-[92px] sm:w-[104px]" : "h-auto w-[64px] sm:w-[80px]"} />
            </div>
          ))}
        </div>
        <Reveal>
          <h2 id="cta-title" className="h-hero mx-auto mt-8 max-w-[900px] text-foreground">
            Check <span className="h-serif text-[var(--mint)]">before</span> every trade.
          </h2>
        </Reveal>
        <Reveal delay={120}>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <a href="#for-agents" className="group inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground shadow-[0_12px_40px_-12px_rgba(25,211,143,.8)] transition-transform hover:-translate-y-0.5">
              Plug in your agent <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </a>
            <a href="#council" className="inline-flex h-12 items-center gap-2 rounded-full border border-border-strong px-6 text-[15px] font-medium text-foreground transition-colors hover:bg-muted">
              <ShieldCheck className="size-4" aria-hidden="true" /> Run the council
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
