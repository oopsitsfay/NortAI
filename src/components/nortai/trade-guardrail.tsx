"use client";

// The pre-trade guardrail, as a section on the home page: pick a token, a side and a size, and the council
// answers allow, caution or block, sealed in a signed record. The same call trading agents make over the
// API (POST /v1/council/check-trade) and MCP (check_trade).
import { useState } from "react";
import { Anchor, CheckCircle2, ExternalLink, Loader2, ShieldAlert, ShieldCheck, ShieldX, XCircle } from "lucide-react";
import type { CouncilVerification } from "@/council/record";
import type { TradeAction, TradeReason, TradeSide } from "@/council/trade-gate";
import { describeError, nortaiApi, shortHash, type TradeCheckResponse } from "@/lib/nortai-client";
import { cn } from "@/lib/utils";
import { Mascot, type MascotName } from "./mascot";
import { Reveal } from "./motion";
import { TokenSearch, useStockTokens } from "./token-picker";

const PRESETS = [100, 1_000, 10_000, 50_000];

const ACTION_STYLE: Record<TradeAction, { label: string; Icon: typeof ShieldCheck; box: string; pill: string }> = {
  allow: { label: "Allow", Icon: ShieldCheck, box: "border-emerald-border bg-emerald-soft", pill: "bg-emerald-accent text-white" },
  caution: { label: "Caution", Icon: ShieldAlert, box: "border-amber-border bg-amber-soft", pill: "bg-amber-accent text-white" },
  block: { label: "Block", Icon: ShieldX, box: "border-crimson-border bg-crimson-soft", pill: "bg-crimson-accent text-white" },
};

const TONE_DOT: Record<TradeReason["tone"], string> = {
  clear: "bg-emerald-accent",
  caution: "bg-amber-accent",
  no_data: "bg-muted-foreground/50",
  problem: "bg-crimson-accent",
};

const SOURCE: Record<TradeReason["source"], { label: string; mascot: MascotName }> = {
  price: { label: "Price", mascot: "price" },
  peg: { label: "Peg", mascot: "peg" },
  liquidity: { label: "Liquidity", mascot: "liquidity" },
  market: { label: "Market", mascot: "market" },
  size: { label: "Trade size", mascot: "nortai" },
};

