// Hono REST API exposing Stock Token evidence, session clocks, bulk states, verifiable alerts,
// non-custodial wallet token-gating, verification, OpenAPI 3.1, llms.txt, and the Live Proof Explorer UI.
import { Hono } from "hono";
import { cors } from "hono/cors";
import { ROBINHOOD_CHAIN_ID } from "../adapters/chain-rpc";
import type { AuthSessionPayload, TierId } from "../auth/tiers";
import { normaliseWatchlist, verifyAgentSessionExport, type AgentSessionExport } from "../core/agent-session";
import type { AlertKind } from "../core/alerts";
import { ENGINE_VERSION, SCHEMA_ID, type AssetStateEvidence } from "../schema/types";
import type { StockTokenCouncil } from "../council/council";
import type { EvidenceService } from "../service";
import { registerCouncilRoutes } from "./council-routes";
import { registerAgentRoutes } from "./agent-routes";
import { registerChatRoutes } from "./chat-routes";
import { registerRadarRoutes } from "./radar-routes";
import { registerTelegramRoutes, TELEGRAM_WEBHOOK_PATH } from "./telegram-routes";
import type { TelegramBot } from "../bot/telegram";
import type { KvStore } from "../store/kv";
import { classifySource, usageContext, type UsageTracker } from "../store/usage";
import { matchedRoutes } from "hono/route";

type AppEnv = {
  Variables: {
    authSession: AuthSessionPayload | null;
    tier: TierId;
  };
};

