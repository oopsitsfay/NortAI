import React from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import type { Verdict, VerdictTone } from "@/core/verdict";
import { cn } from "@/lib/utils";

const TONE: Record<VerdictTone, { box: string; icon: string; Icon: typeof CheckCircle2; label: string }> = {
  clear: {
    box: "border-emerald-border bg-emerald-soft/60",
    icon: "text-emerald-accent",
    Icon: CheckCircle2,
    label: "Checks clear",
  },
  caution: {
    box: "border-amber-border bg-amber-soft/60",
    icon: "text-amber-accent",
    Icon: AlertTriangle,
    label: "Worth a look",
  },
  problem: {
    box: "border-crimson-border bg-crimson-soft/60",
    icon: "text-crimson-accent",
    Icon: XCircle,
    label: "Problem found",
  },
};

/**
 * One plain-English line at the top of a proof receipt, read from the signals.
 * The tone label is for screen readers; sighted readers get it from the icon and colour.
 */
export function VerdictLine({ verdict, className }: { verdict: Verdict; className?: string }) {
  const t = TONE[verdict.tone];
  return (
    <p
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[14px] font-medium leading-snug text-foreground",
        t.box,
        className,
      )}
      title={`Read from ${new Set(verdict.parts.flatMap((p) => p.signal_ids)).size} signals (${verdict.rules_version})`}
    >
      <t.Icon className={cn("mt-[1px] size-4 shrink-0", t.icon)} aria-hidden="true" />
      <span>
        <span className="sr-only">{t.label}: </span>
        {verdict.line}
      </span>
    </p>
  );
}
