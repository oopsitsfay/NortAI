import { describe, expect, it } from "vitest";
import { diffBps, formatScaled, intWithDecimalsToScaled, mulScaled, parseDecimalToScaled } from "../src/core/decimal.js";
import { buildUnsignedEvidence } from "../src/core/engine.js";
import { zonedToEpoch } from "../src/core/time.js";
import type { MatchedStockFeed } from "../src/adapters/chainlink-rdd.js";
import type { OnchainSnapshot } from "../src/adapters/chain-rpc.js";
import type { RhjAsset, RhjPriceQuote } from "../src/adapters/robinhood-rhj.js";

const REGULAR_FRI = zonedToEpoch(2026, 12, 11, 11, 0, "America/New_York"); // Fri 11:00 ET = 16:00 UTC
const WEEKEND_SAT = zonedToEpoch(2026, 12, 12, 14, 0, "America/New_York");

const AAPL_ADDR = "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9" as const;
const AAPL_UID = "0x00000000000000000000000000000000c2425be3658540dd8e2424cbf3c5c649";
const AAPL_FEED: MatchedStockFeed = {
  symbol: "AAPL",
  name: "Robinhood AAPL / USD",
  path: "robinhood-aapl-usd-shared-svr",
  proxyAddress: "0x6B22A786bAa607d76728168703a39Ea9C99f2cD0",
  decimals: 8,
  heartbeatSec: 86400,
  deviationThresholdPct: 0.5,
  schedule: "tokenized_equity_24_5",
  multiplierAdjusted: true,
  svrLabel: "Shared SVR",
  marketHoursTag: "us_equities_24/5",
  matchReason: "parsed from Robinhood feed name",
};

function makeFixture(nowMs: number, overrides?: {
  asset?: Partial<RhjAsset>;
  price?: Partial<RhjPriceQuote>;
  answer?: string;
  updatedAtSec?: number;
  oraclePaused?: boolean;
  transfersPaused?: boolean;
  uiMultiplier?: string;
  newUIMultiplier?: string;
  effectiveAt?: number;
  feed?: MatchedStockFeed;
}) {
  const iso = new Date(nowMs).toISOString();
  const asset: RhjAsset = {
    id: AAPL_UID,
    tokenSymbol: "AAPL",
    tokenName: "Apple • Robinhood Token",
    deployments: [{ contractAddress: AAPL_ADDR, chainId: 4663 }],
    currentMultiplier: "1.050000000000000000",
    pendingMultiplier: "",
    status: "ASSET_STATUS_ACTIVE",
    tradingCapabilities: {
      market: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
      extended: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
      overnight: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
    },
    tokenDecimals: 18,
    ...overrides?.asset,
  };
  const price: RhjPriceQuote = {
    tokenSymbol: "AAPL",
    bid: "200.00",
    ask: "200.00",
    tokenBid: "210.00",
    tokenAsk: "210.00",
    currency: "USD",
    isTradingHalt: false,
    generatedAt: new Date(nowMs - 10_000).toISOString(),
    ...overrides?.price,
  };
  const feed = overrides?.feed ?? AAPL_FEED;
  const onchain: OnchainSnapshot = {
    ok: true,
    rpcUrl: "https://rpc.mainnet.chain.robinhood.com",
    observedAt: iso,
    block: { chain_id: 4663, number: "135423181", hash: "0x" + "ab".repeat(32), timestamp: iso },
    token: {
      contract: AAPL_ADDR,
      uiMultiplier: overrides?.uiMultiplier ?? "1050000000000000000",
      newUIMultiplier: overrides?.newUIMultiplier ?? "1050000000000000000",
      effectiveAt: overrides?.effectiveAt ?? Math.floor(nowMs / 1000) - 86400,
      oraclePaused: overrides?.oraclePaused ?? false,
      transfersPaused: overrides?.transfersPaused ?? false,
      decimals: 18,
      symbol: "AAPL",
      uid: AAPL_UID,
      totalSupply: "1000000000000000000000",
      errors: {},
    },
    feeds: [
      {
        feed,
        roundId: "18446744073709552741",
        answer: overrides?.answer ?? "21000000000", // $210.00 (8 dp) = $200 * 1.05
        startedAt: Math.floor(nowMs / 1000) - 60,
        updatedAt: overrides?.updatedAtSec ?? Math.floor(nowMs / 1000) - 30,
        answeredInRound: "18446744073709552741",
        decimals: 8,
        description: feed.name,
      },
    ],
    sequencer: { feedAddress: null, status: "unconfigured", startedAt: null, updatedAt: null },
  };
  return buildUnsignedEvidence({
    query: "AAPL",
    nowMs,
    assetsOutcome: { ok: true, data: [asset], endpoint: "https://api.robinhood.com/rhj/assets", observedAt: iso, rawHash: "0x11", cacheWindowSec: 300, fromCache: false },
    priceOutcome: { ok: true, data: price, endpoint: "https://api.robinhood.com/rhj/prices/AAPL", observedAt: iso, rawHash: "0x22", cacheWindowSec: 15, fromCache: false },
    corpActionsOutcome: { ok: true, data: [], endpoint: "https://api.robinhood.com/rhj/corporate-actions", observedAt: iso, rawHash: "0x33", cacheWindowSec: 3600, fromCache: false },
    feedsOutcome: { ok: true, data: new Map([["AAPL", [feed]]]), endpoint: "https://rdd", observedAt: iso, rawHash: "0x44", cacheWindowSec: 600, fromCache: false },
    onchainOutcome: onchain,
  });
}

