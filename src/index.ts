// Vercel zero-configuration Hono entrypoint.
// Direct `hono` import + default export lets Vercel's Hono preset serve all routes on Fluid Compute.
import { Hono } from "hono";
import type { Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { AiSummaryInterpreter } from "./adapters/ai-summary";
import { createApp } from "./api/app";
import { EvidenceService } from "./service";

const envKey = process.env.EVIDENCE_SIGNER_KEY as Hex | undefined;
const signerPrivateKey = envKey ?? generatePrivateKey();

if (!envKey) {
  console.warn(
    "[nortai] EVIDENCE_SIGNER_KEY not set — using ephemeral EIP-712 key. Set a persistent EVIDENCE_SIGNER_KEY in Vercel Environment Variables for production.",
  );
}

const service = new EvidenceService({
  signerPrivateKey,
  interpreter: new AiSummaryInterpreter(),
});

const app = new Hono();
app.route("/", createApp(service));

export { app, service };
export default app;
