import type { Metadata } from "next";
import React from "react";
import { CouncilClient } from "@/components/nortai/council-client";

export const metadata: Metadata = {
  title: "Stock token council",
  description:
    "Tokenized stocks (xStocks) on Solana, checked against the real stock: five agents check price, peg, liquidity and market hours, and every check is signed into a record anyone can re-check.",
};

export default function StocksPage() {
  return <CouncilClient mode="stocks" />;
}
