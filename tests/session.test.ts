import { describe, expect, it } from "vitest";
import { resolveMarketSession, resolveTokenizationWindow } from "../src/core/session.js";
import { zonedToEpoch } from "../src/core/time.js";

const et = (y: number, m: number, d: number, h: number, min: number) => zonedToEpoch(y, m, d, h, min, "America/New_York");
const cet = (y: number, m: number, d: number, h: number, min: number) => zonedToEpoch(y, m, d, h, min, "Europe/Paris");

describe("Session Engine — robinhood_end_user vs chainlink_24_5_feed", () => {
  it("classifies standard weekday sessions across both clocks", () => {
    // Friday 2026-12-11
    // 05:30 ET: overnight for Robinhood end-user (pre starts 07:00), pre_market for Chainlink 24/5 (pre starts 04:00)
    const t0530 = et(2026, 12, 11, 5, 30);
    expect(resolveMarketSession(t0530, "robinhood_end_user").name).toBe("overnight");
    expect(resolveMarketSession(t0530, "robinhood_end_user").capability_key).toBe("overnight");
    expect(resolveMarketSession(t0530, "chainlink_24_5_feed").name).toBe("pre_market");

    // 07:00 ET: pre_market for both
    const t0700 = et(2026, 12, 11, 7, 0);
    const rhPre = resolveMarketSession(t0700, "robinhood_end_user");
    expect(rhPre.name).toBe("pre_market");
    expect(rhPre.capability_key).toBe("extended");
    expect(rhPre.fractional_extended_open).toBe(true);

    // 09:30 ET: regular
    const rhReg = resolveMarketSession(et(2026, 12, 11, 9, 30), "robinhood_end_user");
    expect(rhReg.name).toBe("regular");
    expect(rhReg.capability_key).toBe("market");
    expect(rhReg.early_close).toBe(false);

    // 16:00 ET: after_hours, fractional still open until 19:30
    const rhPost1 = resolveMarketSession(et(2026, 12, 11, 16, 0), "robinhood_end_user");
    expect(rhPost1.name).toBe("after_hours");
    expect(rhPost1.fractional_extended_open).toBe(true);

    // 19:30 ET: still after_hours for whole shares, fractional extended now closed
    const rhPost2 = resolveMarketSession(et(2026, 12, 11, 19, 30), "robinhood_end_user");
    expect(rhPost2.name).toBe("after_hours");
    expect(rhPost2.fractional_extended_open).toBe(false);

    // 20:00 ET Friday: closed for weekend until Sunday 20:00 ET
    const fri20 = resolveMarketSession(et(2026, 12, 11, 20, 0), "robinhood_end_user");
    expect(fri20.name).toBe("closed");
    expect(fri20.capability_key).toBeNull();
    expect(fri20.next).toEqual({ name: "overnight", at: new Date(et(2026, 12, 13, 20, 0)).toISOString() });
  });

  it("handles Sunday 20:00 ET rollover into Monday's overnight session", () => {
    expect(resolveMarketSession(et(2026, 12, 13, 19, 59), "robinhood_end_user").name).toBe("closed");
    const sun20 = resolveMarketSession(et(2026, 12, 13, 20, 0), "robinhood_end_user");
    expect(sun20.name).toBe("overnight");
    expect(sun20.trading_day).toBe("2026-12-14");
  });

  it("handles NYSE holidays and prevents overnight before a holiday", () => {
    // Thanksgiving 2026-11-26 (Thu): Wed 20:00 ET should NOT open overnight because Thu is a holiday.
    const wedNight = resolveMarketSession(et(2026, 11, 25, 20, 30), "robinhood_end_user");
    expect(wedNight.name).toBe("closed");

    // Thursday daytime is closed
    const thxDay = resolveMarketSession(et(2026, 11, 26, 11, 0), "robinhood_end_user");
    expect(thxDay.name).toBe("closed");
    expect(thxDay.holiday).toBe("Thanksgiving Day");

    // Thursday 20:00 ET opens overnight for Friday 2026-11-27 (half-day!)
    const thxNight = resolveMarketSession(et(2026, 11, 26, 20, 0), "robinhood_end_user");
    expect(thxNight.name).toBe("overnight");
    expect(thxNight.trading_day).toBe("2026-11-27");
    expect(thxNight.early_close).toBe(true);
  });

  it("handles half-day early close (13:00 regular, 17:00 extended) and undocumented fractional cutoff", () => {
    // Christmas Eve 2026-12-24 (half-day), followed by Christmas Day 2026-12-25 (holiday)
    const reg = resolveMarketSession(et(2026, 12, 24, 12, 59), "robinhood_end_user");
    expect(reg.name).toBe("regular");
    expect(reg.early_close).toBe(true);

    const post = resolveMarketSession(et(2026, 12, 24, 13, 0), "robinhood_end_user");
    expect(post.name).toBe("after_hours");
    expect(post.early_close).toBe(true);
    expect(post.fractional_extended_open).toBeNull(); // undocumented on half-days -> null, not guessed

    const closed = resolveMarketSession(et(2026, 12, 24, 17, 0), "robinhood_end_user");
    expect(closed.name).toBe("closed");
    // Next session is Sunday 2026-12-27 20:00 ET (for Monday 2026-12-28)
    expect(closed.next).toEqual({ name: "overnight", at: new Date(et(2026, 12, 27, 20, 0)).toISOString() });
  });

  it("stays accurate across US DST spring-forward and fall-back transitions", () => {
    // 2026-03-08 is US spring-forward (EST -> EDT at 02:00 ET). Sun 20:00 EDT = Mon 00:00 UTC.
    const springSun20 = et(2026, 3, 8, 20, 0);
    expect(new Date(springSun20).toISOString()).toBe("2026-03-09T00:00:00.000Z");
    expect(resolveMarketSession(springSun20, "robinhood_end_user").name).toBe("overnight");
    expect(resolveMarketSession(et(2026, 3, 9, 9, 30), "robinhood_end_user").started_at).toBe("2026-03-09T13:30:00.000Z");

    // 2026-11-01 is US fall-back (EDT -> EST at 02:00 ET). Sun 20:00 EST = Mon 01:00 UTC.
    const fallSun20 = et(2026, 11, 1, 20, 0);
    expect(new Date(fallSun20).toISOString()).toBe("2026-11-02T01:00:00.000Z");
    expect(resolveMarketSession(fallSun20, "robinhood_end_user").name).toBe("overnight");
    expect(resolveMarketSession(et(2026, 11, 2, 9, 30), "robinhood_end_user").started_at).toBe("2026-11-02T14:30:00.000Z");
  });

  it("returns unknown outside documented calendar coverage instead of guessing", () => {
    const res = resolveMarketSession(Date.UTC(2028, 5, 15, 15, 0), "robinhood_end_user");
    expect(res.name).toBe("unknown");
    expect(res.capability_key).toBeNull();
    expect(res.reason).toContain("outside calendar coverage");
  });
});

