"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, Moon, Sun, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NortAIMark } from "./brand-mark";
import { COLOR_PALETTES, useTheme } from "./theme-provider";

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
  const { theme, toggleTheme, palette, cyclePalette } = useTheme();
  const [etTime, setEtTime] = useState<string>("--:--:--");
  const [mobileOpen, setMobileOpen] = useState(false);

  const activePalette =
    COLOR_PALETTES.find((p) => p.id === palette) ?? COLOR_PALETTES[0]!;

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
            <span className="hidden lg:inline-block rounded-full border border-border bg-card/70 px-2 py-0.5 font-mono text-[9.5px] font-medium tracking-[0.12em] text-muted-foreground">
              CHAIN 4663
            </span>
          </span>
        </Link>

        {/* Center Navigation Links */}
        <nav
          className="hidden md:flex items-center gap-0.5 rounded-full border border-border/70 bg-card/45 p-1"
          aria-label="Primary navigation"
        >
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
                  "relative rounded-full px-3.5 py-1 text-[13px] font-medium transition-all",
                  active
                    ? "bg-foreground text-background shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-card/60",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div
            className="hidden xl:flex items-center gap-1.5 rounded-full border border-border bg-card/65 px-3 py-1 font-mono text-[11px] text-muted-foreground tabular-nums"
            title="Live US Eastern Time (NYSE / Robinhood Session Clock)"
          >
            <span className="size-1.5 rounded-full bg-emerald-accent" />
            <span className="text-foreground font-medium">{etTime}</span>
            <span>ET</span>
          </div>

          <button
            type="button"
            onClick={cyclePalette}
            aria-label={`Switch color palette (current: ${activePalette.label})`}
            title={`Color Mood: ${activePalette.label} — click to switch`}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card/75 px-2.5 text-[11.5px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors cursor-pointer"
          >
            <span className="flex items-center -space-x-1" aria-hidden="true">
              {activePalette.dots.map((hex, i) => (
                <span
                  key={i}
                  className="size-2.5 rounded-full ring-1 ring-card"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </span>
            <span className="hidden sm:inline font-mono text-[10.5px] text-muted-foreground">
              {activePalette.label}
            </span>
          </button>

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
            className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-card/75 text-muted-foreground hover:text-foreground hover:border-border-strong hover:bg-card transition-colors cursor-pointer"
          >
            {theme === "light" ? (
              <Moon className="size-3.5" />
            ) : (
              <Sun className="size-3.5" />
            )}
          </button>

          <Link
            href="/explorer"
            className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[12.5px] font-medium text-primary-foreground hover:opacity-90 transition-opacity"
          >
            Explorer
            <ArrowUpRight className="size-3.5" />
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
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
        <div className="glass-panel mt-2 rounded-2xl p-4 md:hidden">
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
                    "rounded-xl px-3.5 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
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
                className="inline-flex h-8 items-center gap-1 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground"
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
