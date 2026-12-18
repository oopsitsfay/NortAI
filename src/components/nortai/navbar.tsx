"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/#council", label: "Council" },
  { href: "/#guardrail", label: "Guardrail" },
  { href: "/check", label: "Rug check" },
  { href: "/chat", label: "Chat" },
  { href: "/agent", label: "My agent" },
  { href: "/#for-agents", label: "For agents" },
];

const CTA = { href: "/#for-agents", label: "Plug in your agent", short: "Plug in" };

/** Total API and MCP calls, from the public counters. /v1/stats isn't counted itself. */
function useLiveCalls(): number | null {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let stop = false;
    fetch("/v1/stats", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => !stop && typeof j?.calls?.total === "number" && setN(j.calls.total))
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, []);
  return n;
}

function isActive(href: string, pathname: string): boolean {
  if (href.includes("#")) return false;
  if (href === "/") return pathname === href;
  return pathname.startsWith(href);
}

function formatEtTime(now: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(now);
}

export function Navbar() {
  const pathname = usePathname();
  const [etTime, setEtTime] = useState<string>("--:--:--");
  const [mobileOpen, setMobileOpen] = useState(false);
  const cta = CTA;
  const calls = useLiveCalls();

  // Close the mobile menu whenever the route changes.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Let Escape close the mobile menu.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  useEffect(() => {
    const update = () => setEtTime(formatEtTime(new Date()));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <header className="sticky top-3 z-40 mx-auto w-full max-w-[1260px] px-4 sm:px-6 lg:px-8">
      <div className="glass-panel flex h-[58px] items-center justify-between gap-3 rounded-2xl md:rounded-full px-3.5 sm:px-5">
        {/* Left Brand Lockup */}
        <Link href="/" className="group flex shrink-0 items-center gap-2.5" aria-label="nort home">
          <span className="flex size-8 items-center justify-center rounded-[9px] border border-border-strong bg-card transition-transform group-hover:scale-[1.04]">
            <svg viewBox="0 0 32 32" className="size-[22px]" fill="none" aria-hidden="true">
              <path d="M7.5 24.5V8.25L21.5 23.75V14.25" stroke="currentColor" strokeWidth="3.1" strokeLinecap="square" />
              <path d="M21.5 5.5L23.15 9.35L27 11L23.15 12.65L21.5 16.5L19.85 12.65L16 11L19.85 9.35L21.5 5.5Z" fill="#19D38F" />
            </svg>
          </span>
          <span className="font-display text-[20px] font-semibold tracking-[-0.04em] text-foreground">
            nort<span className="text-emerald-accent">.</span>
          </span>
        </Link>

        {/* Center Navigation Links */}
        <nav
          className="hidden md:flex items-center gap-0.5 rounded-full border border-border/70 bg-card/50 p-1"
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-medium transition-all lg:px-3.5",
                  active
                    ? "bg-foreground text-background shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-card/70",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls (clean — no theme or palette toggles) */}
        <div className="flex items-center gap-2">
          <Link
            href="/stats"
            className="hidden lg:flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-1 font-mono text-[11px] text-muted-foreground tabular-nums hover:text-foreground"
            title={`Live usage · ${etTime} ET`}
          >
            <span className="live-dot size-1.5 rounded-full bg-emerald-accent" aria-hidden="true" />
            {calls === null ? "live" : <>live · <span className="font-medium text-foreground">{calls.toLocaleString("en-US")}</span> calls</>}
          </Link>

          <Link
            href={cta.href}
            className="hidden sm:inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-[0_8px_30px_-10px_rgba(25,211,143,0.7)] transition-transform hover:-translate-y-px"
          >
            {cta.label}
            <ArrowUpRight className="size-3.5" />
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            className="inline-flex md:hidden size-8 items-center justify-center rounded-full border border-border bg-card/75 text-foreground cursor-pointer"
          >
            {mobileOpen ? (
              <X className="size-4" />
            ) : (
              <Menu className="size-4" />
            )}
          </button>
        </div>
      </div>

      {/* Floating Mobile Drawer */}
      {mobileOpen && (
        <nav
          id="mobile-nav"
          aria-label="Mobile navigation"
          className="glass-panel mt-2 rounded-2xl p-4 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href, pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-xl px-3.5 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:bg-card/75 hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {etTime} ET · Solana
              </span>
              <Link
                href={cta.href}
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground"
              >
                {cta.short}
              </Link>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
