"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NortAIMark } from "./brand-mark";

// The home page is the Solana agent council; the original Robinhood Chain build lives under /robinhood
// and its tools (Explorer, Alerts, Verify, Developers). Each mode gets its own links.
const AGENT_NAV_ITEMS = [
  { href: "/#brief", label: "Brief" },
  { href: "/#markets", label: "Markets" },
  { href: "/#pools", label: "Pools" },
  { href: "/#council", label: "Stock tokens" },
  { href: "/#agents", label: "Agents" },
];

const ROBINHOOD_NAV_ITEMS = [
  { href: "/", label: "Agent council" },
  { href: "/robinhood", label: "Overview" },
  { href: "/explorer", label: "Explorer" },
  { href: "/alerts", label: "Alerts" },
  { href: "/verify", label: "Verify" },
  { href: "/developers", label: "Developers" },
];

function isActive(href: string, pathname: string): boolean {
  if (href.includes("#")) return false;
  if (href === "/" || href === "/robinhood") return pathname === href;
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
  const agentMode = pathname === "/";
  const NAV_ITEMS = agentMode ? AGENT_NAV_ITEMS : ROBINHOOD_NAV_ITEMS;
  const cta = agentMode
    ? { href: "/#council", label: "Run the council", short: "Run council" }
    : { href: "/explorer", label: "Launch Explorer", short: "Open Explorer" };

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
    <header className="sticky top-3 z-40 mx-auto w-full max-w-[1220px] px-4 sm:px-6 lg:px-8">
      <div className="glass-panel flex h-[58px] items-center justify-between gap-3 rounded-2xl md:rounded-full px-3.5 sm:px-5">
        {/* Left Brand Lockup */}
        <Link href="/" className="flex items-center gap-2.5 group shrink-0">
          <NortAIMark
            size="sm"
            className="transition-transform group-hover:scale-[1.04]"
          />
          <span className="flex items-center gap-2">
            <span className="text-[16px] font-semibold tracking-[-0.025em] text-foreground">
              NortAI
              <span className="text-emerald-accent">.</span>
            </span>
            <span className="hidden lg:inline-block rounded-full border border-border bg-card/75 px-2 py-0.5 font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground">
              {agentMode ? "SOLANA · AGENTS" : "CHAIN 4663"}
            </span>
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
                  "relative rounded-full px-3.5 py-1 text-[13px] font-medium transition-all",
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
          <div
            className="hidden lg:flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-1 font-mono text-[11px] text-muted-foreground tabular-nums"
            title="Live US Eastern Time (NYSE / Robinhood Session Clock)"
          >
            <span className="size-1.5 rounded-full bg-emerald-accent" aria-hidden="true" />
            <span className="text-foreground font-medium">{etTime}</span>
            <span>ET</span>
          </div>

          <Link
            href={cta.href}
            className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-4 text-[12.5px] font-medium text-primary-foreground hover:opacity-90 transition-opacity"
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
                {etTime} ET · {agentMode ? "Solana" : "Chain 4663"}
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
