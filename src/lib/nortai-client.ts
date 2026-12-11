// Typed client helpers for interacting with NortAI's live /v1/* REST endpoints.
import type { EvidenceAlert } from "@/core/alerts";
import type { VerificationReport } from "@/core/proof";
import type { MarketSession, TokenizationWindow } from "@/core/session";
import type { AssetStateEvidence } from "@/schema/types";

export interface SessionResponse {
  checked_at: string;
  end_user_clock: MarketSession;
  oracle_24_5_clock: MarketSession;
  tokenization_window: TokenizationWindow;
}

export interface HealthResponse {
  status: string;
  schema: string;
  engine_version: string;
  chain_id: number;
  signer: string | null;
  offrouter_interpretation_enabled: boolean;
  offrouter_model: string | null;
  token_gating_mode: "active" | "pre_launch";
  tracked_alert_assets: number;
  read_only: boolean;
}

export interface AssetDirectoryItem {
  symbol: string;
  name: string;
  contract: string;
  decimals: number;
  is_active: boolean;
  logo_url?: string | null;
  chainlink_feeds: {
    feed_name: string;
    proxy_address: string;
    schedule: string;
    multiplier_adjusted: string;
    heartbeat_sec: number;
  }[];
}

export interface AssetsDirectoryResponse {
  total: number;
  with_chainlink_feeds: number;
  assets: AssetDirectoryItem[];
}

export interface AlertsResponse {
  total: number;
  alerts: EvidenceAlert[];
}

export interface TiersResponse {
  mode: "active" | "pre_launch";
  chain_id: number;
  token_address: string | null;
  token_symbol: string;
  token_decimals: number;
  custody_model?: string;
  note?: string;
  caller: {
    authenticated: boolean;
    wallet: string | null;
    tier: string;
    balance_raw: string | null;
  };
  tiers: {
    id: string;
    label: string;
    min_tokens: string;
    rate_limit_per_min: number;
    max_bulk_assets: number;
    alerts_access: string;
    weekly_explain_quota: number;
    x402_discount_pct: number;
    description: string;
  }[];
}

export function getAuthBearer(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("nortai-bearer");
}

export function setAuthBearer(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem("nortai-bearer", token);
  else window.localStorage.removeItem("nortai-bearer");
}

