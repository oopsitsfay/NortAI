// US equity trading calendar, taken from documented sources only.
// Dates outside the covered years resolve to "unknown" rather than being guessed.
import { weekdayOf } from "./time.js";

export const CALENDAR_VERSION = "nyse-2026-2027@1";

export const CALENDAR_SOURCES = [
  { name: "NYSE holidays & trading hours", url: "https://www.nyse.com/markets/hours-calendars" },
];

/** Full-day NYSE market closures. */
const HOLIDAYS: Record<string, string> = {
  "2026-01-01": "New Year's Day",
  "2026-01-19": "Martin Luther King, Jr. Day",
  "2026-02-16": "Washington's Birthday",
  "2026-04-03": "Good Friday",
  "2026-05-25": "Memorial Day",
  "2026-06-19": "Juneteenth National Independence Day",
  "2026-07-03": "Independence Day (observed)",
  "2026-09-07": "Labor Day",
  "2026-11-26": "Thanksgiving Day",
  "2026-12-25": "Christmas Day",
  "2027-01-01": "New Year's Day",
  "2027-01-18": "Martin Luther King, Jr. Day",
  "2027-02-15": "Washington's Birthday",
  "2027-03-26": "Good Friday",
  "2027-05-31": "Memorial Day",
  "2027-06-18": "Juneteenth National Independence Day (observed)",
  "2027-07-05": "Independence Day (observed)",
  "2027-09-06": "Labor Day",
  "2027-11-25": "Thanksgiving Day",
  "2027-12-24": "Christmas Day (observed)",
};

/** NYSE early closes (regular session ends 13:00 ET). */
const EARLY_CLOSES: Record<string, string> = {
  "2026-11-27": "Day after Thanksgiving",
  "2026-12-24": "Christmas Eve",
  "2027-11-26": "Day after Thanksgiving",
};

const COVERED_YEARS = new Set([2026, 2027]);

export type DayType = "full" | "half" | "weekend" | "holiday" | "unknown";

export interface DayInfo {
  date: string;
  type: DayType;
  reason?: string;
}

export function dayInfo(date: string): DayInfo {
  const year = Number(date.slice(0, 4));
  if (!COVERED_YEARS.has(year)) return { date, type: "unknown", reason: `calendar ${CALENDAR_VERSION} does not cover ${year}` };
  const wd = weekdayOf(date);
  if (wd === 0 || wd === 6) return { date, type: "weekend" };
  if (HOLIDAYS[date]) return { date, type: "holiday", reason: HOLIDAYS[date] };
  if (EARLY_CLOSES[date]) return { date, type: "half", reason: EARLY_CLOSES[date] };
  return { date, type: "full" };
}

export const isTradingDay = (t: DayType): boolean => t === "full" || t === "half";
