// Plain-English verdict line for one proof package.
// A pure, deterministic read of the signals the engine already computed: it adds no new facts,
// is not part of the signed evidence, and never claims more than the signals show.
// Rule of thumb: a phrase like "price fresh" or "no corporate action pending" appears only when the
// signal behind it passed with the data it needs; a failed, missing or unknown check says so instead.
import type { AssetStateEvidence, Signal } from "../schema/types";

export const VERDICT_RULES_VERSION = "verdict-rules@1.0.0";

export type VerdictTone = "clear" | "caution" | "problem";

export interface VerdictPart {
  /** Which signal family this phrase comes from. */
  topic: "identity" | "price" | "agreement" | "market" | "corporate_action" | "infrastructure";
  /** Short lower-case phrase, e.g. "price fresh". */
  text: string;
  tone: VerdictTone;
  /** IDs of the signals this phrase was read from. */
  signal_ids: string[];
}

export interface Verdict {
  tone: VerdictTone;
  /** One sentence, e.g. "Price fresh, sources agree, regular session open, no corporate action pending." */
  line: string;
  parts: VerdictPart[];
  rules_version: typeof VERDICT_RULES_VERSION;
}

type VerdictInput = Pick<AssetStateEvidence, "signals" | "observations">;

const TONE_RANK: Record<VerdictTone, number> = { problem: 2, caution: 1, clear: 0 };

const SESSION_LABEL: Record<string, string> = {
  regular: "regular session open",
  pre_market: "pre-market open",
  after_hours: "after-hours open",
  overnight: "overnight session open",
};

function part(topic: VerdictPart["topic"], text: string, tone: VerdictTone, sigs: (Signal | undefined)[]): VerdictPart {
  return { topic, text, tone, signal_ids: sigs.filter((s): s is Signal => Boolean(s)).map((s) => s.id) };
}

function identityPart(sig: Signal | undefined): VerdictPart | null {
  if (!sig) return part("identity", "identity not checked", "caution", []);
  switch (sig.status) {
    case "official":
      return null; // The receipt already shows the "official" badge; only problems are worth words here.
    case "unofficial":
      return part("identity", "not an official Robinhood Stock Token", "problem", [sig]);
    case "onchain_mismatch":
      return part("identity", "registry and on-chain contract disagree", "problem", [sig]);
    case "registry_unavailable":
      return part("identity", "identity unchecked (registry unavailable)", "problem", [sig]);
    case "ambiguous":
      return part("identity", "matches more than one token", "caution", [sig]);
    default:
      return part("identity", "identity unclear", "caution", [sig]);
  }
}

function pricePart(rhj: Signal | undefined, feeds: Signal[]): VerdictPart {
  // Oracle problems outrank the Robinhood quote: a stale or invalid Chainlink price is worth saying first.
  const invalidFeed = feeds.find((s) => s.status === "invalid_non_positive_price");
  if (invalidFeed) return part("price", "oracle price invalid", "problem", [invalidFeed]);
  const pausedFeed = feeds.find((s) => s.status === "paused_by_issuer");
  if (pausedFeed) return part("price", "oracle price frozen", "problem", [pausedFeed]);
  const staleFeed = feeds.find((s) => s.status === "stale");
  if (staleFeed) return part("price", "oracle price stale", "problem", [staleFeed]);

  const feedTrouble = feeds.find((s) => s.status === "source_error" || s.status === "unknown");
  const agingFeed = feeds.find((s) => s.status === "within_heartbeat_aging");

  if (!rhj) return part("price", "price not checked", "caution", [feedTrouble]);
  switch (rhj.status) {
    case "current": {
      if (feedTrouble) return part("price", "price fresh, oracle unreadable", "caution", [rhj, feedTrouble]);
      if (agingFeed) return part("price", "price fresh, oracle aging", "caution", [rhj, agingFeed]);
      return part("price", "price fresh", "clear", [rhj]);
    }
    case "market_closed_expected":
      if (feedTrouble) return part("price", "price from last session, oracle unreadable", "caution", [rhj, feedTrouble]);
      return part("price", "price from last session", "clear", [rhj]);
    case "stale":
      return part("price", "price stale", "caution", [rhj]);
    case "clock_skew":
      return part("price", "price timestamp in the future", "caution", [rhj]);
    case "missing":
    case "source_error":
      return part("price", "price unavailable", "caution", [rhj]);
    default:
      return part("price", "price age unknown", "caution", [rhj]);
  }
}

function agreementPart(multiplier: Signal | undefined, basis: Signal | undefined, crossFeeds: Signal[]): VerdictPart | null {
  if (multiplier?.status === "diverge") return part("agreement", "multiplier mismatch", "problem", [multiplier]);
  const divergent = [basis, ...crossFeeds].find((s) => s?.status === "diverge");
  if (divergent) return part("agreement", "prices disagree across sources", "caution", [divergent]);

  // Only claim agreement when at least one Chainlink-vs-Robinhood comparison actually ran and agreed,
  // and nothing else in the agreement family failed to compare.
  const compared = crossFeeds.filter((s) => s.status === "agree");
  const skipped = crossFeeds.some((s) => s.status !== "agree");
  if (compared.length > 0 && !skipped && multiplier?.status === "agree") {
    return part("agreement", "sources agree", "clear", [multiplier, ...compared]);
  }
  return null; // Nothing compared, or only partly: say nothing rather than imply agreement.
}

