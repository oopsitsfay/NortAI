import { describe, expect, it } from "vitest";
import { parseTradingCapabilities } from "../src/core/capabilities.js";

describe("parseTradingCapabilities", () => {
  it("parses the live nested per-session shape", () => {
    const parsed = parseTradingCapabilities({
      market: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
      extended: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_UNTRADABLE" },
      overnight: { whole: "TRADING_STATUS_POSITION_CLOSING_ONLY", fractional: null },
    });
    expect(parsed.source_shape).toBe("nested_sessions");
    expect(parsed.market.whole.status).toBe("tradable");
    expect(parsed.extended.fractional.status).toBe("untradable");
    expect(parsed.overnight.whole.status).toBe("position_closing_only");
    expect(parsed.overnight.fractional.status).toBe("null_from_source");
  });

  it("parses the documented flat underlier shape without guessing missing fields", () => {
    const parsed = parseTradingCapabilities({
      fractionalTradability: "position_opening_only",
      allDayTradability: "",
      extendedHoursFractionalTradability: false,
    });
    expect(parsed.source_shape).toBe("flat_underlier");
    expect(parsed.market.whole.status).toBe("missing");
    expect(parsed.market.fractional.status).toBe("position_opening_only");
    expect(parsed.extended.fractional.status).toBe("untradable");
    expect(parsed.overnight.whole.status).toBe("blank_from_source");
    expect(parsed.overnight.whole.raw).toBe("");
  });

  it("preserves null, missing, and unrecognized schema drift explicitly", () => {
    expect(parseTradingCapabilities(null).source_shape).toBe("missing");
    expect(parseTradingCapabilities(undefined).source_shape).toBe("missing");

    const drift = parseTradingCapabilities({
      market: { whole: "TRADING_STATUS_FUTURE_MODE", fractional: "TRADING_STATUS_TRADABLE" },
      extended: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
      overnight: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
    });
    expect(drift.market.whole.status).toBe("unrecognized");
    expect(drift.market.whole.raw).toBe("TRADING_STATUS_FUTURE_MODE");
    expect(drift.notes.length).toBeGreaterThan(0);
  });
});
