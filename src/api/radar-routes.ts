// REST routes for the market radar: top gainers and losers, meme coins, hot Solana pools,
// nortAI's brief on them, and a pool's latest trades.
import type { Env, Hono } from "hono";
import type { StockTokenCouncil } from "../council/council";
import { MarketRadarService, RADAR_RULES_VERSION, RADAR_SCHEMA, RADAR_THRESHOLDS } from "../markets/radar";

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const COIN_ID = /^[a-z0-9][a-z0-9-]{0,80}$/;

export function registerRadarRoutes<E extends Env>(app: Hono<E>, council: StockTokenCouncil | undefined): void {
  const radar = council ? new MarketRadarService(council.coingecko, council.chat) : undefined;
  const off = () => ({ error: { code: "radar_unavailable", message: "The market radar needs a CoinGecko key on this server." } });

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
    const address = c.req.param("address");
    if (!SOLANA_ADDRESS.test(address)) {
      return c.json({ error: { code: "invalid_address", message: "Expected a Solana pool address." } }, 400);
    }
    const res = await radar.poolCandles(address, Number(c.req.query("hours") ?? 48) || 48);
    if (!res.ok) return c.json({ error: { code: "upstream_error", message: res.error } }, 502);
    return c.json({ address, interval: "1h", observed_at: res.observedAt, raw_hash: res.rawHash, candles: res.data });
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
    const address = c.req.param("address");
    if (!SOLANA_ADDRESS.test(address)) {
      return c.json({ error: { code: "invalid_address", message: "Expected a Solana pool address." } }, 400);
    }
    const res = await radar.trades(address);
    if (!res.ok) return c.json({ error: { code: "upstream_error", message: res.error } }, 502);
    return c.json({ address, observed_at: res.observedAt, raw_hash: res.rawHash, trades: res.data });
  });
}
