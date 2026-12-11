// Deterministic Signal & Rules Engine.
// Evaluates asset identity, session availability, per-source freshness, cross-source agreement,
// corporate-action context, and infrastructure health without invoking an LLM.
// Every signal lists its exact input IDs, rule expression, thresholds, and rules version.
import type { AssetIdentity, AssetSessionContext, Observation, Signal } from "../schema/types.js";
import type { NormalisationResult } from "./normalize.js";

export const SIGNALS_RULES_VERSION = "signals-rules@1.0.0";

export interface SignalThresholds {
  /** Max age (sec) for RHJ /prices generatedAt during active sessions before flagging stale. */
  rhjPriceMaxAgeSec: number;
  /** Default Chainlink heartbeat fallback if RDD omits heartbeat. */
  defaultChainlinkHeartbeatSec: number;
  /** Soft warning age (sec) for Chainlink 24/5 feeds during regular market hours. */
  chainlinkRegularSoftAgeSec: number;
  /** Max difference (bps) between on-chain uiMultiplier and RHJ currentMultiplier before flagging diverge. */
  multiplierMaxDiffBps: number;
  /** Max price difference (bps) between Chainlink and RHJ during regular/extended sessions. */
  priceAgreementActiveBps: number;
  /** Wider price difference tolerance (bps) during overnight or for 24/7 smoothed feeds. */
  priceAgreementOffHoursBps: number;
  /** Lookback days for marking a recently completed corporate action. */
  recentCorpActionDays: number;
}

export const DEFAULT_SIGNAL_THRESHOLDS: SignalThresholds = {
  rhjPriceMaxAgeSec: 90,
  defaultChainlinkHeartbeatSec: 86_400,
  chainlinkRegularSoftAgeSec: 3_600,
  multiplierMaxDiffBps: 1,
  priceAgreementActiveBps: 75,
  priceAgreementOffHoursBps: 200,
  recentCorpActionDays: 7,
};

export interface SignalEngineInput {
  nowMs: number;
  identity: AssetIdentity;
  session: AssetSessionContext;
  observations: Observation[];
  normalisation: NormalisationResult;
  thresholds?: Partial<SignalThresholds>;
}

const byId = (obs: Observation[], id: string) => obs.find((o) => o.id === id);

