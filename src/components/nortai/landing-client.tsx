"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { VerificationReport } from "@/core/proof";
import { buildVerdict } from "@/core/verdict";
import type { AssetStateEvidence } from "@/schema/types";
import {
  describeError,
  extractAssetSummary,
  formatBps,
  formatUsd,
  nortaiApi,
  shortHash,
  type SessionResponse,
} from "@/lib/nortai-client";
import { getTokenBrand } from "@/lib/token-branding";
import { cn } from "@/lib/utils";
import { AccentDot, GlassPanel, SectionHeader } from "./glass";
import { SessionTimeline } from "./session-timeline";
import { StatusBadge, signalToTone } from "./status-badge";
import { StockTokenAvatar } from "./token-avatar";
import { VerdictLine } from "./verdict-line";

const HERO_SYMBOLS = ["GOOGL", "NVDA", "TSLA", "ANT"] as const;
const LEDGER_SYMBOLS = ["GOOGL", "NVDA", "TSLA", "AAPL", "MSFT"] as const;

export interface LandingInitialData {
  signer: string | null;
  totalAssets: number;
  withFeeds: number;
  session: SessionResponse | null;
  initialHeroPkg: AssetStateEvidence | null;
}

export function LandingClient({ initial }: { initial: LandingInitialData }) {
  const [selectedSymbol, setSelectedSymbol] = useState<string>("GOOGL");
  const [heroPkg, setHeroPkg] = useState<AssetStateEvidence | null>(
    initial.initialHeroPkg,
  );
  const [heroLoading, setHeroLoading] = useState(!initial.initialHeroPkg);
  const [heroVerify, setHeroVerify] = useState<VerificationReport | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  // Only the newest hero request may update the card.
  const heroSeq = useRef(0);

  const [ledgerPkgs, setLedgerPkgs] = useState<AssetStateEvidence[]>(
    initial.initialHeroPkg ? [initial.initialHeroPkg] : [],
  );
  const [ledgerLoading, setLedgerLoading] = useState(true);

  const [snippetTab, setSnippetTab] = useState<"mcp" | "curl" | "verify">(
    "mcp",
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [origin, setOrigin] = useState("https://nortai.vercel.app");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (initial.initialHeroPkg) return;
    const seq = ++heroSeq.current;
    setHeroLoading(true);
    nortaiApi
      .getAssetState("GOOGL")
      .then((pkg) => {
        if (seq === heroSeq.current) setHeroPkg(pkg);
      })
      .catch((err) => {
        if (seq === heroSeq.current) setHeroError(describeError(err));
      })
      .finally(() => {
        if (seq === heroSeq.current) setHeroLoading(false);
      });
  }, [initial.initialHeroPkg]);

  useEffect(() => {
    let active = true;
    setLedgerLoading(true);
    nortaiApi
      .getAssetStates([...LEDGER_SYMBOLS])
      .then((res) => {
        if (!active) return;
        const items = Array.isArray(res.items) ? res.items : [];
        if (items.length > 0) setLedgerPkgs(items);
      })
      .catch((err) => {
        if (active) setLedgerError(describeError(err));
      })
      .finally(() => {
        if (active) setLedgerLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectHero = async (sym: string) => {
    const seq = ++heroSeq.current;
    setSelectedSymbol(sym);
    setHeroVerify(null);
    setVerifyError(null);
    setHeroError(null);
    const cached = ledgerPkgs.find(
      (p) => p.asset_identity.symbol?.toUpperCase() === sym,
    );
    if (cached) {
      setHeroPkg(cached);
      setHeroLoading(false);
      return;
    }
    // Clear the previous token so its numbers never show under this ticker.
    setHeroPkg(null);
    setHeroLoading(true);
    try {
      const pkg = await nortaiApi.getAssetState(sym);
      if (seq === heroSeq.current) setHeroPkg(pkg);
    } catch (err) {
      if (seq === heroSeq.current) setHeroError(describeError(err));
    } finally {
      if (seq === heroSeq.current) setHeroLoading(false);
    }
  };

  const handleHeroVerify = async () => {
    if (!heroPkg) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const rep = await nortaiApi.verifyEvidence(heroPkg, { onchain: true });
      setHeroVerify(rep);
    } catch (err) {
      setVerifyError(describeError(err));
    } finally {
      setVerifying(false);
    }
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const summary = heroPkg ? extractAssetSummary(heroPkg) : null;
  const heroVerdict = heroPkg ? buildVerdict(heroPkg) : null;
  const primaryFeed = summary?.feeds[0] ?? null;
  const passedChecks = heroVerify
    ? heroVerify.checks.filter((c) => c.passed).length
    : 0;

  const snippets: Record<"mcp" | "curl" | "verify", string> = {
    mcp: JSON.stringify(
      {
        mcpServers: {
          nortai: {
            command: "npx",
            args: ["tsx", "src/mcp/server.ts"],
            env: {
              ROBINHOOD_RPC_URL: "https://rpc.mainnet.chain.robinhood.com",
            },
          },
        },
      },
      null,
      2,
    ),
    curl: `curl -s ${origin}/v1/assets/GOOGL/state | jq '{
  symbol: .asset_identity.symbol,
  session: .session.end_user_clock.name,
  normalised_mid: (.derivations[] | select(.id=="drv_rhj_normalised_token_mid") | .value),
  content_hash: .evidence.content_hash
}'`,
    verify: `# Zero-trust offline + on-chain block anchor re-verification
curl -sf ${origin}/v1/assets/GOOGL/state | \\
  npm run verify -- - --onchain \\
  --expected-signer ${initial.signer ?? "0xef798856DD386654Ad74181d981FDB644Dc4FE29"}`,
  };

  const showInReceipt = (sym: string) => {
    void handleSelectHero(sym);
    document
      .getElementById("proof-receipt")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const stamp = heroVerify
    ? heroVerify.valid
      ? {
          tone: "emerald" as const,
          text: `Verified on-chain · ${passedChecks}/${heroVerify.checks.length}`,
        }
      : {
          tone: "crimson" as const,
          text: `Failed · ${passedChecks}/${heroVerify.checks.length} checks passed`,
        }
    : verifyError
      ? { tone: "amber" as const, text: "Check couldn't run" }
      : { tone: "neutral" as const, text: "Signed · not yet checked" };

  const stampClass = {
    emerald: "border-emerald-border text-emerald-accent bg-emerald-soft",
    crimson: "border-crimson-border text-crimson-accent bg-crimson-soft",
    amber: "border-amber-border text-amber-accent bg-amber-soft",
    neutral: "border-border-strong text-muted-foreground bg-card",
  }[stamp.tone];

  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 pt-10 pb-16 sm:px-6 sm:pt-14 lg:px-8 space-y-8 sm:space-y-10">
      {/* ================================================================
          1 · HERO: what NortAI is, beside a live proof receipt
         ================================================================ */}
      <section
        aria-labelledby="hero-title"
        className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12"
      >
        <div className="lg:col-span-6 min-w-0 space-y-6">
          <div className="type-eyebrow">Live on Robinhood Chain · chain 4663</div>
          <h1 id="hero-title" className="type-display text-foreground">
            The{" "}
            <span className="font-editorial font-normal tracking-[-0.015em] text-emerald-accent">
              verifiable
            </span>{" "}
            truth layer for AI agents in finance
            <AccentDot />
          </h1>
          <p className="type-lede max-w-[520px]">
            <strong className="font-semibold text-foreground">NortAI</strong>{" "}
            builds session-aware, cryptographically signed market data for
            autonomous agents, trading bots and builders, starting live with
            Stock Tokens on Robinhood Chain.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/explorer"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground shadow-sm hover:opacity-90 transition-opacity"
            >
              Explore live proofs
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <a
              href="#roadmap"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card/85 px-6 text-[14px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors"
            >
              See what’s coming
            </a>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-6 sm:grid-cols-4">
            {[
              { k: "Network", v: "Chain 4663" },
              {
                k: "Coverage",
                v: `${initial.withFeeds} / ${initial.totalAssets}`,
              },
              { k: "Proof spec", v: "EIP-712", accent: true },
              { k: "Access", v: "Open · $NORT" },
            ].map((item) => (
              <div key={item.k}>
                <dt className="type-eyebrow">{item.k}</dt>
                <dd
                  className={cn(
                    "mt-1 font-mono text-[15px] font-semibold tabular-nums",
                    item.accent ? "text-emerald-accent" : "text-foreground",
                  )}
                >
                  {item.v}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Live proof receipt */}
        <div className="lg:col-span-6 min-w-0">
          <article
            id="proof-receipt"
            aria-label={`Live proof receipt for ${summary?.symbol ?? selectedSymbol}`}
            aria-busy={heroLoading}
            className="card-elevated rounded-3xl p-5 sm:p-7 scroll-mt-24"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {HERO_SYMBOLS.map((sym) => {
                const b = getTokenBrand(sym);
                const active = selectedSymbol === sym;
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => handleSelectHero(sym)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full px-3 font-mono text-[12px] font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-foreground text-background"
                        : "bg-muted text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span
                      className="size-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: b.color }}
                      aria-hidden="true"
                    />
                    {sym}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <StockTokenAvatar
                  symbol={summary?.symbol ?? selectedSymbol}
                  contract={summary?.contract}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[17px] font-semibold tracking-tight text-foreground">
                      {summary?.symbol ?? selectedSymbol}
                    </span>
                    <StatusBadge
                      tone={
                        summary
                          ? signalToTone(summary.identityStatus)
                          : heroError
                            ? "crimson"
                            : "neutral"
                      }
                    >
                      {summary
                        ? summary.identityStatus
                        : heroError
                          ? "unavailable"
                          : "loading"}
                    </StatusBadge>
                  </div>
                  <div className="text-[13px] text-muted-foreground truncate max-w-[240px] sm:max-w-[300px]">
                    {summary?.name ?? "Robinhood Chain Stock Token"}
                  </div>
                </div>
              </div>
              <span
                aria-live="polite"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em]",
                  stampClass,
                )}
              >
                {stamp.tone === "crimson" ? (
                  <XCircle className="size-3.5" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                )}
                {stamp.text}
              </span>
            </div>

            <div className="mt-5 flex items-baseline gap-2.5">
              <span className="font-mono text-[36px] font-semibold tracking-[-0.03em] text-foreground tabular-nums sm:text-[42px]">
                {heroLoading || !summary ? "—" : formatUsd(summary.normalisedMid)}
              </span>
              <span className="font-mono text-[12px] text-muted-foreground">
                USD · normalised
              </span>
            </div>

            {heroVerdict && !heroLoading && (
              <VerdictLine verdict={heroVerdict} className="mt-4" />
            )}

            {heroError && (
              <div
                role="alert"
                className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-crimson-border bg-crimson-soft px-3.5 py-2.5 text-[13px] text-crimson-accent"
              >
                <span>
                  Couldn&apos;t load {selectedSymbol}. {heroError}
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectHero(selectedSymbol)}
                  className="inline-flex h-8 items-center rounded-full border border-crimson-border bg-card px-3 font-mono text-[12px] font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  Try again
                </button>
              </div>
            )}

            <dl className="mt-5 grid grid-cols-2 border-y border-border font-mono text-[12px]">
              <div className="py-3.5 pr-3">
                <dt className="text-muted-foreground">Basis vs Chainlink</dt>
                <dd className="mt-1 text-[14px] font-semibold text-foreground tabular-nums">
                  {primaryFeed
                    ? primaryFeed.multiplierAdjusted === "unverified"
                      ? "unverified basis"
                      : formatBps(primaryFeed.diffBps)
                    : "—"}
                </dd>
              </div>
              <div className="border-l border-border py-3.5 pl-4">
                <dt className="text-muted-foreground">uiMultiplier()</dt>
                <dd className="mt-1 text-[14px] font-semibold text-foreground tabular-nums truncate">
                  {summary?.multiplier ? `${summary.multiplier}×` : "—"}
                </dd>
              </div>
              <div className="border-t border-border py-3.5 pr-3">
                <dt className="text-muted-foreground">Anchor block</dt>
                <dd className="mt-1 text-[14px] font-semibold text-foreground tabular-nums">
                  {summary?.blockNumber ? `#${summary.blockNumber}` : "—"}
                </dd>
              </div>
              <div className="border-l border-t border-border py-3.5 pl-4 min-w-0">
                <dt className="text-muted-foreground">Content hash</dt>
                <dd className="mt-1">
                  <button
                    type="button"
                    onClick={() =>
                      summary?.contentHash &&
                      copyText("hash", summary.contentHash)
                    }
                    aria-label="Copy proof content hash"
                    className="inline-flex max-w-full items-center gap-1.5 text-[14px] font-semibold text-foreground hover:text-emerald-accent transition-colors cursor-pointer"
                  >
                    <span className="truncate">
                      {shortHash(summary?.contentHash, 8, 4)}
                    </span>
                    {copiedId === "hash" ? (
                      <Check className="size-3.5 shrink-0 text-emerald-accent" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    )}
                  </button>
                </dd>
              </div>
            </dl>

            {heroVerify && (
              <ul className="mt-4 space-y-1.5 font-mono text-[12px]">
                {heroVerify.checks.map((c) => (
                  <li key={c.name} className="flex items-center justify-between gap-3">
                    <span className="truncate text-foreground">{c.name}</span>
                    <span
                      className={cn(
                        "shrink-0 font-semibold",
                        c.passed ? "text-emerald-accent" : "text-crimson-accent",
                      )}
                    >
                      {c.passed ? "PASS" : "FAIL"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {verifyError && (
              <p role="alert" className="mt-4 text-[13px] text-crimson-accent">
                Couldn&apos;t run the check. {verifyError}
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={verifying || !heroPkg}
                onClick={handleHeroVerify}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-[13.5px] font-medium text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
              >
                {verifying ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                )}
                {verifying ? "Checking…" : "Verify on-chain"}
              </button>
              <Link
                href={`/explorer?symbol=${encodeURIComponent(selectedSymbol)}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-[13.5px] font-medium text-foreground hover:border-border-strong transition-colors"
              >
                Full proof
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* ================================================================
          2 · LIVE TOKEN LEDGER: session clocks + mainnet token table
         ================================================================ */}
      <GlassPanel id="live" aria-labelledby="live-title">
        <SectionHeader
          id="live-title"
          eyebrow="Live on Robinhood Chain"
          title={
            <>
              Live token ledger
              <AccentDot />
            </>
          }
          description="Every row is a signed proof read from mainnet. Pick a token to load it into the receipt above, or open its full proof."
          action={
            <Link
              href="/explorer"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card/85 px-4 text-[13.5px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors"
            >
              Browse all {initial.totalAssets} tokens
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          }
        />

        <div className="mt-8 overflow-hidden rounded-2xl border border-border bg-card/85">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <caption className="sr-only">
                Live Robinhood Chain Stock Token states with their proofs
              </caption>
              <thead>
                <tr className="border-b border-border font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap">
                  <th scope="col" className="px-5 py-3 font-medium">Token</th>
                  <th scope="col" className="px-3 py-3 font-medium text-right">Price (USD)</th>
                  <th scope="col" className="px-3 py-3 font-medium text-right">Basis</th>
                  <th scope="col" className="px-3 py-3 font-medium">Corporate action</th>
                  <th scope="col" className="px-3 py-3 font-medium">Block</th>
                  <th scope="col" className="px-5 py-3 font-medium text-right">Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-[14px]">
                {ledgerPkgs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      role={ledgerLoading ? "status" : "alert"}
                      className="px-5 py-10 text-center text-[14px] text-muted-foreground"
                    >
                      {ledgerLoading
                        ? "Loading live Robinhood Chain mainnet states…"
                        : `Couldn't load live token states. ${ledgerError ?? "Try again in a moment."}`}
                    </td>
                  </tr>
                ) : (
                  ledgerPkgs.map((pkg) => {
                    const s = extractAssetSummary(pkg);
                    const f = s.feeds[0];
                    const sym = s.symbol ?? "";
                    const inReceipt = sym.toUpperCase() === selectedSymbol;
                    return (
                      <tr
                        key={sym}
                        className={cn(
                          "transition-colors",
                          inReceipt ? "bg-emerald-soft/40" : "hover:bg-muted/40",
                        )}
                      >
                        <th scope="row" className="px-5 py-3.5 text-left font-normal">
                          <button
                            type="button"
                            onClick={() => showInReceipt(sym.toUpperCase())}
                            aria-pressed={inReceipt}
                            aria-label={`Show ${sym} in the proof receipt`}
                            className="flex items-center gap-3 text-left cursor-pointer"
                          >
                            <StockTokenAvatar
                              symbol={s.symbol}
                              contract={s.contract}
                              size="sm"
                            />
                            <span className="min-w-0">
                              <span className="block font-semibold text-foreground">
                                {s.symbol}
                              </span>
                              <span className="block text-[12px] text-muted-foreground truncate max-w-[160px]">
                                {s.name}
                              </span>
                            </span>
                          </button>
                        </th>
                        <td className="px-3 py-3.5 text-right font-mono font-medium text-foreground tabular-nums whitespace-nowrap">
                          {formatUsd(s.normalisedMid)}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono text-[13px] tabular-nums whitespace-nowrap">
                          {f ? (
                            f.multiplierAdjusted === "unverified" ? (
                              <span className="text-amber-accent">unverified</span>
                            ) : (
                              <span className="text-foreground">{formatBps(f.diffBps)}</span>
                            )
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <StatusBadge tone={signalToTone(s.corporateActionStatus)}>
                            {s.corporateActionStatus}
                          </StatusBadge>
                        </td>
                        <td className="px-3 py-3.5 font-mono text-[13px] text-muted-foreground tabular-nums whitespace-nowrap">
                          {s.blockNumber ? `#${s.blockNumber}` : "—"}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <Link
                            href={`/explorer?symbol=${encodeURIComponent(sym)}`}
                            aria-label={`Open the full ${sym} proof`}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 font-mono text-[12px] font-medium text-foreground whitespace-nowrap hover:border-border-strong transition-colors"
                          >
                            {shortHash(s.contentHash, 6, 4)}
                            <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-card/70">
          <SessionTimeline initialSession={initial.session} frameless />
        </div>
      </GlassPanel>

      {/* ================================================================
          3 · HOW IT WORKS: why bare prices fail, what agents get, models
         ================================================================ */}
      <GlassPanel id="how-it-works" aria-labelledby="how-title">
        <SectionHeader
          id="how-title"
          eyebrow="How it works"
          title={
            <>
              On-chain markets run 24/7. Traditional market data breaks
              <AccentDot />
            </>
          }
          description="Tokenized stocks trade every hour of the week, while US equities, Chainlink 24/5 feeds, corporate-action multipliers and mint/burn windows all keep different schedules. NortAI turns raw on-chain state and oracle feeds into signed evidence, so people and agents know the exact market state, which clock is active, and how every number was derived."
        />

        <div className="mt-10 grid gap-10 lg:grid-cols-12">
          <ol className="lg:col-span-5 min-w-0 space-y-6">
            {[
              {
                title: "Three clocks tracked independently",
                body: "Robinhood end-user hours, Chainlink 24/5 sessions and European mint/burn windows are computed separately, so gaps like 04:00–07:00 ET are flagged automatically.",
              },
              {
                title: "Every response ships with a receipt",
                body: "Raw payloads are hashed with keccak256, on-chain reads are pinned to one Multicall3 block, math runs in exact 18-decimal BigInt, and packages are EIP-712 signed.",
              },
              {
                title: "Read-only, zero custody",
                body: "NortAI never holds funds, executes trades or gives financial advice. It is open verification infrastructure for any wallet, bot or AI stack.",
              },
            ].map((item, i) => (
              <li key={item.title} className="flex gap-4">
                <span className="mt-0.5 font-mono text-[12px] font-semibold text-emerald-accent">
                  0{i + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="type-heading text-foreground">{item.title}</h3>
                  <p className="type-body mt-1.5">{item.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="lg:col-span-7 min-w-0 space-y-5">
            <div>
              <h3 className="type-heading text-foreground">
                What AI agents get out of the box
              </h3>
              <p className="type-body mt-1.5">
                Point any agent at{" "}
                <a href="/llms.txt" className="font-mono text-foreground underline-offset-4 hover:underline">
                  /llms.txt
                </a>{" "}
                or the MCP server. It gets five ready tools, safety flags it can
                act on, and proofs it can re-check without trusting NortAI.
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl bg-[#0b1012] text-[#e6f0ee]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
                <div className="flex flex-wrap gap-1" role="group" aria-label="Code example">
                  {(
                    [
                      { id: "mcp", label: "MCP server" },
                      { id: "curl", label: "REST API" },
                      { id: "verify", label: "CLI verify" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSnippetTab(t.id)}
                      aria-pressed={snippetTab === t.id}
                      className={cn(
                        "rounded-full px-3 py-1.5 font-mono text-[12px] font-medium transition-colors cursor-pointer",
                        snippetTab === t.id
                          ? "bg-white text-[#0b1012]"
                          : "text-[#9bb0ad] hover:bg-white/10 hover:text-white",
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => copyText(snippetTab, snippets[snippetTab])}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 font-mono text-[12px] text-[#cbd5e1] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  {copiedId === snippetTab ? (
                    <Check className="size-3.5 text-[#34d399]" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3.5" aria-hidden="true" />
                  )}
                  {copiedId === snippetTab ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="w-full max-w-full overflow-x-auto">
                <pre className="p-5 font-mono text-[12.5px] leading-relaxed whitespace-pre">
                  <code>{snippets[snippetTab]}</code>
                </pre>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-border pt-8">
          <h3 className="type-heading text-foreground">
            Deterministic math first. AI models second.
          </h3>
          <p className="type-body mt-1.5 max-w-[720px]">
            NortAI never asks a language model to calculate a price. Models only
            read proofs that are already verified, and their output stays in a
            separate interpretation slot.
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              {
                name: "Deterministic proof engine",
                status: "Live now",
                tone: "emerald" as const,
                body: "Multiplier normalisation, three-clock sessions, basis math and EIP-712 sealing. Reproducible offline.",
              },
              {
                name: "Confidential explanations",
                status: "Ready to activate",
                tone: "amber" as const,
                body: "Optional plain-English summaries from a model running in a confidential GPU enclave, each with a signed receipt. Never changes observations.",
              },
              {
                name: "Specialised risk models",
                status: "Coming next",
                tone: "neutral" as const,
                body: "Anomaly and liquidity models and TEE-signed agent transcripts, funded by $NORT protocol fees.",
              },
            ].map((m) => (
              <div key={m.name} className="rounded-2xl border border-border bg-card/70 p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[15px] font-semibold text-foreground">{m.name}</span>
                  <StatusBadge tone={m.tone}>{m.status}</StatusBadge>
                </div>
                <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                  {m.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </GlassPanel>

      {/* ================================================================
          4 · WHAT'S NEXT: roadmap, $NORT access, film, start verifying
         ================================================================ */}
      <GlassPanel id="roadmap" aria-labelledby="roadmap-title">
        <SectionHeader
          id="roadmap-title"
          eyebrow="What’s next"
          title={
            <>
              Where NortAI is headed next
              <AccentDot />
            </>
          }
          description="Shipping in small, verifiable milestones: public mainnet proofs first, then deeper models, enclaves and more chains, funded through $NORT."
        />

        <div className="mt-10 grid gap-10 lg:grid-cols-12">
          <ol className="lg:col-span-7 min-w-0 divide-y divide-border border-y border-border">
            {[
              {
                phase: "Phase 1",
                status: "Live",
                tone: "emerald" as const,
                title: "Verifiable Stock Token foundation",
                desc: "Live chain 4663 indexer for 212 tokens and 36 Chainlink 24/5 feeds, the three-clock session engine, EIP-712 proofs, the MCP server and the public explorer.",
              },
              {
                phase: "Phase 2",
                status: "Next",
                tone: "amber" as const,
                title: "$NORT hold-to-access and live alerts",
                desc: "Balance-based access tiers with no staking lockup, proof-linked alert bots for X and Telegram, and webhook alerts for builders.",
              },
              {
                phase: "Phase 3",
                status: "Coming",
                tone: "neutral" as const,
                title: "AI models, enclaves and agent sessions",
                desc: "Confidential explanations, anomaly and risk models, stateful agent watchlists with hash-chained transcripts, and pay-per-proof micropayments.",
              },
              {
                phase: "Phase 4",
                status: "Future",
                tone: "neutral" as const,
                title: "Multi-asset and cross-chain proofs",
                desc: "Tokenized ETFs, treasuries, pre-IPO wrappers and cross-L2 basis proofs, backed by archive RPCs and hardware signing.",
              },
            ].map((step) => (
              <li key={step.phase} className="py-5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-baseline gap-3 min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-emerald-accent">
                      {step.phase}
                    </span>
                    <h3 className="type-heading text-foreground">{step.title}</h3>
                  </div>
                  <StatusBadge tone={step.tone} dot={step.status === "Live"}>
                    {step.status}
                  </StatusBadge>
                </div>
                <p className="type-body mt-2">{step.desc}</p>
              </li>
            ))}
          </ol>

          <div className="lg:col-span-5 min-w-0">
            <h3 className="type-heading text-foreground">Access with $NORT</h3>
            <p className="type-body mt-1.5">
              Checked with a signed message and a live balance read. No staking,
              no custody.
            </p>
            <dl className="mt-5 divide-y divide-border rounded-2xl border border-border bg-card/80 px-5">
              {[
                { tier: "Free", req: "0 $NORT", detail: "30 requests/min · 5 tokens per bulk call · full explorer" },
                { tier: "Holder", req: "10,000 $NORT", detail: "180 requests/min · all 36 feed-backed tokens" },
                { tier: "Builder", req: "100,000 $NORT", detail: "600 requests/min · all 212+ tokens · webhooks" },
              ].map((row) => (
                <div key={row.tier} className="py-4">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[15px] font-semibold text-foreground">{row.tier}</dt>
                    <dd className="font-mono text-[13px] font-semibold text-emerald-accent">
                      {row.req}
                    </dd>
                  </div>
                  <dd className="mt-1 text-[13px] text-muted-foreground">{row.detail}</dd>
                </div>
              ))}
            </dl>
            <Link
              href="/developers"
              className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-medium text-foreground hover:text-emerald-accent transition-colors"
            >
              Tiers and fees for developers
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="mt-10 grid items-center gap-8 border-t border-border pt-10 lg:grid-cols-12">
          <div className="lg:col-span-5 min-w-0">
            <h3 className="type-heading text-foreground">
              See NortAI running in 20 seconds
            </h3>
            <p className="type-body mt-1.5">
              Rendered from live mainnet data: the 04:00–07:00 ET clock gap,
              multiplier normalisation, an agent connecting over MCP, and a
              tampered quote being rejected.
            </p>
          </div>
          <div className="lg:col-span-7 min-w-0">
            <video
              controls
              playsInline
              preload="metadata"
              poster="/opengraph-image"
              aria-label="20-second NortAI product walkthrough"
              className="block w-full aspect-video rounded-2xl border border-border bg-[#eef4f3]"
            >
              <source src="/media/nortai-launch-promo.mp4?v=2" type="video/mp4" />
            </video>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-6 rounded-2xl bg-primary px-6 py-7 text-primary-foreground sm:px-8 md:flex-row md:items-center">
          <div className="min-w-0">
            <h2 className="type-title">
              Don’t trust a paragraph.{" "}
              <span className="font-editorial font-normal text-[#7ee0b8]">
                Verify the proof.
              </span>
            </h2>
            <p className="mt-2 text-[15px] text-white/75">
              Inspect live Stock Tokens, test tamper detection, or connect your
              agent to /llms.txt.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/explorer"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-[14px] font-medium text-[#0a1915] hover:opacity-90 transition-opacity"
            >
              Open the explorer
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/verify"
              className="inline-flex h-11 items-center rounded-full border border-white/25 px-6 text-[14px] font-medium text-white hover:bg-white/10 transition-colors"
            >
              Verify a proof
            </Link>
            <Link
              href="/alerts"
              className="inline-flex h-11 items-center rounded-full border border-white/25 px-5 text-[14px] font-medium text-white hover:bg-white/10 transition-colors"
            >
              Live alerts
            </Link>
          </div>
        </div>
      </GlassPanel>

      {/* Clipboard toast */}
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "fixed bottom-5 right-5 z-50 rounded-full border border-border-strong bg-foreground px-4 py-2 font-mono text-[12px] text-background shadow-lg transition-opacity duration-200",
          copiedId ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        {copiedId ? "Copied to clipboard" : ""}
      </div>
    </main>
  );
}
