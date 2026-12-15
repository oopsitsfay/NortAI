// Typed client helpers for interacting with NortAI's live /v1/* REST endpoints.
import type { EvidenceAlert } from "@/core/alerts";
import type { VerificationReport } from "@/core/proof";
import type { MarketSession, TokenizationWindow } from "@/core/session";
import type { AssetStateEvidence } from "@/schema/types";
import type { CouncilVerification } from "@/council/record";
import type { CouncilRun, Venue } from "@/council/types";
import type { StockTokenListing } from "@/council/council";
import type { TradeCheck, TradeSide } from "@/council/trade-gate";
import type { Candle, MarketRadar, PoolTrade } from "@/markets/radar";
import type { TokenCheck, TokenNetwork, TokenSearchResult } from "@/markets/token-check";
import type { ChatContext } from "@/chat/intent";
import type { ChatResponse, ChatTurn } from "@/chat/service";
import type { PortfolioScan, TokenSnapshot, WatchAlert, WatchedToken, WatchRules } from "@/agents/wallet";
import type { AgentInput, AgentProfile } from "@/agents/store";

export interface AgentStatus {
  privy_enabled: boolean;
  privy_app_id: string | null;
  storage: "redis" | "memory_only";
  scheduled_scans: boolean;
  scan_enabled: boolean;
  solana_rpc: "custom" | "public";
  limits: { wallets: number; tokens: number };
}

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
  ai_summary_enabled: boolean;
  ai_summary_model: string | null;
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

/** Error thrown by the NortAI client, carrying the API's error code when there is one. */
export interface CouncilStatusResponse {
  schema: string;
  rules_version: string;
  agents: string[];
  max_symbols: number;
  default_venues: Venue[];
  supported_venues: Venue[];
  coingecko: { key_set: boolean; plan: string };
  summary_model: { provider: string | null; model: string | null; enabled: boolean; note: string | null };
  signer: string | null;
  /** False when the server signs with a temporary key that changes on restart. */
  signer_persistent?: boolean;
  /** "saved" when runs survive restarts, "memory_only" when they don't. */
  storage?: "saved" | "memory_only";
  /** Whether each run's head hash is written to Solana, and by which wallet. */
  anchor?: { enabled: boolean; chain: "solana"; cluster: "mainnet-beta" | "devnet" | null; payer: string | null };
  runs: { run_id: string; checked_at: string; symbols: string[]; head_hash: string; prev_run_head: string | null }[];
}

export type TradeCheckResponse = TradeCheck & {
  run_id: string;
  head_hash: string;
  signer: string | null;
  anchor: CouncilRun["anchor"];
  run: CouncilRun;
};

export class NortaiApiError extends Error {
  readonly code: string;
  readonly status: number | null;

  constructor(message: string, code: string, status: number | null) {
    super(message);
    this.name = "NortaiApiError";
    this.code = code;
    this.status = status;
  }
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
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers });
  } catch (err) {
    throw new NortaiApiError(
      err instanceof Error ? err.message : String(err),
      "network_error",
      null,
    );
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  const allowed = opts?.allowStatuses?.includes(res.status) ?? false;
  if (!res.ok && !allowed) {
    const raw = (data as { error?: unknown } | null)?.error;
    if (typeof raw === "string") {
      throw new NortaiApiError(raw, "error", res.status);
    }
    const obj = (raw ?? {}) as { code?: unknown; message?: unknown };
    throw new NortaiApiError(
      typeof obj.message === "string" ? obj.message : `Request failed (HTTP ${res.status})`,
      typeof obj.code === "string" ? obj.code : "http_error",
      res.status,
    );
  }
  if (data === null) {
    throw new NortaiApiError("The API returned an unreadable response.", "bad_response", res.status);
  }
  return data as T;
}

/**
 * Turns any error from the NortAI client into one plain sentence for people.
 * Raw technical messages ("fetch failed", HTTP codes) are never shown on their own.
 */