export function evaluateSignals(input: SignalEngineInput): Signal[] {
  const th: SignalThresholds = { ...DEFAULT_SIGNAL_THRESHOLDS, ...input.thresholds };
  const signals: Signal[] = [];
  const { nowMs, identity, session, observations, normalisation } = input;

  // 1. Identity check (plus on-chain uid() and symbol() cross-verification).
  {
    const onchainUid = byId(observations, "obs_onchain_uid");
    const onchainSym = byId(observations, "obs_onchain_symbol");
    const inputs = ["obs_rhj_asset_record", onchainUid?.id, onchainSym?.id].filter((x): x is string => Boolean(x));

    const uidMismatch =
      identity.official_id &&
      onchainUid?.status === "ok" &&
      typeof onchainUid.value === "string" &&
      onchainUid.value.toLowerCase() !== identity.official_id.toLowerCase();

    const symMismatch =
      identity.symbol &&
      onchainSym?.status === "ok" &&
      typeof onchainSym.value === "string" &&
      onchainSym.value.toUpperCase() !== identity.symbol.toUpperCase();

    if (identity.status === "registry_unavailable") {
      signals.push({
        id: "sig_identity",
        type: "identity_check",
        subject: identity.symbol ?? identity.contract ?? "query",
        status: "registry_unavailable",
        severity: "critical",
        inputs,
        rule: "official_registry_lookup",
        rules_version: SIGNALS_RULES_VERSION,
        explanation: "Could not verify asset identity because the official Robinhood /rhj/assets registry was unavailable.",
      });
    } else if (identity.status === "not_in_official_registry") {
      signals.push({
        id: "sig_identity",
        type: "identity_check",
        subject: identity.symbol ?? identity.contract ?? "query",
        status: "unofficial",
        severity: "critical",
        inputs,
        rule: "official_registry_lookup",
        rules_version: SIGNALS_RULES_VERSION,
        explanation: "Queried symbol or address did not match any official Robinhood Chain Stock Token record.",
      });
    } else if (identity.status === "ambiguous") {
      signals.push({
        id: "sig_identity",
        type: "identity_check",
        subject: identity.symbol ?? identity.contract ?? "query",
        status: "ambiguous",
        severity: "warning",
        inputs,
        rule: "official_registry_lookup",
        rules_version: SIGNALS_RULES_VERSION,
        explanation: identity.match_details ?? "Multiple official records matched the query.",
      });
    } else if (uidMismatch || symMismatch) {
      signals.push({
        id: "sig_identity",
        type: "identity_check",
        subject: identity.symbol ?? identity.contract ?? "asset",
        status: "onchain_mismatch",
        severity: "critical",
        inputs,
        rule: "official_registry_matches_onchain_uid_and_symbol",
        rules_version: SIGNALS_RULES_VERSION,
        details: {
          registry_uid: identity.official_id,
          onchain_uid: onchainUid?.value ?? null,
          registry_symbol: identity.symbol,
          onchain_symbol: onchainSym?.value ?? null,
        },
        explanation: "Official registry record conflicts with on-chain contract uid() or symbol().",
      });
    } else {
      signals.push({
        id: "sig_identity",
        type: "identity_check",
        subject: identity.symbol ?? identity.contract ?? "asset",
        status: "official",
        severity: "info",
        inputs,
        rule: "official_registry_matches_onchain_uid_and_symbol",
        rules_version: SIGNALS_RULES_VERSION,
        details: {
          onchain_uid_verified: onchainUid?.status === "ok",
          onchain_symbol_verified: onchainSym?.status === "ok",
          registry_status: identity.registry_status,
        },
        explanation:
          onchainUid?.status === "ok"
            ? `Matched official Robinhood Chain Stock Token ${identity.symbol} and confirmed on-chain uid() and symbol().`
            : `Matched official Robinhood Chain Stock Token ${identity.symbol} in /rhj/assets (on-chain uid() not verified).`,
      });
    }
  }

  // 2. Session availability (strictly preserving unknown/null/untradable, never conflating tokenization window).
  {
    const clock = session.end_user_clock;
    const cap = session.active_session_capability;
    let status: string;
    let severity: Signal["severity"] = "info";
    let explanation: string;

    if (identity.registry_status && identity.registry_status !== "ASSET_STATUS_ACTIVE") {
      status = "inactive";
      severity = "critical";
      explanation = `Asset status in official registry is ${identity.registry_status}.`;
    } else if (session.transfers_paused === true) {
      status = "transfers_paused";
      severity = "critical";
      explanation = "On-chain token contract reports paused() == true; token transfers are paused.";
    } else if (session.trading_halt === true) {
      status = "halted";
      severity = "critical";
      explanation = "Robinhood /rhj/prices reports isTradingHalt == true for the underlying equity.";
    } else if (clock.name === "unknown") {
      status = "unknown";
      severity = "warning";
      explanation = `Market session is unknown (${clock.reason ?? "outside calendar coverage"}).`;
    } else if (clock.name === "closed") {
      status = "market_closed";
      severity = "info";
      explanation = `Underlying equity market is closed${clock.holiday ? ` (${clock.holiday})` : ""}; on-chain ERC-20 transfers and DEX pools remain permissionless, but no live underlying trading session is active.`;
    } else {
      // Active session (regular, pre_market, after_hours, overnight) -> inspect per-asset capability.
      const whole = cap.whole.status;
      if (whole === "tradable") {
        status = "tradable";
        explanation = `Active session is ${clock.name} (capability bucket: ${cap.capability_key}); whole-share capability is tradable.`;
      } else if (whole === "untradable") {
        status = "untradable";
        severity = "warning";
        explanation = `Active session is ${clock.name}, but per-asset capability for ${cap.capability_key}.whole is untradable.`;
      } else if (whole === "position_closing_only" || whole === "position_opening_only") {
        status = whole;
        severity = "warning";
        explanation = `Active session is ${clock.name}, restricted to ${whole} for ${cap.capability_key}.whole.`;
      } else {
        // null_from_source, blank_from_source, missing, unrecognized -> NEVER guess!
        status = "unknown";
        severity = "warning";
        explanation = `Active session is ${clock.name}, but per-asset capability for ${cap.capability_key}.whole is ${whole} (raw: ${JSON.stringify(cap.whole.raw)}).`;
      }
    }

    signals.push({
      id: "sig_session_availability",
      type: "session_availability",
      subject: identity.symbol ?? "asset",
      status,
      severity,
      inputs: ["obs_rhj_asset_record", "obs_rhj_price", "obs_onchain_transfers_paused"],
      rule: "priority(registry_status, transfers_paused, trading_halt, end_user_clock, active_session_capability.whole)",
      rules_version: SIGNALS_RULES_VERSION,
      details: {
        end_user_session: clock.name,
        oracle_24_5_session: session.oracle_24_5_clock.name,
        capability_bucket: cap.capability_key,
        whole_capability: cap.whole.status,
        fractional_capability: cap.fractional.status,
        fractional_clock_open: cap.fractional_clock_open,
        tokenization_window_open: session.tokenization_window.open,
        early_close: clock.early_close,
      },
      explanation,
    });
  }

  // 3a. Data freshness — Robinhood /rhj/prices.
  {
    const priceObs = byId(observations, "obs_rhj_price");
    if (!priceObs || priceObs.status !== "ok") {
      signals.push({
        id: "sig_freshness_rhj_price",
        type: "data_freshness",
        subject: "obs_rhj_price",
        status: priceObs?.status === "error" ? "source_error" : "missing",
        severity: "warning",
        inputs: priceObs ? [priceObs.id] : [],
        rule: "rhj_price_generatedAt_age <= rhjPriceMaxAgeSec",
        rules_version: SIGNALS_RULES_VERSION,
        thresholds: { max_age_sec: th.rhjPriceMaxAgeSec },
        explanation: priceObs?.error ?? "RHJ /prices quote unavailable.",
      });
    } else if (!priceObs.source_timestamp) {
      signals.push({
        id: "sig_freshness_rhj_price",
        type: "data_freshness",
        subject: "obs_rhj_price",
        status: "unknown",
        severity: "warning",
        inputs: [priceObs.id],
        rule: "rhj_price_generatedAt_age <= rhjPriceMaxAgeSec",
        rules_version: SIGNALS_RULES_VERSION,
        explanation: "RHJ /prices quote omitted generatedAt timestamp; freshness cannot be determined.",
      });
    } else {
      const genMs = Date.parse(priceObs.source_timestamp);
      const ageSec = Number.isFinite(genMs) ? Math.round((nowMs - genMs) / 1000) : null;
      if (ageSec === null) {
        signals.push({
          id: "sig_freshness_rhj_price",
          type: "data_freshness",
          subject: "obs_rhj_price",
          status: "unknown",
          severity: "warning",
          inputs: [priceObs.id],
          rule: "rhj_price_generatedAt_age <= rhjPriceMaxAgeSec",
          rules_version: SIGNALS_RULES_VERSION,
          explanation: `Unparseable generatedAt timestamp: ${priceObs.source_timestamp}`,
        });
      } else {
        const isClosed = session.end_user_clock.name === "closed";
        const isFresh = ageSec <= th.rhjPriceMaxAgeSec;
        const status = ageSec < -30 ? "clock_skew" : isFresh ? "current" : isClosed ? "market_closed_expected" : "stale";
        signals.push({
          id: "sig_freshness_rhj_price",
          type: "data_freshness",
          subject: "obs_rhj_price",
          status,
          severity: status === "stale" || status === "clock_skew" ? "warning" : "info",
          inputs: [priceObs.id],
          rule: "rhj_price_generatedAt_age <= rhjPriceMaxAgeSec (relaxed when market closed)",
          rules_version: SIGNALS_RULES_VERSION,
          thresholds: { max_age_sec: th.rhjPriceMaxAgeSec },
          details: { age_sec: ageSec, generated_at: priceObs.source_timestamp },
          explanation:
            status === "current"
              ? `RHJ quote age is ${ageSec}s (within ${th.rhjPriceMaxAgeSec}s threshold).`
              : status === "market_closed_expected"
                ? `RHJ quote age is ${ageSec}s while the underlying market is closed.`
                : `RHJ quote age is ${ageSec}s (exceeds ${th.rhjPriceMaxAgeSec}s threshold).`,
        });
      }
    }
  }

  // 3b. Data freshness — each Chainlink feed (session-aware + zero-price guard + oraclePaused guard).
  const feedObsList = observations.filter((o) => o.type === "chainlink_price_feed");
  if (feedObsList.length === 0 && identity.status === "matched_to_official_asset_record") {
    signals.push({
      id: "sig_freshness_oracle",
      type: "data_freshness",
      subject: "chainlink_price_feed",
      status: "no_feed_listed",
      severity: "info",
      inputs: [],
      rule: "chainlink_feed_presence",
      rules_version: SIGNALS_RULES_VERSION,
      explanation: "No verified Chainlink Stock Token price feed is listed for this asset in the Robinhood Chain feed directory.",
    });
  }

  for (const obs of feedObsList) {
    const sigId = `sig_freshness_${obs.id.replace(/^obs_/, "")}`;
    const meta = obs.metadata ?? {};
    const schedule = String(meta.schedule ?? "tokenized_equity_24_5");
    const heartbeatSec = typeof meta.heartbeat_sec === "number" ? meta.heartbeat_sec : th.defaultChainlinkHeartbeatSec;

    if (obs.status !== "ok" || !obs.value || typeof obs.value !== "object") {
      signals.push({
        id: sigId,
        type: "data_freshness",
        subject: obs.id,
        status: "source_error",
        severity: "warning",
        inputs: [obs.id],
        rule: "chainlink_round_valid_and_within_heartbeat",
        rules_version: SIGNALS_RULES_VERSION,
        explanation: obs.error ?? "Chainlink feed read failed.",
      });
      continue;
    }

    const v = obs.value as Record<string, unknown>;
    let answerPositive = false;
    try {
      answerPositive = typeof v.answer === "string" && BigInt(v.answer) > 0n;
    } catch {
      answerPositive = false;
    }
    const updatedAtSec = typeof v.updated_at_unix === "number" ? v.updated_at_unix : null;
    const ageSec = updatedAtSec !== null && updatedAtSec > 0 ? Math.round(nowMs / 1000 - updatedAtSec) : null;

    if (!answerPositive) {
      signals.push({
        id: sigId,
        type: "data_freshness",
        subject: obs.id,
        status: "invalid_non_positive_price",
        severity: "critical",
        inputs: [obs.id],
        rule: "answer > 0 (guards documented overnight zero-price edge case)",
        rules_version: SIGNALS_RULES_VERSION,
        details: { raw_answer: v.answer, age_sec: ageSec },
        explanation: `Feed ${String(meta.feed_name ?? obs.id)} returned non-positive answer (${String(v.answer)}); treat as invalid.`,
      });
      continue;
    }

    if (session.oracle_paused === true) {
      signals.push({
        id: sigId,
        type: "data_freshness",
        subject: obs.id,
        status: "paused_by_issuer",
        severity: "critical",
        inputs: [obs.id, "obs_onchain_oracle_paused"],
        rule: "token.oraclePaused() == true freezes feed during corporate action",
        rules_version: SIGNALS_RULES_VERSION,
        details: { age_sec: ageSec, heartbeat_sec: heartbeatSec, schedule },
        explanation: `Token reports oraclePaused() == true; feed ${String(meta.feed_name ?? obs.id)} is expected to hold its last good value until unpaused.`,
      });
      continue;
    }

    if (ageSec === null) {
      signals.push({
        id: sigId,
        type: "data_freshness",
        subject: obs.id,
        status: "unknown",
        severity: "warning",
        inputs: [obs.id],
        rule: "updatedAt > 0",
        rules_version: SIGNALS_RULES_VERSION,
        explanation: "Feed returned updatedAt == 0 (incomplete round).",
      });
      continue;
    }

    const is247 = schedule === "tokenized_equity_24_7_smoothed";
    const oracleClockClosed = session.oracle_24_5_clock.name === "closed";
    const oracleClockRegular = session.oracle_24_5_clock.name === "regular";

    let status: string;
    let severity: Signal["severity"] = "info";
    let explanation: string;

    if (!is247 && oracleClockClosed) {
      status = "market_closed_expected";
      explanation = `24/5 feed last updated ${ageSec}s ago; traditional equity markets are closed and 24/5 feeds do not publish heartbeats off-hours.`;
    } else if (ageSec > heartbeatSec) {
      status = "stale";
      severity = "critical";
      explanation = `Feed age (${ageSec}s) exceeds documented heartbeat (${heartbeatSec}s).`;
    } else if (!is247 && oracleClockRegular && ageSec > th.chainlinkRegularSoftAgeSec) {
      status = "within_heartbeat_aging";
      severity = "warning";
      explanation = `Feed age (${ageSec}s) is within its ${heartbeatSec}s heartbeat, but exceeds the ${th.chainlinkRegularSoftAgeSec}s regular-session soft check (price may not have moved past the ${String(meta.deviation_threshold_pct ?? 0.5)}% deviation trigger).`;
    } else {
      status = "current";
      explanation = `Feed (${schedule}) updated ${ageSec}s ago (heartbeat ${heartbeatSec}s, deviation threshold ${String(meta.deviation_threshold_pct ?? "unknown")}%).`;
    }

    signals.push({
      id: sigId,
      type: "data_freshness",
      subject: obs.id,
      status,
      severity,
      inputs: [obs.id, "obs_onchain_oracle_paused"],
      rule: is247
        ? "age <= heartbeatSec (24/7 smoothed feed updates continuously)"
        : "if oracle_24_5_clock == closed -> market_closed_expected; else age <= heartbeatSec",
      rules_version: SIGNALS_RULES_VERSION,
      thresholds: { heartbeat_sec: heartbeatSec, regular_soft_age_sec: is247 ? null : th.chainlinkRegularSoftAgeSec },
      details: { age_sec: ageSec, updated_at: obs.source_timestamp, schedule, feed_name: meta.feed_name },
      explanation,
    });
  }

  // 4. Source agreement: multiplier consistency + RHJ internal basis + Chainlink vs normalised RHJ.
  if (normalisation.bps.has("drv_multiplier_diff_bps")) {
    const d = normalisation.bps.get("drv_multiplier_diff_bps")!;
    const agree = Math.abs(d) <= th.multiplierMaxDiffBps;
    signals.push({
      id: "sig_agreement_multiplier",
      type: "source_agreement",
      subject: "multiplier",
      status: agree ? "agree" : "diverge",
      severity: agree ? "info" : "critical",
      inputs: ["obs_onchain_ui_multiplier", "obs_rhj_current_multiplier", "drv_multiplier_diff_bps"],
      rule: "|onchain_uiMultiplier - rhj_currentMultiplier| <= multiplierMaxDiffBps",
      rules_version: SIGNALS_RULES_VERSION,
      thresholds: { max_diff_bps: th.multiplierMaxDiffBps },
      details: { diff_bps: d },
      explanation: agree
        ? `On-chain uiMultiplier() and RHJ currentMultiplier agree within ${th.multiplierMaxDiffBps} bps (diff: ${d} bps).`
        : `On-chain uiMultiplier() diverges from RHJ currentMultiplier by ${d} bps.`,
    });
  }

  if (normalisation.bps.has("drv_rhj_token_basis_consistency_bps")) {
    const d = normalisation.bps.get("drv_rhj_token_basis_consistency_bps")!;
    const agree = Math.abs(d) <= 5;
    signals.push({
      id: "sig_agreement_rhj_internal_basis",
      type: "source_agreement",
      subject: "rhj_token_vs_underlying_times_multiplier",
      status: agree ? "agree" : "diverge",
      severity: agree ? "info" : "warning",
      inputs: ["drv_rhj_reported_token_mid", "drv_rhj_normalised_token_mid", "drv_rhj_token_basis_consistency_bps"],
      rule: "|reported_token_mid - (underlying_mid * multiplier)| <= 5 bps",
      rules_version: SIGNALS_RULES_VERSION,
      thresholds: { max_diff_bps: 5 },
      details: { diff_bps: d },
      explanation: agree
        ? `RHJ reported tokenBid/tokenAsk mid matches raw bid/ask × multiplier (diff: ${d} bps).`
        : `RHJ reported tokenBid/tokenAsk mid diverges from raw bid/ask × multiplier by ${d} bps.`,
    });
  }

  for (const obs of feedObsList) {
    const suffix = obs.id.replace(/^obs_/, "");
    const meta = obs.metadata ?? {};
    const cmpId = `drv_${suffix}_vs_rhj_bps`;
    const schedule = String(meta.schedule ?? "tokenized_equity_24_5");

    if (meta.multiplier_adjusted !== true) {
      signals.push({
        id: `sig_agreement_${suffix}_vs_rhj`,
        type: "source_agreement",
        subject: `${obs.id} vs rhj_normalised_token_mid`,
        status: "unverified_basis",
        severity: "warning",
        inputs: [obs.id],
        rule: "refuse_cross_basis_price_comparison",
        rules_version: SIGNALS_RULES_VERSION,
        details: { feed_name: meta.feed_name, schedule },
        explanation: `Feed ${String(meta.feed_name ?? obs.id)} is not explicitly marked as a Robinhood multiplier-adjusted Tokenized Equity feed; skipped direct token-basis comparison to avoid a false discrepancy.`,
      });
      continue;
    }

    if (!normalisation.bps.has(cmpId)) {
      signals.push({
        id: `sig_agreement_${suffix}_vs_rhj`,
        type: "source_agreement",
        subject: `${obs.id} vs rhj_normalised_token_mid`,
        status: "insufficient_data",
        severity: "info",
        inputs: [obs.id, "obs_rhj_price"],
        rule: "compare_normalised_token_prices",
        rules_version: SIGNALS_RULES_VERSION,
        explanation: "Cannot compare Chainlink and RHJ token-basis prices because one or both inputs are missing or invalid.",
      });
      continue;
    }

    const d = normalisation.bps.get(cmpId)!;
    const isOffHoursOrSmoothed =
      schedule === "tokenized_equity_24_7_smoothed" ||
      session.oracle_24_5_clock.name === "overnight" ||
      session.oracle_24_5_clock.name === "closed";
    const maxBps = isOffHoursOrSmoothed ? th.priceAgreementOffHoursBps : th.priceAgreementActiveBps;
    const agree = Math.abs(d) <= maxBps;

    signals.push({
      id: `sig_agreement_${suffix}_vs_rhj`,
      type: "source_agreement",
      subject: `${obs.id} vs rhj_normalised_token_mid`,
      status: agree ? "agree" : "diverge",
      severity: agree ? "info" : "warning",
      inputs: [`drv_${suffix}_price`, "drv_rhj_normalised_token_mid", cmpId],
      rule: "|oracle_token_price - rhj_normalised_token_mid| <= session_tolerance_bps",
      rules_version: SIGNALS_RULES_VERSION,
      thresholds: { max_diff_bps: maxBps, regime: isOffHoursOrSmoothed ? "off_hours_or_smoothed" : "regular_or_extended" },
      details: { diff_bps: d, feed_name: meta.feed_name, schedule },
      explanation: agree
        ? `${String(meta.feed_name)} agrees with multiplier-normalised RHJ mid within ${maxBps} bps (diff: ${d} bps).`
        : `${String(meta.feed_name)} diverges from multiplier-normalised RHJ mid by ${d} bps (tolerance: ${maxBps} bps; note 0.5% deviation trigger and overnight smoothing lag).`,
    });
  }

  // 5. Corporate action context (oraclePaused, staged on-chain newUIMultiplier, RHJ pendingMultiplier, /corporate-actions).
  {
    const newMultObs = byId(observations, "obs_onchain_new_ui_multiplier");
    const uiMultObs = byId(observations, "obs_onchain_ui_multiplier");
    const effAtObs = byId(observations, "obs_onchain_effective_at");
    const rhjPendObs = byId(observations, "obs_rhj_pending_multiplier");
    const caObs = byId(observations, "obs_rhj_corporate_actions");

    const nowSec = Math.floor(nowMs / 1000);
    const effAtSec = effAtObs?.status === "ok" && typeof effAtObs.value === "number" ? effAtObs.value : null;
    const onchainPending =
      effAtSec !== null &&
      effAtSec > nowSec &&
      newMultObs?.status === "ok" &&
      uiMultObs?.status === "ok" &&
      newMultObs.value !== uiMultObs.value;

    const rhjPending =
      rhjPendObs?.status === "ok" &&
      typeof rhjPendObs.value === "object" &&
      rhjPendObs.value !== null &&
      Boolean((rhjPendObs.value as Record<string, unknown>).pending_multiplier);

    const actions =
      caObs?.status === "ok" && Array.isArray(caObs.value) ? (caObs.value as Record<string, unknown>[]) : [];
    const inProgress = actions.filter((a) => a.status === "CORPORATE_ACTION_STATUS_IN_PROGRESS");
    const recentCompleted = actions.filter((a) => {
      if (a.status !== "CORPORATE_ACTION_STATUS_COMPLETED") return false;
      const pd = a.processDate as { year?: number; month?: number; day?: number } | null | undefined;
      if (!pd?.year || !pd?.month || !pd?.day) return false;
      const pdMs = Date.UTC(pd.year, pd.month - 1, pd.day);
      const daysAgo = (nowMs - pdMs) / 86_400_000;
      return daysAgo >= 0 && daysAgo <= th.recentCorpActionDays;
    });

    let status = "none";
    let severity: Signal["severity"] = "info";
    let explanation = "No active oracle pause, pending multiplier update, or in-progress corporate action observed.";

    if (session.oracle_paused === true) {
      status = "oracle_paused";
      severity = "critical";
      explanation = "On-chain oraclePaused() is true; a corporate action update is likely in progress.";
    } else if (onchainPending || rhjPending) {
      status = "pending_multiplier_update";
      severity = "warning";
      explanation = `A multiplier update is scheduled${effAtSec && effAtSec > nowSec ? ` (effectiveAt ${new Date(effAtSec * 1000).toISOString()})` : ""}.`;
    } else if (inProgress.length > 0) {
      status = "in_progress_corporate_action";
      severity = "warning";
      explanation = `${inProgress.length} corporate action(s) marked IN_PROGRESS in RHJ /corporate-actions.`;
    } else if (recentCompleted.length > 0) {
      status = "recent_corporate_action";
      severity = "info";
      explanation = `${recentCompleted.length} corporate action(s) completed within the last ${th.recentCorpActionDays} days.`;
    } else if (caObs?.status === "error" && session.oracle_paused === null) {
      status = "unknown";
      severity = "warning";
      explanation = "Both corporate-actions API and on-chain oraclePaused() were unavailable.";
    }

    signals.push({
      id: "sig_corporate_action",
      type: "corporate_action_context",
      subject: identity.symbol ?? "asset",
      status,
      severity,
      inputs: ["obs_onchain_oracle_paused", "obs_onchain_new_ui_multiplier", "obs_onchain_effective_at", "obs_rhj_pending_multiplier", "obs_rhj_corporate_actions"],
      rule: "priority(oraclePaused, pending_multiplier, in_progress_corp_actions, recent_completed_corp_actions)",
      rules_version: SIGNALS_RULES_VERSION,
      details: {
        oracle_paused: session.oracle_paused,
        onchain_multiplier_pending: onchainPending,
        rhj_multiplier_pending: rhjPending,
        in_progress_count: inProgress.length,
        recent_completed_count: recentCompleted.length,
      },
      explanation,
    });
  }

  // 6. Infrastructure health (RPC, REST APIs, Feed Directory, L2 Sequencer Uptime Feed).
  {
    const seqObs = byId(observations, "obs_sequencer_uptime");
    const erroredObs = observations.filter((o) => o.status === "error").map((o) => ({ id: o.id, error: o.error }));
    const seqStatus =
      seqObs?.status === "ok" && seqObs.value && typeof seqObs.value === "object"
        ? String((seqObs.value as Record<string, unknown>).status ?? "unknown")
        : seqObs?.status === "error"
          ? "error"
          : "unconfigured";

    let status: string;
    let severity: Signal["severity"] = "info";
    let explanation: string;

    if (seqStatus === "down") {
      status = "sequencer_down";
      severity = "critical";
      explanation = "L2 Sequencer Uptime Feed reports sequencer down; on-chain prices cannot be trusted.";
    } else if (erroredObs.length > 0) {
      status = "degraded";
      severity = "warning";
      explanation = `${erroredObs.length} upstream observation(s) failed (${erroredObs.map((e) => e.id).join(", ")}).`;
    } else if (seqStatus === "unconfigured") {
      status = "ok_without_sequencer_feed";
      severity = "info";
      explanation = "All queried upstream sources responded cleanly. Note: no Chainlink L2 Sequencer Uptime Feed is published/configured for Robinhood Chain yet, so L2 sequencer uptime is unverified.";
    } else {
      status = "healthy";
      explanation = "All queried upstream sources and L2 Sequencer Uptime Feed report healthy.";
    }

    signals.push({
      id: "sig_infrastructure_health",
      type: "infrastructure_health",
      subject: "robinhood_chain_and_apis",
      status,
      severity,
      inputs: observations.map((o) => o.id),
      rule: "check(sequencer_uptime, upstream_observation_errors)",
      rules_version: SIGNALS_RULES_VERSION,
      details: {
        sequencer_status: seqStatus,
        error_count: erroredObs.length,
        errors: erroredObs,
      },
      explanation,
    });
  }

  return signals;
}
