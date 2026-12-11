"use client";

import React from "react";
import { getTokenBrand } from "@/lib/token-branding";
import { cn } from "@/lib/utils";

/**
 * Renders crisp, distinct company/asset vector emblems in each Stock Token's
 * official brand color so every ticker (GOOGL, NVDA, TSLA, AAPL, MSFT, AMZN,
 * META, ANT, AMD, COIN, PLTR, etc.) is immediately recognizable instead of
 * sharing Robinhood's identical generic lime feather placeholder.
 */
function BrandGlyph({ symbol }: { symbol: string }) {
  switch (symbol) {
    case "GOOGL":
    case "GOOG":
      return (
        <svg viewBox="0 0 24 24" className="size-[62%]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.44-1.69 4.22-5.27 4.22-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.08 14.69 3.1 12.17 3.1 7.05 3.1 2.9 7.25 2.9 12.45s4.15 9.35 9.27 9.35c5.35 0 8.9-3.76 8.9-9.05 0-.61-.07-1.08-.15-1.65z"
          />
        </svg>
      );
    case "NVDA":
      return (
        <svg viewBox="0 0 24 24" className="size-[64%]" fill="none" aria-hidden="true">
          <path
            d="M3.5 12c2.2-3.7 5.7-5.6 9.8-5.6 3.2 0 5.9 1.6 7.2 4.3-1.4 3.4-4.5 5.7-8.4 5.7-3.4 0-6.2-1.7-8.6-4.4z"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M7.8 12.1c1.3-1.8 3.1-2.7 5.2-2.7 1.8 0 3.2.8 4 2.3-.9 1.8-2.5 2.9-4.6 2.9-1.8 0-3.3-.9-4.6-2.5z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "TSLA":
      return (
        <svg viewBox="0 0 24 24" className="size-[62%]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M12 5.4c3.4 0 6.5.5 8.8 1.5l-.8 1.9c-1.8-.6-3.9-1-6.1-1.1L12 10.1l-1.9-2.4c-2.2.1-4.3.5-6.1 1.1l-.8-1.9C5.5 5.9 8.6 5.4 12 5.4zm0 5.9l2.4-2.5c.8 0 1.7.1 2.5.3L12 20.5 7.1 9.1c.8-.2 1.7-.3 2.5-.3L12 11.3z"
          />
        </svg>
      );
    case "AAPL":
      return (
        <svg viewBox="0 0 24 24" className="size-[60%]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M15.6 4.2c.6-.8 1-1.8.9-2.9-.9.1-2 .6-2.6 1.4-.6.7-1.1 1.7-.9 2.8 1 .1 2-.5 2.6-1.3zm3.2 12.2c-.5 1.1-.7 1.6-1.4 2.6-.9 1.4-2.1 3-3.6 3-1.3 0-1.7-.9-3.5-.9s-2.2.9-3.6.9c-1.5 0-2.6-1.5-3.5-2.9C.7 15.3.4 11 2 8.5c1.1-1.7 2.9-2.7 4.6-2.7 1.7 0 2.8 1 4.2 1 1.4 0 2.2-1 4.2-1 1.5 0 3.1.8 4.2 2.2-3.7 2-3.1 7.3.6 8.4z"
          />
        </svg>
      );
    case "MSFT":
      return (
        <svg viewBox="0 0 24 24" className="size-[56%]" aria-hidden="true">
          <rect x="3" y="3" width="8.3" height="8.3" rx="0.8" fill="#F25022" />
          <rect x="12.7" y="3" width="8.3" height="8.3" rx="0.8" fill="#7FBA00" />
          <rect x="3" y="12.7" width="8.3" height="8.3" rx="0.8" fill="#00A4EF" />
          <rect x="12.7" y="12.7" width="8.3" height="8.3" rx="0.8" fill="#FFB900" />
        </svg>
      );
    case "AMZN":
      return (
        <svg viewBox="0 0 24 24" className="size-[64%]" fill="none" aria-hidden="true">
          <text
            x="12"
            y="14.5"
            fill="#FFFFFF"
            fontSize="12.5"
            fontWeight="700"
            fontFamily="var(--font-sans)"
            textAnchor="middle"
          >
            a
          </text>
          <path
            d="M5 17.3c3.9 2.3 9.7 2.4 13.7.2"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M17.2 16.3l2.3.5-.7 2.2"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "META":
      return (
        <svg viewBox="0 0 24 24" className="size-[64%]" fill="none" aria-hidden="true">
          <path
            d="M4.2 15.6c0-4.2 2-7.8 4.2-7.8 1.6 0 2.7 1.4 3.6 3.1.9-1.7 2-3.1 3.6-3.1 2.2 0 4.2 3.6 4.2 7.8 0 1.9-1 2.8-2.2 2.8-1.4 0-2.5-1.2-4.2-4.1l-1.4-2.4-1.4 2.4c-1.7 2.9-2.8 4.1-4.2 4.1-1.2 0-2.2-.9-2.2-2.8z"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "ANT":
      return (
        <svg viewBox="0 0 24 24" className="size-[62%]" fill="none" aria-hidden="true">
          <path
            d="M4.5 18.5L9.4 5.5h2.2l4.9 13h-2.4l-1.1-3.1H8l-1.1 3.1H4.5zm4.3-5.2h3.4L10.5 8.5l-1.7 4.8z"
            fill="#FFFFFF"
          />
          <path
            d="M15.1 5.5h2.3l4.6 13h-2.3l-4.6-13z"
            fill="#FFFFFF"
            opacity="0.9"
          />
        </svg>
      );
    case "AMD":
      return (
        <svg viewBox="0 0 24 24" className="size-[58%]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M5 4h15v15l-4.2-4.2V8.2H9.2L5 4zm0 16v-6.5l4.2-4.2v6.5h6.5L11.5 20H5z"
          />
        </svg>
      );
    case "COIN":
      return (
        <svg viewBox="0 0 24 24" className="size-[60%]" fill="none" aria-hidden="true">
          <path
            d="M16.8 9.2A5.5 5.5 0 1 0 16.8 14.8"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "PLTR":
      return (
        <svg viewBox="0 0 24 24" className="size-[60%]" fill="none" aria-hidden="true">
          <circle cx="12" cy="9.5" r="4.5" stroke="#FFFFFF" strokeWidth="2.2" />
          <path
            d="M6.5 17.5L12 15.2l5.5 2.3"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "CRCL":
      return (
        <svg viewBox="0 0 24 24" className="size-[60%]" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="6.8" stroke="#FFFFFF" strokeWidth="2.2" />
          <circle cx="12" cy="12" r="2.7" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
    case "SPCX":
      return (
        <svg viewBox="0 0 24 24" className="size-[62%]" fill="none" aria-hidden="true">
          <path
            d="M5 17.5L15.5 7.5M6.5 7.5L14.5 17.5"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M11 11.5c3-2.9 6.3-4.7 9.5-5.2"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "SPY":
    case "VOO":
      return (
        <svg viewBox="0 0 24 24" className="size-[60%]" fill="none" aria-hidden="true">
          <path
            d="M4.5 16.5l4.2-4.2 3.3 2.5 7.5-7.8"
            stroke="#FFFFFF"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 7h4v4"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "QQQ":
      return (
        <svg viewBox="0 0 24 24" className="size-[60%]" fill="none" aria-hidden="true">
          <circle cx="11.5" cy="11.5" r="5.8" stroke="#FFFFFF" strokeWidth="2.3" />
          <path
            d="M15.2 15.2L19.5 19.5"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case "NFLX":
      return (
        <svg viewBox="0 0 24 24" className="size-[58%]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M7 4h3.1l3.9 10.6V4H17v16h-3.1L10 9.4V20H7V4z"
          />
        </svg>
      );
    case "ORCL":
      return (
        <svg viewBox="0 0 24 24" className="size-[64%]" fill="none" aria-hidden="true">
          <rect
            x="3.5"
            y="7.5"
            width="17"
            height="9"
            rx="4.5"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
        </svg>
      );
    case "MSTR":
      return (
        <svg viewBox="0 0 24 24" className="size-[58%]" aria-hidden="true">
          <rect x="4" y="6" width="3.4" height="12" rx="0.6" fill="#FFFFFF" />
          <rect x="10.3" y="4" width="3.4" height="16" rx="0.6" fill="#FFFFFF" />
          <rect x="16.6" y="8" width="3.4" height="10" rx="0.6" fill="#FFFFFF" />
        </svg>
      );
    default: {
      const label = symbol.slice(0, 3);
      return (
        <span
          className={cn(
            "font-mono font-bold tracking-[-0.04em] text-white leading-none",
            label.length >= 3 ? "text-[0.82em]" : "text-[0.95em]",
          )}
        >
          {label}
        </span>
      );
    }
  }
}

export function StockTokenAvatar({
  symbol,
  size = "md",
  className,
}: {
  symbol: string | null | undefined;
  contract?: string | null;
  logoUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const brand = getTokenBrand(symbol);
  const sym = brand.symbol;
  // Microsoft uses its iconic 4-color window panes on a crisp obsidian square
  const bgColor = sym === "MSFT" ? "#111827" : brand.color;

  const sizeClass =
    size === "xs"
      ? "size-5 text-[9px] rounded-[5px]"
      : size === "sm"
        ? "size-7 text-[11px] rounded-md"
        : size === "lg"
          ? "size-11 text-[14px] rounded-xl"
          : "size-8 text-[12px] rounded-lg";

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]",
        sizeClass,
        className,
      )}
      style={{
        backgroundColor: bgColor,
        border: `1px solid ${brand.border}`,
      }}
      title={`${sym} · Official Brand Emblem`}
    >
      <BrandGlyph symbol={sym} />
    </span>
  );
}