describe("Tokenization Window (Mon 02:00 – Sat 02:00 CET/CEST)", () => {
  it("opens Monday 02:00 CET and closes Saturday 02:00 CET (winter)", () => {
    expect(resolveTokenizationWindow(cet(2026, 12, 7, 1, 59)).open).toBe(false);
    const openMon = resolveTokenizationWindow(cet(2026, 12, 7, 2, 0));
    expect(openMon.open).toBe(true);
    expect(openMon.opens_at).toBe("2026-12-07T01:00:00.000Z");
    expect(openMon.closes_at).toBe("2026-12-12T01:00:00.000Z");

    expect(resolveTokenizationWindow(cet(2026, 12, 12, 1, 59)).open).toBe(true);
    const closedSat = resolveTokenizationWindow(cet(2026, 12, 12, 2, 0));
    expect(closedSat.open).toBe(false);
    expect(closedSat.opens_at).toBe("2026-12-14T01:00:00.000Z");
  });

  it("tracks EU CEST summer time correctly", () => {
    // July is CEST (UTC+2), so Mon 02:00 CEST = 00:00 UTC
    const summer = resolveTokenizationWindow(cet(2026, 7, 6, 2, 0));
    expect(summer.open).toBe(true);
    expect(summer.opens_at).toBe("2026-07-06T00:00:00.000Z");
    expect(summer.closes_at).toBe("2026-07-11T00:00:00.000Z");
  });
});
