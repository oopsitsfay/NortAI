import React from "react";
import { cn } from "@/lib/utils";

/** One calm, static mint-and-sky wash behind the top of every page. */
export function PageBackdrop() {
  return <div aria-hidden="true" className="page-backdrop" />;
}

/** Accent-coloured full stop used after headlines (brand motif: "NortAI."). */
export function AccentDot() {
  return <span className="text-emerald-accent">.</span>;
}

/** Rounded frosted-glass section. One per page section, never nested. */
export function GlassPanel({
  id,
  className,
  children,
  "aria-labelledby": labelledBy,
}: {
  id?: string;
  className?: string;
  children: React.ReactNode;
  "aria-labelledby"?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cn(
        "glass-panel rounded-3xl p-5 sm:p-8 lg:p-10 min-w-0 max-w-full scroll-mt-24",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** Eyebrow, title and optional line of copy that open a section, with an optional action on the right. */
export function SectionHeader({
  id,
  eyebrow,
  title,
  description,
  action,
  className,
}: {
  id?: string;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 max-w-[720px]">
        {eyebrow && <div className="type-eyebrow">{eyebrow}</div>}
        <h2 id={id} className={cn("type-title text-foreground", eyebrow && "mt-2")}>
          {title}
        </h2>
        {description && <p className="type-body mt-3">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Mono uppercase micro-label, e.g. "PALETTE", "THE ONE RULE". */
export function MicroLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("type-eyebrow", className)}>{children}</div>;
}
