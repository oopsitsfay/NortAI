import { describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { runAgents } from "../src/council/agents.js";
import { StockTokenCouncil, stockTokenListings } from "../src/council/council.js";
import { verifyCouncilRun } from "../src/council/record.js";
import { decide } from "../src/council/super-agent.js";
import { gateTrade, normaliseTradeIntent, type TradeIntent } from "../src/council/trade-gate.js";
import { DEFAULT_COUNCIL_THRESHOLDS, type CouncilAssetInput, type CouncilRun, type VenueQuote } from "../src/council/types.js";
import { makeCoinGeckoClient } from "./fixtures/coingecko-fixture.js";
import { makeMockService, SIGNER_KEY } from "./fixtures/mock-service.js";

const NOW = Date.parse("2026-12-11T16:00:00Z");
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();

function solana(reserve: number | null, over: Partial<VenueQuote> = {}): VenueQuote {
  return {
    venue: "solana",
    coin_id: "nvidia-xstock",
    symbol: "nvdax",
    name: "NVIDIA xStock",
    price_usd: 150,
    volume_24h_usd: 2_000_000,
    market_cap_usd: 10_000_000,
    change_24h_pct: 0,
    last_updated: iso(60_000),
    source_id: "cg_markets_xstocks",
    onchain: {
      address: "Xs1",
      price_usd: 150,
      volume_24h_usd: 2_000_000,
      total_reserve_usd: reserve,
      last_trade_at: iso(30_000),
      source_id: "cg_onchain_solana",
    },
    ...over,
  };
}

function input(sol: VenueQuote | null): CouncilAssetInput {
  return { symbol: "NVDA", venues: ["solana"], solana: sol, robinhood_chain: null, reference: null };
}

const buy = (amount_usd: number): TradeIntent => ({ symbol: "NVDA", side: "buy", amount_usd, venue: "solana" });

describe("trade intent", () => {
  it("takes a ticker or the token symbol and checks side and size", () => {
    expect(normaliseTradeIntent({ symbol: "NVDAx", amount_usd: 500 })).toEqual({ ok: true, intent: buy(500) });
    expect(normaliseTradeIntent({ symbol: "$nvda", side: "SELL", amount_usd: "250.555" })).toEqual({
      ok: true,
      intent: { symbol: "NVDA", side: "sell", amount_usd: 250.56, venue: "solana" },
    });
    expect(normaliseTradeIntent({ symbol: "BRK.Bx", amount_usd: 10 })).toMatchObject({ ok: true, intent: { symbol: "BRK.B" } });
    expect(normaliseTradeIntent({ symbol: "NVDA", amount_usd: 0 }).ok).toBe(false);
    expect(normaliseTradeIntent({ symbol: "NVDA", side: "short", amount_usd: 5 }).ok).toBe(false);
    expect(normaliseTradeIntent({ symbol: "../x", amount_usd: 5 }).ok).toBe(false);
    expect(normaliseTradeIntent({ symbol: "NVDA", amount_usd: 5, venue: "base" }).ok).toBe(false);
  });
});

describe("trade gate", () => {
  const check = (intent: TradeIntent, inp: CouncilAssetInput) => {
    const findings = runAgents(inp, NOW, DEFAULT_COUNCIL_THRESHOLDS);
    return gateTrade(intent, inp, findings, decide(inp.symbol, findings, inp.venues));
  };

  it("scales with trade size: the same pool allows a small trade and blocks a big one", () => {
    const inp = input(solana(2_000_000)); // $1M a side
    const small = check(buy(500), inp);
    expect(small.estimate.price_impact_pct).toBeCloseTo(0.05, 2);
    expect(small.reasons.find((r) => r.source === "size")?.tone).toBe("clear");

    const mid = check(buy(20_000), inp); // ~1.96%
    expect(mid.reasons.find((r) => r.source === "size")?.tone).toBe("caution");
    expect(mid.action).not.toBe("allow");

    const big = check(buy(50_000), inp); // ~4.8%
    expect(big.action).toBe("block");
    expect(big.line).toMatch(/^Block: NVDAx on Solana, buy \$50k\. About .*price impact/);
    expect(big.estimate.token_amount).toBeCloseTo(333.333333, 4);
  });

  it("blocks a token that isn't on Solana, and is careful when pool depth is unknown", () => {
    const missing = check(buy(100), input(null));
    expect(missing.action).toBe("block");
    expect(missing.line).toMatch(/isn't listed on Solana/);
    const noDepth = check(buy(100), input(solana(null)));
    expect(noDepth.action).not.toBe("allow");
    expect(noDepth.reasons.some((r) => r.text.includes("pool depth unknown"))).toBe(true);
  });

  it("carries the agents' problems through, e.g. thin pools", () => {
    const thin = check(buy(100), input(solana(40_000)));
    expect(thin.action).toBe("block");
    expect(thin.reasons.some((r) => r.source === "liquidity" && r.tone === "problem")).toBe(true);
  });

  it("flags one trade that is a big share of a day's volume", () => {
    const inp = input(solana(1e9, { volume_24h_usd: 100_000, onchain: { ...solana(1e9).onchain!, volume_24h_usd: 100_000 } }));
    const r = check(buy(40_000), inp);
    expect(r.reasons.some((x) => x.text.includes("of a day's volume"))).toBe(true);
  });
});

describe("stock token list", () => {
  it("drops wrapped copies, keeps tickers, busiest first", () => {
    const m = (symbol: string, name: string, total_volume: number) => ({
      id: name.toLowerCase().replace(/ /g, "-"),
      symbol,
      name,
      current_price: 1,
      market_cap: 1,
      total_volume,
      price_change_percentage_24h: 0,
    });
    const list = stockTokenListings([
      m("nvdax", "NVIDIA xStock", 5),
      m("wnvdax", "Wrapped NVIDIA xStock", 9),
      m("brk.bx", "Berkshire Hathaway xStock", 7),
      m("spyx", "SP500 xStock", 6),
    ]);
    expect(list.map((t) => t.ticker)).toEqual(["BRK.B", "SPY", "NVDA"]);
    expect(list[2]).toMatchObject({ token: "NVDAx", name: "NVIDIA" });
  });
});

describe("check-trade through the council", () => {
  it("seals the answer in the signed record, and verify re-runs it", async () => {
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: makeMockService(), signerPrivateKey: SIGNER_KEY });
    const run = await council.checkTrade(buy(1_000));
    expect(run.trade_check.intent).toEqual(buy(1_000));
    expect(["allow", "caution", "block"]).toContain(run.trade_check.action);
    expect(run.entries.some((e) => e.kind === "trade_check")).toBe(true);
    expect(run.symbols).toEqual(["NVDA"]);

    const report = await verifyCouncilRun(run);
    expect(report.valid).toBe(true);
    expect(report.checks.find((c) => c.name === "trade_check_recompute")?.passed).toBe(true);

    // Flip the answer and the record no longer checks out.
    const forged: CouncilRun = JSON.parse(JSON.stringify(run));
    const entry = forged.entries.find((e) => e.kind === "trade_check")!;
    const flipped = run.trade_check.action === "allow" ? "block" : "allow";
    (entry.payload as { action: string }).action = flipped;
    (forged.trade_check as { action: string }).action = flipped;
    expect((await verifyCouncilRun(forged)).valid).toBe(false);

    // A plain run carries no trade check, and isn't served from a trade run's cache.
    const plain = await council.run(["NVDA"]);
    expect(plain.trade_check).toBeUndefined();
    expect((await verifyCouncilRun(plain)).checks.some((c) => c.name.startsWith("trade_check"))).toBe(false);
  });

  it("answers over HTTP, on POST and GET", async () => {
    const service = makeMockService();
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: service, signerPrivateKey: SIGNER_KEY });
    const app = createApp(service, { council });
    const res = await app.request("/v1/council/check-trade", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ symbol: "NVDAx", side: "buy", amount_usd: 500 }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.intent).toEqual(buy(500));
    expect(body.run.trade_check).toEqual({ rules_version: body.rules_version, intent: body.intent, action: body.action, line: body.line, reasons: body.reasons, estimate: body.estimate });
    expect(body.head_hash).toBe(body.run.head_hash);

    const ok = await app.request("/v1/council/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body.run) });
    expect(ok.status).toBe(200);

    expect((await app.request("/v1/council/check-trade?symbol=TSLA&side=sell&amount_usd=250")).status).toBe(200);
    expect((await app.request("/v1/council/check-trade?symbol=TSLA&amount_usd=-1")).status).toBe(400);
    const tokens = await (await app.request("/v1/council/tokens")).json();
    expect(tokens.chain).toBe("solana");
    expect(Array.isArray(tokens.tokens)).toBe(true);
  });
});