function marketPart(sig: Signal | undefined): VerdictPart {
  if (!sig) return part("market", "market status unknown", "caution", []);
  const session = typeof sig.details?.end_user_session === "string" ? sig.details.end_user_session : "";
  switch (sig.status) {
    case "tradable":
      return part("market", SESSION_LABEL[session] ?? "market open", "clear", [sig]);
    case "market_closed":
      return part("market", "market closed", "clear", [sig]);
    case "halted":
      return part("market", "trading halted", "problem", [sig]);
    case "transfers_paused":
      return part("market", "token transfers paused", "problem", [sig]);
    case "inactive":
      return part("market", "token inactive in registry", "problem", [sig]);
    case "untradable":
      return part("market", "not tradable this session", "caution", [sig]);
    case "position_closing_only":
      return part("market", "closing trades only", "caution", [sig]);
    case "position_opening_only":
      return part("market", "opening trades only", "caution", [sig]);
    default:
      return part("market", "market status unknown", "caution", [sig]);
  }
}

function corporateActionPart(sig: Signal | undefined, observations: VerdictInput["observations"]): VerdictPart {
  if (!sig) return part("corporate_action", "corporate actions not checked", "caution", []);
  switch (sig.status) {
    case "none": {
      // "none" is also the fallback when some inputs failed, so only claim "nothing pending"
      // when both the Robinhood list and the on-chain multiplier schedule were actually read.
      const ok = (id: string) => observations.some((o) => o.id === id && o.status === "ok");
      const fullyChecked =
        ok("obs_rhj_corporate_actions") &&
        ok("obs_rhj_pending_multiplier") &&
        ok("obs_onchain_new_ui_multiplier") &&
        ok("obs_onchain_ui_multiplier") &&
        ok("obs_onchain_effective_at");
      return fullyChecked
        ? part("corporate_action", "no corporate action pending", "clear", [sig])
        : part("corporate_action", "corporate actions partly checked", "caution", [sig]);
    }
    case "recent_corporate_action":
      return part("corporate_action", "corporate action completed recently", "clear", [sig]);
    case "pending_multiplier_update":
      return part("corporate_action", "split or multiplier change pending", "caution", [sig]);
    case "in_progress_corporate_action":
      return part("corporate_action", "corporate action in progress", "caution", [sig]);
    case "oracle_paused":
      return part("corporate_action", "oracle paused for a corporate action", "problem", [sig]);
    default:
      return part("corporate_action", "corporate actions unchecked", "caution", [sig]);
  }
}

function infrastructurePart(sig: Signal | undefined): VerdictPart | null {
  if (!sig) return null;
  if (sig.status === "sequencer_down") return part("infrastructure", "chain sequencer down", "problem", [sig]);
  if (sig.status === "degraded") {
    const n = typeof sig.details?.error_count === "number" ? sig.details.error_count : null;
    return part("infrastructure", n === 1 ? "1 source failed" : n ? `${n} sources failed` : "some sources failed", "caution", [sig]);
  }
  return null;
}

/** Builds the one-line verdict shown at the top of a proof receipt. */
export function buildVerdict(pkg: VerdictInput): Verdict {
  const sig = (id: string) => pkg.signals.find((s) => s.id === id);
  const feedFreshness = pkg.signals.filter(
    (s) => s.type === "data_freshness" && s.id !== "sig_freshness_rhj_price" && s.id !== "sig_freshness_oracle",
  );
  const crossFeeds = pkg.signals.filter((s) => /^sig_agreement_.+_vs_rhj$/.test(s.id));

  const candidates: (VerdictPart | null)[] = [
    identityPart(sig("sig_identity")),
    pricePart(sig("sig_freshness_rhj_price"), feedFreshness),
    agreementPart(sig("sig_agreement_multiplier"), sig("sig_agreement_rhj_internal_basis"), crossFeeds),
    marketPart(sig("sig_session_availability")),
    corporateActionPart(sig("sig_corporate_action"), pkg.observations),
    infrastructurePart(sig("sig_infrastructure_health")),
  ];
  const listed = candidates.filter((p): p is VerdictPart => p !== null);

  // Problems first, then cautions, then what checked out; ties keep the reading order above.
  const parts = listed
    .map((p, i) => ({ p, i }))
    .sort((a, b) => TONE_RANK[b.p.tone] - TONE_RANK[a.p.tone] || a.i - b.i)
    .map(({ p }) => p);

  const tone = parts.reduce<VerdictTone>((worst, p) => (TONE_RANK[p.tone] > TONE_RANK[worst] ? p.tone : worst), "clear");
  const sentence = parts.map((p) => p.text).join(", ");
  const line = sentence ? `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.` : "No signals to summarise.";

  return { tone, line, parts, rules_version: VERDICT_RULES_VERSION };
}