describe("Exact BigInt decimal arithmetic", () => {
  it("normalises 18-dp multipliers and 8-dp Chainlink prices without float drift", () => {
    const sharePrice = parseDecimalToScaled("340.92")!;
    const mult = intWithDecimalsToScaled("1001090616965388660", 18)!;
    const tokenPrice = mulScaled(sharePrice, mult);
    expect(formatScaled(tokenPrice, 6)).toBe("341.291813");
    expect(diffBps(parseDecimalToScaled("210.50")!, parseDecimalToScaled("210.00")!)).toBe(23.81);
  });
});

describe("Normalisation & Deterministic Signals", () => {
  it("normalises raw underlying bid/ask by uiMultiplier and agrees with Chainlink TRV", () => {
    const res = makeFixture(REGULAR_FRI);
    const norm = res.derivations.find((d) => d.id === "drv_rhj_normalised_token_mid");
    expect(norm?.value).toBe("210");
    const impl = res.derivations.find((d) => d.id === "drv_chainlink_0_implied_underlying");
    expect(impl?.value).toBe("200");

    const sigById = (id: string) => res.signals.find((s) => s.id === id);
    expect(sigById("sig_identity")?.status).toBe("official");
    expect(sigById("sig_session_availability")?.status).toBe("tradable");
    expect(sigById("sig_freshness_rhj_price")?.status).toBe("current");
    expect(sigById("sig_freshness_chainlink_0")?.status).toBe("current");
    expect(sigById("sig_agreement_multiplier")?.status).toBe("agree");
    expect(sigById("sig_agreement_chainlink_0_vs_rhj")?.status).toBe("agree");
    expect(sigById("sig_corporate_action")?.status).toBe("none");
    expect(sigById("sig_infrastructure_health")?.status).toBe("ok_without_sequencer_feed");
  });

  it("flags Chainlink zero-price anomaly as critical invalid_non_positive_price", () => {
    const res = makeFixture(REGULAR_FRI, { answer: "0" });
    const sig = res.signals.find((s) => s.id === "sig_freshness_chainlink_0");
    expect(sig?.status).toBe("invalid_non_positive_price");
    expect(sig?.severity).toBe("critical");
  });

  it("treats stale 24/5 feed on weekend as market_closed_expected rather than outage", () => {
    const res = makeFixture(WEEKEND_SAT, {
      updatedAtSec: Math.floor(WEEKEND_SAT / 1000) - 20 * 3600,
    });
    expect(res.signals.find((s) => s.id === "sig_session_availability")?.status).toBe("market_closed");
    expect(res.signals.find((s) => s.id === "sig_freshness_chainlink_0")?.status).toBe("market_closed_expected");
  });

  it("flags oraclePaused and pending multiplier updates as corporate_action_context", () => {
    const paused = makeFixture(REGULAR_FRI, { oraclePaused: true });
    expect(paused.signals.find((s) => s.id === "sig_freshness_chainlink_0")?.status).toBe("paused_by_issuer");
    expect(paused.signals.find((s) => s.id === "sig_corporate_action")?.status).toBe("oracle_paused");

    const pending = makeFixture(REGULAR_FRI, {
      newUIMultiplier: "10500000000000000000", // 10x split staged
      effectiveAt: Math.floor(REGULAR_FRI / 1000) + 7200,
    });
    expect(pending.signals.find((s) => s.id === "sig_corporate_action")?.status).toBe("pending_multiplier_update");
  });

  it("refuses cross-basis comparison for unverified equity feeds like ANT / USD", () => {
    const unverifiedFeed: MatchedStockFeed = {
      ...AAPL_FEED,
      name: "ANT / USD",
      schedule: "equity_unverified_basis",
      multiplierAdjusted: "unverified",
    };
    const res = makeFixture(REGULAR_FRI, { feed: unverifiedFeed });
    expect(res.signals.find((s) => s.id === "sig_agreement_chainlink_0_vs_rhj")?.status).toBe("unverified_basis");
  });
});