function buildOpenApiSpec() {
  return {
    openapi: "3.1.0",
    info: {
      title: "NortAI — Robinhood Chain Stock Tokens",
      version: ENGINE_VERSION,
      description:
        "Read-only, session-aware, agent-readable proof and signal layer for Stock Tokens on Robinhood Chain (chain ID 4663). Separates raw observations, deterministic derivations/signals, and an optional verifiable AI summary (model interpretation).",
    },
    paths: {
      "/": { get: { summary: "Live Stock Token Proof Explorer web UI", responses: { "200": { description: "HTML Explorer" } } } },
      "/v1/health": { get: { summary: "Service health, signer identity, and token-gating mode", responses: { "200": { description: "Health object" } } } },
      "/v1/stats": { get: { summary: "Live usage: API and MCP calls, distinct callers, sources, endpoints, council verdicts and Solana anchors (no IPs or hashes)", responses: { "200": { description: "Usage snapshot" } } } },
      "/v1/tiers": { get: { summary: "Utility token tiers, rate limits, bulk caps, and caller's resolved tier", responses: { "200": { description: "Tier configuration" } } } },
      "/v1/auth/nonce": { post: { summary: "Request a one-time EIP-191 non-custodial wallet sign-in nonce", responses: { "200": { description: "Challenge message" } } } },
      "/v1/auth/verify": { post: { summary: "Verify wallet signature, read on-chain ERC-20 balanceOf(), and issue tier bearer token", responses: { "200": { description: "Bearer token and tier" } } } },
      "/v1/session": {
        get: {
          summary: "Current documented market session clocks and Stock Token tokenization window",
          parameters: [{ name: "at", in: "query", required: false, schema: { type: "string", format: "date-time" } }],
          responses: { "200": { description: "Market session context" } },
        },
      },
      "/v1/assets": {
        get: {
          summary: "List official Robinhood Chain Stock Tokens and matched Chainlink feeds",
          parameters: [{ name: "with_feeds", in: "query", required: false, schema: { type: "boolean" } }],
          responses: { "200": { description: "Asset directory" } },
        },
      },
      "/v1/assets/states": {
        get: {
          summary: "Bulk fetch signed evidence packages for multiple Stock Tokens (tier-capped)",
          parameters: [
            { name: "symbols", in: "query", required: false, schema: { type: "string" }, description: "Comma-separated tickers or 0x addresses (e.g. NVDA,GOOGL,TSLA)." },
            { name: "with_feeds", in: "query", required: false, schema: { type: "boolean" }, description: "Fetch all Chainlink-fed Stock Tokens (requires Holder or Builder tier)." },
          ],
          responses: { "200": { description: "Bulk signed evidence packages" } },
        },
      },
      "/v1/assets/{symbolOrAddress}/state": {
        get: {
          summary: "Evidence-backed session, normalised observations, deterministic signals, and signed proof for one Stock Token",
          parameters: [
            { name: "symbolOrAddress", in: "path", required: true, schema: { type: "string" } },
            { name: "explain", in: "query", required: false, schema: { type: "boolean" } },
          ],
          responses: {
            "200": {
              description: `Sealed ${SCHEMA_ID} package`,
              headers: {
                "X-Evidence-Hash": { schema: { type: "string" } },
                "X-Evidence-Signer": { schema: { type: "string" } },
              },
            },
          },
        },
      },
      "/v1/alerts": {
        get: {
          summary: "Proof-linked alert feed (session transitions, corporate actions, halts, oracle pauses, feed divergences)",
          parameters: [
            { name: "severity", in: "query", required: false, schema: { type: "string", enum: ["info", "warning", "critical"] } },
            { name: "symbol", in: "query", required: false, schema: { type: "string" } },
            { name: "kind", in: "query", required: false, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer" } },
            { name: "scan", in: "query", required: false, schema: { type: "boolean" }, description: "Trigger a live batch scan before returning alerts." },
          ],
          responses: { "200": { description: "Proof-linked alerts with X/Telegram formatting" } },
        },
      },
      "/v1/agent-sessions": {
        post: {
          summary: "Create a saved agent session with a watchlist (tier-capped). Returns the session and a one-time session key",
          responses: { "201": { description: "Session view and key (send as X-Agent-Session-Key)" } },
        },
      },
      "/v1/agent-sessions/{id}": {
        get: { summary: "Session view: watchlist, chain head, and per-asset change cursors", responses: { "200": { description: "Session view" } } },
        delete: { summary: "Delete an agent session", responses: { "200": { description: "Deleted" } } },
      },
      "/v1/agent-sessions/{id}/watchlist": {
        put: { summary: "Replace the watchlist ({ symbols })", responses: { "200": { description: "Session view" } } },
        patch: { summary: "Add or remove watchlist entries ({ add, remove })", responses: { "200": { description: "Session view" } } },
      },
      "/v1/agent-sessions/{id}/states": {
        get: {
          summary: "Signed evidence for every watchlist asset, each bound to the session's hash-chained transcript",
          parameters: [
            { name: "only_changed", in: "query", required: false, schema: { type: "boolean" }, description: "Return only assets whose signals changed since their previous entry (all are still recorded)." },
          ],
          responses: { "200": { description: "Session states with transcript entries" } },
        },
      },
      "/v1/agent-sessions/{id}/transcript": {
        get: {
          summary: "Hash-chained transcript entries",
          parameters: [
            { name: "after_seq", in: "query", required: false, schema: { type: "integer" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer" } },
          ],
          responses: { "200": { description: "Transcript page" } },
        },
      },
      "/v1/agent-sessions/{id}/export": {
        get: { summary: "Export the session (watchlist + transcript, no key) for saving or moving to another instance", responses: { "200": { description: "Session export" } } },
      },
      "/v1/agent-sessions/import": {
        post: { summary: "Restore a saved session export after verifying its hash chain; issues a fresh key", responses: { "201": { description: "Restored session and key" } } },
      },
      "/v1/agent-sessions/verify": {
        post: { summary: "Verify a session export offline ({ export, packages? })", responses: { "200": { description: "Verification report" } } },
      },
      "/v1/council": {
        get: {
          summary: "Run the stock token council: price, peg, liquidity and market agents on Solana xStocks and Robinhood Chain, plus a super agent verdict, in a signed hash-linked record",
          parameters: [
            { name: "symbols", in: "query", required: false, schema: { type: "string" }, description: "Comma-separated tickers (default NVDA,TSLA,AAPL,GOOGL,AMZN; max 10)" },
            { name: "venues", in: "query", required: false, schema: { type: "string" }, description: "Chains to check: solana (default), robinhood_chain, or both comma-separated" },
            { name: "summary", in: "query", required: false, schema: { type: "boolean" }, description: "false skips the AI summary" },
            { name: "fresh", in: "query", required: false, schema: { type: "boolean" }, description: "true skips the 60 s run cache" },
          ],
          responses: { "200": { description: "Council run" }, "400": { description: "Invalid tickers" }, "503": { description: "Council not configured" } },
        },
      },
      "/v1/markets": {
        get: {
          summary: "Market radar: top gainers and losers, meme coins and trending Solana pools from CoinGecko, with nortAI's rule-written brief (and an optional AI rewrite, ?ai=false to skip)",
          responses: { "200": { description: "Market radar" }, "503": { description: "No CoinGecko key on this server" } },
        },
      },
      "/v1/markets/rules": { get: { summary: "The market radar brief's rules version and thresholds", responses: { "200": { description: "Rules" } } } },
      "/v1/markets/pools/{address}/trades": {
        get: {
          summary: "Latest trades in one Solana pool (buy or sell, USD size, price, trader)",
          parameters: [{ name: "address", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Trades" }, "400": { description: "Not a Solana address" } },
        },
      },
      "/v1/tokens/{network}/{address}": {
        get: {
          summary:
            "Rug check for any token: mint and freeze authority, honeypot flag, creator wallet holdings and recent sells, top holders, pool liquidity and age, buy/sell flow, and a 0-100 safety score with reasons (?ai=false to skip the AI explanation)",
          parameters: [
            { name: "network", in: "path", required: true, schema: { type: "string", enum: ["solana", "base", "eth", "bsc"] } },
            { name: "address", in: "path", required: true, schema: { type: "string" } },
          ],
          responses: { "200": { description: "Token check" }, "400": { description: "Bad network or address" }, "404": { description: "Token not found on that network" } },
        },
      },
      "/v1/tokens/{address}": {
        get: {
          summary: "Same as /v1/tokens/{network}/{address}, guessing the network (base58 is Solana, 0x is Base)",
          parameters: [{ name: "address", in: "path", required: true, schema: { type: "string" } }],
          responses: { "302": { description: "Redirect to the network-specific check" } },
        },
      },
      "/v1/tokens/search": {
        get: {
          summary: "Find tokens by name, symbol or address, with network, contract address, price and liquidity",
          parameters: [
            { name: "q", in: "query", required: true, schema: { type: "string" } },
            { name: "network", in: "query", required: false, schema: { type: "string", enum: ["solana", "base", "eth", "bsc"] } },
          ],
          responses: { "200": { description: "Search results" } },
        },
      },
      "/v1/wallet/scan": {
        post: {
          summary:
            "Scan Solana wallets (up to 5) and tokens by contract (up to 10): what each holds, each token's rug-risk score, and alerts for what changed since `previous` (the snapshots of an earlier scan). Alerts: risky holding, risk level up, honeypot, score drop, liquidity pulled, creator selling, holders concentrating.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    wallets: { type: "array", items: { type: "string" } },
                    tokens: { type: "array", items: { type: "object", properties: { network: { type: "string" }, address: { type: "string" } } } },
                    previous: { type: "object" },
                    rules: { type: "object" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Portfolio scan (nortai/wallet-scan@0.1)" } },
        },
      },
      "/v1/agents/status": { get: { summary: "What personal agents can do on this server: Privy sign-in, storage, scheduled scans", responses: { "200": { description: "Status" } } } },
      "/v1/me/agent": {
        get: { summary: "Your watch agent, its last scan and alerts (header X-Privy-Token)", responses: { "200": { description: "Agent" }, "401": { description: "Sign in" } } },
        put: { summary: "Create or change your watch agent: name, wallets, tokens, alert rules (header X-Privy-Token)", responses: { "200": { description: "Agent" } } },
        delete: { summary: "Delete your watch agent (header X-Privy-Token)", responses: { "200": { description: "Deleted" } } },
      },
      "/v1/me/agent/scan": { post: { summary: "Have your agent scan now; keeps the result and new alerts (header X-Privy-Token)", responses: { "200": { description: "Scan and alerts" } } } },
      "/v1/chat": {
        post: {
          summary:
            "Chat with the agents: ask in plain words (a contract address, a token name, 'who holds it?', 'did the dev sell?', 'bonk vs wif', 'top gainers', 'hot pools', 'how's the market?'). Agents reply with their findings and cards; nortAI sums up. Send back the returned context for follow-ups.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["message"],
                  properties: {
                    message: { type: "string", maxLength: 500 },
                    context: { type: "object", description: "The context from the previous reply, for follow-up questions." },
                    history: { type: "array", items: { type: "object", properties: { role: { type: "string" }, text: { type: "string" } } } },
                    ai: { type: "boolean", description: "false to skip the AI model" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Agent replies, cards, context and suggestions" }, "400": { description: "Bad request" } },
        },
      },
      "/v1/tokens/rules": { get: { summary: "The token check's rules version, thresholds and networks", responses: { "200": { description: "Rules" } } } },
      "/v1/council/status": { get: { summary: "Council setup (CoinGecko key set, summary model) and recent runs", responses: { "200": { description: "Status" } } } },
      "/v1/council/latest": { get: { summary: "Most recent council run", responses: { "200": { description: "Council run" }, "404": { description: "No runs yet" } } } },
      "/v1/council/runs/{id}": {
        get: {
          summary: "One past council run held by this server",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Council run" }, "404": { description: "Not found" } },
        },
      },
      "/v1/council/check-trade": {
        post: {
          summary:
            "Pre-trade guardrail ({ symbol, side: buy|sell, amount_usd }): runs the council fresh for one stock token on Solana and answers allow, caution or block with reasons and an estimated price impact, sealed in the signed record. GET takes the same as query parameters.",
          responses: { "200": { description: "Trade check with the signed run" }, "400": { description: "Invalid trade" } },
        },
      },
      "/v1/council/tokens": {
        get: {
          summary: "Every stock token live on Solana (CoinGecko xStocks category) the council accepts, busiest first",
          responses: { "200": { description: "Token list" } },
        },
      },
      "/v1/council/verify": {
        post: {
          summary: "Verify a council record ({ run, expected_signer? }): hashes, links, EIP-712 signature, a re-run of every agent and the super agent, and the run's Solana memo anchor when it has one",
          responses: { "200": { description: "Valid" }, "422": { description: "Invalid" } },
        },
      },
      "/v1/verify": {
        post: {
          summary: "Verify an evidence package (RFC 8785 hash, EIP-712 signature, deterministic rule recomputation, and optional on-chain block anchor)",
          responses: { "200": { description: "Verification report" } },
        },
      },
    },
  };
}

function buildLlmsTxt(service: EvidenceService) {
  const tiers = service.tokenGate.describePublicTiers();
  return `# nort

An agent council that checks a trade before an agent makes it. Price, peg, liquidity and market agents read live CoinGecko
data for stock tokens on Solana (xStocks), a super agent gives one verdict, and a guardrail answers allow, caution or block
from the real Jupiter price impact. Every run is a signed (EIP-712), hash-chained record, and run heads are anchored on
Solana with a memo. Also: rug checks for any token, a market radar and chat with the agents.

Open to any agent. No key, no sign-up. Free tier: 30 requests a minute per caller.

## Start here
- MCP (Streamable HTTP, stateless, no key): https://nortai.vercel.app/mcp
  Claude Code: claude mcp add --transport http nortai https://nortai.vercel.app/mcp
  Tools to try first: check_trade, run_stock_token_council, list_solana_stock_tokens, check_token, ask_nortai, verify_council_run.
- Before a swap (REST): GET /v1/council/check-trade?side=buy&symbol=NVDA&amount_usd=10000
  → { action: allow | caution | block, reasons, estimate.price_impact_pct, run_id, head_hash, anchor }
- Live usage of this server: GET /v1/stats (calls, distinct callers, sources, verdicts, anchors) · page: /stats

## Council and trade guardrail (Solana)
- GET|POST /v1/council/check-trade — Pre-trade guardrail for agents: { symbol, side, amount_usd } → allow / caution / block with reasons and estimated price impact, sealed in the signed record. MCP tool: check_trade.
- GET /v1/council[?symbols=NVDA,TSLA&venues=solana,robinhood_chain&summary=false&fresh=true] — Stock token council: price, peg, liquidity and market agents check each stock token on Solana (xStocks, default) and optionally Robinhood Chain using CoinGecko data and nortAI's signed proof; a super agent writes one plain verdict per ticker. Every input, finding and decision is in a signed, hash-linked record.
- GET /v1/council/tokens — Every stock token live on Solana the council accepts. MCP tool: list_solana_stock_tokens.
- GET /v1/council/status · GET /v1/council/latest · GET /v1/council/runs/{id} · POST /v1/council/verify — Council setup, past runs, and re-verification (hashes, signature, a full re-run of every agent, and the Solana memo that anchors the run's head hash when anchoring is on).

## Any token, markets and chat
- GET /v1/tokens/{network}/{address}[?ai=false] — Rug check for any token (network: solana, base, eth, bsc): mint and freeze authority, honeypot flag, creator wallet holdings and recent sells, top holders, liquidity, pool age and buy/sell flow, with a 0-100 safety score and plain reasons. GET /v1/tokens/{address} guesses the network. GET /v1/tokens/search?q=bonk finds contract addresses. GET /v1/tokens/rules — thresholds.
- GET /v1/markets[?ai=false] — Market radar: top gainers and losers, meme coins and trending Solana pools from CoinGecko, plus nortAI's brief (each agent's line and one overall mood). GET /v1/markets/pools/{address}/trades — latest trades in one pool. GET /v1/markets/rules — brief thresholds.
- POST /v1/wallet/scan {"wallets":["<solana wallet>"],"tokens":[{"network":"base","address":"0x…"}],"previous":{...}} — What a wallet holds and the rug risk of each token, biggest first, with alerts for what changed since the previous scan's snapshots (risk up, honeypot, liquidity pulled, creator selling, holders concentrating).
- POST /v1/chat {"message":"is bonk safe?","context":{...}} — Chat with the agents in plain words: any token by contract or name, holders, creator wallet sells, liquidity, chart, two-token comparisons, gainers, losers, meme coins, hot pools and the market brief. Each agent replies with its findings and cards, and nortAI sums up. Send back the returned context for follow-ups like "who holds it?".

## Robinhood Chain proof layer (older, still served)
- GET /v1/session[?at=ISO8601] — Current Robinhood end-user session, Chainlink 24/5 oracle clock, and CET/CEST tokenization window (computed from documented rules only).
- GET /v1/assets[?with_feeds=true] — Official Robinhood Chain Stock Tokens (212 total) and matched Chainlink feeds.
- GET /v1/assets/{symbolOrAddress}/state[?explain=true] — Signed evidence package (${SCHEMA_ID}) separating observations, derivations, signals, and an optional verifiable AI summary (model_interpretation).
- GET /v1/assets/states?symbols=NVDA,GOOGL,TSLA — Bulk signed states (capped by hold-to-access tier).
- GET /v1/alerts[?severity=warning&symbol=GOOGL&scan=true] — Proof-linked alerts with X and Telegram bot formatting.
- POST /v1/verify — Independently verify hash, EIP-712 signature (signer: ${service.signerAddress ?? "unsigned"}), deterministic derivations/signals, and optional on-chain block anchor.
- GET /v1/tiers | POST /v1/auth/nonce | POST /v1/auth/verify — Non-custodial hold-to-access tier verification (mode: ${tiers.mode}).
- POST /v1/agent-sessions — Create a saved agent session with a watchlist; returns a session key (send it as X-Agent-Session-Key).
- GET /v1/agent-sessions/{id}/states[?only_changed=true] — Signed states for the watchlist, each bound to the session's hash-chained transcript, with change flags since the last read.
- PUT|PATCH /v1/agent-sessions/{id}/watchlist · GET /v1/agent-sessions/{id}[/transcript|/export] · DELETE /v1/agent-sessions/{id}
- POST /v1/agent-sessions/import — Restore a saved export after hash-chain verification · POST /v1/agent-sessions/verify — Verify an export offline.
- GET /openapi.json — OpenAPI 3.1 schema.

## Boundaries
- Read-only for callers. No custody and no transaction signing for you; the only transaction nort sends is its own Solana memo anchor. Not financial advice.
- Never conflate raw underlying-equity quotes with multiplier-adjusted Stock Token prices.
`;
}

/** Requests per minute for the website's own browser calls (outside API callers keep their tier's limit). */
export const SITE_RATE_LIMIT_PER_MIN = 150;

export interface CreateAppOptions {
  /** Stock token council (agent track). When absent, /v1/council routes answer 503. */
  council?: StockTokenCouncil;
  /** False when the signing key is temporary (made up at start). Reported on /v1/health. */
  signerPersistent?: boolean;
  /** Shared store, reported on /v1/health and used for caching. */
  kv?: KvStore;
  /** Public usage counters, served on /v1/stats. */
  usage?: UsageTracker;
  /** The Telegram bot, when TELEGRAM_BOT_TOKEN is set. */
  telegram?: TelegramBot | null;
}

/** Paths left out of the usage counts: the stats themselves and health probes. */
const UNCOUNTED_PATHS = new Set(["/v1/stats", "/v1/health", TELEGRAM_WEBHOOK_PATH]);

export function createApp(service: EvidenceService, opts: CreateAppOptions = {}): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use(
    "/v1/*",
    cors({
      origin: "*",
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "X-Agent-Session-Key", "X-Privy-Token"],
      exposeHeaders: [
        "X-Evidence-Hash",
        "X-Evidence-Signer",
        "X-RateLimit-Tier",
        "X-RateLimit-Limit",
        "X-RateLimit-Remaining",
        "X-RateLimit-Reset",
      ],
    }),
  );

  // Resolve optional bearer session & enforce per-tier rate limits across /v1/* routes.
  app.use("/v1/*", async (c, next) => {
    const authHeader = c.req.header("authorization");
    let session: AuthSessionPayload | null = null;
    if (authHeader?.startsWith("Bearer ")) {
      session = service.tokenGate.verifyBearerToken(authHeader.slice(7).trim());
    }
    const tier: TierId = session?.tier ?? "free";
    c.set("authSession", session);
    c.set("tier", tier);

    // Rate-limit key: authenticated wallet or forwarded IP (skip health & tiers discovery).
    const path = c.req.path;
    // The Telegram webhook is checked by its own secret and all of it comes from Telegram's few addresses, so
    // an IP limit would cap every chat together; each chat has its own cooldown in the bot instead.
    if (path !== "/v1/health" && path !== "/v1/tiers" && path !== TELEGRAM_WEBHOOK_PATH) {
      const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? c.req.header("x-real-ip") ?? "local";
      // The website's own pages make many small calls (radar, charts, live trades, search as you type), so
      // browser requests from this site get their own, larger allowance. Sec-Fetch-Site is set by the browser.
      const fromSite = c.req.header("sec-fetch-site") === "same-origin";
      const rateKey = session ? `wallet:${session.address.toLowerCase()}` : `${fromSite ? "site" : "ip"}:${ip}`;
      const rl = service.tokenGate.checkRateLimit(rateKey, tier, Date.now(), fromSite ? SITE_RATE_LIMIT_PER_MIN : 0);
      c.header("X-RateLimit-Tier", rl.tier);
      c.header("X-RateLimit-Limit", String(rl.limit));
      c.header("X-RateLimit-Remaining", String(rl.remaining));
      c.header("X-RateLimit-Reset", String(rl.resetAtSec));
      if (!rl.allowed) {
        return c.json(
          {
            error: {
              code: "rate_limit_exceeded",
              tier: rl.tier,
              limit_per_min: rl.limit,
              reset_at_unix: rl.resetAtSec,
              message: `Rate limit exceeded for tier "${rl.tier}" (${rl.limit} req/min). Verify a utility-token holding wallet via /v1/auth/nonce for higher limits.`,
            },
          },
          429,
        );
      }
    }

    await next();
  });

  // Usage counters for /stats. The request's source is kept in async context so a council run sealed while
  // answering it is labelled with it. Counting happens after the answer and never fails a request.
  if (opts.usage) {
    const usage = opts.usage;
    app.use("/v1/*", async (c, next) => {
      if (c.req.method === "OPTIONS" || UNCOUNTED_PATHS.has(c.req.path)) return next();
      const source = classifySource({
        path: c.req.path,
        secFetchSite: c.req.header("sec-fetch-site"),
        secFetchMode: c.req.header("sec-fetch-mode"),
        userAgent: c.req.header("user-agent"),
        mcp: c.req.header("x-nortai-source") === "mcp",
      });
      await usageContext.run({ source }, next);
      if (c.res.status === 404) return;
      // The route pattern (/v1/council/runs/:id), never the raw path, so ids don't each get their own counter.
      let route = "";
      try {
        route = matchedRoutes(c).filter((r) => r.method !== "ALL").at(-1)?.path ?? "";
      } catch {
        route = "";
      }
      if (!route) route = "other";
      const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? c.req.header("x-real-ip") ?? null;
      await usage.recordCall({ method: c.req.method, route, source, ip }).catch(() => undefined);
    });

    app.get("/v1/stats", async (c) => {
      const days = Math.min(Math.max(Number(c.req.query("days") ?? 14) || 14, 1), 40);
      c.header("Cache-Control", "public, max-age=15");
      return c.json(await usage.snapshot({ days }));
    });
  }

  // API index: the web UI is the Next.js app; this standalone server is API-only.
  app.get("/", (c) =>
    c.json({
      name: "NortAI API",
      description:
        "nortAI: an agent council that reads market and on-chain data, checks tokens for rug risk, and signs what it finds.",
      links: {
        health: "/v1/health",
        markets: "/v1/markets",
        council: "/v1/council",
        assets: "/v1/assets",
        openapi: "/openapi.json",
        llms: "/llms.txt",
        stats: "/v1/stats",
        mcp: "/mcp",
      },
    }),
  );

  app.get("/v1/health", (c) => {
    return c.json({
      status: "ok",
      schema: SCHEMA_ID,
      engine_version: ENGINE_VERSION,
      chain_id: ROBINHOOD_CHAIN_ID,
      signer: service.signerAddress,
      signer_persistent: opts.signerPersistent ?? false,
      storage: opts.kv?.kind === "redis" ? "redis" : "memory_only",
      ai_summary_enabled: Boolean(service.interpreter?.enabled),
      ai_summary_provider: service.interpreter?.enabled ? service.interpreter.provider ?? null : null,
      ai_summary_model: service.interpreter?.enabled ? service.interpreter.model : null,
      council_enabled: Boolean(opts.council),
      coingecko_key_set: opts.council ? opts.council.coingecko.enabled : false,
      token_gating_mode: service.tokenGate.isActive ? "active" : "pre_launch",
      tracked_alert_assets: service.alertMonitor.trackedCount,
      read_only: true,
    });
  });

  app.get("/v1/tiers", (c) => {
    const session = c.get("authSession");
    const tier = c.get("tier");
    return c.json({
      ...service.tokenGate.describePublicTiers(),
      caller: {
        authenticated: Boolean(session),
        wallet: session?.address ?? null,
        tier,
        balance_raw: session?.balance_raw ?? null,
        policy: {
          rate_limit_per_min: service.tokenGate.policies[tier].rate_limit_per_min,
          max_bulk_assets: service.tokenGate.policies[tier].max_bulk_assets,
          alerts_access: service.tokenGate.policies[tier].alerts_access,
          weekly_explain_quota: service.tokenGate.policies[tier].weekly_explain_quota,
          x402_discount_pct: service.tokenGate.policies[tier].x402_discount_pct,
        },
      },
    });
  });

  app.post("/v1/auth/nonce", async (c) => {
    let body: { address?: string };
    try {
      body = (await c.req.json()) as { address?: string };
    } catch {
      return c.json({ error: { code: "invalid_json", message: "Expected JSON body { address }." } }, 400);
    }
    const issued = body.address ? service.tokenGate.issueNonce(body.address.trim()) : null;
    if (!issued) {
      return c.json({ error: { code: "invalid_address", message: "Provide a valid 0x EVM address." } }, 400);
    }
    return c.json(issued);
  });

  app.post("/v1/auth/verify", async (c) => {
    let body: { address?: string; signature?: string };
    try {
      body = (await c.req.json()) as { address?: string; signature?: string };
    } catch {
      return c.json({ error: { code: "invalid_json", message: "Expected JSON body { address, signature }." } }, 400);
    }
    if (!body.address || !body.signature) {
      return c.json({ error: { code: "missing_fields", message: "Both address and signature are required." } }, 400);
    }
    const res = await service.tokenGate.verifyWalletAndIssueToken(body.address.trim(), body.signature.trim());
    if (!res.ok) {
      return c.json({ error: { code: res.code, message: res.message } }, res.code === "balance_read_failed" ? 502 : 401);
    }
    return c.json({
      token: res.token,
      token_type: "Bearer",
      token_gating_active: res.token_gating_active,
      session: res.session,
      policy: {
        id: res.policy.id,
        label: res.policy.label,
        rate_limit_per_min: res.policy.rate_limit_per_min,
        max_bulk_assets: res.policy.max_bulk_assets,
        alerts_access: res.policy.alerts_access,
        weekly_explain_quota: res.policy.weekly_explain_quota,
        x402_discount_pct: res.policy.x402_discount_pct,
      },
    });
  });

  app.get("/v1/session", (c) => {
    const atParam = c.req.query("at");
    let nowMs = Date.now();
    if (atParam) {
      const parsed = Date.parse(atParam);
      if (!Number.isFinite(parsed)) {
        return c.json({ error: { code: "invalid_timestamp", message: `Invalid ISO-8601 timestamp: ${atParam}` } }, 400);
      }
      nowMs = parsed;
    }
    return c.json(service.getMarketSession(nowMs));
  });

  app.get("/v1/assets", async (c) => {
    const withFeeds = c.req.query("with_feeds") === "true" || c.req.query("with_feeds") === "1";
    const res = await service.listAssets({ onlyWithFeeds: withFeeds });
    if (!res.ok) {
      return c.json({ error: { code: "upstream_unavailable", message: res.error } }, 502);
    }
    return c.json(res);
  });

  // Bulk signed states endpoint (must be registered BEFORE /v1/assets/:symbolOrAddress/state)
  app.get("/v1/assets/states", async (c) => {
    const tier = c.get("tier");
    const maxAllowed = service.tokenGate.policies[tier].max_bulk_assets;
    const symbolsParam = c.req.query("symbols");
    const withFeeds = c.req.query("with_feeds") === "true" || c.req.query("with_feeds") === "1";

    let list: string[] = [];
    if (symbolsParam) {
      list = symbolsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (withFeeds) {
      const dir = await service.listAssets({ onlyWithFeeds: true });
      if (!dir.ok) return c.json({ error: { code: "upstream_unavailable", message: dir.error } }, 502);
      list = dir.assets.map((a) => a.symbol);
    } else {
      return c.json(
        { error: { code: "missing_symbols", message: "Pass ?symbols=NVDA,GOOGL,TSLA or ?with_feeds=true." } },
        400,
      );
    }

    if (list.length === 0) {
      return c.json({ error: { code: "empty_symbols", message: "No valid symbols provided." } }, 400);
    }
    if (list.length > maxAllowed) {
      return c.json(
        {
          error: {
            code: "tier_limit_exceeded",
            tier,
            requested: list.length,
            max_bulk_assets: maxAllowed,
            message: `Tier "${tier}" allows up to ${maxAllowed} assets per bulk call (requested ${list.length}). Authenticate a Holder or Builder wallet at /v1/auth/nonce -> /v1/auth/verify to unlock larger bulk queries.`,
          },
        },
        403,
      );
    }

    const bulk = await service.getAssetStates(list);
    return c.json({ tier, max_bulk_assets: maxAllowed, ...bulk });
  });

  app.get("/v1/assets/:symbolOrAddress/state", async (c) => {
    const symbolOrAddress = c.req.param("symbolOrAddress")?.trim();
    if (!symbolOrAddress) {
      return c.json({ error: { code: "missing_asset", message: "Asset symbol or contract address is required." } }, 400);
    }
    const explain = c.req.query("explain") === "true" || c.req.query("explain") === "1";
    const session = c.get("authSession");
    const tier = c.get("tier");

    // Enforce weekly funded AI summary quota when token gating is active and caller requests ?explain=true.
    if (explain && service.tokenGate.isActive && service.interpreter?.enabled) {
      if (!session) {
        return c.json(
          {
            error: {
              code: "explain_requires_holder_tier",
              message: "Funded AI summaries require a verified Holder or Builder wallet session (/v1/auth/nonce -> /v1/auth/verify).",
            },
          },
          403,
        );
      }
      const q = service.tokenGate.consumeExplainQuota(session.address, tier);
      if (!q.allowed) {
        return c.json(
          {
            error: {
              code: "explain_quota_exceeded",
              tier,
              used: q.used,
              weekly_quota: q.quota,
              message: `Weekly funded explanation quota reached for tier "${tier}" (${q.used}/${q.quota}).`,
            },
          },
          429,
        );
      }
    }

    const pkg = await service.getAssetState(symbolOrAddress, { includeInterpretation: explain });
    c.header("X-Evidence-Hash", pkg.evidence.content_hash);
    if (pkg.evidence.signature) c.header("X-Evidence-Signer", pkg.evidence.signature.signer);
    return c.json(pkg);
  });

  app.get("/v1/alerts", async (c) => {
    const tier = c.get("tier");
    const doScan = c.req.query("scan") === "true" || c.req.query("scan") === "1";
    const severity = c.req.query("severity") as "info" | "warning" | "critical" | undefined;
    const symbol = c.req.query("symbol");
    const kind = c.req.query("kind") as AlertKind | undefined;
    const limit = Math.max(1, Math.min(200, Number(c.req.query("limit") ?? 50)));

    let scanned = 0;
    if (doScan) {
      const cap = service.tokenGate.policies[tier].max_bulk_assets;
      const dir = await service.listAssets({ onlyWithFeeds: true });
      if (dir.ok) {
        // Prioritize notable multi-feed / corporate-action tickers on smaller free scans, or full list on holder/builder.
        const priority = ["GOOGL", "NVDA", "TSLA", "META", "ANT", "AAPL", "MSFT", "TSM", "SNDK", "SPY"];
        const allSyms = dir.assets.map((a) => a.symbol);
        const ordered = [
          ...priority.filter((s) => allSyms.includes(s)),
          ...allSyms.filter((s) => !priority.includes(s)),
        ].slice(0, cap);
        const bulk = await service.getAssetStates(ordered);
        scanned = bulk.returned;
      }
    }

    const alerts = service.alertMonitor.list({ severity, symbol: symbol || undefined, kind, limit });
    return c.json({
      checked_at: new Date().toISOString(),
      tier,
      alerts_access: service.tokenGate.policies[tier].alerts_access,
      tracked_assets: service.alertMonitor.trackedCount,
      scanned_now: scanned,
      count: alerts.length,
      alerts,
    });
  });

  app.post("/v1/verify", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: { code: "invalid_json", message: "Request body must be valid JSON." } }, 400);
    }
    if (!body || typeof body !== "object") {
      return c.json({ error: { code: "invalid_body", message: "Expected an evidence package or { evidence, expected_signer?, onchain? }." } }, 400);
    }
    const obj = body as Record<string, unknown>;
    const pkg = ("evidence" in obj && "schema" in obj ? obj : obj.evidence) as AssetStateEvidence | undefined;
    if (!pkg || typeof pkg !== "object" || !pkg.evidence?.content_hash) {
      return c.json({ error: { code: "invalid_evidence", message: "Missing evidence.content_hash in payload." } }, 400);
    }
    const expectedSigner = typeof obj.expected_signer === "string" ? obj.expected_signer : undefined;
    const onchain = obj.onchain === true;
    const report = await service.verify(pkg, { expectedSigner, onchain });
    return c.json(report, report.valid ? 200 : 422);
  });

  registerAgentSessionRoutes(app, service);
  registerCouncilRoutes(app, opts.council, service.signerAddress, opts.signerPersistent ?? false);
  registerRadarRoutes(app, opts.council, opts.kv);
  registerChatRoutes(app, opts.council, opts.kv);
  registerAgentRoutes(app, opts.council, { kv: opts.kv });
  registerTelegramRoutes(app, opts.telegram, { usage: opts.usage });

  app.get("/openapi.json", (c) => c.json(buildOpenApiSpec()));
  app.get("/llms.txt", (c) => c.text(buildLlmsTxt(service)));

  return app;
}

const AGENT_SESSION_KEY_HEADER = "x-agent-session-key";

function sessionNotFound(id: string) {
  return { error: { code: "agent_session_not_found", message: `No agent session ${id} for this key (it may have expired; restore it with POST /v1/agent-sessions/import).` } };
}

/** Phase 2 stateful agent sessions: saved watchlists, change cursors, hash-chained transcripts. */
function registerAgentSessionRoutes(app: Hono<AppEnv>, service: EvidenceService) {
  const store = service.agentSessions;
  const maxWatchlistFor = (tier: TierId) => service.tokenGate.policies[tier].max_bulk_assets;

  const readJson = async (req: { json: () => Promise<unknown> }): Promise<Record<string, unknown> | null> => {
    try {
      const body = await req.json();
      return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };

  // Static paths first so they are never captured by /:id.
  app.post("/v1/agent-sessions/import", async (c) => {
    const body = await readJson(c.req);
    if (!body) return c.json({ error: { code: "invalid_json", message: "Expected a session export JSON body." } }, 400);
    const exported = ("export" in body ? body.export : body) as AgentSessionExport;
    const res = store.importSession(exported, { maxWatchlist: maxWatchlistFor(c.get("tier")) });
    if (!res.ok) {
      const status = res.code === "session_exists" ? 409 : res.code === "invalid_transcript" ? 422 : 400;
      return c.json({ error: { code: res.code, message: res.message }, verification: res.verification ?? null }, status);
    }
    return c.json({ session: res.session, key: res.key, verification: res.verification }, 201);
  });

  app.post("/v1/agent-sessions/verify", async (c) => {
    const body = await readJson(c.req);
    if (!body) return c.json({ error: { code: "invalid_json", message: "Expected { export, packages? } or a session export." } }, 400);
    const exported = ("export" in body ? body.export : body) as AgentSessionExport;
    const packages = Array.isArray(body.packages) ? (body.packages as AssetStateEvidence[]) : undefined;
    const report = verifyAgentSessionExport(exported, { packages });
    return c.json(report, report.valid ? 200 : 422);
  });

  app.post("/v1/agent-sessions", async (c) => {
    const body = (await readJson(c.req)) ?? {};
    const tier = c.get("tier");
    const wl = normaliseWatchlist(body.watchlist ?? [], maxWatchlistFor(tier));
    if (!wl.ok) return c.json({ error: { code: wl.code, tier, message: wl.message } }, wl.code === "watchlist_limit_exceeded" ? 403 : 400);
    const label = typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 120) : null;
    const { session, key } = store.create({ watchlist: wl.watchlist, label });
    return c.json(
      {
        session,
        key,
        key_header: "X-Agent-Session-Key",
        note: "Store the key now; it is shown once and never included in exports.",
      },
      201,
    );
  });

  // Every /:id route below requires the session key.
  app.use("/v1/agent-sessions/:id/*", async (c, next) => {
    const id = c.req.param("id") ?? "";
    if (id === "import" || id === "verify") return next();
    const key = c.req.header(AGENT_SESSION_KEY_HEADER);
    if (!key) return c.json({ error: { code: "missing_session_key", message: "Send the session key in the X-Agent-Session-Key header." } }, 401);
    if (!store.authorize(id, key)) return c.json(sessionNotFound(id), 404);
    await next();
  });
  app.use("/v1/agent-sessions/:id", async (c, next) => {
    const id = c.req.param("id") ?? "";
    if (id === "import" || id === "verify") return next();
    const key = c.req.header(AGENT_SESSION_KEY_HEADER);
    if (!key) return c.json({ error: { code: "missing_session_key", message: "Send the session key in the X-Agent-Session-Key header." } }, 401);
    if (!store.authorize(id, key)) return c.json(sessionNotFound(id), 404);
    await next();
  });

  app.get("/v1/agent-sessions/:id", (c) => {
    const session = store.get(c.req.param("id"));
    return session ? c.json({ session }) : c.json(sessionNotFound(c.req.param("id")), 404);
  });

  app.delete("/v1/agent-sessions/:id", (c) => {
    const id = c.req.param("id");
    return store.delete(id) ? c.json({ deleted: true, id }) : c.json(sessionNotFound(id), 404);
  });

  app.put("/v1/agent-sessions/:id/watchlist", async (c) => {
    const id = c.req.param("id");
    const body = await readJson(c.req);
    if (!body) return c.json({ error: { code: "invalid_json", message: "Expected JSON body { symbols }." } }, 400);
    const tier = c.get("tier");
    const wl = normaliseWatchlist(body.symbols, maxWatchlistFor(tier));
    if (!wl.ok) return c.json({ error: { code: wl.code, tier, message: wl.message } }, wl.code === "watchlist_limit_exceeded" ? 403 : 400);
    const session = store.setWatchlist(id, wl.watchlist);
    return session ? c.json({ session }) : c.json(sessionNotFound(id), 404);
  });

  app.patch("/v1/agent-sessions/:id/watchlist", async (c) => {
    const id = c.req.param("id");
    const body = await readJson(c.req);
    if (!body) return c.json({ error: { code: "invalid_json", message: "Expected JSON body { add?, remove? }." } }, 400);
    const current = store.get(id);
    if (!current) return c.json(sessionNotFound(id), 404);
    const add = normaliseWatchlist(body.add ?? [], Number.MAX_SAFE_INTEGER);
    const remove = normaliseWatchlist(body.remove ?? [], Number.MAX_SAFE_INTEGER);
    if (!add.ok) return c.json({ error: { code: add.code, message: add.message } }, 400);
    if (!remove.ok) return c.json({ error: { code: remove.code, message: remove.message } }, 400);
    const merged = [...current.watchlist.filter((s) => !remove.watchlist.includes(s)), ...add.watchlist];
    const tier = c.get("tier");
    const wl = normaliseWatchlist(merged, maxWatchlistFor(tier));
    if (!wl.ok) return c.json({ error: { code: wl.code, tier, message: wl.message } }, wl.code === "watchlist_limit_exceeded" ? 403 : 400);
    const session = store.setWatchlist(id, wl.watchlist);
    return session ? c.json({ session }) : c.json(sessionNotFound(id), 404);
  });

  app.get("/v1/agent-sessions/:id/states", async (c) => {
    const id = c.req.param("id");
    const tier = c.get("tier");
    const session = store.get(id);
    if (!session) return c.json(sessionNotFound(id), 404);
    // Re-check the tier cap at read time: a session may outlive the bearer token that created it.
    const cap = maxWatchlistFor(tier);
    if (session.watchlist.length > cap) {
      return c.json(
        {
          error: {
            code: "tier_limit_exceeded",
            tier,
            requested: session.watchlist.length,
            max_bulk_assets: cap,
            message: `Tier "${tier}" reads up to ${cap} watchlist assets per call. Trim the watchlist or authenticate a Holder or Builder wallet.`,
          },
        },
        403,
      );
    }
    const onlyChanged = c.req.query("only_changed") === "true" || c.req.query("only_changed") === "1";
    const res = await service.getAgentSessionStates(id);
    if (!res) return c.json(sessionNotFound(id), 404);
    return c.json({
      tier,
      ...res,
      items: onlyChanged ? res.items.filter((i) => i.entry.changed) : res.items,
    });
  });

  app.get("/v1/agent-sessions/:id/transcript", (c) => {
    const id = c.req.param("id");
    const afterSeq = Number(c.req.query("after_seq") ?? 0);
    const limit = Number(c.req.query("limit") ?? 200);
    const entries = store.transcript(id, {
      afterSeq: Number.isFinite(afterSeq) ? afterSeq : 0,
      limit: Number.isFinite(limit) ? limit : 200,
    });
    const session = store.get(id);
    if (!entries || !session) return c.json(sessionNotFound(id), 404);
    return c.json({ session_id: id, seq: session.seq, head_hash: session.head_hash, count: entries.length, entries });
  });

  app.get("/v1/agent-sessions/:id/export", (c) => {
    const id = c.req.param("id");
    const exported = store.exportSession(id);
    return exported ? c.json(exported) : c.json(sessionNotFound(id), 404);
  });
}
