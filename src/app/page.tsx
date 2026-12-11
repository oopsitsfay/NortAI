import React from "react";
import { nortaiService } from "@/lib/nortai-server";
import { LandingClient, type LandingInitialData } from "@/components/nortai/landing-client";

export const dynamic = "force-dynamic";

export default async function HomePage() {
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
