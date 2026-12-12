"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  XCircle,
} from "lucide-react";
import type { VerificationReport } from "@/core/proof";
import type { AssetStateEvidence } from "@/schema/types";
import { useWatchlist } from "@/hooks/use-watchlist";
import {
  type AssetDirectoryItem,
  extractAssetSummary,
  formatBps,
  formatUsd,
  nortaiApi,
  shortHash,
} from "@/lib/nortai-client";
import { getTokenBrand } from "@/lib/token-branding";
import { cn } from "@/lib/utils";
import { SessionTimeline } from "./session-timeline";
import { StatusBadge, signalToTone } from "./status-badge";
import { StockTokenAvatar } from "./token-avatar";

export function ExplorerClient() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("symbol")?.trim().toUpperCase() || "GOOGL";
  const watchlist = useWatchlist();

  const [assets, setAssets] = useState<AssetDirectoryItem[]>([]);
  const [totalAssets, setTotalAssets] = useState<number>(212);
  const [withFeedsCount, setWithFeedsCount] = useState<number>(36);
  const [dirMode, setDirMode] = useState<"feeds" | "all" | "watchlist">("feeds");
  const [filterText, setFilterText] = useState<string>("");
  const [lookupInput, setLookupInput] = useState<string>(initialQuery);

  const [selectedSymbol, setSelectedSymbol] = useState<string>(initialQuery);
  const [pkg, setPkg] = useState<AssetStateEvidence | null>(null);
  const [loadingAsset, setLoadingAsset] = useState<boolean>(true);
  const [assetError, setAssetError] = useState<string | null>(null);

  const [verifyReport, setVerifyReport] = useState<VerificationReport | null>(null);
  const [verifyMode, setVerifyMode] = useState<"offline" | "onchain" | "tamper" | null>(null);
  const [verifying, setVerifying] = useState<boolean>(false);

  const [showRawJson, setShowRawJson] = useState<boolean>(false);
  const [copied, setCopied] = useState<string | null>(null);

  // Load directory
  useEffect(() => {
    nortaiApi
      .getAssets(false)
      .then((res) => {
        setAssets(res.assets);
        setTotalAssets(res.total);
        setWithFeedsCount(res.with_chainlink_feeds);
      })
      .catch(() => {});
  }, []);

  // Load selected asset state
  const loadAsset = async (symbolOrAddress: string) => {
    const target = symbolOrAddress.trim();
    if (!target) return;
    setSelectedSymbol(target.toUpperCase());
    setLookupInput(target);
    setLoadingAsset(true);
    setAssetError(null);
    setVerifyReport(null);
    setVerifyMode(null);
    try {
      const data = await nortaiApi.getAssetState(target);
      setPkg(data);
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingAsset(false);
    }
  };

  useEffect(() => {
    loadAsset(initialQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const filteredAssets = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return assets.filter((a) => {
      if (dirMode === "feeds" && a.chainlink_feeds.length === 0) return false;
      if (dirMode === "watchlist" && !watchlist.isPinned(a.symbol)) return false;
      if (!q) return true;
      return (
        a.symbol.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.contract.toLowerCase().includes(q)
      );
    });
  }, [assets, dirMode, filterText, watchlist]);

  const runVerification = async (mode: "offline" | "onchain" | "tamper") => {
    if (!pkg) return;
    setVerifying(true);
    setVerifyMode(mode);
    try {
      let targetPkg: AssetStateEvidence = pkg;
      if (mode === "tamper") {
        targetPkg = JSON.parse(JSON.stringify(pkg)) as AssetStateEvidence;
        const priceObs = targetPkg.observations.find((o) => o.id === "obs_rhj_price");
        if (priceObs && priceObs.value && typeof priceObs.value === "object") {
          (priceObs.value as Record<string, unknown>).bid = "999999.00";
        } else if (targetPkg.signals[0]) {
          targetPkg.signals[0].status = "forged_signal";
        }
      }
      const rep = await nortaiApi.verifyEvidence(targetPkg, {
        onchain: mode === "onchain",
      });
      setVerifyReport(rep);
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : String(err));
    } finally {
      setVerifying(false);
    }
  };

  const copyValue = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      // ignore
    }
  };

  const downloadJson = () => {
    if (!pkg) return;
    const blob = new Blob([JSON.stringify(pkg, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nortai-${(pkg.asset_identity.symbol || "evidence").toLowerCase()}-proof.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = pkg ? extractAssetSummary(pkg) : null;

  return (
    <main className="mx-auto max-w-[1220px] px-4 pt-5 pb-12 sm:px-6 lg:px-8 space-y-6">
      {/* Page Header & Direct Lookup */}
      <div className="glass-panel rounded-[28px] p-5 sm:p-7 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Proof Explorer · Robinhood Chain (4663)
          </div>
          <h1 className="mt-1.5 text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px]">
            Stock Token Proof Explorer<span className="text-emerald-accent">.</span>
          </h1>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadAsset(lookupInput);
          }}
          className="flex w-full max-w-md items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Ticker or 0x contract (e.g. GOOGL, NVDA, ANT)"
              className="h-10 w-full rounded-full border border-border bg-card/85 pl-10 pr-4 font-mono text-[13px] text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-[13.5px] font-medium text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer"
          >
            Inspect
          </button>
        </form>
      </div>

      {/* Compact Live Session Clocks */}
      <SessionTimeline compact />

      {/* Master-Detail Explorer Workbench */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left Directory Ledger */}
        <aside className="lg:col-span-4 xl:col-span-3 min-w-0 card-elevated rounded-2xl overflow-hidden lg:sticky lg:top-20">
          <div className="border-b border-border bg-surface p-3.5 space-y-2.5">
            <div className="grid grid-cols-3 rounded-lg border border-border bg-card p-0.5 font-mono text-[11px]">
              <button
                type="button"
                onClick={() => setDirMode("feeds")}
                className={cn(
                  "rounded-md py-1.5 font-medium transition-colors cursor-pointer",
                  dirMode === "feeds"
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Feeds ({withFeedsCount})
              </button>
              <button
                type="button"
                onClick={() => setDirMode("all")}
                className={cn(
                  "rounded-md py-1.5 font-medium transition-colors cursor-pointer",
                  dirMode === "all"
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                All ({totalAssets})
              </button>
              <button
                type="button"
                onClick={() => setDirMode("watchlist")}
                className={cn(
                  "rounded-md py-1.5 font-medium transition-colors cursor-pointer",
                  dirMode === "watchlist"
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                ★ {watchlist.symbols.length}
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter directory…"
                className="h-8 w-full rounded-md border border-border bg-card pl-8 pr-2.5 text-[12.5px] text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[540px] overflow-y-auto divide-y divide-border">
            {filteredAssets.length === 0 ? (
              <div className="p-6 text-center font-mono text-xs text-muted-foreground">
                {assets.length === 0
                  ? "Loading Stock Tokens…"
                  : dirMode === "watchlist"
                    ? "No pinned tokens yet — click ★ on any asset."
                    : "No matching tokens"}
              </div>
            ) : (
              filteredAssets.map((a) => {
                const isSelected =
                  a.symbol.toUpperCase() === selectedSymbol.toUpperCase();
                const brand = getTokenBrand(a.symbol);
                const pinned = watchlist.isPinned(a.symbol);
                return (
                  <button
                    key={a.contract}
                    type="button"
                    onClick={() => loadAsset(a.symbol)}
                    className={cn(
                      "w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors cursor-pointer",
                      isSelected
                        ? "bg-emerald-soft/70 border-l-2 border-l-emerald-accent"
                        : "hover:bg-surface",
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <StockTokenAvatar
                        symbol={a.symbol}
                        contract={a.contract}
                        logoUrl={a.logo_url}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[13px] font-semibold text-foreground">
                            {a.symbol}
                          </span>
                          <span
                            className="size-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: brand.color }}
                          />
                          {pinned && (
                            <Star className="size-3 fill-amber-accent text-amber-accent shrink-0" />
                          )}
                          {a.chainlink_feeds.length > 0 && (
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                              {a.chainlink_feeds.length}f
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[12px] text-muted-foreground">
                          {a.name}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Full Asset Dossier */}
        <section className="lg:col-span-8 xl:col-span-9 space-y-5 min-w-0 max-w-full">
          {assetError && (
            <div className="rounded-xl border border-crimson-border bg-crimson-soft p-4 text-[13.5px] text-crimson-accent">
              {assetError}
            </div>
          )}

          {loadingAsset && !pkg ? (
            <div className="card-elevated rounded-xl p-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="size-5 animate-spin text-emerald-accent" />
              <span className="font-mono text-xs">
                Fetching live Robinhood Chain state &amp; signing EIP-712 proof…
              </span>
            </div>
          ) : (
            pkg &&
            summary && (
              <>
                {/* Dossier Masthead Card */}
                <div className="card-elevated rounded-2xl overflow-hidden">
                  <div
                    className="h-[4px] w-full transition-colors duration-300"
                    style={{
                      backgroundColor: getTokenBrand(summary.symbol).color,
                    }}
                  />
                  <div
                    className="flex flex-wrap items-start justify-between gap-4 border-b border-border bg-surface/80 p-5 sm:p-6"
                    style={{
                      backgroundImage: `linear-gradient(125deg, ${getTokenBrand(summary.symbol).softBg} 0%, transparent 58%)`,
                    }}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <StockTokenAvatar
                        symbol={summary.symbol}
                        contract={summary.contract}
                        size="lg"
                        className="mt-0.5"
                      />
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h2 className="text-[24px] font-semibold tracking-tight text-foreground">
                            {summary.symbol}
                          </h2>
                          <span className="text-[15px] text-muted-foreground">
                            {summary.name}
                          </span>
                          <StatusBadge tone={signalToTone(summary.identityStatus)} dot>
                            {summary.identityStatus}
                          </StatusBadge>
                          <StatusBadge tone={signalToTone(summary.availabilityStatus)}>
                            {summary.availabilityStatus}
                          </StatusBadge>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[12px] text-muted-foreground">
                          <button
                            type="button"
                            onClick={() =>
                              summary.contract && copyValue("contract", summary.contract)
                            }
                            className="inline-flex items-center gap-1.5 hover:text-foreground cursor-pointer"
                          >
                            Contract: {shortHash(summary.contract, 10, 8)}
                            {copied === "contract" ? (
                              <Check className="size-3 text-emerald-accent" />
                            ) : (
                              <Copy className="size-3" />
                            )}
                          </button>
                          <span>
                            Block:{" "}
                            <strong className="text-foreground">
                              {summary.blockNumber ? `#${summary.blockNumber}` : "—"}
                            </strong>
                          </span>
                          <span>
                            Checked:{" "}
                            {new Date(pkg.query.requested_at).toLocaleTimeString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => summary.symbol && watchlist.toggle(summary.symbol)}
                        title={
                          watchlist.isPinned(summary.symbol)
                            ? "Remove from Watchlist"
                            : "Pin to Watchlist"
                        }
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 font-mono text-[12px] transition-colors cursor-pointer",
                          watchlist.isPinned(summary.symbol)
                            ? "border-amber-border bg-amber-soft text-amber-accent"
                            : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted",
                        )}
                      >
                        <Star
                          className={cn(
                            "size-3.5",
                            watchlist.isPinned(summary.symbol) && "fill-current",
                          )}
                        />
                        {watchlist.isPinned(summary.symbol) ? "Pinned" : "Pin"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const shareUrl = `${window.location.origin}/explorer?symbol=${encodeURIComponent(summary.symbol ?? selectedSymbol)}`;
                          copyValue("share-link", shareUrl);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 font-mono text-[12px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Copy direct link to this verified asset dossier"
                      >
                        {copied === "share-link" ? (
                          <Check className="size-3.5 text-emerald-accent" />
                        ) : (
                          <Link2 className="size-3.5" />
                        )}
                        {copied === "share-link" ? "Copied" : "Link"}
                      </button>

                      <a
                        href={`https://x.com/intent/tweet?text=${encodeURIComponent(
                          `$${summary.symbol} Stock Token on Robinhood Chain: ${formatUsd(summary.normalisedMid)} (${summary.multiplier ?? "1"}x uiMultiplier) verified at block #${summary.blockNumber ?? "live"} via NortAI — proof: ${shortHash(summary.contentHash, 10, 4)}`,
                        )}&url=${encodeURIComponent(
                          `https://nortai.vercel.app/explorer?symbol=${encodeURIComponent(summary.symbol ?? selectedSymbol)}`,
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 font-mono text-[12px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                        title="Share verified proof snapshot on X"
                      >
                        <Share2 className="size-3.5" />
                        Share
                      </a>

                      <button
                        type="button"
                        onClick={() => loadAsset(selectedSymbol)}
                        disabled={loadingAsset}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 font-mono text-[12px] text-foreground hover:bg-muted transition-colors cursor-pointer"
                      >
                        <RefreshCw
                          className={cn("size-3.5", loadingAsset && "animate-spin")}
                        />
                        Refresh
                      </button>
                    </div>
                  </div>

                  {/* Verification Actions Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6 bg-card">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() => runVerification("offline")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[13px] font-medium text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {verifying && verifyMode === "offline" ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <ShieldCheck className="size-4" />
                        )}
                        Verify Proof (Offline)
                      </button>

                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() => runVerification("onchain")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-border bg-emerald-soft px-3.5 text-[13px] font-medium text-emerald-accent hover:bg-emerald-accent/15 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {verifying && verifyMode === "onchain" ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="size-4" />
                        )}
                        Verify On-Chain
                      </button>

                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() => runVerification("tamper")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-crimson-border bg-crimson-soft px-3.5 text-[13px] font-medium text-crimson-accent hover:bg-crimson-accent/15 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {verifying && verifyMode === "tamper" ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <ShieldAlert className="size-4" />
                        )}
                        Tamper Test
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyValue("hash", summary.contentHash)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 font-mono text-[11.5px] text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {copied === "hash" ? (
                          <Check className="size-3 text-emerald-accent" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                        {shortHash(summary.contentHash, 8, 4)}
                      </button>
                      <button
                        type="button"
                        onClick={downloadJson}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 font-mono text-[11.5px] text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <Download className="size-3.5" />
                        JSON
                      </button>
                    </div>
                  </div>

                  {/* Live Verification Result Box */}
                  {verifyReport && (
                    <div
                      className={cn(
                        "border-t p-5 sm:px-6",
                        verifyReport.valid
                          ? "border-emerald-border bg-emerald-soft/60"
                          : "border-crimson-border bg-crimson-soft/70",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-mono text-[13px] font-semibold">
                          {verifyReport.valid ? (
                            <CheckCircle2 className="size-4 text-emerald-accent" />
                          ) : (
                            <XCircle className="size-4 text-crimson-accent" />
                          )}
                          <span
                            className={
                              verifyReport.valid
                                ? "text-emerald-accent"
                                : "text-crimson-accent"
                            }
                          >
                            {verifyReport.valid
                              ? `PROOF VERIFIED — ${verifyReport.checks.filter((c) => c.passed).length}/${verifyReport.checks.length} CHECKS PASSED`
                              : verifyMode === "tamper"
                                ? 'TAMPER DETECTED — MUTATED obs_rhj_price.bid → "999999.00" REJECTED'
                                : "VERIFICATION FAILED"}
                          </span>
                        </div>
                        <span className="font-mono text-[11.5px] text-muted-foreground">
                          Signer: {shortHash(verifyReport.recovered_signer, 10, 6)}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1.5 font-mono text-[12px]">
                        {verifyReport.checks.map((c) => (
                          <div
                            key={c.name}
                            className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-3"
                          >
                            <span
                              className={cn(
                                "inline-block w-14 shrink-0 rounded px-1.5 py-0.5 text-center text-[10.5px] font-semibold",
                                c.passed
                                  ? "bg-card text-emerald-accent border border-emerald-border"
                                  : "bg-crimson-accent text-white",
                              )}
                            >
                              {c.passed ? "PASS" : "FAIL"}
                            </span>
                            <span className="font-semibold text-foreground sm:w-52 shrink-0">
                              {c.name}
                            </span>
                            <span
                              className={cn(
                                "break-all",
                                c.passed
                                  ? "text-muted-foreground"
                                  : "text-crimson-accent",
                              )}
                            >
                              {c.details}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Price Basis Reconciliation (2-row layout) */}
                <div className="card-elevated rounded-xl overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-5 py-3.5">
                    <div>
                      <h3 className="text-[14.5px] font-semibold text-foreground">
                        Price Basis Reconciliation
                      </h3>
                      <p className="text-[12px] text-muted-foreground">
                        Exact 18-decimal BigInt normalisation: Raw Equity Mid × On-Chain{" "}
                        <span className="font-mono text-foreground">uiMultiplier()</span>
                      </p>
                    </div>
                    {summary.spreadBps && (
                      <span className="font-mono text-[11.5px] text-muted-foreground">
                        Bid/Ask spread: {summary.spreadBps} bps
                      </span>
                    )}
                  </div>

                  {/* Row 1: 3-column Normalisation Equation */}
                  <div className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <div className="p-4 sm:p-5">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                        Raw Underlying Mid
                      </div>
                      <div className="mt-1.5 font-mono text-[22px] font-semibold text-foreground tabular-nums">
                        {formatUsd(summary.rawMid)}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                        Robinhood /rhj/prices
                      </div>
                    </div>

                    <div className="p-4 sm:p-5">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                        On-Chain uiMultiplier()
                      </div>
                      <div className="mt-1.5 font-mono text-[22px] font-semibold text-foreground tabular-nums">
                        {summary.multiplier ? `${summary.multiplier}×` : "—"}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                        Block #{summary.blockNumber ?? "—"} Multicall3
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 bg-emerald-soft/35">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-emerald-accent font-medium">
                        Normalised Token Mid
                      </div>
                      <div className="mt-1.5 font-mono text-[22px] font-semibold text-emerald-accent tabular-nums">
                        {formatUsd(summary.normalisedMid)}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                        Comparable to Chainlink TRV
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Chainlink Matched Feeds */}
                  {summary.feeds.length > 0 && (
                    <div className="border-t border-border bg-surface/60 p-4 sm:p-5">
                      <div className="mb-3 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                        Matched Chainlink Feeds ({summary.feeds.length})
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {summary.feeds.map((feed) => (
                          <div
                            key={feed.id}
                            className="rounded-lg border border-border bg-card p-4"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[13px] font-semibold text-foreground">
                                {feed.name}
                              </span>
                              <StatusBadge tone={signalToTone(feed.freshness)}>
                                {feed.freshness}
                              </StatusBadge>
                            </div>
                            <div className="mt-2 flex items-baseline justify-between gap-2">
                              <span className="font-mono text-[20px] font-semibold text-foreground tabular-nums">
                                {formatUsd(feed.price)}
                              </span>
                              <span
                                className={cn(
                                  "font-mono text-[12.5px] font-semibold tabular-nums",
                                  feed.multiplierAdjusted === "unverified"
                                    ? "text-amber-accent"
                                    : "text-emerald-accent",
                                )}
                              >
                                {feed.multiplierAdjusted === "unverified"
                                  ? "unverified basis"
                                  : formatBps(feed.diffBps)}
                              </span>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
                              <span>{feed.schedule}</span>
                              <span>
                                {feed.ageSec !== null
                                  ? `age ${feed.ageSec}s`
                                  : shortHash(feed.proxyAddress, 6, 4)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Deterministic Signals Table */}
                <div className="card-elevated rounded-xl overflow-hidden">
                  <div className="flex items-center justify-between border-b border-border bg-surface px-5 py-3.5">
                    <h3 className="text-[14.5px] font-semibold text-foreground">
                      Deterministic Signals ({pkg.signals.length})
                    </h3>
                    <span className="font-mono text-[11.5px] text-muted-foreground">
                      rules {pkg.signals[0]?.rules_version ?? "v0.1"}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] border-collapse text-left">
                      <thead>
                        <tr className="border-b border-border bg-surface/50 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                          <th className="px-5 py-2.5 font-medium">Signal</th>
                          <th className="px-4 py-2.5 font-medium">Status</th>
                          <th className="px-5 py-2.5 font-medium">Reasoning</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-[13px]">
                        {pkg.signals.map((sig) => (
                          <tr key={sig.id}>
                            <td className="px-5 py-3 font-mono text-[12px] font-medium text-foreground align-top whitespace-nowrap">
                              {sig.id}
                            </td>
                            <td className="px-4 py-3 align-top">
                              <StatusBadge tone={signalToTone(sig.status)}>
                                {sig.status}
                              </StatusBadge>
                            </td>
                            <td className="px-5 py-3 text-muted-foreground align-top leading-relaxed">
                              {sig.explanation}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Corporate Actions & On-Chain State */}
                <div className="grid gap-5 md:grid-cols-2">
                  <div className="card-elevated rounded-xl p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[14.5px] font-semibold text-foreground">
                        Corporate Actions
                      </h3>
                      <StatusBadge tone={signalToTone(summary.corporateActionStatus)}>
                        {summary.corporateActionStatus}
                      </StatusBadge>
                    </div>
                    {summary.corporateActions.length === 0 ? (
                      <p className="mt-3 text-[13px] text-muted-foreground">
                        No active or upcoming splits/dividends reported on{" "}
                        <span className="font-mono text-foreground">/rhj/corporate-actions</span>.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {summary.corporateActions.slice(0, 4).map((ca, i) => (
                          <div
                            key={i}
                            className="rounded-lg border border-border bg-surface p-3 font-mono text-[12px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-foreground">
                                {String(ca.type ?? ca.action_type ?? "CORPORATE_ACTION")}
                              </span>
                              <StatusBadge tone={signalToTone(String(ca.status ?? ""))}>
                                {String(ca.status ?? "RECORDED")}
                              </StatusBadge>
                            </div>
                            <div className="mt-1.5 text-muted-foreground">
                              {ca.amount ? `Amount: $${String(ca.amount)} · ` : ""}
                              {ca.ex_date ? `Ex-date: ${String(ca.ex_date)}` : ""}
                              {ca.effective_date
                                ? `Effective: ${String(ca.effective_date)}`
                                : ""}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="card-elevated rounded-xl p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[14.5px] font-semibold text-foreground">
                        On-Chain Contract State
                      </h3>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Block #{summary.blockNumber ?? "—"}
                      </span>
                    </div>
                    {summary.onchainState ? (
                      <div className="mt-3 divide-y divide-border font-mono text-[12px]">
                        {[
                          ["paused", String(summary.onchainState.paused ?? "false")],
                          [
                            "oraclePaused",
                            String(summary.onchainState.oraclePaused ?? "false"),
                          ],
                          [
                            "uiMultiplier",
                            String(summary.onchainState.uiMultiplier ?? "—"),
                          ],
                          [
                            "newUIMultiplier",
                            String(summary.onchainState.newUIMultiplier ?? "—"),
                          ],
                          ["uid", shortHash(String(summary.onchainState.uid ?? "—"), 10, 6)],
                        ].map(([k, v]) => (
                          <div
                            key={k}
                            className="flex items-center justify-between py-2 gap-3"
                          >
                            <span className="text-muted-foreground">{k}</span>
                            <span className="text-foreground font-medium">{v}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center gap-2 text-[13px] text-amber-accent">
                        <AlertTriangle className="size-4" />
                        On-chain state unavailable for this query.
                      </div>
                    )}
                  </div>
                </div>

                {/* Collapsible Signed JSON Package */}
                <div className="card-elevated rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowRawJson((v) => !v)}
                    className="flex w-full items-center justify-between bg-surface px-5 py-3.5 text-left hover:bg-muted/70 transition-colors cursor-pointer"
                  >
                    <span className="text-[14px] font-semibold text-foreground">
                      Raw Signed Evidence Package ({pkg.observations.length} observations,{" "}
                      {pkg.derivations.length} derivations)
                    </span>
                    {showRawJson ? (
                      <ChevronDown className="size-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="size-4 text-muted-foreground" />
                    )}
                  </button>
                  {showRawJson && (
                    <pre className="max-h-[480px] overflow-auto border-t border-border p-5 font-mono text-[11.5px] leading-relaxed text-foreground">
                      {JSON.stringify(pkg, null, 2)}
                    </pre>
                  )}
                </div>
              </>
            )
          )}
        </section>
      </div>
    </main>
  );
}
