import React, { Suspense } from "react";
import type { Metadata } from "next";
import { ExplorerClient } from "@/components/nortai/explorer-client";
import ExplorerLoading from "./loading";

export const metadata: Metadata = {
  title: "Proof Explorer",
  description:
    "Search all 212 official Robinhood Chain Stock Tokens, inspect exact 18-decimal multiplier normalisation, and verify EIP-712 proofs on-chain.",
};

export default function ExplorerPage() {
  return (
    <Suspense fallback={<ExplorerLoading />}>
      <ExplorerClient />
    </Suspense>
  );
}
