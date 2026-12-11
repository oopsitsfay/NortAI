// HTTP server entrypoint for the Evidence Layer REST API.
import { serve } from "@hono/node-server";
import type { Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { createApp } from "./app.js";
import { OffRouterInterpreter } from "../adapters/offrouter.js";
import { EvidenceService } from "../service.js";

const port = Number(process.env.PORT ?? 3000);
const envKey = process.env.EVIDENCE_SIGNER_KEY as Hex | undefined;
const signerKey = envKey ?? generatePrivateKey();

if (!envKey) {
  console.warn("[evidence-layer] EVIDENCE_SIGNER_KEY not set — generated ephemeral dev EIP-712 signing key.");
}

const interpreter = new OffRouterInterpreter();
const service = new EvidenceService({
  signerPrivateKey: signerKey,
  interpreter,
});

const app = createApp(service);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`[evidence-layer] REST API listening on http://localhost:${info.port}`);
  console.log(`[evidence-layer] EIP-712 signer: ${service.signerAddress}`);
  console.log(`[evidence-layer] OffRouter interpretation: ${interpreter.enabled ? `enabled (${interpreter.model})` : "disabled (set OFFROUTER_API_KEY to enable)"}`);
});
