"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type { VerificationReport } from "@/core/proof";
import type { AssetStateEvidence } from "@/schema/types";
import {
  extractAssetSummary,
  formatBps,
  formatUsd,
  nortaiApi,
  shortHash,
  type SessionResponse,
} from "@/lib/nortai-client";
import { getTokenBrand } from "@/lib/token-branding";
import { cn } from "@/lib/utils";
import { NortAIProofPipelineDiagram } from "./diagrams";
import { SessionTimeline } from "./session-timeline";
import { StatusBadge, signalToTone } from "./status-badge";
import { StockTokenAvatar } from "./token-avatar";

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

  const [ledgerPkgs, setLedgerPkgs] = useState<AssetStateEvidence[]>(
    initial.initialHeroPkg ? [initial.initialHeroPkg] : [],
  );
  const [ledgerLoading, setLedgerLoading] = useState(true);

  const [snippetTab, setSnippetTab] = useState<"curl" | "verify" | "mcp">("curl");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [origin, setOrigin] = useState("https://nortai.vercel.app");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (initial.initialHeroPkg) return;
    setHeroLoading(true);
    nortaiApi
      .getAssetState("GOOGL")
      .then((pkg) => setHeroPkg(pkg))
      .catch(() => {})
      .finally(() => setHeroLoading(false));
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
      .catch(() => {})
      .finally(() => {
        if (active) setLedgerLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectHero = async (sym: string) => {
    setSelectedSymbol(sym);
    setHeroVerify(null);
    const cached = ledgerPkgs.find(
      (p) => p.asset_identity.symbol?.toUpperCase() === sym,
    );
    if (cached) {
      setHeroPkg(cached);
      return;
    }
    setHeroLoading(true);
    try {
      const pkg = await nortaiApi.getAssetState(sym);
      setHeroPkg(pkg);
    } catch {
      // keep previous state on transient failure
    } finally {
      setHeroLoading(false);
    }
  };

  const handleHeroVerify = async () => {
    if (!heroPkg) return;
    setVerifying(true);
    try {
      const rep = await nortaiApi.verifyEvidence(heroPkg, { onchain: true });
      setHeroVerify(rep);
    } catch {
      // ignore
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
  const primaryFeed = summary?.feeds[0] ?? null;
  const activeBrand = getTokenBrand(summary?.symbol ?? selectedSymbol);

  const snippets: Record<"curl" | "verify" | "mcp", string> = {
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
    mcp: JSON.stringify(
      {
        mcpServers: {
          nortai: {
            command: "npx",
            args: ["tsx", "src/mcp/server.ts"],
          },
        },
      },
      null,
      2,
    ),
  };

  return (
    <main className="w-full max-w-full overflow-x-clip">
      {/* ================================================================
          BAND 1: ARCHITECTURAL HERO + LIVE INTERACTIVE PROOF CARD
         ================================================================ */}
      <section className="band-hero w-full">
        <div className="mx-auto max-w-[1280px] px-5 pt-14 pb-16 sm:px-8 lg:pt-20 lg:pb-24">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-10">
            {/* Left Column */}
            <div className="lg:col-span-6 min-w-0 space-y-6">
              <h1 className="text-[40px] leading-[1.06] font-semibold tracking-[-0.035em] text-foreground sm:text-[54px] lg:text-[58px] text-balance">
                <span className="font-editorial font-normal tracking-[-0.015em] text-emerald-accent">
                  Verifiable
                </span>{" "}
                market state for Stock Tokens.
              </h1>

              <p className="max-w-[520px] text-[16px] leading-[1.65] text-muted-foreground sm:text-[17.5px]">
                Three independent trading clocks, exact 18-decimal
                corporate-action normalisation, and block-pinned EIP-712 proofs
                for Stock Tokens on Robinhood Chain — built for agents,
                protocols, and auditors.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/explorer"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-[14.5px] font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-all"
                >
                  Open Live Explorer
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="/verify"
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card/85 backdrop-blur-md px-6 text-[14.5px] font-medium text-foreground hover:bg-muted/70 hover:border-border-strong transition-all"
                >
                  Verify a Proof
                </Link>
              </div>

              {/* Quiet Live Trust Telemetry */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-6 font-mono text-[12px] text-muted-foreground tabular-nums">
                <div className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-emerald-accent" />
                  <span>
                    <strong className="font-semibold text-foreground">
                      {initial.withFeeds}
                    </strong>{" "}
                    Chainlink-fed
                  </span>
                </div>
                <div>
                  <strong className="font-semibold text-foreground">
                    {initial.totalAssets}
                  </strong>{" "}
                  Official Tokens
                </div>
                <div>
                  Chain ID{" "}
                  <strong className="font-semibold text-foreground">4663</strong>
                </div>
                <div>EIP-712 Signed</div>
              </div>
            </div>

            {/* Right Column: Live Mainnet Proof Card with Dynamic Token Brand Aura */}
            <div className="lg:col-span-6 min-w-0 relative">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-4 rounded-3xl blur-2xl opacity-75 transition-all duration-500"
                style={{
                  background: `radial-gradient(ellipse 72% 72% at 50% 45%, ${activeBrand.color}36, transparent 74%)`,
                }}
              />
              <div className="relative card-elevated rounded-2xl overflow-hidden">
                {/* Brand Color Top Accent Strip */}
                <div
                  className="h-[4px] w-full transition-colors duration-300"
                  style={{ backgroundColor: activeBrand.color }}
                />

                {/* Token Selector Header */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-surface/80 px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {HERO_SYMBOLS.map((sym) => {
                      const b = getTokenBrand(sym);
                      const active = selectedSymbol === sym;
                      return (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => handleSelectHero(sym)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[12px] font-medium transition-colors cursor-pointer",
                            active
                              ? "bg-foreground text-background"
                              : "text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          <span
                            className="size-2 rounded-full shrink-0"
                            style={{ backgroundColor: b.color }}
                          />
                          {sym}
                        </button>
                      );
                    })}
                  </div>
                  <StatusBadge
                    tone={
                      summary
                        ? signalToTone(summary.identityStatus)
                        : "neutral"
                    }
                    dot
                  >
                    {summary ? summary.identityStatus.toUpperCase() : "LOADING"}
                  </StatusBadge>
                </div>

                {/* Main Metric Readout */}
                <div className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <StockTokenAvatar
                          symbol={summary?.symbol ?? selectedSymbol}
                          contract={summary?.contract}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[15.5px] font-semibold tracking-tight text-foreground">
                              {summary?.symbol ?? selectedSymbol}
                            </span>
                            <span
                              className="inline-block size-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: activeBrand.color }}
                            />
                          </div>
                          <div className="text-[12.5px] text-muted-foreground truncate max-w-[230px] sm:max-w-[280px]">
                            {summary?.name ?? "Robinhood Chain Stock Token"}
                          </div>
                        </div>
                      </div>
                      <div className="mt-3.5 flex items-baseline gap-2.5">
                        <span className="font-mono text-[30px] font-semibold tracking-[-0.03em] text-foreground tabular-nums sm:text-[36px]">
                          {heroLoading
                            ? "—"
                            : formatUsd(summary?.normalisedMid)}
                        </span>
                        <span className="font-mono text-[12px] text-muted-foreground">
                          USD · normalised
                        </span>
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                        Chainlink Basis
                      </div>
                      <div className="mt-1 font-mono text-[14px] font-semibold text-emerald-accent tabular-nums">
                        {primaryFeed
                          ? primaryFeed.multiplierAdjusted === "unverified"
                            ? "unverified basis"
                            : formatBps(primaryFeed.diffBps)
                          : "—"}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        {primaryFeed ? primaryFeed.name : "Fetching feed"}
                      </div>
                    </div>
                  </div>

                  {/* Key Proof Rows */}
                  <div className="mt-5 divide-y divide-border border-t border-border font-mono text-[12px] sm:text-[12.5px]">
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <span className="text-muted-foreground shrink-0">Contract</span>
                      <button
                        type="button"
                        onClick={() =>
                          summary?.contract &&
                          copyText("contract", summary.contract)
                        }
                        className="inline-flex items-center gap-1.5 text-foreground hover:text-emerald-accent transition-colors cursor-pointer min-w-0 truncate"
                        title="Copy Robinhood Chain contract address"
                      >
                        <span className="truncate">
                          {shortHash(summary?.contract, 8, 6)}
                        </span>
                        {copiedId === "contract" ? (
                          <Check className="size-3.5 shrink-0 text-emerald-accent" />
                        ) : (
                          <Copy className="size-3.5 shrink-0 text-muted-foreground" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <span className="text-muted-foreground shrink-0">uiMultiplier()</span>
                      <span className="text-foreground tabular-nums text-right truncate">
                        {summary?.multiplier ?? "—"}×{" "}
                        <span className="hidden sm:inline text-muted-foreground">
                          (raw {formatUsd(summary?.rawMid)})
                        </span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <span className="text-muted-foreground shrink-0">Anchor Block</span>
                      <span className="text-foreground tabular-nums">
                        {summary?.blockNumber ? `#${summary.blockNumber}` : "—"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <span className="text-muted-foreground shrink-0">Content Hash</span>
                      <span className="text-foreground truncate">
                        {shortHash(summary?.contentHash, 10, 6)}
                      </span>
                    </div>
                  </div>

                  {/* Verification Footer Strip */}
                  <div
                    className={cn(
                      "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5",
                      heroVerify
                        ? heroVerify.valid
                          ? "border-emerald-border bg-emerald-soft"
                          : "border-crimson-border bg-crimson-soft"
                        : "border-emerald-border/70 bg-emerald-soft/60",
                    )}
                  >
                    <div className="flex items-center gap-2 font-mono text-[11.5px] sm:text-[12px]">
                      <ShieldCheck className="size-4 shrink-0 text-emerald-accent" />
                      <span className="font-medium text-emerald-accent">
                        {heroVerify
                          ? `${heroVerify.checks.filter((c) => c.passed).length}/${heroVerify.checks.length} ON-CHAIN VERIFIED`
                          : "EIP-712 SIGNED · RFC 8785"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={verifying || !heroPkg}
                        onClick={handleHeroVerify}
                        className="inline-flex h-7 items-center gap-1.5 rounded-md border border-emerald-border bg-card px-2.5 font-mono text-[11.5px] font-medium text-foreground hover:bg-muted transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {verifying ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <CheckCircle2 className="size-3 text-emerald-accent" />
                        )}
                        {verifying ? "Checking…" : "Verify On-Chain"}
                      </button>
                      <Link
                        href={`/explorer?symbol=${encodeURIComponent(selectedSymbol)}`}
                        className="inline-flex h-7 items-center gap-1 rounded-md px-2 font-mono text-[11.5px] text-muted-foreground hover:text-foreground transition-colors"
                      >
                        Inspect
                        <ArrowUpRight className="size-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          BAND 2: COOL SLATE — LIVE 24-HOUR SESSION CLOCKS
         ================================================================ */}
      <section className="band-cool border-y border-border py-14 sm:py-16">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                01 · Session-Aware Market Clocks
              </div>
              <h2 className="mt-1.5 text-[24px] font-semibold tracking-[-0.025em] text-foreground sm:text-[28px]">
                Stock Tokens trade 24/7. Traditional market clocks don’t.
              </h2>
            </div>
            <p className="max-w-md text-[13.5px] leading-relaxed text-muted-foreground">
              NortAI tracks all three clocks independently so agents never
              confuse Chainlink’s{" "}
              <span className="font-mono text-foreground">04:00 ET</span>{" "}
              pre-market with Robinhood’s{" "}
              <span className="font-mono text-foreground">07:00 ET</span>{" "}
              session.
            </p>
          </div>

          <SessionTimeline initialSession={initial.session} />
        </div>
      </section>

      {/* ================================================================
          BAND 3: GALLERY WHITE — LIVE VERIFIABLE STATE LOG WITH LOGOS
         ================================================================ */}
      <section className="band-pure py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                02 · Live Mainnet Ledger
              </div>
              <h2 className="mt-1.5 text-[24px] font-semibold tracking-[-0.025em] text-foreground sm:text-[28px]">
                Live Verifiable State Log
              </h2>
            </div>
            <Link
              href="/explorer"
              className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-foreground hover:text-emerald-accent transition-colors"
            >
              Browse all {initial.totalAssets} Stock Tokens
              <ArrowRight className="size-4" />
            </Link>
          </div>

          <div className="card-elevated rounded-xl overflow-hidden max-w-full">
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border bg-surface font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-5 py-3 font-medium">Token</th>
                    <th className="px-4 py-3 font-medium">Normalised Mid</th>
                    <th className="px-4 py-3 font-medium">Multiplier</th>
                    <th className="px-4 py-3 font-medium">Chainlink 24/5 Diff</th>
                    <th className="px-4 py-3 font-medium">Corp. Action</th>
                    <th className="px-4 py-3 font-medium">Anchor Block</th>
                    <th className="px-5 py-3 font-medium text-right">Proof</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-[13.5px]">
                  {ledgerLoading && ledgerPkgs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-10 text-center font-mono text-xs text-muted-foreground"
                      >
                        Loading live Robinhood Chain mainnet states…
                      </td>
                    </tr>
                  ) : (
                    ledgerPkgs.map((pkg) => {
                      const s = extractAssetSummary(pkg);
                      const f = s.feeds[0];
                      const brand = getTokenBrand(s.symbol);
                      return (
                        <tr
                          key={s.symbol}
                          className="hover:bg-surface/70 transition-colors"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <StockTokenAvatar
                                symbol={s.symbol}
                                contract={s.contract}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                                  <span>{s.symbol}</span>
                                  <span
                                    className="size-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: brand.color }}
                                  />
                                </div>
                                <div className="text-[12px] text-muted-foreground truncate max-w-[180px]">
                                  {s.name}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-mono font-medium text-foreground tabular-nums">
                            {formatUsd(s.normalisedMid)}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-[12.5px] text-muted-foreground tabular-nums">
                            {s.multiplier ? `${s.multiplier}×` : "—"}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-[12.5px] tabular-nums">
                            {f ? (
                              <span className="text-emerald-accent font-medium">
                                {formatBps(f.diffBps)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge
                              tone={signalToTone(s.corporateActionStatus)}
                            >
                              {s.corporateActionStatus}
                            </StatusBadge>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-[12.5px] text-muted-foreground tabular-nums">
                            {s.blockNumber ? `#${s.blockNumber}` : "—"}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <Link
                              href={`/explorer?symbol=${encodeURIComponent(s.symbol ?? "")}`}
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[11.5px] font-medium text-foreground hover:bg-muted transition-colors"
                            >
                              {shortHash(s.contentHash, 6, 4)}
                              <ArrowUpRight className="size-3" />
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
        </div>
      </section>

      {/* ================================================================
          BAND 4: EMERALD MIST — FOUR-STAGE PROOF ARCHITECTURE + SCHEMATIC
         ================================================================ */}
      <section className="band-emerald border-y border-border py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <div className="max-w-2xl">
            <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-emerald-accent">
              03 · Proof Architecture
            </div>
            <h2 className="mt-1.5 text-[24px] font-semibold tracking-[-0.025em] text-foreground sm:text-[30px]">
              Strict separation between raw facts, math, signals, and AI.
            </h2>
            <p className="mt-2.5 text-[15px] leading-relaxed text-muted-foreground">
              Every NortAI response isolates its four layers so another agent
              can re-run every single derivation and signal rule offline without
              trusting our server.
            </p>
          </div>

          <div className="mt-8 w-full min-w-0">
            <NortAIProofPipelineDiagram />
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: "01",
                title: "Observations",
                tag: "Raw Provenance",
                desc: "Robinhood /rhj endpoints hashed with keccak256 alongside single-block Multicall3 reads of uiMultiplier(), paused, and Chainlink feeds.",
              },
              {
                step: "02",
                title: "Exact Derivations",
                tag: "18-Decimal BigInt",
                desc: "Normalises raw underlying equity midpoints by on-chain uiMultiplier() before computing exact basis-point diffs — zero float drift.",
              },
              {
                step: "03",
                title: "Deterministic Signals",
                tag: "Versioned Rules",
                desc: "Evaluates identity, session availability, feed freshness, corporate actions, and unverified oracle basis (like ANT / USD) reproducibly.",
              },
              {
                step: "04",
                title: "EIP-712 + OffRouter",
                tag: "Tamper-Evident",
                desc: "Sealed via RFC 8785 hash and EIP-712 signature. Optional OffRouter confidential GPU commentary stays strictly isolated in interpretation.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="card-elevated rounded-xl p-5 flex flex-col justify-between hover:border-border-strong min-w-0"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[12px] font-semibold text-emerald-accent">
                      {item.step}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="mt-4 text-[16px] font-semibold tracking-tight text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================
          BAND 5: WARM STONE — AGENT INTEGRATION & $NORT UTILITY LOOP
         ================================================================ */}
      <section className="band-warm py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-12">
            {/* Left: Interactive Code Quickstart (min-w-0 prevents mobile blowout!) */}
            <div className="lg:col-span-7 min-w-0 flex flex-col">
              <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                04 · Agent &amp; Developer Integration
              </div>
              <h2 className="mt-1.5 text-[24px] font-semibold tracking-[-0.025em] text-foreground sm:text-[28px]">
                Drop into any agent, bot, or protocol in 60 seconds.
              </h2>

              <div className="card-elevated mt-6 flex-1 rounded-xl overflow-hidden flex flex-col max-w-full min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3.5 py-2.5 sm:px-4">
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: "curl", label: "REST API" },
                        { id: "verify", label: "CLI Verify" },
                        { id: "mcp", label: "MCP Server" },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSnippetTab(t.id)}
                        className={cn(
                          "rounded-md px-2.5 py-1 font-mono text-[11.5px] sm:text-[12px] font-medium transition-colors cursor-pointer",
                          snippetTab === t.id
                            ? "bg-foreground text-background"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted",
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(snippetTab, snippets[snippetTab])}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[11.5px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {copiedId === snippetTab ? (
                      <>
                        <Check className="size-3.5 text-emerald-accent" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <div className="w-full max-w-full overflow-x-auto flex-1">
                  <pre className="p-4 sm:p-5 font-mono text-[12px] sm:text-[12.5px] leading-relaxed text-foreground whitespace-pre">
                    <code>{snippets[snippetTab]}</code>
                  </pre>
                </div>
              </div>
            </div>

            {/* Right: Non-Custodial $NORT Utility (min-w-0 prevents mobile blowout!) */}
            <div className="lg:col-span-5 min-w-0 flex flex-col">
              <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                05 · Non-Custodial Utility
              </div>
              <h2 className="mt-1.5 text-[24px] font-semibold tracking-[-0.025em] text-foreground sm:text-[28px]">
                Hold-to-access tiers that fund infrastructure.
              </h2>

              <div className="card-elevated mt-6 flex-1 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
                <div className="space-y-3">
                  {[
                    {
                      tier: "Free / Public",
                      req: "0 $NORT",
                      detail:
                        "30 req/min · 5 bulk tokens · Full Explorer & offline verify",
                    },
                    {
                      tier: "Holder",
                      req: "≥ 10,000 $NORT",
                      detail:
                        "180 req/min · All 36 feed-backed tokens · 25% x402 discount",
                    },
                    {
                      tier: "Builder / Protocol",
                      req: "≥ 100,000 $NORT",
                      detail:
                        "600 req/min · All 212+ tokens · Webhooks · 50% x402 discount",
                    },
                  ].map((row) => (
                    <div
                      key={row.tier}
                      className="rounded-lg border border-border bg-surface p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[14px] font-semibold text-foreground">
                          {row.tier}
                        </span>
                        <span className="font-mono text-[12px] font-medium text-emerald-accent">
                          {row.req}
                        </span>
                      </div>
                      <p className="mt-1 text-[12.5px] text-muted-foreground">
                        {row.detail}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="space-y-3 border-t border-border pt-4">
                  <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                    Verified via signed EIP-191 messages and live{" "}
                    <span className="font-mono text-foreground">balanceOf()</span>{" "}
                    reads — zero staking lockup, zero custody. Protocol fees
                    fund dedicated archive RPCs, OffRouter{" "}
                    <span className="font-mono text-foreground">
                      locksley-27b
                    </span>{" "}
                    enclaves, and TEE signing.
                  </p>
                  <Link
                    href="/developers"
                    className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-foreground hover:text-emerald-accent transition-colors"
                  >
                    <Terminal className="size-4" />
                    Connect Wallet &amp; View Fee Flywheel
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          BAND 5B: CINEMATIC DARK STUDIO — 1080P PRODUCT FILM SHOWCASE
         ================================================================ */}
      <section className="band-showcase border-t border-white/10 py-16 sm:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <div className="grid gap-8 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5 min-w-0 space-y-3.5">
              <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#34D399]">
                06 · Product Walkthrough (20s)
              </div>
              <h2 className="text-[24px] font-semibold tracking-[-0.025em] text-[#F8FAFC] sm:text-[30px]">
                See live clocks, basis math, and tamper rejection in motion.
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#A6B4CC]">
                Rendered directly from live Robinhood Chain mainnet data — watch
                how NortAI detects the{" "}
                <span className="font-mono text-[#F8FAFC]">04:00–07:00 ET</span>{" "}
                clock divergence, normalises{" "}
                <span className="font-mono text-[#F8FAFC]">uiMultiplier()</span>,
                and rejects a mutated quote in real time.
              </p>
            </div>

            <div className="lg:col-span-7 min-w-0">
              <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#05070D] shadow-[0_24px_64px_-20px_rgba(0,0,0,0.75)]">
                <video
                  controls
                  playsInline
                  preload="metadata"
                  poster="/opengraph-image"
                  className="w-full aspect-video block bg-[#05070D]"
                >
                  <source
                    src="/media/nortai-launch-promo.mp4"
                    type="video/mp4"
                  />
                </video>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          BAND 6: LUMINOUS EMERALD-TO-SAPPHIRE OBSIDIAN — CLOSING CTA FINALE
         ================================================================ */}
      <section className="band-cta border-t border-white/10 py-14 sm:py-16">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-6 px-5 sm:px-8 md:flex-row md:items-center">
          <div>
            <h2 className="text-[26px] font-semibold tracking-[-0.025em] text-[#F8FAFC] sm:text-[34px]">
              Don’t trust a paragraph.{" "}
              <span className="font-editorial font-normal text-[#34D399]">
                Verify the proof.
              </span>
            </h2>
            <p className="mt-2 text-[14.5px] text-[#A6B4CC]">
              Inspect live Robinhood Chain Stock Tokens, trigger a tamper test,
              or query <span className="font-mono text-[#E2E8F0]">/llms.txt</span>{" "}
              directly.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/explorer"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[13.5px] font-semibold text-[#0B121E] hover:bg-[#E2E8F0] transition-colors"
            >
              Launch Proof Explorer
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/alerts"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 bg-white/10 backdrop-blur-md px-5 text-[13.5px] font-medium text-white hover:bg-white/15 transition-colors"
            >
              View Live Alerts
            </Link>
          </div>
        </div>
      </section>

      {/* Screen-reader & subtle visual copy confirmation */}
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "fixed bottom-5 right-5 z-50 rounded-lg border border-border-strong bg-foreground px-3.5 py-2 font-mono text-[12px] text-background shadow-md transition-opacity duration-200",
          copiedId ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        Copied to clipboard
      </div>
    </main>
  );
}
