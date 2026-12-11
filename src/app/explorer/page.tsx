import React, { Suspense } from "react";
import type { Metadata } from "next";
import { ExplorerClient } from "@/components/nortai/explorer-client";

export const metadata: Metadata = {
  title: "Proof Explorer",
  description:
    "Search all 212 official Robinhood Chain Stock Tokens, inspect exact 18-decimal multiplier normalisation, and verify EIP-712 proofs on-chain.",
};

export default function ExplorerPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1280px] px-5 py-16 font-mono text-xs text-muted-foreground">
          Loading NortAI Proof Explorer…
        </div>
      }
    >
      <ExplorerClient />
    </Suspense>
  );
}
