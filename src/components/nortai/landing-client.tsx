"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Layers,
  Loader2,
  ShieldCheck,
  Terminal,
  XCircle,
} from "lucide-react";
import type { VerificationReport } from "@/core/proof";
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
  const primaryFeed = summary?.feeds[0] ?? null;
  const activeBrand = getTokenBrand(summary?.symbol ?? selectedSymbol);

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

  return (
    <main className="mx-auto w-full max-w-[1220px] px-4 pt-5 pb-12 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
      {/* ================================================================
          PANEL 00 · HERO — WHAT NORTAI IS + LIVE MAINNET MAC WINDOW
         ================================================================ */}
      <GlassPanel
        index="00 / 07"
        label="AGENT-READABLE FINANCIAL INFRASTRUCTURE"
        className="pt-6 sm:pt-9 lg:pt-11"
      >
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Editorial Intro */}
          <div className="lg:col-span-6 min-w-0 space-y-6">
            <h1 className="text-[38px] leading-[1.04] font-semibold tracking-[-0.038em] text-foreground sm:text-[52px] lg:text-[58px] text-balance">
              The{" "}
              <span className="font-editorial font-normal tracking-[-0.015em] text-emerald-accent">
                verifiable
              </span>{" "}
              truth layer for AI agents in finance
              <AccentDot />
            </h1>

            <p className="max-w-[500px] text-[16px] leading-[1.65] text-muted-foreground sm:text-[17px]">
              <strong className="font-semibold text-foreground">NortAI</strong>{" "}
              builds session-aware, cryptographically signed market data for
              autonomous agents, trading bots, and builders — starting live with
              Stock Tokens on Robinhood Chain.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/explorer"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground shadow-sm hover:opacity-90 transition-opacity"
              >
                Explore Live Proofs
                <ArrowRight className="size-4" />
              </Link>
              <a
                href="#roadmap"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card/85 px-6 text-[14px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors"
              >
                See What’s Coming
              </a>
            </div>

            {/* Grounded Live Spec Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-border pt-6">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                  Live Mainnet
                </div>
                <div className="mt-1 font-mono text-[14.5px] font-semibold text-foreground tabular-nums">
                  Chain 4663
                </div>
              </div>
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                  Coverage
                </div>
                <div className="mt-1 font-mono text-[14.5px] font-semibold text-foreground tabular-nums">
                  {initial.withFeeds} / {initial.totalAssets}
                </div>
              </div>
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                  Proof Spec
                </div>
                <div className="mt-1 font-mono text-[14.5px] font-semibold text-emerald-accent">
                  EIP-712
                </div>
              </div>
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                  Access
                </div>
                <div className="mt-1 font-mono text-[14.5px] font-semibold text-foreground">
                  Open · $NORT
                </div>
              </div>
            </div>
          </div>

          {/* Right Live macOS Browser Window Proof Showcase */}
          <div className="lg:col-span-6 min-w-0 relative">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-3 rounded-[28px] blur-2xl opacity-45 transition-all duration-500"
              style={{
                background: `radial-gradient(ellipse 75% 75% at 50% 45%, ${activeBrand.color}36, transparent 72%)`,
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
              <div
                className="h-[3px] w-full transition-colors duration-300"
                style={{ backgroundColor: activeBrand.color }}
              />

              {/* Interactive Ticker Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface/65 px-4 py-2.5 sm:px-5">
                <div className="flex flex-wrap items-center gap-1">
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
                      : heroError
                        ? "crimson"
                        : "neutral"
                  }
                  dot
                >
                  {summary
                    ? summary.identityStatus.toUpperCase()
                    : heroError
                      ? "UNAVAILABLE"
                      : "LOADING"}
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
                        {heroLoading || !summary
                          ? "—"
                          : formatUsd(summary.normalisedMid)}
                      </span>
                      <span className="font-mono text-[11.5px] text-muted-foreground">
                        USD · normalised
                      </span>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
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

                {heroError && (
                  <div
                    role="alert"
                    className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-crimson-border bg-crimson-soft px-3.5 py-2.5 text-[12.5px] text-crimson-accent"
                  >
                    <span>
                      Couldn&apos;t load {selectedSymbol}. {heroError}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectHero(selectedSymbol)}
                      className="inline-flex h-7 items-center rounded-full border border-crimson-border bg-card px-3 font-mono text-[11px] font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
                    >
                      Try again
                    </button>
                  </div>
                )}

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
                  <div
                    className="flex items-center gap-2 font-mono text-[11.5px]"
                    aria-live="polite"
                  >
                    {heroVerify && !heroVerify.valid ? (
                      <XCircle className="size-4 shrink-0 text-crimson-accent" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="size-4 shrink-0 text-emerald-accent" aria-hidden="true" />
                    )}
                    <span
                      className={cn(
                        "font-medium",
                        heroVerify && !heroVerify.valid
                          ? "text-crimson-accent"
                          : "text-emerald-accent",
                      )}
                    >
                      {heroVerify
                        ? heroVerify.valid
                          ? `${heroVerify.checks.filter((c) => c.passed).length}/${heroVerify.checks.length} ON-CHAIN VERIFIED`
                          : `VERIFICATION FAILED · ${heroVerify.checks.filter((c) => c.passed).length}/${heroVerify.checks.length} CHECKS PASSED`
                        : verifyError
                          ? "CHECK COULDN'T RUN"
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
          PANEL 01 · WHAT NORTAI IS & WHAT WE ARE BUILDING
         ================================================================ */}
      <GlassPanel index="01 / 07" label="ABOUT NORTAI">
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 min-w-0 space-y-3">
            <MicroLabel>What We Are Building</MicroLabel>
            <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[36px] leading-[1.1]">
              On-chain markets run 24/7. Traditional market data breaks
              <AccentDot />
            </h2>
          </div>

          <div className="lg:col-span-7 min-w-0 space-y-4 text-[15px] leading-[1.7] text-muted-foreground">
            <p>
              Tokenized stocks live on-chain every hour of the week, while US
              equities, Chainlink 24/5 feeds, corporate-action multipliers, and
              European mint/burn windows all run on different schedules. Most
              APIs hand software a single bare price with zero context — so
              trading bots misread pre-market gaps, miss stock splits, and act
              on stale weekend quotes.
            </p>
            <p>
              <strong className="font-semibold text-foreground">NortAI</strong>{" "}
              is building a neutral, read-only proof and signal layer that turns
              raw on-chain state and oracle feeds into structured, verifiable
              evidence packages — so both humans and autonomous AI agents know{" "}
              <span className="text-foreground font-medium">
                exact market state, which clock is active, and how every number
                was derived.
              </span>
            </p>
          </div>
        </div>

        {/* 3-Pillar Hairline Spec Strip */}
        <div className="mt-8 grid divide-y divide-border rounded-2xl border border-border bg-card/80 md:grid-cols-3 md:divide-x md:divide-y-0">
          {[
            {
              num: "01",
              tag: "Session Awareness",
              title: "Three clocks tracked independently",
              body: "Robinhood end-user hours, Chainlink 24/5 oracle sessions, and European AP mint/burn windows are computed separately — flagging gaps like 04:00–07:00 ET automatically.",
            },
            {
              num: "02",
              tag: "Verifiable Evidence",
              title: "Every response ships with a receipt",
              body: "Raw HTTP payloads are hashed with keccak256, on-chain reads are pinned to a single Multicall3 block, math runs in exact 18-decimal BigInt, and packages are EIP-712 signed.",
            },
            {
              num: "03",
              tag: "Non-Custodial Infra",
              title: "Read-only public truth, zero custody",
              body: "NortAI never holds user funds, executes trades, or offers financial advice. It is open verification infrastructure designed to plug into any wallet, bot, or AI stack.",
            },
          ].map((pillar) => (
            <div key={pillar.num} className="p-5 sm:p-6 min-w-0">
              <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                <span className="font-semibold text-emerald-accent">
                  {pillar.num}
                </span>
                <span className="text-muted-foreground">{pillar.tag}</span>
              </div>
              <h3 className="mt-3 text-[16.5px] font-semibold tracking-tight text-foreground">
                {pillar.title}
              </h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
                {pillar.body}
              </p>
            </div>
          ))}
        </div>

        {/* Editorial Rule Band */}
        <div className="mt-7 border-t border-border pt-6">
          <MicroLabel>The Core Principle</MicroLabel>
          <p className="mt-2 text-[19px] sm:text-[23px] font-medium tracking-[-0.025em] text-foreground leading-snug">
            Don’t hand an AI agent a naked price.{" "}
            <span className="text-emerald-accent">
              Hand it verifiable state, session context, and a cryptographic
              proof.
            </span>
          </p>
        </div>
      </GlassPanel>

      {/* ================================================================
          PANEL 02 · WHAT AI AGENTS GET FROM NORTAI + MAC TERMINAL
         ================================================================ */}
      <GlassPanel index="02 / 07" label="FOR AI AGENTS">
        <div className="grid gap-8 lg:grid-cols-12 items-stretch">
          {/* Left: Concrete Agent Capabilities */}
          <div className="lg:col-span-6 min-w-0 flex flex-col justify-between space-y-6">
            <div>
              <MicroLabel>Built For Autonomous Systems</MicroLabel>
              <h2 className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px] leading-[1.12]">
                What AI agents get out of the box
                <AccentDot />
              </h2>
              <p className="mt-2.5 text-[14.5px] leading-relaxed text-muted-foreground">
                Whether you are running Claude, GPT, Cursor, a research copilot,
                or a custom execution bot, NortAI speaks native agent protocols
                so your system never scrapes HTML or guesses market hours.
              </p>
            </div>

            <div className="divide-y divide-border rounded-2xl border border-border bg-card/80 px-5">
              {[
                {
                  icon: Bot,
                  title: "Zero-Friction Auto-Discovery",
                  detail:
                    "Point any agent at /llms.txt or /openapi.json and it reads every route, schema, and guardrail automatically.",
                },
                {
                  icon: Terminal,
                  title: "Native MCP Tool Server",
                  detail:
                    "Five ready-to-call tools (get_market_session, list_stock_tokens, get_asset_state, verify_evidence, get_alerts) over stdio.",
                },
                {
                  icon: ShieldCheck,
                  title: "Built-In Safety & Anomaly Signals",
                  detail:
                    "Machine-readable flags catch clock divergence, paused oracles, stock splits in progress, and unverified feeds before action.",
                },
                {
                  icon: Layers,
                  title: "Independent Offline Re-Verification",
                  detail:
                    "Any downstream agent can re-hash RFC 8785 JSON, verify EIP-712 signatures, and re-read block anchors without trusting NortAI.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3.5 py-4"
                  >
                    <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-xl border border-emerald-border/70 bg-emerald-soft text-emerald-accent">
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-semibold text-foreground">
                        {item.title}
                      </div>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Dark macOS Terminal Showcase */}
          <div className="lg:col-span-6 min-w-0 flex flex-col">
            <MacWindow
              url={
                snippetTab === "mcp"
                  ? "claude_desktop_config.json — nortai mcp"
                  : snippetTab === "curl"
                    ? "zsh — curl nortai.vercel.app/v1/assets/GOOGL/state"
                    : "zsh — npm run verify -- --onchain"
              }
              caption="connect any llm, mcp client, or trading script in under 60 seconds"
              dark
              className="flex-1 flex flex-col"
              bodyClassName="flex flex-col flex-1"
              rightSlot={
                <button
                  type="button"
                  onClick={() => copyText(snippetTab, snippets[snippetTab])}
                  className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-[#cbd5e1] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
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
              <div className="flex flex-wrap items-center gap-1 border-b border-white/10 bg-[#11191b] px-4 py-2.5">
                {(
                  [
                    { id: "mcp", label: "MCP Server" },
                    { id: "curl", label: "REST API" },
                    { id: "verify", label: "CLI Verify" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSnippetTab(t.id)}
                    className={cn(
                      "rounded-full px-3 py-1 font-mono text-[11.5px] font-medium transition-colors cursor-pointer",
                      snippetTab === t.id
                        ? "bg-white text-[#0b1012]"
                        : "text-[#9bb0ad] hover:bg-white/10 hover:text-white",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="w-full max-w-full overflow-x-auto flex-1 bg-[#0b1012]">
                <pre className="p-5 font-mono text-[12px] sm:text-[12.5px] leading-relaxed text-[#e6f0ee] whitespace-pre">
                  <code>{snippets[snippetTab]}</code>
                </pre>
              </div>
            </MacWindow>
          </div>
        </div>

        <PillBar
          left="agent discovery · /llms.txt · /openapi.json · mcp stdio"
          right={
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-accent transition-colors"
            >
              inspect /llms.txt ↗
            </a>
          }
        />
      </GlassPanel>

      {/* ================================================================
          PANEL 03 · MODELS & PROOF INTELLIGENCE ARCHITECTURE
         ================================================================ */}
      <GlassPanel index="03 / 07" label="MODELS & INTELLIGENCE">
        <div className="grid gap-6 lg:grid-cols-12 items-end mb-7">
          <div className="lg:col-span-7 min-w-0">
            <MicroLabel>Model Architecture &amp; Strict Isolation</MicroLabel>
            <h2 className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px] leading-[1.12]">
              Deterministic math first. Confidential AI models second
              <AccentDot />
            </h2>
          </div>
          <p className="lg:col-span-5 text-[14px] leading-relaxed text-muted-foreground">
            NortAI never asks an LLM to calculate a price or guess a basis
            spread. Models operate strictly on top of already-verified proof
            packages — quarantined in their own{" "}
            <span className="font-mono text-foreground">interpretation</span>{" "}
            slot with attestation metadata.
          </p>
        </div>

        {/* MacWindow Model Stack Showcase */}
        <MacWindow
          url="nortai.vercel.app/architecture/models"
          caption="modular inference stack · deterministic rules live now, confidential & specialised models funded via protocol growth"
        >
          <div className="divide-y divide-border">
            {[
              {
                name: "Deterministic Proof & Signal Engine",
                modelId: "nortai-engine@0.1",
                status: "LIVE NOW",
                tone: "emerald" as const,
                role: "Exact 18-decimal BigInt multiplier normalisation, 3-clock session resolution, Chainlink 24/5 basis math, and RFC 8785 + EIP-712 sealing.",
                boundary: "Zero LLM · 100% reproducible offline",
              },
              {
                name: "OffRouter Confidential Reasoning",
                modelId: "locksley-27b · ?explain=true",
                status: "READY TO ACTIVATE",
                tone: "amber" as const,
                role: "Optional plain-English market briefs and anomaly explanations routed through OffRouter with signed receipt IDs and attestation URLs.",
                boundary: "Isolated in interpretation · never alters observations",
              },
              {
                name: "Multi-Model Financial & Risk Routing",
                modelId: "specialized-models · TEE enclaves",
                status: "COMING NEXT",
                tone: "neutral" as const,
                role: "Low-latency anomaly detectors, cross-venue liquidity models, and hardware TEE-signed agent transcripts funded directly from $NORT protocol fees.",
                boundary: "Modular router · bring-your-own or hosted models",
              },
            ].map((m) => (
              <div
                key={m.name}
                className="grid gap-4 p-5 sm:p-6 lg:grid-cols-12 lg:items-center"
              >
                <div className="lg:col-span-4 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Cpu className="size-4 shrink-0 text-emerald-accent" />
                    <span className="text-[15px] font-semibold text-foreground">
                      {m.name}
                    </span>
                  </div>
                  <div className="font-mono text-[11.5px] text-muted-foreground">
                    {m.modelId}
                  </div>
                </div>
                <div className="lg:col-span-5 min-w-0 space-y-1">
                  <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                    {m.role}
                  </p>
                  <div className="font-mono text-[11px] text-foreground/80">
                    {m.boundary}
                  </div>
                </div>
                <div className="lg:col-span-3 flex lg:justify-end">
                  <StatusBadge tone={m.tone} dot>
                    {m.status}
                  </StatusBadge>
                </div>
              </div>
            ))}
          </div>
        </MacWindow>

        {/* Framed Four-Layer Schematic */}
        <div className="mt-7 rounded-2xl border border-border bg-card/85 p-3 sm:p-5 min-w-0 overflow-hidden">
          <NortAIProofPipelineDiagram />
        </div>
      </GlassPanel>

      {/* ================================================================
          PANEL 04 · LIVE ON MAINNET (CLOCKS + STOCK TOKEN LEDGER)
         ================================================================ */}
      <GlassPanel index="04 / 07" label="LIVE ON ROBINHOOD CHAIN">
        <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <MicroLabel>Proof It Works Today</MicroLabel>
            <h2 className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px] leading-[1.12]">
              Live clocks &amp; verifiable mainnet state
              <AccentDot />
            </h2>
          </div>
          <Link
            href="/explorer"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card/85 px-4 text-[13px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors"
          >
            Browse all {initial.totalAssets} tokens
            <ArrowRight className="size-3.5" />
          </Link>
        </div>

        <div className="space-y-6">
          <MacWindow
            url="nortai.vercel.app/v1/session"
            caption="three independent trading schedules · polled every 30s"
          >
            <SessionTimeline initialSession={initial.session} frameless />
          </MacWindow>

          <MacWindow
            url="nortai.vercel.app/v1/assets/states?symbols=GOOGL,NVDA,TSLA,AAPL,MSFT"
            caption="click any proof hash to inspect raw observations, derivations & eip-712 signature"
          >
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border bg-surface/70 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap">
                    <th className="px-4 py-3 font-medium">Token</th>
                    <th className="px-3 py-3 font-medium">Mid (USD)</th>
                    <th className="px-3 py-3 font-medium">Multiplier</th>
                    <th className="px-3 py-3 font-medium">24/5 Diff</th>
                    <th className="px-3 py-3 font-medium">Corp. Action</th>
                    <th className="px-3 py-3 font-medium">Block</th>
                    <th className="px-4 py-3 font-medium text-right">Proof</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-[13px]">
                  {ledgerPkgs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        role={ledgerLoading ? "status" : "alert"}
                        className="px-5 py-10 text-center text-[13px] text-muted-foreground"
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
                      const brand = getTokenBrand(s.symbol);
                      const shortMult =
                        s.multiplier && Number.isFinite(Number(s.multiplier))
                          ? `${Number(s.multiplier).toFixed(6)}×`
                          : s.multiplier
                            ? `${s.multiplier}×`
                            : "—";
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
                                <div className="text-[11.5px] text-muted-foreground truncate max-w-[130px]">
                                  {s.name}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3.5 font-mono font-medium text-foreground tabular-nums whitespace-nowrap">
                            {formatUsd(s.normalisedMid)}
                          </td>
                          <td
                            className="px-3 py-3.5 font-mono text-[12px] text-muted-foreground tabular-nums whitespace-nowrap"
                            title={s.multiplier ? `${s.multiplier}×` : undefined}
                          >
                            {shortMult}
                          </td>
                          <td className="px-3 py-3.5 font-mono text-[12px] tabular-nums whitespace-nowrap">
                            {f ? (
                              <span className="text-emerald-accent font-medium">
                                {formatBps(f.diffBps)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap">
                            <StatusBadge
                              tone={signalToTone(s.corporateActionStatus)}
                            >
                              {s.corporateActionStatus}
                            </StatusBadge>
                          </td>
                          <td className="px-3 py-3.5 font-mono text-[12px] text-muted-foreground tabular-nums whitespace-nowrap">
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
        </div>

        <PillBar
          left="36 chainlink-fed · 212 official stock tokens · robinhood chain 4663"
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
          PANEL 05 · WHAT IS TO COME (ROADMAP) + $NORT UTILITY FLYWHEEL
         ================================================================ */}
      <GlassPanel index="05 / 07" label="WHAT IS TO COME" id="roadmap">
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          {/* Left: 4-Phase Roadmap */}
          <div className="lg:col-span-7 min-w-0 space-y-5">
            <div>
              <MicroLabel>Roadmap</MicroLabel>
              <h2 className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px] leading-[1.12]">
                Where NortAI is headed next
                <AccentDot />
              </h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">
                We are shipping in tight, verifiable milestones — starting with
                public mainnet proofs first, then funding deeper models,
                enclaves, and multi-chain coverage through{" "}
                <span className="font-mono text-foreground">$NORT</span>{" "}
                utility.
              </p>
            </div>

            <div className="divide-y divide-border rounded-2xl border border-border bg-card/85">
              {[
                {
                  phase: "PHASE 01",
                  status: "LIVE",
                  tone: "emerald" as const,
                  title: "Verifiable Stock Token Foundation",
                  desc: "Live Robinhood Chain (4663) indexer for 212 tokens & 36 Chainlink 24/5 feeds, 3-clock session engine, exact 18-decimal uiMultiplier() math, EIP-712 proofs, MCP server, and public Explorer.",
                },
                {
                  phase: "PHASE 02",
                  status: "NEXT",
                  tone: "amber" as const,
                  title: "$NORT Hold-to-Access & Real-Time Alerts",
                  desc: "Activate live ERC-20 balanceOf() tiers with zero staking lockup, launch automated X & Telegram proof-linked alert bots, and open webhook alerts for builders and traders.",
                },
                {
                  phase: "PHASE 03",
                  status: "COMING",
                  tone: "neutral" as const,
                  title: "AI Models, OffRouter Enclaves & Agent Sessions",
                  desc: "Activate OffRouter locksley-27b confidential explanations, add specialized anomaly & risk models, ship stateful agent_session watchlists with hash-chained transcripts, and x402 pay-per-proof micropayments.",
                },
                {
                  phase: "PHASE 04",
                  status: "FUTURE",
                  tone: "neutral" as const,
                  title: "Multi-Asset & Cross-Chain Financial Truth",
                  desc: "Expand beyond Stock Tokens into tokenized ETFs, treasuries, pre-IPO wrappers, and cross-L2 basis proofs — backed by dedicated archive RPCs and hardware TEE signing.",
                },
              ].map((step) => (
                <div key={step.phase} className="p-5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-[11px] font-semibold text-emerald-accent">
                        {step.phase}
                      </span>
                      <h3 className="text-[15.5px] font-semibold text-foreground">
                        {step.title}
                      </h3>
                    </div>
                    <StatusBadge tone={step.tone} dot={step.status === "LIVE"}>
                      {step.status}
                    </StatusBadge>
                  </div>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Right: $NORT Non-Custodial Utility & Fee Flywheel */}
          <div className="lg:col-span-5 min-w-0 flex flex-col">
            <MicroLabel>Token Utility &amp; Growth Loop</MicroLabel>
            <h3 className="mt-2 text-[22px] font-semibold tracking-[-0.025em] text-foreground sm:text-[26px] leading-[1.15]">
              How $NORT powers the build
              <AccentDot />
            </h3>

            <div className="card-elevated mt-5 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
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
                  Verified with signed EIP-191 messages and live{" "}
                  <span className="font-mono text-foreground">balanceOf()</span>{" "}
                  reads — zero staking lockup, zero custody. Protocol fees
                  directly fund archive RPC nodes, AI model integrations,
                  OffRouter enclaves, and new tokenized asset feeds.
                </p>
                <Link
                  href="/developers"
                  className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-foreground hover:text-emerald-accent transition-colors"
                >
                  <Terminal className="size-4" />
                  View Tiers &amp; Fee Flywheel
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>

        <PillBar
          left="non-custodial · transparent roadmap · fees fund infra & models"
          right={
            <Link
              href="/developers"
              className="hover:text-emerald-accent transition-colors"
            >
              open /developers ↗
            </Link>
          }
        />
      </GlassPanel>

      {/* ================================================================
          PANEL 06 · PRODUCT FILM IN MINT & PRISM LIGHT MAC WINDOW
         ================================================================ */}
      <GlassPanel index="06 / 07" label="PRODUCT FILM · 1080P">
        <div className="grid gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-5 min-w-0 space-y-3.5">
            <MicroLabel>20-Second Walkthrough</MicroLabel>
            <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px] leading-[1.12]">
              See NortAI running live in 20 seconds
              <AccentDot />
            </h2>
            <p className="text-[14.5px] leading-relaxed text-muted-foreground">
              Rendered from live Robinhood Chain mainnet data — watch NortAI
              catch the{" "}
              <span className="font-mono text-foreground">04:00–07:00 ET</span>{" "}
              clock divergence, normalise{" "}
              <span className="font-mono text-foreground">uiMultiplier()</span>,
              connect AI agents via MCP, and reject a mutated quote in real
              time.
            </p>
          </div>

          <div className="lg:col-span-7 min-w-0">
            <MacWindow
              url="nortai.vercel.app/media/nortai-launch-promo.mp4"
              caption="1080p walkthrough · live chain 4663 evidence · click play to watch"
              rightSlot={
                <span className="size-2 rounded-full bg-emerald-accent" />
              }
            >
              <video
                controls
                playsInline
                preload="metadata"
                poster="/opengraph-image"
                className="w-full aspect-video block bg-[#eef4f3]"
              >
                <source
                  src="/media/nortai-launch-promo.mp4?v=2"
                  type="video/mp4"
                />
              </video>
            </MacWindow>
          </div>
        </div>

        <PillBar
          left="1920×1080 · 30fps · rendered from live robinhood chain mainnet snapshots"
          right="00:20 walkthrough"
        />
      </GlassPanel>

      {/* ================================================================
          PANEL 07 · CLOSING CTA
         ================================================================ */}
      <GlassPanel index="07 / 07" label="START VERIFYING">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="min-w-0">
            <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[38px] leading-[1.1]">
              Don’t trust a paragraph.{" "}
              <span className="font-editorial font-normal text-emerald-accent">
                Verify the proof.
              </span>
            </h2>
            <p className="mt-2 text-[14.5px] text-muted-foreground">
              Inspect live Robinhood Chain Stock Tokens, test tamper detection,
              or connect your AI agent straight to{" "}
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
              href="/verify"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card/85 px-6 text-[14px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors"
            >
              Verify a Proof
            </Link>
            <Link
              href="/alerts"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card/85 px-5 text-[14px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors"
            >
              Live Alerts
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
