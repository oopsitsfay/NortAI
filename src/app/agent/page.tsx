import type { Metadata } from "next";
import React from "react";
import { AgentApp } from "@/components/nortai/agent-client";

export const metadata: Metadata = {
  title: "Your agent",
  description:
    "Set up a nortAI watch agent: give it your Solana wallets and it checks every token you hold for rug signs, and alerts you when the dev sells, liquidity is pulled or the risk goes up.",
};

export default function AgentPage() {
  return <AgentApp />;
}
