"use client";

import React, { useEffect, useState } from "react";
import { nortaiApi, type SessionResponse } from "@/lib/nortai-client";
import { StatusBadge, signalToTone } from "./status-badge";

function getEtMinutesNow(): { mins: number; clockStr: string; dayStr: string } {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hour12: false,
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hh = Number(map.hour ?? 0) % 24;
  const mm = Number(map.minute ?? 0);
  const ss = Number(map.second ?? 0);
  return {
    mins: hh * 60 + mm + ss / 60,
    clockStr: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")} ET`,
    dayStr: map.weekday ?? "",
  };
}

export function SessionTimeline({
  initialSession,
  compact = false,
  frameless = false,
}: {
  initialSession?: SessionResponse | null;
  compact?: boolean;
  frameless?: boolean;
}) {
  const [session, setSession] = useState<SessionResponse | null>(
    initialSession ?? null,
  );
  const [etNow, setEtNow] = useState<{ mins: number; clockStr: string; dayStr: string } | null>(null);

  useEffect(() => {
    setEtNow(getEtMinutesNow());
    const timer = window.setInterval(() => setEtNow(getEtMinutesNow()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!initialSession) {
      nortaiApi.getSession().then(setSession).catch(() => {});
    }
    const poll = window.setInterval(() => {
      nortaiApi.getSession().then(setSession).catch(() => {});
    }, 30_000);
    return () => window.clearInterval(poll);
  }, [initialSession]);

  const endUser = session?.end_user_clock;
  const oracle = session?.oracle_24_5_clock;
  const tok = session?.tokenization_window;

  const diverges =
    endUser &&
    oracle &&
    endUser.name !== oracle.name &&
    endUser.name !== "unknown" &&
    oracle.name !== "unknown";

  const markerPct = etNow ? Math.min(99.5, Math.max(0.5, (etNow.mins / 1440) * 100)) : null;

  return (
    <div
      className={
        frameless
          ? "overflow-hidden bg-transparent"
          : "card-elevated rounded-2xl overflow-hidden"
      }
    >
      {/* Three Independent Market Clocks */}
      <div className="grid divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
        {/* Clock 1: Robinhood End-User */}
        <div className={compact ? "p-4 sm:p-5" : "p-5 sm:p-6"}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Robinhood End-User Clock
            </span>
            <StatusBadge tone={signalToTone(endUser?.name)} dot>
              {endUser ? endUser.name.toUpperCase() : "LOADING"}
            </StatusBadge>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-lg font-semibold tracking-tight text-foreground tabular-nums">
              {etNow ? etNow.clockStr : "--:--:-- ET"}
            </span>
            <span className="font-mono text-[11.5px] text-muted-foreground">
              {endUser ? `bucket: ${endUser.capability_key ?? "closed"}` : "US Eastern"}
            </span>
          </div>
          <p className="mt-1.5 text-[12.5px] text-muted-foreground">
            Pre-market opens <span className="font-mono text-foreground">07:00 ET</span> · Regular{" "}
            <span className="font-mono text-foreground">09:30–16:00 ET</span>
          </p>
        </div>

        {/* Clock 2: Chainlink 24/5 Oracle */}
        <div className={compact ? "p-4 sm:p-5" : "p-5 sm:p-6"}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Chainlink 24/5 Oracle Clock
            </span>
            <StatusBadge tone={diverges ? "amber" : signalToTone(oracle?.name)} dot>
              {diverges
                ? "CLOCK DIVERGENCE"
                : oracle
                  ? oracle.name.toUpperCase()
                  : "LOADING"}
            </StatusBadge>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-lg font-semibold tracking-tight text-foreground">
              {oracle ? oracle.name.replace(/_/g, " ").toUpperCase() : "—"}
            </span>
            <span className="font-mono text-[11.5px] text-muted-foreground">
              {diverges ? "04:00–07:00 ET gap" : "in sync"}
            </span>
          </div>
          <p className="mt-1.5 text-[12.5px] text-muted-foreground">
            Pre-market opens <span className="font-mono text-foreground">04:00 ET</span> · Pauses on weekends
          </p>
        </div>

        {/* Clock 3: Tokenization Window */}
        <div className={compact ? "p-4 sm:p-5" : "p-5 sm:p-6"}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Tokenization Mint / Burn
            </span>
            <StatusBadge tone={tok?.open ? "emerald" : "neutral"} dot>
              {tok ? (tok.open ? "OPEN" : "CLOSED") : "LOADING"}
            </StatusBadge>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-lg font-semibold tracking-tight text-foreground">
              {tok ? (tok.open ? "AP Window Open" : "Weekend Closed") : "—"}
            </span>
            <span className="font-mono text-[11.5px] text-muted-foreground">
              CET / CEST
            </span>
          </div>
          <p className="mt-1.5 text-[12.5px] text-muted-foreground">
            Mon <span className="font-mono text-foreground">02:00</span> – Sat{" "}
            <span className="font-mono text-foreground">02:00 Europe/Paris</span> (AP only)
          </p>
        </div>
      </div>

      {/* 24-Hour Proportional US Eastern Session Timeline */}
      <div className="border-t border-border bg-surface px-5 py-4 sm:px-6 sm:py-5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
          <span className="uppercase tracking-wider">
            24-Hour US Eastern Session Timeline {etNow?.dayStr ? `(${etNow.dayStr})` : ""}
          </span>
          {diverges ? (
            <span className="font-medium text-amber-accent">
              Active 04:00–07:00 ET Divergence · Chainlink Pre-Market vs. Robinhood Overnight
            </span>
          ) : (
            <span>
              {endUser?.next?.at
                ? `Next transition (${endUser.next.name.replace(/_/g, " ")}): ${new Date(endUser.next.at).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hour12: false })} ET`
                : "Deterministic NYSE 2026–2027 holiday calendar"}
            </span>
          )}
        </div>

        {/* Exact proportional bar */}
        <div className="relative flex h-10 w-full overflow-hidden rounded-lg border border-border bg-card font-mono text-[11px]">
          <div
            style={{ width: "16.67%" }}
            className="flex items-center justify-center border-r border-dashed border-amber-accent/60 bg-muted/60 text-muted-foreground px-1 truncate"
            title="00:00 – 04:00 ET: Overnight (both clocks)"
          >
            <span className="hidden sm:inline">Overnight</span>
            <span className="sm:hidden">00–04</span>
          </div>
          <div
            style={{ width: "12.50%" }}
            className="flex items-center justify-center border-r border-border bg-amber-soft text-amber-accent font-medium px-1 truncate"
            title="04:00 – 07:00 ET: Chainlink Pre-Market vs Robinhood Overnight divergence window"
          >
            <span className="hidden md:inline">04–07 Diverge</span>
            <span className="md:hidden">Diverge</span>
          </div>
          <div
            style={{ width: "10.42%" }}
            className="flex items-center justify-center border-r border-border bg-emerald-soft/60 text-emerald-accent px-1 truncate"
            title="07:00 – 09:30 ET: Pre-Market (both clocks aligned)"
          >
            Pre
          </div>
          <div
            style={{ width: "27.08%" }}
            className="flex items-center justify-center border-r border-border bg-emerald-accent/15 dark:bg-emerald-accent/20 text-emerald-accent font-semibold px-1 truncate"
            title="09:30 – 16:00 ET: Regular NYSE / NASDAQ Market Hours"
          >
            <span className="hidden sm:inline">Regular (09:30–16:00)</span>
            <span className="sm:hidden">Regular</span>
          </div>
          <div
            style={{ width: "16.67%" }}
            className="flex items-center justify-center border-r border-border bg-amber-soft/50 text-amber-accent/90 px-1 truncate"
            title="16:00 – 20:00 ET: After-Hours Extended Session"
          >
            <span className="hidden sm:inline">After-Hours</span>
            <span className="sm:hidden">Post</span>
          </div>
          <div
            style={{ width: "16.66%" }}
            className="flex items-center justify-center bg-muted/60 text-muted-foreground px-1 truncate"
            title="20:00 – 24:00 ET: Overnight Session"
          >
            <span className="hidden sm:inline">Overnight</span>
            <span className="sm:hidden">20–24</span>
          </div>

          {/* Live ET Marker Needle */}
          {markerPct !== null && (
            <div
              style={{ left: `${markerPct}%` }}
              className="pointer-events-none absolute top-0 bottom-0 w-[2.5px] -translate-x-1/2 bg-foreground shadow-[0_0_0_1.5px_var(--card)]"
              title={`Current US Eastern Time: ${etNow?.clockStr}`}
            />
          )}
        </div>

        {/* Exact proportional tick labels */}
        <div className="relative mt-2 h-4 font-mono text-[10.5px] text-muted-foreground tabular-nums select-none">
          <span className="absolute left-0">00:00</span>
          <span
            style={{ left: "16.67%" }}
            className="absolute -translate-x-1/2 text-amber-accent font-medium"
          >
            04:00
          </span>
          <span style={{ left: "29.17%" }} className="absolute -translate-x-1/2">
            07:00
          </span>
          <span
            style={{ left: "39.58%" }}
            className="absolute -translate-x-1/2 hidden sm:inline"
          >
            09:30
          </span>
          <span style={{ left: "66.67%" }} className="absolute -translate-x-1/2">
            16:00
          </span>
          <span
            style={{ left: "83.33%" }}
            className="absolute -translate-x-1/2 hidden sm:inline"
          >
            20:00
          </span>
          <span className="absolute right-0">24:00</span>
        </div>
      </div>
    </div>
  );
}
