import React from "react";
import type { Metadata } from "next";
import { nortaiService } from "@/lib/nortai-server";
import { LandingClient, type LandingInitialData } from "@/components/nortai/landing-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Robinhood Chain",
  description:
    "Session-aware market state, exact 18-decimal normalisation and block-pinned EIP-712 proofs for Stock Tokens on Robinhood Chain (chain ID 4663).",
};

export default async function RobinhoodPage() {
  const session = nortaiService.getMarketSession();
  let totalAssets = 212;
  let withFeeds = 36;
  let initialHeroPkg = null;

  try {
    const [dir, googl] = await Promise.all([
      nortaiService.listAssets({ onlyWithFeeds: false }),
      nortaiService.getAssetState("GOOGL"),
    ]);
    if (dir.ok) {
      totalAssets = dir.total;
      withFeeds = dir.with_chainlink_feeds;
    }
    initialHeroPkg = googl;
  } catch {
    // Client will hydrate live if SSR upstream fetch times out
  }

  const initial: LandingInitialData = {
    signer: nortaiService.signerAddress ?? null,
    totalAssets,
    withFeeds,
    session,
    initialHeroPkg,
  };

  return <LandingClient initial={initial} />;
}
