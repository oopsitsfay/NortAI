import React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

export type MascotName = "nortai" | "price" | "peg" | "liquidity" | "market";

const MASCOT_ALT: Record<MascotName, string> = {
  nortai: "nortAI, the super agent",
  price: "The price agent",
  peg: "The peg agent",
  liquidity: "The liquidity agent",
  market: "The market agent",
};

/**
 * One of nortAI's five characters: green nortAI (the super agent) and its four agents
 * (blue price, purple peg, orange liquidity, red market). Cut-out WebP in /public/mascots.
 */
export function Mascot({
  name,
  size = 64,
  className,
  decorative = false,
}: {
  name: MascotName;
  size?: number;
  className?: string;
  decorative?: boolean;
}) {
  const src = size <= 96 ? `/mascots/${name}-sm.webp` : `/mascots/${name}.webp`;
  return (
    <Image
      src={src}
      alt={decorative ? "" : MASCOT_ALT[name]}
      width={size}
      height={size}
      className={cn("shrink-0 select-none object-contain", className)}
      draggable={false}
    />
  );
}

/** nortAI's mark: the green nortAI character. */
export function NortAIMark({
  size = "md",
  className,
}: {
  size?: "sm" | "md" | "lg";
  /** Kept for older call sites; the character reads on light and dark grounds alike. */
  inverted?: boolean;
  className?: string;
}) {
  const px = size === "sm" ? 34 : size === "lg" ? 48 : 40;
  return <Mascot name="nortai" size={px} decorative className={className} />;
}
