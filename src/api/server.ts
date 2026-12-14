// HTTP server entrypoint for the NortAI REST API.
import { serve } from "@hono/node-server";
import type { Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { createApp } from "./app";
import { AiSummaryInterpreter } from "../adapters/ai-summary";
import { EvidenceService } from "../service";

const port = Number(process.env.PORT ?? 3000);
const envKey = process.env.EVIDENCE_SIGNER_KEY as Hex | undefined;
const signerKey = envKey ?? generatePrivateKey();

if (!envKey) {
  console.warn("[nortai] EVIDENCE_SIGNER_KEY not set — generated ephemeral dev EIP-712 signing key.");
}

const interpreter = new AiSummaryInterpreter();
const service = new EvidenceService({
  signerPrivateKey: signerKey,
  interpreter,
});

const app = createApp(service);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`[nortai] REST API listening on http://localhost:${info.port}`);
  console.log(`[nortai] EIP-712 signer: ${service.signerAddress}`);
  console.log(`[nortai] AI summary: ${interpreter.enabled ? `enabled (${interpreter.model})` : "disabled (set AI_SUMMARY_API_KEY to enable)"}`);
});
