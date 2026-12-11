import React from "react";
import { cn } from "@/lib/utils";

export type BadgeTone = "emerald" | "amber" | "crimson" | "neutral";

const TONE_CLASSES: Record<BadgeTone, string> = {
  emerald:
    "bg-emerald-soft text-emerald-accent border-emerald-border",
  amber:
    "bg-amber-soft text-amber-accent border-amber-border",
  crimson:
    "bg-crimson-soft text-crimson-accent border-crimson-border",
  neutral:
    "bg-muted text-muted-foreground border-border",
};

export function signalToTone(status: string | null | undefined): BadgeTone {
  const s = (status ?? "").toLowerCase();
  if (
    s.includes("verified") ||
    s === "official" ||
    s === "fresh" ||
    s === "aligned" ||
    s === "normal" ||
    s === "open" ||
    s === "regular" ||
    s === "ok" ||
    s === "none" ||
    s === "available"
  ) {
    return "emerald";
  }
  if (
    s.includes("unverified") ||
    s.includes("warn") ||
    s.includes("in_progress") ||
    s.includes("upcoming") ||
    s.includes("diverge") ||
    s.includes("stale") ||
    s.includes("pre_market") ||
    s.includes("after_hours") ||
    s.includes("extended") ||
    s.includes("paused_weekend")
  ) {
    return "amber";
  }
  if (
    s.includes("fail") ||
    s.includes("halt") ||
    s.includes("critical") ||
    s.includes("error") ||
    s.includes("missing") ||
    s.includes("mismatch") ||
    s.includes("paused")
  ) {
    return "crimson";
  }
  return "neutral";
}

export function StatusBadge({
  tone = "neutral",
  dot = false,
  className,
  children,
}: {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium tracking-tight whitespace-nowrap",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {dot && (
        <span
          className={cn(
            "size-1.5 rounded-full shrink-0",
            tone === "emerald" && "bg-emerald-accent",
            tone === "amber" && "bg-amber-accent",
            tone === "crimson" && "bg-crimson-accent",
            tone === "neutral" && "bg-muted-foreground",
          )}
        />
      )}
      {children}
    </span>
  );
}