function money(n: number | null, dp = 2): string {
  if (n === null) return "–";
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e4) return `$${Math.round(n / 1e3)}k`;
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: dp })}`;
}

export function TradeGuardrail() {
  const tokens = useStockTokens();
  const [symbol, setSymbol] = useState("NVDA");
  const [side, setSide] = useState<TradeSide>("buy");
  const [amount, setAmount] = useState("1000");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<TradeCheckResponse | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState<CouncilVerification | null>(null);
  const [tab, setTab] = useState<"api" | "mcp">("api");

  const amountNum = Number(amount);
  const amountOk = Number.isFinite(amountNum) && amountNum >= 1 && amountNum <= 10_000_000;
  const tokenName = tokens.find((t) => t.ticker === symbol)?.name;

  const ask = async () => {
    if (!amountOk) return;
    setBusy(true);
    setError(null);
    setVerified(null);
    try {
      setRes(await nortaiApi.checkTrade({ symbol, side, amount_usd: amountNum }));
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!res) return;
    setVerifying(true);
    try {
      setVerified(await nortaiApi.verifyCouncil(res.run));
    } catch (err) {
      setError(describeError(err));
    } finally {
      setVerifying(false);
    }
  };

  const body = JSON.stringify({ symbol: `${symbol}x`, side, amount_usd: amountOk ? amountNum : 1000 });
  const snippet =
    tab === "api"
      ? `curl -X POST https://<this-site>/v1/council/check-trade \\\n  -H "content-type: application/json" \\\n  -d '${body}'`
      : `// MCP tool, from any agent connected to nortAI\ncheck_trade(${body.replace(/"(\w+)":/g, "$1: ")})`;

  return (
    <section id="guardrail" aria-labelledby="guardrail-title" className="scroll-mt-24">
      <Reveal className="max-w-[680px]">
        <div className="type-eyebrow">For agents · pre-trade guardrail</div>
        <h2 id="guardrail-title" className="type-title mt-2 text-foreground">
          Ask the council before you trade.
        </h2>
        <p className="type-body mt-3">
          A trading agent says what it wants to do. The council checks that token fresh, asks Jupiter how far a trade
          of that size would move the price, and answers allow, caution or block, with the reasons. The answer is sealed in
          a signed record the agent can keep as proof.
        </p>
      </Reveal>

      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        {/* The request */}
        <Reveal className="min-w-0 lg:col-span-5">
          <div className="flex h-full flex-col gap-4 rounded-2xl border border-border bg-card p-5">
            <div>
              <div className="type-eyebrow !text-[11px]">Token</div>
              <div className="mt-1.5">
                {picking ? (
                  <TokenSearch
                    tokens={tokens}
                    autoFocus
                    onPick={(t) => {
                      setSymbol(t);
                      setRes(null);
                    }}
                    onClose={() => setPicking(false)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setPicking(true)}
                    className="flex h-9 w-full items-center gap-2 rounded-lg border border-border-strong bg-card px-2.5 text-left text-[13px] hover:bg-muted cursor-pointer"
                  >
                    <span className="font-mono font-semibold text-foreground">{symbol}x</span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{tokenName ?? "on Solana"}</span>
                    <span className="text-[12px] text-muted-foreground">Change</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="type-eyebrow !text-[11px]">Side</div>
                <div className="mt-1.5 grid grid-cols-2 rounded-lg border border-border bg-surface p-0.5" role="radiogroup" aria-label="Side">
                  {(["buy", "sell"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={side === s}
                      onClick={() => {
                        setSide(s);
                        setRes(null);
                      }}
                      className={cn(
                        "h-8 rounded-md text-[13px] font-medium capitalize transition-colors cursor-pointer",
                        side === s ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <label className="block">
                <span className="type-eyebrow !text-[11px]">Amount (USD)</span>
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value.replace(/[^0-9.]/g, ""));
                    setRes(null);
                  }}
                  aria-invalid={!amountOk}
                  className="mt-1.5 h-9 w-full rounded-lg border border-border-strong bg-card px-2.5 font-mono text-[13px] text-foreground outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setAmount(String(p));
                    setRes(null);
                  }}
                  className={cn(
                    "rounded-md border px-2 py-0.5 font-mono text-[12px] cursor-pointer",
                    amountNum === p ? "border-foreground text-foreground" : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {money(p, 0)}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void ask()}
              disabled={busy || !amountOk}
              className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[14px] font-medium text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:opacity-60 cursor-pointer"
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="size-4" aria-hidden="true" />}
              {busy ? "The council is checking…" : "Check this trade"}
            </button>

            {/* What an agent would send */}
            <div className="mt-auto overflow-hidden rounded-xl border border-border bg-primary text-primary-foreground">
              <div className="flex border-b border-white/10 text-[12px]" role="tablist" aria-label="How agents call it">
                {(["api", "mcp"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                    className={cn("px-3 py-2 font-mono uppercase cursor-pointer", tab === t ? "text-white" : "text-white/50 hover:text-white/80")}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <pre className="overflow-x-auto p-3 font-mono text-[11.5px] leading-relaxed text-white/85">{snippet}</pre>
            </div>
          </div>
        </Reveal>

        {/* The answer */}
        <Reveal delay={80} className="min-w-0 lg:col-span-7">
          <div className="h-full rounded-2xl border border-border bg-card p-5" aria-live="polite" aria-busy={busy}>
            {error && <p className="mb-3 rounded-xl border border-crimson-border bg-crimson-soft px-4 py-3 text-[13.5px] text-foreground">{error}</p>}
            {!res ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 text-center">
                <Mascot name="nortai" size={96} decorative className={cn("h-auto w-[84px]", busy ? "animate-pulse" : "anim-bob")} />
                <p className="max-w-[320px] text-[13.5px] text-muted-foreground">
                  {busy
                    ? "Five agents are reading fresh CoinGecko data for this token…"
                    : "Pick a token and a size, then check the trade. Try $50k on a small token to see a block."}
                </p>
              </div>
            ) : (
              <Answer res={res} verified={verified} verifying={verifying} onVerify={() => void verify()} />
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Answer({
  res,
  verified,
  verifying,
  onVerify,
}: {
  res: TradeCheckResponse;
  verified: CouncilVerification | null;
  verifying: boolean;
  onVerify: () => void;
}) {
  const a = ACTION_STYLE[res.action];
  const e = res.estimate;
  return (
    <div key={res.run_id} className="anim-rise">
      <div className={cn("rounded-xl border p-4", a.box)}>
        <div className="flex items-center gap-2.5">
          <span className={cn("inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-semibold uppercase tracking-wide", a.pill)}>
            <a.Icon className="size-4" aria-hidden="true" />
            {a.label}
          </span>
          <span className="font-mono text-[13px] text-foreground">
            {res.intent.side} {money(res.intent.amount_usd, 0)} of {res.intent.symbol}x
          </span>
        </div>
        <p className="mt-2.5 text-[14.5px] leading-snug text-foreground">{res.line}</p>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
        {[
          [
            e.price_impact_source === "jupiter" ? "Price impact · Jupiter" : e.price_impact_source === "pool_estimate" ? "Price impact · estimate" : "Price impact",
            e.price_impact_pct === null ? "unknown" : `≈ ${e.price_impact_pct}%`,
          ],
          [res.intent.side === "buy" ? "You'd get" : "You'd sell", e.token_amount === null ? "–" : `≈ ${e.token_amount.toLocaleString("en-US", { maximumFractionDigits: 4 })}`],
          ["Pool depth", money(e.pool_reserve_usd)],
          ["Quoted price", money(e.quoted_price_usd)],
        ].map(([k, v]) => (
          <div key={k} className="bg-card p-3">
            <dt className="text-[11.5px] text-muted-foreground">{k}</dt>
            <dd className="mt-0.5 font-mono text-[14px] font-semibold text-foreground">{v}</dd>
          </div>
        ))}
      </dl>

      <ul className="mt-4 space-y-2">
        {res.reasons.map((r, i) => (
          <li key={`${r.source}-${i}`} className="anim-rise flex items-center gap-2.5 text-[13px]" style={{ animationDelay: `${i * 70}ms` }}>
            <Mascot name={SOURCE[r.source].mascot} size={24} decorative className="size-6 shrink-0" />
            <span className="w-[76px] shrink-0 text-[12px] font-medium text-muted-foreground">{SOURCE[r.source].label}</span>
            <span className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT[r.tone])} aria-hidden="true" />
            <span className="min-w-0 text-foreground">{r.text}</span>
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1 font-mono text-[11.5px] text-muted-foreground">
          <div>
            run {shortHash(res.run_id, 8, 4)} · head {shortHash(res.head_hash)}
            {res.signer ? ` · signed by ${shortHash(res.signer)}` : " · unsigned"}
          </div>
          {res.anchor && (
            <a href={res.anchor.explorer_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-foreground hover:underline">
              <Anchor className="size-3" aria-hidden="true" /> anchored on Solana · tx {shortHash(res.anchor.tx_signature, 6, 6)}
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          )}
        </div>
        <button
          type="button"
          onClick={onVerify}
          disabled={verifying}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border-strong bg-card px-3 text-[13px] font-medium text-foreground hover:bg-muted disabled:opacity-60 cursor-pointer"
        >
          {verifying ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <ShieldCheck className="size-3.5" aria-hidden="true" />}
          Verify this answer
        </button>
      </div>
      {verified && (
        <p className="anim-rise mt-3 flex items-start gap-1.5 text-[13px] text-foreground">
          {verified.valid ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-accent" aria-hidden="true" />
          ) : (
            <XCircle className="mt-0.5 size-4 shrink-0 text-crimson-accent" aria-hidden="true" />
          )}
          {verified.valid
            ? `Checks out: ${verified.checks.length} checks passed, including a re-run of the agents and of this answer${verified.anchor?.status === "confirmed" ? ", and the Solana anchor" : ""}.`
            : `Doesn't check out: ${verified.checks
                .filter((c) => !c.passed)
                .map((c) => c.name)
                .join(", ")}.`}
        </p>
      )}
    </div>
  );
}
