// Dual-shape parser for Robinhood's `tradingCapabilities` field.
// The live API returns a nested per-session object (`market`, `extended`, `overnight` with
// `whole` / `fractional` enum strings like `TRADING_STATUS_TRADABLE`), whereas the docs also
// describe a flat underlier shape (`fractionalTradability`, `allDayTradability`,
// `extendedHoursFractionalTradability`).
//
// Core invariant (thesis §10): NEVER guess. Preserve `null_from_source`, `blank_from_source`,
// `missing`, and `unrecognized` alongside the exact raw value.
import type { CapabilityValue, ParsedCapabilityField, ParsedTradingCapabilities, SessionCapability } from "../schema/types.js";

const ENUM_MAP: Record<string, CapabilityValue> = {
  TRADING_STATUS_TRADABLE: "tradable",
  TRADING_STATUS_UNTRADABLE: "untradable",
  TRADING_STATUS_POSITION_CLOSING_ONLY: "position_closing_only",
  TRADING_STATUS_POSITION_OPENING_ONLY: "position_opening_only",
  tradable: "tradable",
  untradable: "untradable",
  position_closing_only: "position_closing_only",
  position_opening_only: "position_opening_only",
};

export function parseCapabilityAtom(raw: unknown, present = true): ParsedCapabilityField {
  if (!present || raw === undefined) return { status: "missing", raw: null };
  if (raw === null) return { status: "null_from_source", raw: null };
  if (typeof raw === "boolean") return { status: raw ? "tradable" : "untradable", raw };
  if (typeof raw === "string") {
    if (raw === "") return { status: "blank_from_source", raw: "" };
    const mapped = ENUM_MAP[raw] ?? ENUM_MAP[raw.toLowerCase()];
    if (mapped) return { status: mapped, raw };
    return { status: "unrecognized", raw };
  }
  return { status: "unrecognized", raw };
}

const missingSession = (): SessionCapability => ({
  whole: { status: "missing", raw: null },
  fractional: { status: "missing", raw: null },
});

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseNestedSession(raw: unknown): SessionCapability {
  if (!isPlainObject(raw)) {
    const atom = raw === null ? { status: "null_from_source" as const, raw: null } : { status: "missing" as const, raw: raw ?? null };
    return { whole: atom, fractional: atom };
  }
  return {
    whole: parseCapabilityAtom(raw.whole, "whole" in raw),
    fractional: parseCapabilityAtom(raw.fractional, "fractional" in raw),
  };
}

export function parseTradingCapabilities(raw: unknown): ParsedTradingCapabilities {
  if (raw === undefined || raw === null) {
    return {
      source_shape: "missing",
      market: missingSession(),
      extended: missingSession(),
      overnight: missingSession(),
      notes: [raw === null ? "tradingCapabilities was null from source (underlier may be unresolved)." : "tradingCapabilities field omitted."],
    };
  }
  if (!isPlainObject(raw)) {
    return {
      source_shape: "unrecognized",
      market: { whole: { status: "unrecognized", raw }, fractional: { status: "unrecognized", raw } },
      extended: { whole: { status: "unrecognized", raw }, fractional: { status: "unrecognized", raw } },
      overnight: { whole: { status: "unrecognized", raw }, fractional: { status: "unrecognized", raw } },
      notes: ["tradingCapabilities had unexpected non-object type."],
    };
  }

  // Live nested shape: { market: { whole, fractional }, extended: ..., overnight: ... }
  if ("market" in raw || "extended" in raw || "overnight" in raw) {
    const notes: string[] = [];
    const market = parseNestedSession(raw.market);
    const extended = parseNestedSession(raw.extended);
    const overnight = parseNestedSession(raw.overnight);
    for (const [k, s] of [
      ["market", market],
      ["extended", extended],
      ["overnight", overnight],
    ] as const) {
      if (s.whole.status === "unrecognized") notes.push(`Unrecognized capability enum for ${k}.whole: ${JSON.stringify(s.whole.raw)}`);
      if (s.fractional.status === "unrecognized") notes.push(`Unrecognized capability enum for ${k}.fractional: ${JSON.stringify(s.fractional.raw)}`);
    }
    return { source_shape: "nested_sessions", market, extended, overnight, notes };
  }

  // Documented flat underlier shape: { fractionalTradability, allDayTradability, extendedHoursFractionalTradability }
  if ("fractionalTradability" in raw || "allDayTradability" in raw || "extendedHoursFractionalTradability" in raw) {
    const frac = parseCapabilityAtom(raw.fractionalTradability, "fractionalTradability" in raw);
    const allDay = parseCapabilityAtom(raw.allDayTradability, "allDayTradability" in raw);
    const extFrac = parseCapabilityAtom(raw.extendedHoursFractionalTradability, "extendedHoursFractionalTradability" in raw);
    return {
      source_shape: "flat_underlier",
      market: {
        // Flat shape does not carry an explicit whole-share market tradability flag; preserve as missing rather than guessing.
        whole: { status: "missing", raw: null },
        fractional: frac,
      },
      extended: {
        whole: { status: "missing", raw: null },
        fractional: extFrac,
      },
      overnight: {
        whole: allDay,
        fractional: { status: "missing", raw: null },
      },
      notes: [
        "Parsed from documented flat tradingCapabilities shape; whole-share market/extended flags and overnight fractional flags are not present in this shape and are left as missing.",
      ],
    };
  }

  return {
    source_shape: "unrecognized",
    market: { whole: { status: "unrecognized", raw }, fractional: { status: "unrecognized", raw } },
    extended: { whole: { status: "unrecognized", raw }, fractional: { status: "unrecognized", raw } },
    overnight: { whole: { status: "unrecognized", raw }, fractional: { status: "unrecognized", raw } },
    notes: [`Unrecognized tradingCapabilities keys: ${Object.keys(raw).join(", ") || "(empty object)"}`],
  };
}
