// HTTP server entrypoint for the NortAI REST API.
import { serve } from "@hono/node-server";
import { createNortaiRuntime } from "../bootstrap";

const port = Number(process.env.PORT ?? 3000);
const { app, service, interpreter, coingecko, kv, signerPersistent } = createNortaiRuntime();

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`[nortai] REST API listening on http://localhost:${info.port}`);
  console.log(`[nortai] EIP-712 signer: ${service.signerAddress} (${signerPersistent ? "persistent" : "temporary"})`);
  console.log(`[nortai] Storage: ${kv.kind === "redis" ? "Redis" : "memory only"}`);
  console.log(`[nortai] AI summary: ${interpreter.enabled ? `enabled (${interpreter.model})` : "disabled (set AI_SUMMARY_API_KEY to enable)"}`);
  console.log(`[nortai] Stock token council: ${coingecko.enabled ? `CoinGecko ${coingecko.plan} key set` : "no CoinGecko key (set COINGECKO_API_KEY)"}`);
});
