// One place that builds nortAI's server pieces from the environment, shared by the Next.js routes,
// the Vercel Hono entry and the standalone API server.
import type { Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { AiSummaryInterpreter } from "./adapters/ai-summary";
import { CoinGeckoClient } from "./adapters/coingecko";
import { createApp } from "./api/app";
import { createDefaultCouncil, type StockTokenCouncil } from "./council/council";
import { EvidenceService } from "./service";
import { createHash, randomBytes } from "node:crypto";
import { createKvFromEnv, type KvStore } from "./store/kv";
import { UsageTracker } from "./store/usage";

const PRIVATE_KEY_RE = /^0x[0-9a-fA-F]{64}$/;

export interface NortaiRuntime {
  service: EvidenceService;
  council: StockTokenCouncil;
  kv: KvStore;
  interpreter: AiSummaryInterpreter;
  coingecko: CoinGeckoClient;
  /** False when the signing key was made up at start, so signatures change on every restart. */
  signerPersistent: boolean;
  usage: UsageTracker;
  app: ReturnType<typeof createApp>;
}

export function createNortaiRuntime(env: Record<string, string | undefined> = process.env): NortaiRuntime {
  const envKey = env.EVIDENCE_SIGNER_KEY?.trim();
  let signerPrivateKey: Hex;
  let signerPersistent = false;
  if (envKey && PRIVATE_KEY_RE.test(envKey)) {
    signerPrivateKey = envKey as Hex;
    signerPersistent = true;
  } else {
    signerPrivateKey = generatePrivateKey();
    console.warn(
      envKey
        ? "[nortai] EVIDENCE_SIGNER_KEY is not a 0x-prefixed 32-byte hex key, so a temporary key is used. Run `npm run keygen` for a valid one."
        : "[nortai] EVIDENCE_SIGNER_KEY not set, so a temporary signing key is used and signatures change on every restart. Run `npm run keygen` and add the key in Vercel Environment Variables.",
    );
  }
  const kv = createKvFromEnv(env);
  if (kv.kind === "memory") {
    console.warn("[nortai] No Redis store configured (KV_REST_API_URL + KV_REST_API_TOKEN, or REDIS_URL), so council runs are kept in memory only.");
  }
  const interpreter = new AiSummaryInterpreter();
  const service = new EvidenceService({ signerPrivateKey, interpreter });
  const coingecko = new CoinGeckoClient();
  const council = createDefaultCouncil(service, coingecko, interpreter.chat, kv);
  // Callers are counted by a salted hash of their IP. The salt comes from USAGE_SALT, else is derived from
  // the signing key so it stays the same across instances; with neither it is random for this instance.
  const salt =
    env.USAGE_SALT?.trim() ||
    (signerPersistent ? createHash("sha256").update(`nortai-usage:${signerPrivateKey}`).digest("hex") : randomBytes(16).toString("hex"));
  const usage = new UsageTracker(kv, salt);
  council.onSealed = (run) => usage.recordRun(run);
  const app = createApp(service, { council, signerPersistent, kv, usage });
  return { service, council, kv, interpreter, coingecko, signerPersistent, usage, app };
}