export function describeError(err: unknown): string {
  const code = err instanceof NortaiApiError ? err.code : "unknown";
  const status = err instanceof NortaiApiError ? err.status : null;
  switch (code) {
    case "network_error":
      return "Couldn't reach NortAI. Check your connection and try again.";
    case "upstream_unavailable":
      return "Live Robinhood Chain data is unavailable right now. Try again in a moment.";
    case "rate_limit_exceeded":
      return "Too many requests in a short time. Wait a minute and try again.";
    case "tier_limit_exceeded":
      return "That's more tokens than your access tier allows in one request.";
    case "bad_response":
      return "NortAI sent back a response it couldn't read. Try again in a moment.";
    default:
      break;
  }
  if (status !== null && status >= 500) {
    return "NortAI is having trouble right now. Try again in a moment.";
  }
  if (err instanceof NortaiApiError && err.code !== "http_error") {
    return err.message;
  }
  return "Something went wrong. Try again in a moment.";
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
  getCouncil: (opts?: { symbols?: string[]; venues?: string[]; summary?: boolean; fresh?: boolean }) => {
    const q = new URLSearchParams();
    if (opts?.symbols?.length) q.set("symbols", opts.symbols.join(","));
    if (opts?.venues?.length) q.set("venues", opts.venues.join(","));
    if (opts?.summary === false) q.set("summary", "false");
    if (opts?.fresh) q.set("fresh", "true");
    const qs = q.toString();
    return fetchJson<CouncilRun>(qs ? `/v1/council?${qs}` : "/v1/council");
  },
  getMarkets: (opts: { ai?: boolean } = {}) =>
    fetchJson<MarketRadar>(`/v1/markets${opts.ai === false ? "?ai=false" : ""}`),
  getPoolTrades: (address: string, network = "solana") =>
    fetchJson<{ address: string; observed_at: string; raw_hash: string; trades: PoolTrade[] }>(
      `/v1/markets/pools/${encodeURIComponent(address)}/trades?network=${encodeURIComponent(network)}`,
    ),
  getPoolCandles: (address: string, hours = 48, network = "solana") =>
    fetchJson<{ candles: Candle[] }>(
      `/v1/markets/pools/${encodeURIComponent(address)}/candles?hours=${hours}&network=${encodeURIComponent(network)}`,
    ),
  /** Checks one token for rug-pull signs. A token CoinGecko doesn't know comes back with found: false. */
  checkToken: (network: TokenNetwork, address: string, opts: { ai?: boolean } = {}) =>
    fetchJson<TokenCheck>(
      `/v1/tokens/${encodeURIComponent(network)}/${encodeURIComponent(address)}${opts.ai === false ? "?ai=false" : ""}`,
      undefined,
      { allowStatuses: [404] },
    ),
  /** Chat mode: ask the agents in plain words. Send back `context` from the last answer for follow-ups. */
  chat: (body: { message: string; context?: ChatContext; history?: ChatTurn[] }) =>
    fetchJson<ChatResponse>("/v1/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  agentStatus: () => fetchJson<AgentStatus>("/v1/agents/status"),
  scanWallets: (body: { wallets: string[]; tokens: WatchedToken[]; previous?: Record<string, TokenSnapshot>; rules?: Partial<WatchRules> }) =>
    fetchJson<PortfolioScan>("/v1/wallet/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  getMyAgent: (privyToken: string) =>
    fetchJson<{ profile: AgentProfile | null; last_scan: PortfolioScan | null; alerts: WatchAlert[]; storage: string }>("/v1/me/agent", {
      headers: { "X-Privy-Token": privyToken },
    }),
  saveMyAgent: (privyToken: string, body: AgentInput) =>
    fetchJson<{ profile: AgentProfile; problem: string | null }>("/v1/me/agent", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-Privy-Token": privyToken },
      body: JSON.stringify(body),
    }),
  deleteMyAgent: (privyToken: string) => fetchJson<{ deleted: boolean }>("/v1/me/agent", { method: "DELETE", headers: { "X-Privy-Token": privyToken } }),
  scanMyAgent: (privyToken: string) =>
    fetchJson<{ scan: PortfolioScan; cached: boolean; alerts: WatchAlert[] }>("/v1/me/agent/scan", { method: "POST", headers: { "X-Privy-Token": privyToken } }),
  searchTokens: (q: string, network?: TokenNetwork) =>
    fetchJson<{ query: string; results: TokenSearchResult[] }>(
      `/v1/tokens/search?q=${encodeURIComponent(q)}${network ? `&network=${network}` : ""}`,
    ),
  getCoinCandles: (id: string, hours = 48) =>
    fetchJson<{ candles: Candle[] }>(`/v1/markets/coins/${encodeURIComponent(id)}/candles?hours=${hours}`),
  getCouncilStatus: () => fetchJson<CouncilStatusResponse>("/v1/council/status"),
  /** Every stock token live on Solana the council accepts, busiest first. */
  getStockTokens: () => fetchJson<{ chain: "solana"; count: number; tokens: StockTokenListing[] }>("/v1/council/tokens"),
  /** The pre-trade guardrail: allow, caution or block for one trade, with the signed run that holds the answer. */
  checkTrade: (body: { symbol: string; side: TradeSide; amount_usd: number }) =>
    fetchJson<TradeCheckResponse>("/v1/council/check-trade", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  verifyCouncil: (run: CouncilRun, expectedSigner?: string) =>
    fetchJson<CouncilVerification>(
      "/v1/council/verify",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ run, expected_signer: expectedSigner || undefined }),
      },
      { allowStatuses: [422] },
    ),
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

/**
 * A plain-language warning for identity results that mean the numbers shouldn't
 * be relied on yet. Returns null when the token matched its official record.
 */
export function identityNotice(
  identityStatus: string,
): { tone: "crimson" | "amber"; title: string; body: string } | null {
  switch (identityStatus) {
    case "registry_unavailable":
      return {
        tone: "amber",
        title: "Identity not confirmed yet",
        body: "Robinhood's official token registry couldn't be reached, so this token's identity isn't confirmed. Don't rely on these numbers until it is.",
      };
    case "unofficial":
      return {
        tone: "crimson",
        title: "Not an official Stock Token",
        body: "This ticker or contract doesn't match any official Robinhood Chain Stock Token. Check what you typed.",
      };
    case "ambiguous":
      return {
        tone: "amber",
        title: "More than one match",
        body: "This matches more than one Stock Token. Search by its 0x contract address instead.",
      };
    case "onchain_mismatch":
      return {
        tone: "crimson",
        title: "On-chain data doesn't match",
        body: "The contract's on-chain identity doesn't match the official record. Treat this token as unsafe.",
      };
    default:
      return null;
  }
}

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
