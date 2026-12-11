import React from "react";
import type { Metadata } from "next";
import { nortaiService } from "@/lib/nortai-server";
import { DevelopersClient } from "@/components/nortai/developers-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Developers & $NORT Utility",
  description:
    "NortAI REST API, OpenAPI 3.1, MCP Server, CLI verifier, and non-custodial $NORT hold-to-access tiers on Robinhood Chain.",
};

export default function DevelopersPage() {
  return <DevelopersClient signer={nortaiService.signerAddress ?? ""} />;
}
