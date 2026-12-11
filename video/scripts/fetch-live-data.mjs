#!/usr/bin/env node
// Fetches live verified Stock Token snapshots from NortAI production API
// so the Remotion promo video renders 100% real Robinhood Chain mainnet data.
import { writeFileSync } from "node:fs";

const BASE = (process.env.NORTAI_API_URL || process.env.EVIDENCE_API_URL || "https://nortai.vercel.app").replace(/\/+$/, "");

async function getJson(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}`);
  return res.json();
}

const [health, session, assets, googl, nvda, ant] = await Promise.all([
  getJson("/v1/health"),
  getJson("/v1/session"),
  getJson("/v1/assets?with_feeds=true"),
  getJson("/v1/assets/GOOGL/state"),
  getJson("/v1/assets/NVDA/state"),
  getJson("/v1/assets/ANT/state"),
]);

const pick = (pkg) => {
  const drv = (id) => pkg.derivations.find((d) => d.id === id)?.value ?? null;
  const sig = (id) => pkg.signals.find((s) => s.id === id) ?? null;
  const block = pkg.observations.find((o) => o.block)?.block ?? null;
  const clFeeds = pkg.observations
    .filter((o) => o.type === "chainlink_price_feed")
    .map((o) => {
      const suf = o.id.replace(/^obs_/, "");
      return {
        name: o.metadata?.feed_name ?? o.id,
        schedule: o.metadata?.schedule ?? "tokenized_equity_24_5",
        multiplier_adjusted: o.metadata?.multiplier_adjusted,
        price: drv(`drv_${suf}_price`),
        diff_bps: drv(`drv_${suf}_vs_rhj_bps`),
        freshness: sig(`sig_freshness_${suf}`)?.status ?? "unknown",
        age_sec: sig(`sig_freshness_${suf}`)?.details?.age_sec ?? null,
      };
    });
  const caList = pkg.observations.find((o) => o.id === "obs_rhj_corporate_actions")?.value ?? [];
  return {
    symbol: pkg.asset_identity.symbol,
    name: pkg.asset_identity.name,
    contract: pkg.asset_identity.contract,
    identity_status: sig("sig_identity")?.status ?? "unknown",
    availability: sig("sig_session_availability")?.status ?? "unknown",
    corporate_action_status: sig("sig_corporate_action")?.status ?? "none",
    corporate_actions: Array.isArray(caList) ? caList.slice(0, 2) : [],
    raw_mid: drv("drv_rhj_underlying_mid"),
    multiplier: drv("drv_onchain_multiplier"),
    normalised_mid: drv("drv_rhj_normalised_token_mid"),
    spread_bps: drv("drv_rhj_spread_bps"),
    feeds: clFeeds,
    block_number: block?.number ?? null,
    block_hash: block?.hash ?? null,
    content_hash: pkg.evidence.content_hash,
    signer: pkg.evidence.signature?.signer ?? null,
    derivations_count: pkg.derivations.length,
    signals_count: pkg.signals.length,
  };
};

const snapshot = {
  fetched_at: new Date().toISOString(),
  api_url: BASE,
  signer: health.signer,
  total_official_tokens: assets.total,
  chainlink_fed_tokens: assets.with_chainlink_feeds,
  session: {
    end_user: session.end_user_clock.name,
    oracle_24_5: session.oracle_24_5_clock.name,
    tokenization_open: session.tokenization_window.open,
  },
  googl: pick(googl),
  nvda: pick(nvda),
  ant: pick(ant),
};

writeFileSync(new URL("../src/live-snapshot.json", import.meta.url), JSON.stringify(snapshot, null, 2) + "\n");
console.log("Wrote live-snapshot.json:", {
  signer: snapshot.signer,
  tokens: `${snapshot.chainlink_fed_tokens}/${snapshot.total_official_tokens}`,
  googl_block: snapshot.googl.block_number,
  googl_norm: snapshot.googl.normalised_mid,
  ant_feeds: snapshot.ant.feeds.map((f) => `${f.name} (${f.multiplier_adjusted})`),
});
