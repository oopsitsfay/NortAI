import { describe, expect, it } from "vitest";
import { diffBps, formatScaled, intWithDecimalsToScaled, mulScaled, parseDecimalToScaled } from "../src/core/decimal.js";
import type { MatchedStockFeed } from "../src/adapters/chainlink-rdd.js";
import { AAPL_FEED, REGULAR_FRI, WEEKEND_SAT, makeFixture } from "./fixtures/aapl-evidence.js";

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
