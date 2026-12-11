"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Check, Menu, Moon, Sun, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "./theme-provider";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/explorer", label: "Explorer" },
  { href: "/alerts", label: "Alerts" },
  { href: "/verify", label: "Verify" },
  { href: "/developers", label: "Developers" },
];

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
  const { theme, toggleTheme } = useTheme();
  const [etTime, setEtTime] = useState<string>("--:--:--");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const update = () => setEtTime(formatEtTime(new Date()));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8">
        {/* Left Brand Lockup */}
        <Link href="/" className="flex items-center gap-2.5 group shrink-0">
          <span className="flex size-8 items-center justify-center rounded-lg bg-foreground text-background transition-transform group-hover:scale-[1.03]">
            <Check className="size-4 stroke-[2.8] text-emerald-accent" />
          </span>
          <span className="flex items-center gap-2">
            <span className="text-[16px] font-semibold tracking-[-0.02em] text-foreground">
              NortAI
            </span>
            <span className="hidden sm:inline-block rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wider text-muted-foreground">
              ROBINHOOD CHAIN
            </span>
          </span>
        </Link>

        {/* Center Navigation Links */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative rounded-md px-3 py-1.5 text-[13.5px] font-medium transition-colors",
                  active
                    ? "text-foreground bg-muted/80"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          <div
            className="hidden lg:flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 font-mono text-[11.5px] text-muted-foreground tabular-nums"
            title="Live US Eastern Time (NYSE / Robinhood Session Clock)"
          >
            <span className="size-1.5 rounded-full bg-emerald-accent" />
            <span className="text-foreground font-medium">{etTime}</span>
            <span>ET</span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "light"
                ? "Switch to Obsidian Dark theme"
                : "Switch to Architectural Light theme"
            }
            title={
              theme === "light"
                ? "Switch to Obsidian Dark"
                : "Switch to Architectural Light"
            }
            className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
          >
            {theme === "light" ? (
              <Moon className="size-4" />
            ) : (
              <Sun className="size-4" />
            )}
          </button>

          <Link
            href="/explorer"
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[13px] font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            Launch Explorer
            <ArrowUpRight className="size-3.5" />
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="inline-flex md:hidden size-9 items-center justify-center rounded-lg border border-border bg-card text-foreground cursor-pointer"
          >
            {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-border bg-background px-5 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-md px-3 py-2 text-sm font-medium",
                    active
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {etTime} ET · Chain 4663
              </span>
              <Link
                href="/explorer"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground"
              >
                Open Explorer
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
