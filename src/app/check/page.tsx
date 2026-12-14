import type { Metadata } from "next";
import React from "react";
import { TokenCheckSection } from "@/components/nortai/token-check";

export const metadata: Metadata = {
  title: "Rug check any token",
  description:
    "Paste a token's contract address and nortAI's agents check it for rug-pull signs: mint and freeze authority, honeypot flag, creator wallet and sells, holder spread, liquidity and pool age, on Solana, Base, Ethereum and BNB Chain.",
};

export default function CheckPage() {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
      <TokenCheckSection variant="page" />
    </main>
  );
}
