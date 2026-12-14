// Shared singleton Hono app + EvidenceService for Next.js App Router API routes
// and server-side live data hydration.
import type { Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { AiSummaryInterpreter } from "../adapters/ai-summary";
import { createApp } from "../api/app";
import { EvidenceService } from "../service";

type GlobalNortAI = typeof globalThis & {
  __nortaiService?: EvidenceService;
  __nortaiApp?: ReturnType<typeof createApp>;
};

const g = globalThis as GlobalNortAI;

if (!g.__nortaiService) {
  const envKey = process.env.EVIDENCE_SIGNER_KEY as Hex | undefined;
  const signerPrivateKey = envKey ?? generatePrivateKey();
  if (!envKey) {
    console.warn(
      "[nortai] EVIDENCE_SIGNER_KEY not set — using ephemeral EIP-712 key. Set a persistent EVIDENCE_SIGNER_KEY in Vercel Environment Variables for production.",
    );
  }
  g.__nortaiService = new EvidenceService({
    signerPrivateKey,
    interpreter: new AiSummaryInterpreter(),
  });
}

if (!g.__nortaiApp) {
  g.__nortaiApp = createApp(g.__nortaiService);
}

export const nortaiService = g.__nortaiService;
export const nortaiApp = g.__nortaiApp;
