// Session Engine: resolves which trading session applies at a given instant, for two
// separately documented clocks that must not be conflated:
//   - robinhood_end_user: when end users can trade the underlying via Robinhood
//   - chainlink_24_5_feed: when Chainlink's 24/5 tokenized-equity feeds are expected to update
// plus the Stock Token tokenization (mint/burn) window, which is a third, independent clock.
import { CALENDAR_SOURCES, CALENDAR_VERSION, dayInfo, isTradingDay, type DayType } from "./calendar.js";
import { addDays, isoDate, toIso, zonedParts, zonedToEpoch } from "./time.js";

export const SESSION_RULES_VERSION = "session-rules@1.0.0";
const ET = "America/New_York";
const CET = "Europe/Paris"; // CET/CEST, the zone Robinhood names for the tokenization window

export type SessionName = "overnight" | "pre_market" | "regular" | "after_hours" | "closed" | "unknown";
export type CapabilityKey = "market" | "extended" | "overnight";
export type ProfileId = "robinhood_end_user" | "chainlink_24_5_feed";

interface Profile {
  id: ProfileId;
  /** Minute of day (ET) when pre-market opens; overnight runs from 20:00 the evening before until this time. */
  preOpen: number;
  sources: { name: string; url: string }[];
  assumptions: string[];
}

const PROFILES: Record<ProfileId, Profile> = {
  robinhood_end_user: {
    id: "robinhood_end_user",
    preOpen: 7 * 60,
    sources: [
      { name: "Robinhood: Extended-hours trading", url: "https://robinhood.com/us/en/support/articles/extendedhours-trading/" },
      { name: "Robinhood: 24 Hour Market", url: "https://robinhood.com/us/en/support/articles/24hour-market/" },
      ...CALENDAR_SOURCES,
    ],
    assumptions: [],
  },
  chainlink_24_5_feed: {
    id: "chainlink_24_5_feed",
    preOpen: 4 * 60,
    sources: [
      { name: "Chainlink: Tokenized Equity Feeds (session coverage)", url: "https://docs.chain.link/data-feeds/tokenized-equity-feeds" },
      { name: "Chainlink: Robinhood Tokenized Equities", url: "https://docs.chain.link/data-feeds/tokenized-equity-feeds/robinhood" },
      ...CALENDAR_SOURCES,
    ],
    assumptions: ["Half-day post-market close assumed 17:00 ET (not stated in Chainlink docs)."],
  },
};

const REGULAR_OPEN = 9 * 60 + 30;
const FULL_CLOSE = 16 * 60;
const HALF_CLOSE = 13 * 60;
const FULL_POST_END = 20 * 60;
const HALF_POST_END = 17 * 60;
const OVERNIGHT_START = 20 * 60;
const FRACTIONAL_POST_END = 19 * 60 + 30;

interface Segment {
  name: Exclude<SessionName, "unknown">;
  start: number;
  end: number;
  tradingDay: string | null;
}

const at = (date: string, minuteOfDay: number): number => {
  const [y, m, d] = date.split("-").map(Number);
  return zonedToEpoch(y!, m!, d!, Math.floor(minuteOfDay / 60), minuteOfDay % 60, ET);
};

function segmentsForTradingDay(date: string, type: DayType, p: Profile): Segment[] {
  const close = type === "half" ? HALF_CLOSE : FULL_CLOSE;
  const postEnd = type === "half" ? HALF_POST_END : FULL_POST_END;
  const prev = addDays(date, -1);
  return [
    { name: "overnight", start: at(prev, OVERNIGHT_START), end: at(date, p.preOpen), tradingDay: date },
    { name: "pre_market", start: at(date, p.preOpen), end: at(date, REGULAR_OPEN), tradingDay: date },
    { name: "regular", start: at(date, REGULAR_OPEN), end: at(date, close), tradingDay: date },
    { name: "after_hours", start: at(date, close), end: at(date, postEnd), tradingDay: date },
  ];
}

export interface MarketSession {
  profile: ProfileId;
  name: SessionName;
  capability_key: CapabilityKey | null;
  started_at: string | null;
  ends_at: string | null;
  trading_day: string | null;
  trading_day_type: DayType | null;
  early_close: boolean;
  holiday: string | null;
  next: { name: SessionName; at: string } | null;
  fractional_extended_open: boolean | null;
  calendar_version: string;
  rules_version: string;
  sources: { name: string; url: string }[];
  assumptions: string[];
  reason?: string;
}

const CAPABILITY: Record<SessionName, CapabilityKey | null> = {
  regular: "market",
  pre_market: "extended",
  after_hours: "extended",
  overnight: "overnight",
  closed: null,
  unknown: null,
};

