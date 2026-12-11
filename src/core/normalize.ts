// Normalisation layer: converts raw observations into comparable bases using exact BigInt arithmetic.
// Every derivation explicitly lists the input observation IDs and formula so another agent can
// recompute every figure from scratch.
import type { Derivation, Observation } from "../schema/types.js";
import { diffBps, divScaled, formatScaled, intWithDecimalsToScaled, midScaled, mulScaled, parseDecimalToScaled } from "./decimal.js";

export interface NormalisationResult {
  derivations: Derivation[];
  /** Internal numeric map (1e18 scaled) keyed by derivation ID for downstream deterministic rules. */
  scaled: Map<string, bigint>;
  /** Basis-point diffs keyed by derivation ID for agreement signals. */
  bps: Map<string, number>;
}

function getObs(observations: Observation[], id: string): Observation | undefined {
  return observations.find((o) => o.id === id);
}

export function runNormalisation(observations: Observation[]): NormalisationResult {
  const derivations: Derivation[] = [];
  const scaled = new Map<string, bigint>();
  const bps = new Map<string, number>();

  // 1. Parse multipliers: on-chain uiMultiplier (18-dp int) and RHJ currentMultiplier (decimal string).
  const onchainMultObs = getObs(observations, "obs_onchain_ui_multiplier");
  const rhjMultObs = getObs(observations, "obs_rhj_current_multiplier");

  const onchainMultScaled =
    onchainMultObs?.status === "ok" && typeof onchainMultObs.value === "string"
      ? intWithDecimalsToScaled(onchainMultObs.value, 18)
      : null;
  const rhjMultScaled =
    rhjMultObs?.status === "ok" && typeof rhjMultObs.value === "string" ? parseDecimalToScaled(rhjMultObs.value) : null;

  if (onchainMultScaled !== null) {
    scaled.set("drv_onchain_multiplier", onchainMultScaled);
    derivations.push({
      id: "drv_onchain_multiplier",
      type: "multiplier_decimal",
      status: "ok",
      inputs: ["obs_onchain_ui_multiplier"],
      formula: "uiMultiplier / 1e18",
      value: formatScaled(onchainMultScaled, 12, false),
      unit: "shares_per_token",
    });
  }

  // Authoritative multiplier for normalisation: prefer on-chain uiMultiplier (source of truth per Robinhood/Chainlink docs),
  // falling back to RHJ currentMultiplier if on-chain read failed.
  const activeMult = onchainMultScaled !== null
    ? { val: onchainMultScaled, inputId: "obs_onchain_ui_multiplier", sourceLabel: "onchain uiMultiplier()" }
    : rhjMultScaled !== null
      ? { val: rhjMultScaled, inputId: "obs_rhj_current_multiplier", sourceLabel: "RHJ /assets currentMultiplier (on-chain unavailable)" }
      : null;

  // Compare on-chain vs RHJ multiplier when both present.
  if (onchainMultScaled !== null && rhjMultScaled !== null) {
    const d = diffBps(onchainMultScaled, rhjMultScaled);
    if (d !== null) {
      bps.set("drv_multiplier_diff_bps", d);
      derivations.push({
        id: "drv_multiplier_diff_bps",
        type: "multiplier_comparison",
        status: "ok",
        inputs: ["obs_onchain_ui_multiplier", "obs_rhj_current_multiplier"],
        formula: "((onchain_uiMultiplier - rhj_currentMultiplier) / rhj_currentMultiplier) * 10000",
        value: d,
        unit: "bps",
      });
    }
  }

  // 2. RHJ REST prices: raw underlying bid/ask AND tokenBid/tokenAsk.
  const rhjPriceObs = getObs(observations, "obs_rhj_price");
  let rhjNormTokenMid: bigint | null = null;
  let rhjReportedTokenMid: bigint | null = null;

  if (rhjPriceObs?.status === "ok" && rhjPriceObs.value && typeof rhjPriceObs.value === "object") {
    const p = rhjPriceObs.value as Record<string, unknown>;
    const bid = typeof p.bid === "string" ? parseDecimalToScaled(p.bid) : null;
    const ask = typeof p.ask === "string" ? parseDecimalToScaled(p.ask) : null;
    const tBid = typeof p.tokenBid === "string" ? parseDecimalToScaled(p.tokenBid) : null;
    const tAsk = typeof p.tokenAsk === "string" ? parseDecimalToScaled(p.tokenAsk) : null;

    if (bid !== null && ask !== null && bid > 0n && ask > 0n) {
      const mid = midScaled(bid, ask);
      scaled.set("drv_rhj_underlying_mid", mid);
      derivations.push({
        id: "drv_rhj_underlying_mid",
        type: "underlying_equity_mid",
        status: "ok",
        inputs: ["obs_rhj_price"],
        formula: "(bid + ask) / 2",
        value: formatScaled(mid, 6),
        unit: "USD_per_underlying_share",
        notes: ["Raw underlying-equity basis (NOT multiplier-adjusted)."],
      });

      const spread = diffBps(ask, mid) !== null ? diffBps(ask, bid) : null;
      // Spread as (ask - bid) / mid * 10000
      const spreadOverMid = mid > 0n ? Number(((ask - bid) * 1_000_000n) / mid) / 100 : null;
      if (spreadOverMid !== null && spread !== null) {
        bps.set("drv_rhj_spread_bps", spreadOverMid);
        derivations.push({
          id: "drv_rhj_spread_bps",
          type: "bid_ask_spread",
          status: "ok",
          inputs: ["obs_rhj_price"],
          formula: "((ask - bid) / ((bid + ask) / 2)) * 10000",
          value: spreadOverMid,
          unit: "bps",
        });
      }

      if (activeMult && activeMult.val > 0n) {
        rhjNormTokenMid = mulScaled(mid, activeMult.val);
        scaled.set("drv_rhj_normalised_token_mid", rhjNormTokenMid);
        derivations.push({
          id: "drv_rhj_normalised_token_mid",
          type: "normalised_token_price",
          status: "ok",
          inputs: ["drv_rhj_underlying_mid", activeMult.inputId],
          formula: "((bid + ask) / 2) * multiplier",
          value: formatScaled(rhjNormTokenMid, 6),
          unit: "USD_per_token",
          notes: [`Normalised to token basis using ${activeMult.sourceLabel} so it is comparable with Chainlink Tokenized Equity feeds.`],
        });
      } else {
        derivations.push({
          id: "drv_rhj_normalised_token_mid",
          type: "normalised_token_price",
          status: "insufficient_data",
          inputs: ["drv_rhj_underlying_mid"],
          formula: "((bid + ask) / 2) * multiplier",
          value: null,
          unit: "USD_per_token",
          notes: ["Multiplier unavailable; raw underlying bid/ask cannot be normalised to token basis."],
        });
      }
    }

    if (tBid !== null && tAsk !== null && tBid > 0n && tAsk > 0n) {
      rhjReportedTokenMid = midScaled(tBid, tAsk);
      scaled.set("drv_rhj_reported_token_mid", rhjReportedTokenMid);
      derivations.push({
        id: "drv_rhj_reported_token_mid",
        type: "reported_token_mid",
        status: "ok",
        inputs: ["obs_rhj_price"],
        formula: "(tokenBid + tokenAsk) / 2",
        value: formatScaled(rhjReportedTokenMid, 6),
        unit: "USD_per_token",
        notes: ["Directly from live RHJ /prices tokenBid/tokenAsk fields (already multiplier-adjusted)."],
      });

      if (rhjNormTokenMid !== null) {
        const internalDiff = diffBps(rhjReportedTokenMid, rhjNormTokenMid);
        if (internalDiff !== null) {
          bps.set("drv_rhj_token_basis_consistency_bps", internalDiff);
          derivations.push({
            id: "drv_rhj_token_basis_consistency_bps",
            type: "price_comparison",
            status: "ok",
            inputs: ["drv_rhj_reported_token_mid", "drv_rhj_normalised_token_mid"],
            formula: "((reported_token_mid - normalised_token_mid) / normalised_token_mid) * 10000",
            value: internalDiff,
            unit: "bps",
          });
        }
      }
    }
  }

  // 3. Chainlink feeds: convert raw integer answers and compare on matching basis.
  for (const obs of observations) {
    if (obs.type !== "chainlink_price_feed" || obs.status !== "ok") continue;
    const v = obs.value as Record<string, unknown> | null;
    if (!v || typeof v.answer !== "string" || typeof v.decimals !== "number") continue;

    const suffix = obs.id.replace(/^obs_/, "");
    const priceScaled = intWithDecimalsToScaled(v.answer, v.decimals);
    if (priceScaled === null || priceScaled <= 0n) {
      derivations.push({
        id: `drv_${suffix}_price`,
        type: "oracle_price_decimal",
        status: "invalid_input",
        inputs: [obs.id],
        formula: `answer / 10^${v.decimals}`,
        value: null,
        unit: "USD",
        notes: [`Oracle returned non-positive or unparseable answer: ${String(v.answer)}`],
      });
      continue;
    }

    const multAdj = obs.metadata?.multiplier_adjusted;
    const unit = multAdj === true ? "USD_per_token" : "USD_unverified_basis";
    const priceDrvId = `drv_${suffix}_price`;
    scaled.set(priceDrvId, priceScaled);
    derivations.push({
      id: priceDrvId,
      type: "oracle_price_decimal",
      status: "ok",
      inputs: [obs.id],
      formula: `answer / 10^${v.decimals}`,
      value: formatScaled(priceScaled, 6),
      unit,
      notes:
        multAdj === true
          ? ["Multiplier-adjusted Total Return Value per token."]
          : ["Feed is not explicitly labelled as a Robinhood Tokenized Equity feed; basis (share vs token) is unverified."],
    });

    // Implied underlying share price = oracle_token_price / multiplier (only for verified token-basis feeds).
    if (multAdj === true && activeMult && activeMult.val > 0n) {
      const impliedUnderlying = divScaled(priceScaled, activeMult.val);
      if (impliedUnderlying !== null) {
        const implId = `drv_${suffix}_implied_underlying`;
        scaled.set(implId, impliedUnderlying);
        derivations.push({
          id: implId,
          type: "implied_underlying_share_price",
          status: "ok",
          inputs: [priceDrvId, activeMult.inputId],
          formula: "oracle_token_price / multiplier",
          value: formatScaled(impliedUnderlying, 6),
          unit: "USD_per_underlying_share",
        });
      }
    }

    // Compare verified token-basis Chainlink feed against normalised RHJ token mid.
    if (multAdj === true && rhjNormTokenMid !== null && rhjNormTokenMid > 0n) {
      const diff = diffBps(priceScaled, rhjNormTokenMid);
      if (diff !== null) {
        const cmpId = `drv_${suffix}_vs_rhj_bps`;
        bps.set(cmpId, diff);
        derivations.push({
          id: cmpId,
          type: "price_comparison",
          status: "ok",
          inputs: [priceDrvId, "drv_rhj_normalised_token_mid"],
          formula: "((oracle_token_price - rhj_normalised_token_mid) / rhj_normalised_token_mid) * 10000",
          value: diff,
          unit: "bps",
        });
      }
    }
  }

  return { derivations, scaled, bps };
}
