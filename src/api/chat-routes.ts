// REST route for chat mode: POST /v1/chat. People (the /chat page) and other agents ask in plain words;
// the agents answer with their findings and cards, and nortAI sums up.
import type { Env, Hono } from "hono";
import { z } from "zod";
import { MAX_CHAT_MESSAGE } from "../chat/intent";
import { ChatService } from "../chat/service";
import type { StockTokenCouncil } from "../council/council";
import { MarketRadarService } from "../markets/radar";
import { isTokenNetwork, TokenCheckService, validTokenAddress } from "../markets/token-check";
import type { KvStore } from "../store/kv";
import { validSolanaWallet } from "../agents/wallet";
import { createWalletWatch } from "./agent-routes";

const BodySchema = z.object({
  message: z.string().min(1).max(MAX_CHAT_MESSAGE * 2),
  context: z
    .object({
      token: z.object({ network: z.string(), address: z.string().max(64), symbol: z.string().max(40).nullable().optional() }).nullable().optional(),
      wallets: z.array(z.string().max(64)).max(5).nullable().optional(),
    })
    .optional(),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(2000) })).max(12).optional(),
  ai: z.boolean().optional(),
});

export function createChatService(council: StockTokenCouncil | undefined, kv?: KvStore): ChatService | undefined {
  if (!council) return undefined;
  return new ChatService(
    new TokenCheckService(council.coingecko, council.chat, kv),
    new MarketRadarService(council.coingecko, council.chat, kv),
    council,
    council.chat,
    createWalletWatch(council, kv),
  );
}

export function registerChatRoutes<E extends Env>(app: Hono<E>, council: StockTokenCouncil | undefined, kv?: KvStore): void {
  const chat = createChatService(council, kv);

  app.post("/v1/chat", async (c) => {
    if (!chat || !chat.enabled) {
      return c.json({ error: { code: "chat_unavailable", message: "Chat needs a CoinGecko key on this server." } }, 503);
    }
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: { code: "invalid_json", message: "Send JSON: { \"message\": \"is bonk safe?\" }." } }, 400);
    }
    const body = BodySchema.safeParse(raw);
    if (!body.success) {
      return c.json({ error: { code: "invalid_request", message: "Send { message, context?, history? } with a message of up to 500 characters." } }, 400);
    }
    // Only keep a context token that is a real address on a supported network.
    const t = body.data.context?.token;
    const token = t && isTokenNetwork(t.network) && validTokenAddress(t.network, t.address) ? { network: t.network, address: t.address, symbol: t.symbol ?? null } : null;
    const wallets = (body.data.context?.wallets ?? []).filter(validSolanaWallet);
    const res = await chat.reply({ message: body.data.message, context: { token, wallets }, history: body.data.history, ai: body.data.ai });
    return c.json(res);
  });
}
