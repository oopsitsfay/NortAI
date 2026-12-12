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
import {
  AccentDot,
  GlassPanel,
  MacWindow,
  MicroLabel,
  PillBar,
} from "./glass";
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

  const [snippetTab, setSnippetTab] = useState<"curl" | "verify" | "mcp">(
    "curl",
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
    <main className="mx-auto w-full max-w-[1220px] px-4 pt-5 pb-12 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
      {/* ================================================================
          PANEL 00 · HERO EDITORIAL + LIVE MAC WINDOW PROOF SHOWCASE
         ================================================================ */}
      <GlassPanel
        index="00 / 06"
        label="ROBINHOOD CHAIN · ID 4663"
        className="pt-6 sm:pt-9 lg:pt-11"
      >
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Editorial Masthead */}
          <div className="lg:col-span-6 min-w-0 space-y-6">
            <h1 className="text-[40px] leading-[1.03] font-semibold tracking-[-0.038em] text-foreground sm:text-[54px] lg:text-[60px] text-balance">
              <span className="font-editorial font-normal tracking-[-0.015em] text-emerald-accent">
                Verifiable
              </span>{" "}
              market state for Stock Tokens
              <AccentDot />
            </h1>

            <p className="max-w-[490px] text-[16px] leading-[1.65] text-muted-foreground sm:text-[17px]">
              Three independent trading clocks, exact 18-decimal
              corporate-action normalisation, and block-pinned EIP-712 proofs on
              Robinhood Chain — built for agents, protocols, and auditors.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/explorer"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground shadow-sm hover:opacity-90 transition-opacity"
              >
                Open Live Explorer
                <ArrowRight className="size-4" />
              </Link>
              <Link
                href="/verify"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card/85 px-6 text-[14px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors"
              >
                Verify a Proof
              </Link>
            </div>

            {/* Clean Spec Strip (inspired by tactile human-crafted spec cards) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-border pt-6">
              <div>
                <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                  Oracles
                </div>
                <div className="mt-1 font-mono text-[15px] font-semibold text-foreground tabular-nums">
                  {initial.withFeeds} feeds
                </div>
              </div>
              <div>
                <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                  Registry
                </div>
                <div className="mt-1 font-mono text-[15px] font-semibold text-foreground tabular-nums">
                  {initial.totalAssets} tokens
                </div>
              </div>
              <div>
                <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                  Network
                </div>
                <div className="mt-1 font-mono text-[15px] font-semibold text-foreground tabular-nums">
                  Chain 4663
                </div>
              </div>
              <div>
                <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                  Signing
                </div>
                <div className="mt-1 font-mono text-[15px] font-semibold text-emerald-accent">
                  EIP-712
                </div>
              </div>
            </div>
          </div>

          {/* Right Live macOS Browser Window Showcase */}
          <div className="lg:col-span-6 min-w-0 relative">
            {/* Soft token-matched ambient wash behind window */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-3 rounded-[28px] blur-2xl opacity-50 transition-all duration-500"
              style={{
                background: `radial-gradient(ellipse 75% 75% at 50% 45%, ${activeBrand.color}38, transparent 72%)`,
              }}
            />

            <MacWindow
              url={`nortai.vercel.app/explorer?symbol=${selectedSymbol}`}
              caption={`live mainnet proof · ${selectedSymbol} on robinhood chain`}
              className="relative"
              rightSlot={
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: activeBrand.color }}
                  title={`${selectedSymbol} brand color`}
                />
              }
            >
              {/* Subtle top hairline in the token's brand colour */}
              <div
                className="h-[3px] w-full transition-colors duration-300"
                style={{ backgroundColor: activeBrand.color }}
              />

              {/* Interactive Ticker Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface/60 px-4 py-2.5 sm:px-5">
                <div className="flex flex-wrap items-center gap-1">
                  {HERO_SYMBOLS.map((sym) => {
                    const b = getTokenBrand(sym);
                    const active = selectedSymbol === sym;
                    return (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => handleSelectHero(sym)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11.5px] font-medium transition-colors cursor-pointer",
                          active
                            ? "bg-foreground text-background"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <span
                          className="size-1.5 rounded-full shrink-0"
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

              {/* Asset State Readout */}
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
                        <div className="flex items-center gap-1.5">
                          <span className="text-[15.5px] font-semibold tracking-tight text-foreground">
                            {summary?.symbol ?? selectedSymbol}
                          </span>
                          <span
                            className="inline-block size-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: activeBrand.color }}
                          />
                        </div>
                        <div className="text-[12px] text-muted-foreground truncate max-w-[220px] sm:max-w-[260px]">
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
                      <span className="font-mono text-[11.5px] text-muted-foreground">
                        USD · normalised
                      </span>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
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

                {/* Hairline Key-Value Ledger */}
                <div className="mt-5 divide-y divide-border border-t border-border font-mono text-[12px]">
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-muted-foreground shrink-0">
                      Contract
                    </span>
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
                    <span className="text-muted-foreground shrink-0">
                      uiMultiplier()
                    </span>
                    <span className="text-foreground tabular-nums text-right truncate">
                      {summary?.multiplier ?? "—"}×{" "}
                      <span className="hidden sm:inline text-muted-foreground">
                        (raw {formatUsd(summary?.rawMid)})
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-muted-foreground shrink-0">
                      Anchor Block
                    </span>
                    <span className="text-foreground tabular-nums">
                      {summary?.blockNumber ? `#${summary.blockNumber}` : "—"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-muted-foreground shrink-0">
                      Content Hash
                    </span>
                    <span className="text-foreground truncate">
                      {shortHash(summary?.contentHash, 10, 6)}
                    </span>
                  </div>
                </div>

                {/* Proof Verification Footer Strip */}
                <div
                  className={cn(
                    "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5",
                    heroVerify
                      ? heroVerify.valid
                        ? "border-emerald-border bg-emerald-soft"
                        : "border-crimson-border bg-crimson-soft"
                      : "border-emerald-border/70 bg-emerald-soft/60",
                  )}
                >
                  <div className="flex items-center gap-2 font-mono text-[11.5px]">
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
                      className="inline-flex h-7 items-center gap-1.5 rounded-full border border-emerald-border bg-card px-3 font-mono text-[11px] font-medium text-foreground hover:bg-muted transition-colors disabled:opacity-50 cursor-pointer"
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
                      className="inline-flex h-7 items-center gap-1 rounded-full px-2 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                    >
                      Inspect
                      <ArrowUpRight className="size-3" />
                    </Link>
                  </div>
                </div>
              </div>
            </MacWindow>
          </div>
        </div>
      </GlassPanel>

      {/* ================================================================
          PANEL 01 · THREE INDEPENDENT MARKET CLOCKS IN MAC WINDOW
         ================================================================ */}
      <GlassPanel index="01 / 06" label="SESSION CLOCKS">
        <div className="mb-7 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px] leading-[1.12]">
              Stock Tokens trade 24/7. Traditional clocks don’t
              <AccentDot />
            </h2>
          </div>
          <p className="max-w-md text-[14px] leading-relaxed text-muted-foreground">
            NortAI resolves all three schedules separately so an agent never
            mistakes Chainlink’s{" "}
            <span className="font-mono text-foreground">04:00 ET</span>{" "}
            pre-market for Robinhood’s{" "}
            <span className="font-mono text-foreground">07:00 ET</span> open.
          </p>
        </div>

        <MacWindow
          url="nortai.vercel.app/v1/session"
          caption="real-time eastern & central european market schedules · polled every 30s"
        >
          <SessionTimeline initialSession={initial.session} frameless />
        </MacWindow>

        <PillBar
          left="session engine · nyse 2026–2027 holiday calendar"
          right={
            <a
              href="/v1/session"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-accent transition-colors"
            >
              GET /v1/session ↗
            </a>
          }
        />
      </GlassPanel>

      {/* ================================================================
          PANEL 02 · LIVE MAINNET STATE LEDGER IN MAC WINDOW
         ================================================================ */}
      <GlassPanel index="02 / 06" label="LIVE MAINNET LEDGER">
        <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px] leading-[1.12]">
              Live Verifiable State Log
              <AccentDot />
            </h2>
            <p className="mt-1.5 text-[14px] text-muted-foreground">
              Block-pinned Multicall3 reads paired with Chainlink 24/5 feeds and
              official Robinhood Stock Token metadata.
            </p>
          </div>
          <Link
            href="/explorer"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card/85 px-4 text-[13px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors"
          >
            Browse all {initial.totalAssets} tokens
            <ArrowRight className="size-3.5" />
          </Link>
        </div>

        <MacWindow
          url="nortai.vercel.app/v1/assets/states?symbols=GOOGL,NVDA,TSLA,AAPL,MSFT"
          caption="click any proof hash to inspect raw observations, derivations & eip-712 signature"
        >
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border bg-surface/70 font-mono text-[10.5px] uppercase tracking-[0.13em] text-muted-foreground whitespace-nowrap">
                  <th className="px-4 py-3 font-medium">Token</th>
                  <th className="px-3.5 py-3 font-medium">Normalised Mid</th>
                  <th className="px-3.5 py-3 font-medium">Multiplier</th>
                  <th className="px-3.5 py-3 font-medium">Chainlink Diff</th>
                  <th className="px-3.5 py-3 font-medium">Corp. Action</th>
                  <th className="px-3.5 py-3 font-medium">Anchor Block</th>
                  <th className="px-4 py-3 font-medium text-right">Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-[13px]">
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
                        className="hover:bg-muted/40 transition-colors"
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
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
                              <div className="text-[11.5px] text-muted-foreground truncate max-w-[160px]">
                                {s.name}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3.5 py-3.5 font-mono font-medium text-foreground tabular-nums whitespace-nowrap">
                          {formatUsd(s.normalisedMid)}
                        </td>
                        <td className="px-3.5 py-3.5 font-mono text-[12px] text-muted-foreground tabular-nums whitespace-nowrap">
                          {s.multiplier ? `${s.multiplier}×` : "—"}
                        </td>
                        <td className="px-3.5 py-3.5 font-mono text-[12px] tabular-nums whitespace-nowrap">
                          {f ? (
                            <span className="text-emerald-accent font-medium">
                              {formatBps(f.diffBps)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3.5 whitespace-nowrap">
                          <StatusBadge
                            tone={signalToTone(s.corporateActionStatus)}
                          >
                            {s.corporateActionStatus}
                          </StatusBadge>
                        </td>
                        <td className="px-3.5 py-3.5 font-mono text-[12px] text-muted-foreground tabular-nums whitespace-nowrap">
                          {s.blockNumber ? `#${s.blockNumber}` : "—"}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <Link
                            href={`/explorer?symbol=${encodeURIComponent(s.symbol ?? "")}`}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 font-mono text-[11px] font-medium text-foreground whitespace-nowrap hover:border-border-strong hover:bg-muted transition-colors"
                          >
                            {shortHash(s.contentHash, 6, 4)}
                            <ArrowUpRight className="size-3 shrink-0" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </MacWindow>

        <PillBar
          left="36 chainlink-fed · 212 official robinhood stock tokens"
          right={
            <Link
              href="/explorer"
              className="hover:text-emerald-accent transition-colors"
            >
              open /explorer ↗
            </Link>
          }
        />
      </GlassPanel>

      {/* ================================================================
          PANEL 03 · PROOF ARCHITECTURE + THE ONE RULE
         ================================================================ */}
      <GlassPanel index="03 / 06" label="PROOF ARCHITECTURE">
        <div className="max-w-2xl">
          <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px] leading-[1.12]">
            Facts, math, signals, and AI never touch the same layer
            <AccentDot />
          </h2>
          <p className="mt-2.5 text-[15px] leading-relaxed text-muted-foreground">
            Every response isolates its four stages so any downstream agent can
            re-run every derivation and rule offline without trusting our API
            server.
          </p>
        </div>

        {/* Clean Framed Diagram Stage */}
        <div className="mt-7 rounded-2xl border border-border bg-card/85 p-3 sm:p-5 min-w-0 overflow-hidden">
          <NortAIProofPipelineDiagram />
        </div>

        {/* Hairline-divided 4-Stage Spec Strip (editorial, not 4 floating AI cards) */}
        <div className="mt-7 grid divide-y divide-border rounded-2xl border border-border bg-card/75 md:grid-cols-2 md:divide-y-0 lg:grid-cols-4 lg:divide-x">
          {[
            {
              step: "01",
              title: "Observations",
              tag: "Raw Provenance",
              desc: "Robinhood /rhj payloads hashed with keccak256 alongside single-block Multicall3 reads of uiMultiplier(), paused, and Chainlink feeds.",
            },
            {
              step: "02",
              title: "Derivations",
              tag: "18-Decimal BigInt",
              desc: "Normalises raw equity midpoints by on-chain uiMultiplier() before computing exact basis-point diffs — zero floating-point drift.",
            },
            {
              step: "03",
              title: "Signals",
              tag: "Versioned Rules",
              desc: "Evaluates identity, session availability, feed freshness, corporate actions, and unverified oracle basis reproducibly.",
            },
            {
              step: "04",
              title: "EIP-712 Seal",
              tag: "Tamper-Evident",
              desc: "Canonicalised with RFC 8785 and signed via EIP-712. Optional OffRouter confidential GPU notes stay isolated in interpretation.",
            },
          ].map((item) => (
            <div key={item.step} className="p-5 sm:p-6 min-w-0">
              <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                <span className="font-semibold text-emerald-accent">
                  {item.step}
                </span>
                <span className="text-muted-foreground">{item.tag}</span>
              </div>
              <h3 className="mt-3 text-[16px] font-semibold tracking-tight text-foreground">
                {item.title}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                {item.desc}
              </p>
            </div>
          ))}
        </div>

        {/* Editorial "THE ONE RULE" Spec Band */}
        <div className="mt-7 border-t border-border pt-6">
          <MicroLabel>The One Rule</MicroLabel>
          <p className="mt-2 text-[19px] sm:text-[23px] font-medium tracking-[-0.025em] text-foreground leading-snug">
            Never let an LLM invent a price.{" "}
            <span className="text-emerald-accent">
              Every number is reproducible from block state alone.
            </span>
          </p>
        </div>
      </GlassPanel>

      {/* ================================================================
          PANEL 04 · MAC TERMINAL SDK SHOWCASE + $NORT UTILITY
         ================================================================ */}
      <GlassPanel index="04 / 06" label="DEVELOPERS & $NORT">
        <div className="grid gap-8 lg:grid-cols-12 items-stretch">
          {/* Left: Dark macOS Terminal Showcase */}
          <div className="lg:col-span-7 min-w-0 flex flex-col">
            <MicroLabel>Agent &amp; Protocol Quickstart</MicroLabel>
            <h2 className="mt-2 text-[26px] font-semibold tracking-[-0.03em] text-foreground sm:text-[30px] leading-[1.15]">
              Drop into any agent or bot in 60 seconds
              <AccentDot />
            </h2>

            <MacWindow
              url={
                snippetTab === "curl"
                  ? "zsh — curl nortai.vercel.app/v1/assets/GOOGL/state"
                  : snippetTab === "verify"
                    ? "zsh — npm run verify -- --onchain"
                    : "claude_desktop_config.json — mcpServers"
              }
              dark
              className="mt-6 flex-1 flex flex-col"
              bodyClassName="flex flex-col flex-1"
              rightSlot={
                <button
                  type="button"
                  onClick={() => copyText(snippetTab, snippets[snippetTab])}
                  className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10.5px] text-[#cbd5e1] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  {copiedId === snippetTab ? (
                    <>
                      <Check className="size-3 text-[#34d399]" />
                      OK
                    </>
                  ) : (
                    <>
                      <Copy className="size-3" />
                      Copy
                    </>
                  )}
                </button>
              }
            >
              {/* Terminal Tab Strip */}
              <div className="flex flex-wrap items-center gap-1 border-b border-white/10 bg-[#11141c] px-4 py-2">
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
                      "rounded-full px-3 py-1 font-mono text-[11.5px] font-medium transition-colors cursor-pointer",
                      snippetTab === t.id
                        ? "bg-white text-[#0b0d12]"
                        : "text-[#9aa4b8] hover:bg-white/10 hover:text-white",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="w-full max-w-full overflow-x-auto flex-1 bg-[#0b0d12]">
                <pre className="p-5 font-mono text-[12px] sm:text-[12.5px] leading-relaxed text-[#e6ebf3] whitespace-pre">
                  <code>{snippets[snippetTab]}</code>
                </pre>
              </div>
            </MacWindow>
          </div>

          {/* Right: Non-Custodial $NORT Hold-to-Access Tiers */}
          <div className="lg:col-span-5 min-w-0 flex flex-col">
            <MicroLabel>Non-Custodial Utility</MicroLabel>
            <h2 className="mt-2 text-[26px] font-semibold tracking-[-0.03em] text-foreground sm:text-[30px] leading-[1.15]">
              Hold-to-access tiers that fund infra
              <AccentDot />
            </h2>

            <div className="card-elevated mt-6 flex-1 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
              <div className="divide-y divide-border">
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
                  <div key={row.tier} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[14.5px] font-semibold text-foreground">
                        {row.tier}
                      </span>
                      <span className="font-mono text-[12px] font-semibold text-emerald-accent">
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
                  reads — zero staking lockup, zero custody. Fees fund archive
                  RPCs, OffRouter{" "}
                  <span className="font-mono text-foreground">
                    locksley-27b
                  </span>
                  , and TEE signing.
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

        <PillBar
          left="api & agent discovery · zero lockup · open access"
          right={
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-accent transition-colors"
            >
              GET /llms.txt ↗
            </a>
          }
        />
      </GlassPanel>

      {/* ================================================================
          PANEL 05 · DARK SMOKED GLASS — PRODUCT FILM IN MAC WINDOW
         ================================================================ */}
      <GlassPanel index="05 / 06" label="PRODUCT FILM · 1080P" dark>
        <div className="grid gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-5 min-w-0 space-y-3.5">
            <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-white sm:text-[34px] leading-[1.12]">
              Live clocks, basis math &amp; tamper rejection in 20 seconds
              <span className="text-[#34d399]">.</span>
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[#a1adc2]">
              Captured directly from Robinhood Chain mainnet data — watch NortAI
              catch the{" "}
              <span className="font-mono text-white">04:00–07:00 ET</span> clock
              divergence, normalise{" "}
              <span className="font-mono text-white">uiMultiplier()</span>, and
              reject a tampered quote in real time.
            </p>
          </div>

          <div className="lg:col-span-7 min-w-0">
            <MacWindow
              url="nortai.vercel.app/media/nortai-launch-promo.mp4"
              caption="1080p walkthrough · rendered from live chain 4663 evidence"
              dark
            >
              <video
                controls
                playsInline
                preload="metadata"
                poster="/opengraph-image"
                className="w-full aspect-video block bg-[#05070d]"
              >
                <source
                  src="/media/nortai-launch-promo.mp4"
                  type="video/mp4"
                />
              </video>
            </MacWindow>
          </div>
        </div>
      </GlassPanel>

      {/* ================================================================
          PANEL 06 · CLOSING EDITORIAL CTA
         ================================================================ */}
      <GlassPanel index="06 / 06" label="START VERIFYING">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="min-w-0">
            <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[38px] leading-[1.1]">
              Don’t trust a paragraph.{" "}
              <span className="font-editorial font-normal text-emerald-accent">
                Verify the proof.
              </span>
            </h2>
            <p className="mt-2 text-[14.5px] text-muted-foreground">
              Inspect live Robinhood Chain Stock Tokens, run a tamper test, or
              point your agent straight at{" "}
              <span className="font-mono text-foreground">/llms.txt</span>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/explorer"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground shadow-sm hover:opacity-90 transition-opacity"
            >
              Launch Proof Explorer
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/alerts"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card/85 px-6 text-[14px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors"
            >
              View Live Alerts
            </Link>
          </div>
        </div>
      </GlassPanel>

      {/* Subtle clipboard toast */}
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "fixed bottom-5 right-5 z-50 rounded-full border border-border-strong bg-foreground px-4 py-2 font-mono text-[12px] text-background shadow-lg transition-opacity duration-200",
          copiedId ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        Copied to clipboard
      </div>
    </main>
  );
}
