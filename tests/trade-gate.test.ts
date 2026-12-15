import { describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { runAgents } from "../src/council/agents.js";
import { StockTokenCouncil, stockTokenListings } from "../src/council/council.js";
import { verifyCouncilRun } from "../src/council/record.js";
import { decide } from "../src/council/super-agent.js";
import { fetchJupiterQuote, USDC_MINT, type TradeQuote } from "../src/council/jupiter.js";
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

const fakeQuote = async (q: { mint: string; side: string; amountUsd: number; nowMs: number }): Promise<TradeQuote> => ({
  source: "jupiter",
  ok: true,
  endpoint: `https://lite-api.jup.ag/swap/v1/quote?mint=${q.mint}`,
  observed_at: new Date(q.nowMs).toISOString(),
  swap_mode: "ExactIn",
  in_amount: String(q.amountUsd * 1e6),
  out_amount: "1",
  price_impact_pct: q.amountUsd >= 100_000 ? 7.5 : 0.2,
  route: ["Raydium CLMM"],
  raw_hash: "0x" + "11".repeat(32),
});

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
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: makeMockService(), signerPrivateKey: SIGNER_KEY, quoteTrade: fakeQuote });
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
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: service, signerPrivateKey: SIGNER_KEY, quoteTrade: fakeQuote });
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

describe("Jupiter quotes", () => {
  const res = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it("asks for an exact-in USDC buy or an exact-out USDC sell, and reads impact and route", async () => {
    const urls: string[] = [];
    const fetchImpl = (async (url: string) => {
      urls.push(url);
      return res({
        inAmount: "1000000000",
        outAmount: "8061234",
        priceImpactPct: "0.0123",
        routePlan: [{ swapInfo: { label: "Raydium CLMM" } }, { swapInfo: { label: "Meteora DLMM" } }, { swapInfo: { label: "Raydium CLMM" } }],
      });
    }) as unknown as typeof fetch;
    const q = await fetchJupiterQuote({ mint: "Xs1", side: "buy", amountUsd: 1000, fetch: fetchImpl, env: {} });
    expect(q).toMatchObject({ ok: true, swap_mode: "ExactIn", price_impact_pct: 1.23, route: ["Raydium CLMM", "Meteora DLMM"] });
    expect(urls[0]).toContain(`inputMint=${USDC_MINT}`);
    expect(urls[0]).toContain("outputMint=Xs1");
    expect(urls[0]).toContain("amount=1000000000");
    await fetchJupiterQuote({ mint: "Xs1", side: "sell", amountUsd: 5, fetch: fetchImpl, env: {} });
    expect(urls[1]).toContain("swapMode=ExactOut");
    expect(urls[1]).toContain(`outputMint=${USDC_MINT}`);
  });

  it("never throws: errors and missing routes come back as not ok", async () => {
    const down = (async () => res({}, 503)) as unknown as typeof fetch;
    expect((await fetchJupiterQuote({ mint: "Xs1", side: "buy", amountUsd: 10, fetch: down, env: {} })).ok).toBe(false);
    const noRoute = (async () => res({ error: "Could not find any route" })) as unknown as typeof fetch;
    expect(await fetchJupiterQuote({ mint: "Xs1", side: "buy", amountUsd: 10, fetch: noRoute, env: {} })).toMatchObject({ ok: false, error: "Could not find any route" });
    const boom = (async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    expect((await fetchJupiterQuote({ mint: "Xs1", side: "buy", amountUsd: 10, fetch: boom, env: {} })).ok).toBe(false);
  });

  it("the guardrail prefers Jupiter's impact, and falls back to the estimate without it", () => {
    const inp = input(solana(2_000_000));
    const findings = runAgents(inp, NOW, DEFAULT_COUNCIL_THRESHOLDS);
    const d = decide(inp.symbol, findings, inp.venues);
    const quote = { ...({} as object), source: "jupiter", ok: true, endpoint: "x", observed_at: "t", swap_mode: "ExactIn", in_amount: "1", out_amount: "1", price_impact_pct: 4.2, route: ["Meteora DLMM"], raw_hash: "0x" } as TradeQuote;
    const withQuote = gateTrade(buy(500), inp, findings, d, quote);
    expect(withQuote.estimate).toMatchObject({ price_impact_pct: 4.2, price_impact_source: "jupiter", route: ["Meteora DLMM"] });
    expect(withQuote.action).toBe("block");
    expect(withQuote.reasons.find((r) => r.source === "size")?.text).toContain("Jupiter's best route (Meteora DLMM)");
    const failed = gateTrade(buy(500), inp, findings, d, { source: "jupiter", ok: false, endpoint: "x", observed_at: "t", error: "HTTP 503" });
    expect(failed.estimate.price_impact_source).toBe("pool_estimate");
    expect(failed.reasons.find((r) => r.source === "size")?.text).toContain("estimated from pool depth");
  });

  it("logs the quote in the run header, so verify recomputes the same answer", async () => {
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: makeMockService(), signerPrivateKey: SIGNER_KEY, quoteTrade: fakeQuote });
    const run = await council.checkTrade(buy(200_000));
    const header = run.entries[0]!.payload as { trade_quote?: TradeQuote };
    expect(run.trade_check.estimate.price_impact_source).toBe("jupiter");
    expect(header.trade_quote?.ok).toBe(true);
    expect(run.trade_check.estimate.price_impact_pct).toBe(7.5);
    expect(run.trade_check.action).toBe("block");
    expect((await verifyCouncilRun(run)).valid).toBe(true);
  });
});
