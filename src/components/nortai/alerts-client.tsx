"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Check,
  Copy,
  Loader2,
  Radar,
  Search,
} from "lucide-react";
import type { EvidenceAlert } from "@/core/alerts";
import {
  describeError,
  nortaiApi,
  shortHash,
} from "@/lib/nortai-client";
import { cn } from "@/lib/utils";
import { StatusBadge, signalToTone } from "./status-badge";
import { StockTokenAvatar } from "./token-avatar";

const SEVERITIES = ["all", "critical", "warning", "info"] as const;

export function AlertsClient() {
  const [alerts, setAlerts] = useState<EvidenceAlert[]>([]);
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = async (scan: boolean) => {
    if (scan) setScanning(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await nortaiApi.getAlerts({ scan, limit: 50 });
      setAlerts(res.alerts);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
      setScanning(false);
    }
  };

  useEffect(() => {
    loadAlerts(true);
  }, []);

  const filtered = alerts.filter((a) => {
    if (severity !== "all" && a.severity !== severity) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.symbol.toLowerCase().includes(q) ||
      a.title.toLowerCase().includes(q) ||
      a.summary.toLowerCase().includes(q) ||
      a.kind.toLowerCase().includes(q)
    );
  });

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <main className="mx-auto max-w-[1220px] px-4 pt-5 pb-12 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-[28px] p-5 sm:p-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Proof-Linked Feed · X &amp; Telegram Ready
          </div>
          <h1 className="mt-1.5 text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px]">
            Live Mainnet Alerts<span className="text-emerald-accent">.</span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14.5px] text-muted-foreground">
            Deterministic alerts for session transitions, in-progress corporate
            actions, oracle pauses, halts, and feed divergences — every alert
            carries its signed <span className="font-mono text-foreground">content_hash</span> and
            Robinhood Chain block anchor.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAlerts(true)}
          disabled={scanning}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-primary px-5 text-[13.5px] font-medium text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
        >
          {scanning ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Radar className="size-4" />
          )}
          {scanning ? "Scanning Chainlink Tokens…" : "Scan Live Mainnet"}
        </button>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-lg border border-border bg-surface p-1 font-mono text-[12px]">
          {SEVERITIES.map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverity(sev)}
              className={cn(
                "rounded-md px-3 py-1.5 capitalize font-medium transition-colors cursor-pointer",
                severity === sev
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {sev}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by ticker or event…"
            className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-[13px] text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
          />
        </div>
      </div>

      {error && alerts.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-crimson-border bg-crimson-soft p-4 text-[13.5px] text-crimson-accent"
        >
          Couldn&apos;t refresh alerts, so the list below may be out of date. {error}
        </div>
      )}

      {/* Alerts List */}
      {error && alerts.length === 0 && !loading && !scanning ? (
        <div
          role="alert"
          className="card-elevated rounded-xl p-12 text-center space-y-3"
        >
          <AlertTriangle className="mx-auto size-6 text-crimson-accent" aria-hidden="true" />
          <div className="text-[15px] font-medium text-foreground">
            Couldn&apos;t load alerts
          </div>
          <p className="text-[13px] text-muted-foreground">{error}</p>
          <button
            type="button"
            onClick={() => loadAlerts(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[13px] font-medium text-primary-foreground hover:bg-primary/90 transition-colors cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : loading && alerts.length === 0 ? (
        <div className="card-elevated rounded-xl p-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="size-5 animate-spin text-emerald-accent" />
          <span className="font-mono text-xs">
            Scanning Chainlink-fed Stock Tokens on Robinhood Chain…
          </span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card-elevated rounded-xl p-12 text-center space-y-2">
          <Bell className="mx-auto size-6 text-muted-foreground" />
          <div className="text-[15px] font-medium text-foreground">
            No alerts match the current filter
          </div>
          <p className="text-[13px] text-muted-foreground">
            Click <strong>Scan Live Mainnet</strong> to evaluate active Stock
            Tokens or switch the severity filter to <strong>All</strong>.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((a) => (
            <article
              key={a.id}
              className="card-elevated rounded-xl p-5 flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <StockTokenAvatar
                    symbol={a.symbol}
                    contract={a.contract}
                    size="sm"
                    className="mt-0.5"
                  />
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={signalToTone(a.severity)} dot>
                        {a.severity.toUpperCase()}
                      </StatusBadge>
                      <span className="font-mono text-[14px] font-semibold text-foreground">
                        ${a.symbol}
                      </span>
                      <span className="rounded border border-border bg-surface px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                        {a.kind}
                      </span>
                    </div>
                    <h2 className="text-[16px] font-semibold text-foreground">
                      {a.title}
                    </h2>
                    <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                      {a.summary}
                    </p>
                  </div>
                </div>

                <Link
                  href={`/explorer?symbol=${encodeURIComponent(a.symbol)}`}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-border bg-surface px-3 font-mono text-[12px] font-medium text-foreground hover:bg-muted transition-colors"
                >
                  Inspect Proof
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5 font-mono text-[11.5px] text-muted-foreground">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    Block:{" "}
                    <strong className="text-foreground">
                      {a.proof_ref.block_number
                        ? `#${a.proof_ref.block_number}`
                        : "—"}
                    </strong>
                  </span>
                  <span>
                    Proof: {shortHash(a.proof_ref.content_hash, 10, 6)}
                  </span>
                  <span>
                    {new Date(a.detected_at).toLocaleTimeString()}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copy(`${a.id}-x`, a.formatted.x_post)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-[11px] text-foreground hover:bg-muted cursor-pointer"
                  >
                    {copiedId === `${a.id}-x` ? (
                      <Check className="size-3 text-emerald-accent" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    Copy X Post
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copy(`${a.id}-tg`, a.formatted.telegram_markdown)
                    }
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-[11px] text-foreground hover:bg-muted cursor-pointer"
                  >
                    {copiedId === `${a.id}-tg` ? (
                      <Check className="size-3 text-emerald-accent" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    Copy Telegram
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