/** Resolves the session for a profile at instant `nowMs`. Never guesses outside calendar coverage. */
export function resolveMarketSession(nowMs: number, profileId: ProfileId = "robinhood_end_user"): MarketSession {
  const p = PROFILES[profileId];
  const base = {
    profile: p.id,
    calendar_version: CALENDAR_VERSION,
    rules_version: SESSION_RULES_VERSION,
    sources: p.sources,
    assumptions: p.assumptions,
  };
  const z = zonedParts(nowMs, ET);
  const today = isoDate(z.year, z.month, z.day);

  const todayInfo = dayInfo(today);
  if (todayInfo.type === "unknown") {
    return {
      ...base,
      name: "unknown",
      capability_key: null,
      started_at: null,
      ends_at: null,
      trading_day: null,
      trading_day_type: null,
      early_close: false,
      holiday: null,
      next: null,
      fractional_extended_open: null,
      reason: `outside calendar coverage (${CALENDAR_VERSION})`,
    };
  }

  // Build a contiguous timeline from 5 days back (handles 3–4 day holiday weekends) to 8 days ahead.
  const segments: Segment[] = [];
  let unknownFrom: number | null = null;
  for (let i = -5; i <= 8; i++) {
    const d = addDays(today, i);
    const info = dayInfo(d);
    if (info.type === "unknown") {
      if (i < 0) continue; // before calendar start: keep scanning forward
      unknownFrom ??= at(addDays(d, -1), OVERNIGHT_START);
      break;
    }
    if (isTradingDay(info.type)) segments.push(...segmentsForTradingDay(d, info.type, p));
  }
  // Fill gaps with "closed".
  const timeline: Segment[] = [];
  if (segments.length) {
    const dayStart = at(today, 0);
    if (segments[0]!.start > dayStart) {
      timeline.push({ name: "closed", start: dayStart, end: segments[0]!.start, tradingDay: null });
    }
  }
  for (const s of segments) {
    const last = timeline[timeline.length - 1];
    if (last && s.start > last.end) timeline.push({ name: "closed", start: last.end, end: s.start, tradingDay: null });
    timeline.push(s);
  }
  if (unknownFrom !== null && timeline.length) {
    const last = timeline[timeline.length - 1]!;
    if (unknownFrom > last.end) timeline.push({ name: "closed", start: last.end, end: unknownFrom, tradingDay: null });
  }

  const idx = timeline.findIndex((s) => nowMs >= s.start && nowMs < s.end);
  if (idx === -1) {
    return {
      ...base,
      name: "unknown",
      capability_key: null,
      started_at: null,
      ends_at: null,
      trading_day: null,
      trading_day_type: null,
      early_close: false,
      holiday: null,
      next: null,
      fractional_extended_open: null,
      reason: unknownFrom !== null ? `outside calendar coverage (${CALENDAR_VERSION})` : "no session segment matched",
    };
  }
  const cur = timeline[idx]!;
  const nxt = timeline.slice(idx + 1).find((s) => s.name !== cur.name);
  const tdInfo = cur.tradingDay ? dayInfo(cur.tradingDay) : dayInfo(today);

  let fractional: boolean | null = null;
  if (profileId === "robinhood_end_user") {
    if (cur.name === "pre_market") fractional = true;
    else if (cur.name === "after_hours") {
      fractional = tdInfo.type === "full" ? nowMs < at(cur.tradingDay!, FRACTIONAL_POST_END) : null; // half-day cutoff undocumented
    } else if (cur.name === "regular") fractional = null; // governed by per-asset capability, not the clock
    else fractional = false;
  }

  return {
    ...base,
    name: cur.name,
    capability_key: CAPABILITY[cur.name],
    started_at: toIso(cur.start),
    ends_at: toIso(cur.end),
    trading_day: cur.tradingDay,
    trading_day_type: cur.tradingDay ? tdInfo.type : null,
    early_close: cur.tradingDay ? tdInfo.type === "half" : false,
    holiday: tdInfo.type === "holiday" ? tdInfo.reason ?? null : null,
    next: nxt ? { name: nxt.name, at: toIso(nxt.start) } : unknownFrom !== null ? { name: "unknown", at: toIso(unknownFrom) } : null,
    fractional_extended_open: fractional,
  };
}

export interface TokenizationWindow {
  open: boolean;
  opens_at: string;
  closes_at: string;
  rule: string;
  source: { name: string; url: string };
  notes: string[];
}

/** Stock Token mint/burn window: Monday 02:00 → Saturday 02:00 CET/CEST (Robinhood docs). */
export function resolveTokenizationWindow(nowMs: number): TokenizationWindow {
  const z = zonedParts(nowMs, CET);
  const today = isoDate(z.year, z.month, z.day);
  const monday = addDays(today, -((z.weekday + 6) % 7));
  const cet = (date: string, h: number) => {
    const [y, m, d] = date.split("-").map(Number);
    return zonedToEpoch(y!, m!, d!, h, 0, CET);
  };
  // Windows for last week, this week and next week; pick the one containing now, else the next one.
  const windows = [-7, 0, 7].map((k) => ({ opens: cet(addDays(monday, k), 2), closes: cet(addDays(monday, k + 5), 2) }));
  const current = windows.find((w) => nowMs >= w.opens && nowMs < w.closes);
  const upcoming = current ?? windows.find((w) => w.opens > nowMs)!;
  return {
    open: Boolean(current),
    opens_at: toIso(upcoming.opens),
    closes_at: toIso(upcoming.closes),
    rule: "Mon 02:00 – Sat 02:00 Europe/Paris (CET/CEST)",
    source: { name: "Robinhood Chain: Stock Tokens — Tokenization Window", url: "https://docs.robinhood.com/chain/stock-tokens/" },
    notes: [
      "Applies to Authorised Participants minting/burning; end users may still trade on-chain outside this window.",
      "Holiday behaviour for this window is not documented and is not assumed.",
    ],
  };
}
