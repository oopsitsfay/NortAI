import React from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/** Fixed, full-viewport fluid canvas: four slow-drifting blurred colour orbs + film grain. */
export function FluidBackground() {
  return (
    <div aria-hidden="true" className="fluid-canvas">
      <span className="fluid-orb o1" />
      <span className="fluid-orb o2" />
      <span className="fluid-orb o3" />
      <span className="fluid-orb o4" />
      <div className="fluid-grain" />
    </div>
  );
}

/** Accent-coloured full stop used after headlines (brand motif: "NortAI."). */
export function AccentDot() {
  return <span className="text-emerald-accent">.</span>;
}

/** macOS-style window frame used to showcase live product surfaces. */
export function MacWindow({
  url,
  caption,
  dark = false,
  className,
  bodyClassName,
  rightSlot,
  children,
}: {
  url: string;
  caption?: React.ReactNode;
  dark?: boolean;
  className?: string;
  bodyClassName?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <figure className={cn("min-w-0 max-w-full", className)}>
      <div className={cn("mac-window", dark && "mac-window-dark")}>
        <div className="mac-titlebar">
          <span className="flex shrink-0 items-center gap-[7px]" aria-hidden="true">
            <span className="mac-light" style={{ background: "#ff5f57" }} />
            <span className="mac-light" style={{ background: "#febc2e" }} />
            <span className="mac-light" style={{ background: "#28c840" }} />
          </span>
          <span
            className={cn(
              "mac-url",
              dark ? "text-[#9aa4b8]" : "text-muted-foreground",
            )}
          >
            <Lock className="size-3 shrink-0 opacity-70" aria-hidden="true" />
            <span className="truncate">{url}</span>
          </span>
          <span className="flex w-[46px] shrink-0 justify-end">{rightSlot}</span>
        </div>
        <div className={cn("min-w-0", bodyClassName)}>{children}</div>
      </div>
      {caption ? (
        <figcaption
          className={cn(
            "mt-3 px-1 font-mono text-[11.5px]",
            dark ? "text-[#9aa4b8]" : "text-muted-foreground",
          )}
        >
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** Large rounded frosted-glass section panel with a mono index strip (e.g. "NortAI 01 / 06"). */
export function GlassPanel({
  index,
  label,
  dark = false,
  id,
  className,
  children,
}: {
  index?: string;
  label?: string;
  dark?: boolean;
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn(
        "glass-panel rounded-[28px] p-5 sm:p-8 lg:p-10 min-w-0 max-w-full",
        dark && "glass-panel-dark",
        className,
      )}
    >
      {(index || label) && (
        <div className="mb-7 flex items-center justify-between gap-3 font-mono text-[11px] uppercase tracking-[0.16em] sm:mb-9">
          <span className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
            <span className={cn("font-semibold", dark ? "text-white" : "text-foreground")}>
              NortAI
            </span>
            {index && (
              <span className={dark ? "text-[#9aa4b8]" : "text-muted-foreground"}>
                {index}
              </span>
            )}
          </span>
          {label && (
            <span
              className={cn(
                "truncate text-right",
                dark ? "text-[#9aa4b8]" : "text-muted-foreground",
              )}
            >
              {label}
            </span>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

/** Rounded pill strip, used as a section footer showing the backing endpoint. */
export function PillBar({
  left,
  right,
  className,
}: {
  left: React.ReactNode;
  right: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("pill-bar mt-7 min-w-0", className)}>
      <span className="truncate text-muted-foreground">{left}</span>
      <span className="truncate font-medium text-foreground">{right}</span>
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
  return (
    <div
      className={cn(
        "font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}
