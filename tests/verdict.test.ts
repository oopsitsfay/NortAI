import { describe, expect, it } from "vitest";
import type { MatchedStockFeed } from "../src/adapters/chainlink-rdd.js";
import { buildVerdict } from "../src/core/verdict.js";
import type { Signal } from "../src/schema/types.js";
import { AAPL_FEED, REGULAR_FRI, WEEKEND_SAT, makeFixture } from "./fixtures/aapl-evidence.js";

describe("Plain verdict line", () => {
  it("reads a healthy regular-session token as one clear sentence", () => {
    const v = buildVerdict(makeFixture(REGULAR_FRI));
    expect(v.tone).toBe("clear");
    expect(v.line).toBe("Price fresh, sources agree, regular session open, no corporate action pending.");
  });

  it("says the market is closed on a weekend without calling it a problem", () => {
    const v = buildVerdict(
      makeFixture(WEEKEND_SAT, { updatedAtSec: Math.floor(WEEKEND_SAT / 1000) - 20 * 3600 }),
    );
    expect(v.tone).toBe("clear");
    expect(v.line).toContain("market closed");
  });

  it("leads with a zero-price oracle answer and never calls the price fresh", () => {
    const v = buildVerdict(makeFixture(REGULAR_FRI, { answer: "0" }));
    expect(v.tone).toBe("problem");
    expect(v.line.startsWith("Oracle price invalid")).toBe(true);
    expect(v.line).not.toMatch(/fresh/i);
  });

  it("flags an oracle pause and never says no corporate action is pending", () => {
    const v = buildVerdict(makeFixture(REGULAR_FRI, { oraclePaused: true }));
    expect(v.tone).toBe("problem");
    expect(v.line).toMatch(/oracle price frozen/i);
    expect(v.line).toContain("oracle paused for a corporate action");
    expect(v.line).not.toContain("no corporate action pending");
  });

  it("names a staged split or multiplier change", () => {
    const v = buildVerdict(
      makeFixture(REGULAR_FRI, {
        newUIMultiplier: "10500000000000000000",
        effectiveAt: Math.floor(REGULAR_FRI / 1000) + 7200,
      }),
    );
    expect(v.tone).toBe("caution");
    expect(v.line.startsWith("Split or multiplier change pending")).toBe(true);
  });

  it("does not claim sources agree when the oracle basis is unverified", () => {
    const unverified: MatchedStockFeed = {
      ...AAPL_FEED,
      name: "ANT / USD",
      schedule: "equity_unverified_basis",
      multiplierAdjusted: "unverified",
    };
    const v = buildVerdict(makeFixture(REGULAR_FRI, { feed: unverified }));
    expect(v.line).not.toContain("sources agree");
  });

  it("puts a trading halt first", () => {
    const v = buildVerdict(makeFixture(REGULAR_FRI, { price: { isTradingHalt: true } }));
    expect(v.tone).toBe("problem");
    expect(v.line.startsWith("Trading halted")).toBe(true);
    expect(v.line).not.toContain("session open");
  });

  it("calls an old quote stale during an active session", () => {
    const v = buildVerdict(
      makeFixture(REGULAR_FRI, { price: { generatedAt: new Date(REGULAR_FRI - 10 * 60_000).toISOString() } }),
    );
    expect(v.line).toMatch(/price stale/i);
    expect(v.line).not.toMatch(/fresh/i);
  });

  it("only says nothing is pending when the corporate-action inputs were actually read", () => {
    const pkg = makeFixture(REGULAR_FRI);
    pkg.observations = pkg.observations.map((o) =>
      o.id === "obs_rhj_corporate_actions" ? { ...o, status: "error" as const, value: null } : o,
    );
    const v = buildVerdict(pkg);
    expect(v.line).toMatch(/corporate actions partly checked/i);
    expect(v.line).not.toContain("no corporate action pending");
    expect(v.tone).toBe("caution");
  });

  it("stays honest when signals are missing", () => {
    const v = buildVerdict({ signals: [], observations: [] });
    expect(v.tone).toBe("caution");
    expect(v.line).not.toMatch(/fresh|open|agree|verified|no corporate action pending/i);
    expect(v.line).toContain("price not checked");
  });

  it("calls out an unofficial token before anything else", () => {
    const unofficial: Signal = {
      id: "sig_identity",
      type: "identity_check",
      subject: "FAKE",
      status: "unofficial",
      severity: "critical",
      inputs: [],
      rule: "official_registry_lookup",
      rules_version: "test",
      explanation: "",
    };
    const pkg = makeFixture(REGULAR_FRI);
    pkg.signals = [unofficial, ...pkg.signals.filter((s) => s.id !== "sig_identity")];
    const v = buildVerdict(pkg);
    expect(v.tone).toBe("problem");
    expect(v.line.startsWith("Not an official Robinhood Stock Token")).toBe(true);
  });

  it("lists the signals behind every phrase", () => {
    const v = buildVerdict(makeFixture(REGULAR_FRI));
    for (const p of v.parts) expect(p.signal_ids.length).toBeGreaterThan(0);
  });
});
