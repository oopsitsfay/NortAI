// Evaluation & Fault-Injection Harness (thesis §13, §17).
// Verifies behaviour under: stale data, missing feeds, null/blank capabilities, schema drift,
// conflicting sources, identity spoofing, corporate actions, sequencer downtime, HTTP 429 rate limits,
// malformed JSON, chain reorgs / block hash mismatches, AI summary gateway outages, and contract stability.
import { describe, expect, it } from "vitest";
import { generatePrivateKey } from "viem/accounts";
import { RobinhoodChainReader, type OnchainReadOutcome, type OnchainSnapshot } from "../src/adapters/chain-rpc.js";
import { ChainlinkRddClient, type MatchedStockFeed } from "../src/adapters/chainlink-rdd.js";
import { AiSummaryInterpreter } from "../src/adapters/ai-summary.js";
import { RobinhoodRhjClient, type RhjAsset, type RhjCorporateAction, type RhjPriceQuote } from "../src/adapters/robinhood-rhj.js";
import { buildUnsignedEvidence } from "../src/core/engine.js";
import { sealEvidence, verifyEvidenceOffline, verifyOnchainAnchor } from "../src/core/proof.js";
import { zonedToEpoch } from "../src/core/time.js";
import { EvidenceService } from "../src/service.js";

const REGULAR_FRI = zonedToEpoch(2026, 12, 11, 11, 0, "America/New_York");
const ISO = new Date(REGULAR_FRI).toISOString();
const KEY = generatePrivateKey();
const CONTRACT = "0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3" as const;
const UID = "0x0000000000000000000000000000000053b69e2076884cc9ae2ada9bc7095df3";

const FEED_24_5: MatchedStockFeed = {
  symbol: "GOOGL",
  name: "Robinhood GOOGL / USD",
  path: "robinhood-googl-usd-shared-svr",
  proxyAddress: "0xF6f373a037c30F0e5010d854385cA89185AE638b",
  decimals: 8,
  heartbeatSec: 86400,
  deviationThresholdPct: 0.5,
  schedule: "tokenized_equity_24_5",
  multiplierAdjusted: true,
  svrLabel: "Shared SVR",
  marketHoursTag: "us_equities_24/5",
  matchReason: "parsed from Robinhood feed name",
};

function baseAsset(overrides: Partial<RhjAsset> = {}): RhjAsset {
  return {
    id: UID,
    tokenSymbol: "GOOGL",
    tokenName: "Alphabet Class A • Robinhood Token",
    deployments: [{ contractAddress: CONTRACT, chainId: 4663 }],
    currentMultiplier: "1.000728137618901666",
    pendingMultiplier: "",
    status: "ASSET_STATUS_ACTIVE",
    tradingCapabilities: {
      market: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
      extended: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
      overnight: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
    },
    tokenDecimals: 18,
    ...overrides,
  };
}

function basePrice(overrides: Partial<RhjPriceQuote> = {}): RhjPriceQuote {
  return {
    tokenSymbol: "GOOGL",
    bid: "270.00",
    ask: "270.10",
    tokenBid: "270.196597157103450",
    tokenAsk: "270.296669970865340",
    currency: "USD",
    isTradingHalt: false,
    generatedAt: new Date(REGULAR_FRI - 12_000).toISOString(),
    ...overrides,
  };
}

