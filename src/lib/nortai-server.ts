// Shared singleton Hono app + EvidenceService for Next.js App Router API routes
// and server-side live data hydration.
import type { Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { AiSummaryInterpreter } from "../adapters/ai-summary";
import { CoinGeckoClient } from "../adapters/coingecko";
import { createApp } from "../api/app";
import { createDefaultCouncil, type StockTokenCouncil } from "../council/council";
import { EvidenceService } from "../service";

type GlobalNortAI = typeof globalThis & {
  __nortaiService?: EvidenceService;
  __nortaiApp?: ReturnType<typeof createApp>;
  __nortaiCouncil?: StockTokenCouncil;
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
  const interpreter = new AiSummaryInterpreter();
  g.__nortaiService = new EvidenceService({ signerPrivateKey, interpreter });
  // The super agent writes its summary with the same swappable model as ?explain=true.
  g.__nortaiCouncil = createDefaultCouncil(g.__nortaiService, new CoinGeckoClient(), interpreter.chat);
}

if (!g.__nortaiApp) {
  g.__nortaiApp = createApp(g.__nortaiService, { council: g.__nortaiCouncil });
}

export const nortaiService = g.__nortaiService;
export const nortaiApp = g.__nortaiApp;
export const nortaiCouncil = g.__nortaiCouncil;
