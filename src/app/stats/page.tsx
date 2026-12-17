import type { Metadata } from "next";
import React from "react";
import { StatsClient } from "@/components/nortai/stats-client";

export const metadata: Metadata = {
  title: "Live usage",
  description: "Live counters for nort: API and MCP calls, distinct callers, what the council decided and runs anchored on Solana.",
};

export default function StatsPage() {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
      <StatsClient />
    </main>
  );
}