function baseOnchain(overrides: Partial<OnchainSnapshot> = {}): OnchainSnapshot {
  const nowSec = Math.floor(REGULAR_FRI / 1000);
  return {
    ok: true,
    rpcUrl: "https://mock.rpc",
    observedAt: ISO,
    block: { chain_id: 4663, number: "135427074", hash: "0x" + "11".repeat(32), timestamp: ISO },
    token: {
      contract: CONTRACT,
      uiMultiplier: "1000728137618901666",
      newUIMultiplier: "1000728137618901666",
      effectiveAt: nowSec - 86400,
      oraclePaused: false,
      transfersPaused: false,
      decimals: 18,
      symbol: "GOOGL",
      uid: UID,
      totalSupply: "1000000000000000000000",
      errors: {},
    },
    feeds: [
      {
        feed: FEED_24_5,
        roundId: "500",
        answer: "27025000000", // $270.25
        startedAt: nowSec - 40,
        updatedAt: nowSec - 30,
        answeredInRound: "500",
        decimals: 8,
        description: FEED_24_5.name,
      },
    ],
    sequencer: { feedAddress: "0x0000000000000000000000000000000000000099", status: "up", startedAt: nowSec - 7200, updatedAt: nowSec - 10 },
    ...overrides,
  };
}

describe("Evaluation Harness — Fault Injection & Edge Cases", () => {
  it("1. Flags stale RHJ quote and stale Chainlink feed past heartbeat", () => {
    const nowSec = Math.floor(REGULAR_FRI / 1000);
    const onchain = baseOnchain();
    onchain.feeds[0]!.updatedAt = nowSec - 90_000; // > 86400s heartbeat
    const ev = buildUnsignedEvidence({
      query: "GOOGL",
      nowMs: REGULAR_FRI,
      assetsOutcome: { ok: true, data: [baseAsset()], endpoint: "rhj/assets", observedAt: ISO, rawHash: "0x01", cacheWindowSec: 300, fromCache: false },
      priceOutcome: {
        ok: true,
        data: basePrice({ generatedAt: new Date(REGULAR_FRI - 300_000).toISOString() }), // 5 min stale
        endpoint: "rhj/prices/GOOGL",
        observedAt: ISO,
        rawHash: "0x02",
        cacheWindowSec: 15,
        fromCache: false,
      },
      corpActionsOutcome: { ok: true, data: [], endpoint: "rhj/ca", observedAt: ISO, rawHash: "0x03", cacheWindowSec: 3600, fromCache: false },
      feedsOutcome: { ok: true, data: new Map([["GOOGL", [FEED_24_5]]]), endpoint: "rdd", observedAt: ISO, rawHash: "0x04", cacheWindowSec: 600, fromCache: false },
      onchainOutcome: onchain,
    });

    expect(ev.signals.find((s) => s.id === "sig_freshness_rhj_price")?.status).toBe("stale");
    expect(ev.signals.find((s) => s.id === "sig_freshness_chainlink_0")?.status).toBe("stale");
    expect(ev.signals.find((s) => s.id === "sig_freshness_chainlink_0")?.severity).toBe("critical");
  });

  it("2. Handles tokens with no Chainlink feed gracefully without fabricating oracle data", () => {
    const onchain = baseOnchain({ feeds: [] });
    const ev = buildUnsignedEvidence({
      query: "GOOGL",
      nowMs: REGULAR_FRI,
      assetsOutcome: { ok: true, data: [baseAsset()], endpoint: "rhj/assets", observedAt: ISO, rawHash: "0x01", cacheWindowSec: 300, fromCache: false },
      priceOutcome: { ok: true, data: basePrice(), endpoint: "rhj/prices/GOOGL", observedAt: ISO, rawHash: "0x02", cacheWindowSec: 15, fromCache: false },
      corpActionsOutcome: { ok: true, data: [], endpoint: "rhj/ca", observedAt: ISO, rawHash: "0x03", cacheWindowSec: 3600, fromCache: false },
      feedsOutcome: { ok: true, data: new Map(), endpoint: "rdd", observedAt: ISO, rawHash: "0x04", cacheWindowSec: 600, fromCache: false },
      onchainOutcome: onchain,
    });
    expect(ev.signals.find((s) => s.id === "sig_freshness_oracle")?.status).toBe("no_feed_listed");
    expect(ev.signals.find((s) => s.id === "sig_session_availability")?.status).toBe("tradable");
  });

  it("3. Preserves null capability and schema-drift unknown enums as unknown (never guesses tradable)", () => {
    for (const cap of [null, { market: { whole: "TRADING_STATUS_NEW_V2", fractional: null } }]) {
      const ev = buildUnsignedEvidence({
        query: "GOOGL",
        nowMs: REGULAR_FRI,
        assetsOutcome: {
          ok: true,
          data: [baseAsset({ tradingCapabilities: cap })],
          endpoint: "rhj/assets",
          observedAt: ISO,
          rawHash: "0x01",
          cacheWindowSec: 300,
          fromCache: false,
        },
        priceOutcome: { ok: true, data: basePrice(), endpoint: "rhj/prices/GOOGL", observedAt: ISO, rawHash: "0x02", cacheWindowSec: 15, fromCache: false },
        corpActionsOutcome: { ok: true, data: [], endpoint: "rhj/ca", observedAt: ISO, rawHash: "0x03", cacheWindowSec: 3600, fromCache: false },
        feedsOutcome: null,
        onchainOutcome: baseOnchain(),
      });
      const avail = ev.signals.find((s) => s.id === "sig_session_availability");
      expect(avail?.status).toBe("unknown");
      expect(avail?.severity).toBe("warning");
    }
  });

  it("4. Detects conflicting multipliers, conflicting prices, and spoofed on-chain uid()", () => {
    const onchain = baseOnchain();
    onchain.token.uiMultiplier = "1050000000000000000"; // 1.05 vs RHJ 1.0007
    onchain.token.uid = "0x" + "99".repeat(32); // mismatch!
    onchain.feeds[0]!.answer = "31000000000"; // $310 vs normalised ~$283.55

    const ev = buildUnsignedEvidence({
      query: "GOOGL",
      nowMs: REGULAR_FRI,
      assetsOutcome: { ok: true, data: [baseAsset()], endpoint: "rhj/assets", observedAt: ISO, rawHash: "0x01", cacheWindowSec: 300, fromCache: false },
      priceOutcome: { ok: true, data: basePrice(), endpoint: "rhj/prices/GOOGL", observedAt: ISO, rawHash: "0x02", cacheWindowSec: 15, fromCache: false },
      corpActionsOutcome: { ok: true, data: [], endpoint: "rhj/ca", observedAt: ISO, rawHash: "0x03", cacheWindowSec: 3600, fromCache: false },
      feedsOutcome: { ok: true, data: new Map([["GOOGL", [FEED_24_5]]]), endpoint: "rdd", observedAt: ISO, rawHash: "0x04", cacheWindowSec: 600, fromCache: false },
      onchainOutcome: onchain,
    });

    expect(ev.signals.find((s) => s.id === "sig_identity")?.status).toBe("onchain_mismatch");
    expect(ev.signals.find((s) => s.id === "sig_agreement_multiplier")?.status).toBe("diverge");
    expect(ev.signals.find((s) => s.id === "sig_agreement_chainlink_0_vs_rhj")?.status).toBe("diverge");
  });

  it("5. Surfaces IN_PROGRESS corporate actions and trading halts", () => {
    const ca: RhjCorporateAction = {
      id: "0xca01",
      type: "CORPORATE_ACTION_TYPE_CASH_DIVIDEND",
      status: "CORPORATE_ACTION_STATUS_IN_PROGRESS",
      processDate: { year: 2026, month: 12, day: 14 },
      exDate: { year: 2026, month: 12, day: 7 },
      tokenSymbol: "GOOGL",
      details: { cashDividend: { underlyingSymbol: "GOOGL", rate: "0.22" } },
    };
    const ev = buildUnsignedEvidence({
      query: "GOOGL",
      nowMs: REGULAR_FRI,
      assetsOutcome: { ok: true, data: [baseAsset()], endpoint: "rhj/assets", observedAt: ISO, rawHash: "0x01", cacheWindowSec: 300, fromCache: false },
      priceOutcome: {
        ok: true,
        data: basePrice({ isTradingHalt: true }),
        endpoint: "rhj/prices/GOOGL",
        observedAt: ISO,
        rawHash: "0x02",
        cacheWindowSec: 15,
        fromCache: false,
      },
      corpActionsOutcome: { ok: true, data: [ca], endpoint: "rhj/ca", observedAt: ISO, rawHash: "0x03", cacheWindowSec: 3600, fromCache: false },
      feedsOutcome: { ok: true, data: new Map([["GOOGL", [FEED_24_5]]]), endpoint: "rdd", observedAt: ISO, rawHash: "0x04", cacheWindowSec: 600, fromCache: false },
      onchainOutcome: baseOnchain(),
    });
    expect(ev.signals.find((s) => s.id === "sig_session_availability")?.status).toBe("halted");
    expect(ev.signals.find((s) => s.id === "sig_corporate_action")?.status).toBe("in_progress_corporate_action");
  });

  it("6. Flags L2 sequencer down as critical infrastructure_health", () => {
    const onchain = baseOnchain({
      sequencer: { feedAddress: "0x0000000000000000000000000000000000000099", status: "down", startedAt: 100, updatedAt: 100 },
    });
    const ev = buildUnsignedEvidence({
      query: "GOOGL",
      nowMs: REGULAR_FRI,
      assetsOutcome: { ok: true, data: [baseAsset()], endpoint: "rhj/assets", observedAt: ISO, rawHash: "0x01", cacheWindowSec: 300, fromCache: false },
      priceOutcome: { ok: true, data: basePrice(), endpoint: "rhj/prices/GOOGL", observedAt: ISO, rawHash: "0x02", cacheWindowSec: 15, fromCache: false },
      corpActionsOutcome: { ok: true, data: [], endpoint: "rhj/ca", observedAt: ISO, rawHash: "0x03", cacheWindowSec: 3600, fromCache: false },
      feedsOutcome: null,
      onchainOutcome: onchain,
    });
    const infra = ev.signals.find((s) => s.id === "sig_infrastructure_health");
    expect(infra?.status).toBe("sequencer_down");
    expect(infra?.severity).toBe("critical");
  });

  it("7. Survives HTTP 429 rate limits, malformed JSON, and AI summary gateway outage without crashing", async () => {
    const faultyRhj = new RobinhoodRhjClient({
      fetchImpl: async (url) => {
        if (url.endsWith("/assets")) return new Response(JSON.stringify({ assets: [baseAsset()] }), { status: 200 });
        if (url.includes("/prices/")) return new Response("Too Many Requests", { status: 429, statusText: "Too Many Requests" });
        return new Response("{not valid json", { status: 200 });
      },
    });
    const faultyRdd = new ChainlinkRddClient({
      fetchImpl: async () => new Response("503", { status: 503, statusText: "Service Unavailable" }),
    });
    const faultyRpc = {
      rpcUrl: "https://mock.rpc",
      sequencerFeedAddress: null,
      async readAssetState(): Promise<OnchainReadOutcome> {
        return { ok: false, rpcUrl: "https://mock.rpc", observedAt: ISO, error: "RPC timeout" };
      },
    } as unknown as RobinhoodChainReader;
    const faultyAiSummary = new AiSummaryInterpreter({
      apiKey: "test_key",
      fetchImpl: async () => new Response("enclave overloaded", { status: 502 }),
    });

    const service = new EvidenceService({
      rhj: faultyRhj,
      rdd: faultyRdd,
      rpc: faultyRpc,
      signerPrivateKey: KEY,
      interpreter: faultyAiSummary,
    });

    const pkg = await service.getAssetState("GOOGL", { includeInterpretation: true, nowMs: REGULAR_FRI });
    expect(pkg.asset_identity.status).toBe("matched_to_official_asset_record");
    expect(pkg.interpretation).toBeNull();
    expect(pkg.observations.find((o) => o.id === "obs_rhj_price")?.status).toBe("error");
    expect(pkg.observations.find((o) => o.id === "obs_rhj_corporate_actions")?.status).toBe("error");
    expect(pkg.observations.find((o) => o.id === "obs_onchain_state")?.status).toBe("error");
    expect(pkg.observations.find((o) => o.id === "obs_ai_summary_interpretation")?.status).toBe("error");
    expect(pkg.signals.find((s) => s.id === "sig_infrastructure_health")?.status).toBe("degraded");

    // Even a degraded package must still seal and verify cleanly!
    const report = await verifyEvidenceOffline(pkg);
    expect(report.valid).toBe(true);
  });

  it("8. Detects chain reorg / block hash mismatch during on-chain anchor verification", async () => {
    const unsigned = buildUnsignedEvidence({
      query: "GOOGL",
      nowMs: REGULAR_FRI,
      assetsOutcome: { ok: true, data: [baseAsset()], endpoint: "rhj/assets", observedAt: ISO, rawHash: "0x01", cacheWindowSec: 300, fromCache: false },
      priceOutcome: { ok: true, data: basePrice(), endpoint: "rhj/prices/GOOGL", observedAt: ISO, rawHash: "0x02", cacheWindowSec: 15, fromCache: false },
      corpActionsOutcome: { ok: true, data: [], endpoint: "rhj/ca", observedAt: ISO, rawHash: "0x03", cacheWindowSec: 3600, fromCache: false },
      feedsOutcome: { ok: true, data: new Map([["GOOGL", [FEED_24_5]]]), endpoint: "rdd", observedAt: ISO, rawHash: "0x04", cacheWindowSec: 600, fromCache: false },
      onchainOutcome: baseOnchain(),
    });
    const sealed = await sealEvidence(unsigned, KEY);

    const reorgReader = {
      rpcUrl: "https://mock.rpc",
      async getBlockHeader(num: bigint) {
        return { chain_id: 4663, number: num.toString(), hash: "0x" + "ff".repeat(32), timestamp: ISO }; // different hash!
      },
    } as unknown as RobinhoodChainReader;

    const checks = await verifyOnchainAnchor(sealed, reorgReader);
    expect(checks[0]?.name).toBe("onchain_block_hash");
    expect(checks[0]?.passed).toBe(false);
    expect(checks[0]?.details).toContain("Reorg or block hash mismatch");
  });

  it("9. Preserves top-level contract shape & strict fact/model separation (golden structure)", async () => {
    const unsigned = buildUnsignedEvidence({
      query: "GOOGL",
      nowMs: REGULAR_FRI,
      assetsOutcome: { ok: true, data: [baseAsset()], endpoint: "rhj/assets", observedAt: ISO, rawHash: "0x01", cacheWindowSec: 300, fromCache: false },
      priceOutcome: { ok: true, data: basePrice(), endpoint: "rhj/prices/GOOGL", observedAt: ISO, rawHash: "0x02", cacheWindowSec: 15, fromCache: false },
      corpActionsOutcome: { ok: true, data: [], endpoint: "rhj/ca", observedAt: ISO, rawHash: "0x03", cacheWindowSec: 3600, fromCache: false },
      feedsOutcome: { ok: true, data: new Map([["GOOGL", [FEED_24_5]]]), endpoint: "rdd", observedAt: ISO, rawHash: "0x04", cacheWindowSec: 600, fromCache: false },
      onchainOutcome: baseOnchain(),
    });
    const sealed = await sealEvidence(unsigned, KEY);
    expect(Object.keys(sealed).sort()).toEqual([
      "agent_session",
      "asset_identity",
      "derivations",
      "engine_version",
      "evidence",
      "interpretation",
      "observations",
      "proof_boundaries",
      "query",
      "schema",
      "session",
      "signals",
    ]);
    expect(sealed.proof_boundaries.read_only).toBe(true);
    expect(sealed.proof_boundaries.not_financial_advice).toBe(true);
    expect(sealed.agent_session).toBeNull();
  });
});
