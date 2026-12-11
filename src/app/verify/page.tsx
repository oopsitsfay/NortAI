import React from "react";
import type { Metadata } from "next";
import { nortaiService } from "@/lib/nortai-server";
import { VerifyClient } from "@/components/nortai/verify-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verify Any Proof",
  description:
    "Independently verify any NortAI AssetStateEvidence package offline or against live Robinhood Chain blocks.",
};

export default function VerifyPage() {
  return <VerifyClient defaultSigner={nortaiService.signerAddress ?? ""} />;
}