async function fetchJson<T>(
  url: string,
  init?: RequestInit,
  opts?: { allowStatuses?: number[] },
): Promise<T> {
  const bearer = getAuthBearer();
  const headers = new Headers(init?.headers);
  if (bearer && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${bearer}`);
  }
  const res = await fetch(url, { ...init, headers });
  const data = await res.json();
  const allowed = opts?.allowStatuses?.includes(res.status) ?? false;
  if (!res.ok && !allowed) {
    throw new Error(
      typeof data?.error === "string"
        ? data.error
        : `Request failed (HTTP ${res.status})`,
    );
  }
  return data as T;
}

export const nortaiApi = {
  getHealth: () => fetchJson<HealthResponse>("/v1/health"),
  getSession: (at?: string) =>
    fetchJson<SessionResponse>(
      at ? `/v1/session?at=${encodeURIComponent(at)}` : "/v1/session",
    ),
  getAssets: (withFeeds?: boolean) =>
    fetchJson<AssetsDirectoryResponse>(
      withFeeds ? "/v1/assets?with_feeds=true" : "/v1/assets",
    ),
  getAssetState: (symbolOrAddress: string) =>
    fetchJson<AssetStateEvidence>(
      `/v1/assets/${encodeURIComponent(symbolOrAddress)}/state`,
    ),
  getAssetStates: (symbols: string[]) =>
    fetchJson<{
      checked_at: string;
      requested: number;
      returned: number;
      items: AssetStateEvidence[];
    }>(`/v1/assets/states?symbols=${encodeURIComponent(symbols.join(","))}`),
  getAlerts: (opts?: { scan?: boolean; severity?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (opts?.scan) q.set("scan", "true");
    if (opts?.severity && opts.severity !== "all") q.set("severity", opts.severity);
    if (opts?.limit) q.set("limit", String(opts.limit));
    const qs = q.toString();
    return fetchJson<AlertsResponse>(qs ? `/v1/alerts?${qs}` : "/v1/alerts");
  },
  verifyEvidence: (
    evidence: AssetStateEvidence,
    opts?: { onchain?: boolean; expectedSigner?: string },
  ) =>
    fetchJson<VerificationReport>(
      "/v1/verify",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          evidence,
          onchain: opts?.onchain ?? false,
          expected_signer: opts?.expectedSigner || undefined,
        }),
      },
      { allowStatuses: [422] },
    ),
  getTiers: () => fetchJson<TiersResponse>("/v1/tiers"),
  requestNonce: (address: string) =>
    fetchJson<{ address: string; nonce: string; message: string; expires_at: string }>(
      "/v1/auth/nonce",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address }),
      },
    ),
  verifyWallet: (address: string, signature: string) =>
    fetchJson<{
      token: string;
      tier: string;
      balance_raw: string;
      expires_at: string;
    }>("/v1/auth/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address, signature }),
    }),
};

export function shortHash(value: string | null | undefined, start = 10, end = 6): string {
  if (!value) return "—";
  if (value.length <= start + end + 2) return value;
  return `${value.slice(0, start)}…${value.slice(-end)}`;
}

export function formatUsd(val: string | number | null | undefined): string {
  if (val === null || val === undefined || val === "") return "—";
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val);
  return `$${num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`;
}

export function formatBps(val: string | number | null | undefined): string {
  if (val === null || val === undefined || val === "") return "—";
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val);
  const sign = num > 0 ? "+" : "";
  return `${sign}${num.toFixed(1)} bps`;
}

export function extractAssetSummary(pkg: AssetStateEvidence) {
  const drv = (id: string): string | null => {
    const val = pkg.derivations.find((d) => d.id === id)?.value;
    if (val === null || val === undefined) return null;
    return typeof val === "string" || typeof val === "number" ? String(val) : null;
  };
  const obsVal = (id: string): unknown =>
    pkg.observations.find((o) => o.id === id && o.status === "ok")?.value ?? null;
  const sig = (id: string) => pkg.signals.find((s) => s.id === id) ?? null;
  const block = pkg.observations.find((o) => o.block)?.block ?? null;
  const corpObs = pkg.observations.find((o) => o.id === "obs_rhj_corporate_actions");
  const corpList = Array.isArray(corpObs?.value)
    ? (corpObs.value as Record<string, unknown>[])
    : [];

  const uiMult = obsVal("obs_onchain_ui_multiplier");
  const newUiMult = obsVal("obs_onchain_new_ui_multiplier");
  const oraclePaused = obsVal("obs_onchain_oracle_paused");
  const transfersPaused = obsVal("obs_onchain_transfers_paused");
  const uid = obsVal("obs_onchain_uid");
  const totalSupply = obsVal("obs_onchain_total_supply");

  const hasOnchainState =
    uiMult !== null ||
    oraclePaused !== null ||
    transfersPaused !== null ||
    uid !== null;

  const onchainState: Record<string, unknown> | null = hasOnchainState
    ? {
        paused: transfersPaused ?? false,
        oraclePaused: oraclePaused ?? false,
        uiMultiplier: drv("drv_onchain_multiplier") ?? uiMult ?? "—",
        newUIMultiplier: newUiMult ?? "—",
        uid: uid ?? "—",
        totalSupply: totalSupply ?? "—",
      }
    : null;

  const feeds = pkg.observations
    .filter((o) => o.type === "chainlink_price_feed")
    .map((o) => {
      const suf = o.id.replace(/^obs_/, "");
      const freshnessSig = sig(`sig_freshness_${suf}`);
      const agreeSig = sig(`sig_source_agreement_${suf}`);
      return {
        id: o.id,
        name: String(o.metadata?.feed_name ?? o.id),
        schedule: String(o.metadata?.schedule ?? "tokenized_equity_24_5"),
        multiplierAdjusted: String(o.metadata?.multiplier_adjusted ?? "unknown"),
        proxyAddress: String(o.metadata?.proxy_address ?? ""),
        price: drv(`drv_${suf}_price`),
        diffBps: drv(`drv_${suf}_vs_rhj_bps`),
        freshness: freshnessSig?.status ?? "unknown",
        ageSec:
          typeof freshnessSig?.details?.age_sec === "number"
            ? freshnessSig.details.age_sec
            : null,
        agreement: agreeSig?.status ?? "unknown",
      };
    });

  return {
    symbol: pkg.asset_identity.symbol,
    name: pkg.asset_identity.name,
    contract: pkg.asset_identity.contract,
    rawMid: drv("drv_rhj_underlying_mid"),
    multiplier: drv("drv_onchain_multiplier"),
    normalisedMid: drv("drv_rhj_normalised_token_mid"),
    spreadBps: drv("drv_rhj_spread_bps"),
    blockNumber: block?.number ?? null,
    blockHash: block?.hash ?? null,
    contentHash: pkg.evidence.content_hash,
    signer: pkg.evidence.signature?.signer ?? null,
    identityStatus: sig("sig_identity")?.status ?? "unknown",
    availabilityStatus: sig("sig_session_availability")?.status ?? "unknown",
    corporateActionStatus: sig("sig_corporate_action")?.status ?? "none",
    onchainState,
    corporateActions: corpList,
    feeds,
  };
}
