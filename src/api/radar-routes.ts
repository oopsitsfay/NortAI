// REST routes for the market radar: top gainers and losers, meme coins, hot Solana pools,
// nortAI's brief on them, and a pool's latest trades.
import type { Env, Hono } from "hono";
import type { StockTokenCouncil } from "../council/council";
import type { KvStore } from "../store/kv";
import { MarketRadarService, RADAR_RULES_VERSION, RADAR_SCHEMA, RADAR_THRESHOLDS } from "../markets/radar";
import {
  guessNetwork,
  isTokenNetwork,
  TOKEN_CHECK_SCHEMA,
  TOKEN_NETWORKS,
  TOKEN_RULES_VERSION,
  TOKEN_THRESHOLDS,
  TokenCheckService,
  validTokenAddress,
  type TokenNetwork,
} from "../markets/token-check";

const COIN_ID = /^[a-z0-9][a-z0-9-]{0,80}$/;

export function registerRadarRoutes<E extends Env>(app: Hono<E>, council: StockTokenCouncil | undefined, kv?: KvStore): void {
  const radar = council ? new MarketRadarService(council.coingecko, council.chat, kv) : undefined;
  const tokens = council ? new TokenCheckService(council.coingecko, council.chat, kv) : undefined;
  const off = () => ({ error: { code: "radar_unavailable", message: "The market radar needs a CoinGecko key on this server." } });
  /** Network from ?network= (default Solana) and a pool address that fits it, or an error. */
  const poolTarget = (network: string | undefined, address: string): { network: TokenNetwork; address: string } | { error: string } => {
    const net = network ?? "solana";
    if (!isTokenNetwork(net)) return { error: `Unknown network. Use one of: ${Object.keys(TOKEN_NETWORKS).join(", ")}.` };
    if (!validTokenAddress(net, address)) return { error: `Expected a ${TOKEN_NETWORKS[net].label} pool address.` };
    return { network: net, address };
  };

  app.get("/v1/markets", async (c) => {
    if (!radar || !radar.enabled) return c.json(off(), 503);
    const run = await radar.run({ ai: c.req.query("ai") !== "false" });
    c.header("X-Radar-Input-Hash", run.input_hash);
    return c.json(run);
  });

  app.get("/v1/markets/rules", (c) =>
    c.json({ schema: RADAR_SCHEMA, rules_version: RADAR_RULES_VERSION, thresholds: RADAR_THRESHOLDS }),
  );

  app.get("/v1/markets/pools/:address/candles", async (c) => {
    if (!radar || !radar.enabled) return c.json(off(), 503);
    const target = poolTarget(c.req.query("network"), c.req.param("address"));
    if ("error" in target) return c.json({ error: { code: "invalid_address", message: target.error } }, 400);
    const { address, network } = target;
    const res = await radar.poolCandles(address, Number(c.req.query("hours") ?? 48) || 48, network);
    if (!res.ok) return c.json({ error: { code: "upstream_error", message: res.error } }, 502);
    return c.json({ address, network, interval: "1h", observed_at: res.observedAt, raw_hash: res.rawHash, candles: res.data });
  });

  app.get("/v1/markets/coins/:id/candles", async (c) => {
    if (!radar || !radar.enabled) return c.json(off(), 503);
    const id = c.req.param("id");
    if (!COIN_ID.test(id)) return c.json({ error: { code: "invalid_id", message: "Expected a CoinGecko coin id." } }, 400);
    const res = await radar.coinCandles(id, Number(c.req.query("hours") ?? 48) || 48);
    if (!res.ok) return c.json({ error: { code: "upstream_error", message: res.error } }, 502);
    return c.json({ id, interval: "1h", observed_at: res.observedAt, raw_hash: res.rawHash, candles: res.data });
  });

  app.get("/v1/markets/pools/:address/trades", async (c) => {
    if (!radar || !radar.enabled) return c.json(off(), 503);
    const target = poolTarget(c.req.query("network"), c.req.param("address"));
    if ("error" in target) return c.json({ error: { code: "invalid_address", message: target.error } }, 400);
    const { address, network } = target;
    const res = await radar.trades(address, network);
    if (!res.ok) return c.json({ error: { code: "upstream_error", message: res.error } }, 502);
    return c.json({ address, network, observed_at: res.observedAt, raw_hash: res.rawHash, trades: res.data });
  });

  app.get("/v1/tokens/rules", (c) =>
    c.json({ schema: TOKEN_CHECK_SCHEMA, rules_version: TOKEN_RULES_VERSION, thresholds: TOKEN_THRESHOLDS, networks: TOKEN_NETWORKS }),
  );

  app.get("/v1/tokens/search", async (c) => {
    if (!tokens || !tokens.enabled) return c.json(off(), 503);
    const q = (c.req.query("q") ?? "").trim();
    if (q.length < 2) return c.json({ error: { code: "invalid_query", message: "Search for at least 2 characters." } }, 400);
    const net = c.req.query("network");
    if (net && !isTokenNetwork(net)) return c.json({ error: { code: "invalid_network", message: `Use one of: ${Object.keys(TOKEN_NETWORKS).join(", ")}.` } }, 400);
    const res = await tokens.search(q, net as TokenNetwork | undefined);
    if (!res.ok) return c.json({ error: { code: "upstream_error", message: res.error } }, 502);
    return c.json({ query: q, results: res.data });
  });

  // Check one token on a named network.
  app.get("/v1/tokens/:network/:address", async (c) => {
    if (!tokens || !tokens.enabled) return c.json(off(), 503);
    const network = c.req.param("network");
    const address = c.req.param("address").trim();
    if (!isTokenNetwork(network)) return c.json({ error: { code: "invalid_network", message: `Use one of: ${Object.keys(TOKEN_NETWORKS).join(", ")}.` } }, 400);
    if (!validTokenAddress(network, address)) {
      return c.json({ error: { code: "invalid_address", message: `That isn't a ${TOKEN_NETWORKS[network].label} token address.` } }, 400);
    }
    const check = await tokens.check(network, address, { ai: c.req.query("ai") !== "false" });
    c.header("X-Token-Input-Hash", check.input_hash);
    return c.json(check, check.found ? 200 : 404);
  });

  // The network can be left out: a base58 address means Solana, a 0x address means Base.
  app.get("/v1/tokens/:address", async (c) => {
    const address = c.req.param("address").trim();
    const network = guessNetwork(address);
    if (!network) return c.json({ error: { code: "invalid_address", message: "Paste a Solana or 0x token address." } }, 400);
    const qs = c.req.query("ai") === "false" ? "?ai=false" : "";
    return c.redirect(`/v1/tokens/${network}/${address}${qs}`, 302);
  });
}
