import React from "react";
import { cn } from "@/lib/utils";

/**
 * Bespoke NortAI geometric brand emblem:
 * Architectural angular "N" fused with a precision North-Star directional apex
 * in surgical emerald — representing true north & verifiable financial state.
 */
export function NortAIMark({
  size = "md",
  inverted = false,
  className,
}: {
  size?: "sm" | "md" | "lg";
  inverted?: boolean;
  className?: string;
}) {
  const boxClass =
    size === "sm"
      ? "size-7 rounded-md"
      : size === "lg"
        ? "size-10 rounded-xl"
        : "size-8 rounded-lg";

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none",
        inverted
          ? "bg-white text-[#0B0F17]"
          : "bg-foreground text-background",
        boxClass,
        className,
      )}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        className="size-[74%]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Architectural N spine */}
        <path
          d="M7.5 24.5V8.25L21.5 23.75V14.25"
          stroke="currentColor"
          strokeWidth="3.1"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        {/* True-North directional emerald apex */}
        <path
          d="M21.5 5.5L23.15 9.35L27 11L23.15 12.65L21.5 16.5L19.85 12.65L16 11L19.85 9.35L21.5 5.5Z"
          fill="#10B981"
        />
      </svg>
    </span>
  );
}
