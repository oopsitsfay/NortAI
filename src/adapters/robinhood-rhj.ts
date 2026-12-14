// Adapter for Robinhood's documented Stock Token REST APIs (https://api.robinhood.com/rhj/).
// Respects documented cache windows, hashes exact response bytes for provenance, and returns
// typed errors rather than crashing on 429s, timeouts, or malformed payloads.
import { keccak256, stringToBytes } from "viem";
import { z } from "zod";
import { TtlCache } from "./cache";

export const RHJ_BASE_URL = "https://api.robinhood.com/rhj";
export const RHJ_PRICES_CACHE_SEC = 15;
export const RHJ_CORP_ACTIONS_CACHE_SEC = 3600;
export const RHJ_ASSETS_CACHE_SEC = 300;

export const RhjDeploymentSchema = z.object({
  contractAddress: z.string(),
  chainId: z.number().int(),
  networkName: z.string().optional(),
  transporterEnabled: z.boolean().optional(),
  replicatorEnabled: z.boolean().optional(),
});

export const RhjAssetSchema = z.object({
  id: z.string(),
  tokenSymbol: z.string(),
  tokenName: z.string(),
  deployments: z.array(RhjDeploymentSchema),
  currentMultiplier: z.string(),
  pendingMultiplier: z.string().optional().default(""),
  pendingMultiplierEffectiveTime: z.string().optional(),
  logoUrl: z.string().optional(),
  // Deliberately permissive: both live nested shape and documented flat shape are parsed by capabilities.ts.
  tradingCapabilities: z.unknown().optional(),
  status: z.string(),
  tokenDecimals: z.number().int().optional(),
  isin: z.string().optional(),
});
export type RhjAsset = z.infer<typeof RhjAssetSchema>;

export const RhjPriceQuoteSchema = z.object({
  tokenSymbol: z.string(),
  deployments: z.array(RhjDeploymentSchema).optional(),
  bid: z.string().nullable().optional(),
  ask: z.string().nullable().optional(),
  tokenBid: z.string().nullable().optional(),
  tokenAsk: z.string().nullable().optional(),
  currency: z.string().optional(),
  dailyTradingVolume: z.string().nullable().optional(),
  dailyHigh: z.string().nullable().optional(),
  dailyLow: z.string().nullable().optional(),
  mintBurnTokenVolume: z.string().nullable().optional(),
  mintBurnUsdVolume: z.string().nullable().optional(),
  isTradingHalt: z.boolean().nullable().optional(),
  generatedAt: z.string().nullable().optional(),
});
export type RhjPriceQuote = z.infer<typeof RhjPriceQuoteSchema>;

const DateObjSchema = z.object({ year: z.number().int(), month: z.number().int(), day: z.number().int() });

export const RhjCorporateActionSchema = z.object({
  id: z.string(),
  type: z.string(),
  status: z.string(),
  processDate: DateObjSchema.nullable().optional(),
  exDate: DateObjSchema.nullable().optional(),
  tokenSymbol: z.string(),
  deployments: z.array(RhjDeploymentSchema).optional(),
  details: z.record(z.string(), z.unknown()).optional(),
});
export type RhjCorporateAction = z.infer<typeof RhjCorporateActionSchema>;

export interface AdapterResult<T> {
  ok: true;
  data: T;
  endpoint: string;
  observedAt: string;
  rawHash: string;
  cacheWindowSec: number;
  fromCache: boolean;
  /** True when the live call failed and this is the last good copy, served instead. */
  stale?: boolean;
  /** Why the live call failed, when `stale` is true. */
  staleReason?: string;
}

export interface AdapterError {
  ok: false;
  endpoint: string;
  observedAt: string;
  cacheWindowSec: number;
  statusCode?: number;
  error: string;
}

export type FetchOutcome<T> = AdapterResult<T> | AdapterError;

export interface FetchLike {
  (input: string, init?: RequestInit): Promise<Response>;
}

export interface RobinhoodRhjClientOptions {
  baseUrl?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  assetsTtlSec?: number;
  pricesTtlSec?: number;
  corpActionsTtlSec?: number;
}

interface RawFetch<T> {
  data: T;
  rawHash: string;
  observedAt: string;
}

export class RobinhoodRhjClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly assetsCache: TtlCache<RawFetch<RhjAsset[]>>;
  private readonly priceCache: TtlCache<RawFetch<RhjPriceQuote[]>>;
  private readonly corpActionsCache: TtlCache<RawFetch<RhjCorporateAction[]>>;
  private readonly assetsTtlSec: number;
  private readonly pricesTtlSec: number;
  private readonly corpActionsTtlSec: number;

  constructor(opts: RobinhoodRhjClientOptions = {}) {
    this.baseUrl = (opts.baseUrl ?? RHJ_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.assetsTtlSec = opts.assetsTtlSec ?? RHJ_ASSETS_CACHE_SEC;
    this.pricesTtlSec = opts.pricesTtlSec ?? RHJ_PRICES_CACHE_SEC;
    this.corpActionsTtlSec = opts.corpActionsTtlSec ?? RHJ_CORP_ACTIONS_CACHE_SEC;
    this.assetsCache = new TtlCache(this.assetsTtlSec * 1000);
    this.priceCache = new TtlCache(this.pricesTtlSec * 1000);
    this.corpActionsCache = new TtlCache(this.corpActionsTtlSec * 1000);
  }

  private async fetchJson<T>(
    endpoint: string,
    schema: z.ZodType<T>,
  ): Promise<{ ok: true; value: RawFetch<T> } | { ok: false; statusCode?: number; error: string; observedAt: string }> {
    const observedAt = new Date().toISOString();
    let res: Response;
    try {
      res = await this.fetchImpl(endpoint, {
        headers: { Accept: "application/json", "User-Agent": "nortai/0.3" },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      return { ok: false, error: `network error: ${err instanceof Error ? err.message : String(err)}`, observedAt };
    }
    if (!res.ok) {
      return { ok: false, statusCode: res.status, error: `HTTP ${res.status} ${res.statusText}`, observedAt };
    }
    let text: string;
    try {
      text = await res.text();
    } catch (err) {
      return { ok: false, statusCode: res.status, error: `body read failed: ${err instanceof Error ? err.message : String(err)}`, observedAt };
    }
    const rawHash = keccak256(stringToBytes(text));
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(text);
    } catch (err) {
      return { ok: false, statusCode: res.status, error: `malformed JSON: ${err instanceof Error ? err.message : String(err)}`, observedAt };
    }
    const validated = schema.safeParse(parsedJson);
    if (!validated.success) {
      return {
        ok: false,
        statusCode: res.status,
        error: `schema mismatch: ${validated.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
        observedAt,
      };
    }
    return { ok: true, value: { data: validated.data, rawHash, observedAt } };
  }

  async getAssets(): Promise<FetchOutcome<RhjAsset[]>> {
    const endpoint = `${this.baseUrl}/assets`;
    const cached = this.assetsCache.get("all");
    if (cached) {
      return {
        ok: true,
        data: cached.value.data,
        endpoint,
        observedAt: cached.value.observedAt,
        rawHash: cached.value.rawHash,
        cacheWindowSec: this.assetsTtlSec,
        fromCache: true,
      };
    }
    const res = await this.fetchJson(endpoint, z.object({ assets: z.array(RhjAssetSchema) }));
    if (!res.ok) {
      return { ok: false, endpoint, observedAt: res.observedAt, cacheWindowSec: this.assetsTtlSec, statusCode: res.statusCode, error: res.error };
    }
    const entry: RawFetch<RhjAsset[]> = { data: res.value.data.assets, rawHash: res.value.rawHash, observedAt: res.value.observedAt };
    this.assetsCache.set("all", entry);
    return {
      ok: true,
      data: entry.data,
      endpoint,
      observedAt: entry.observedAt,
      rawHash: entry.rawHash,
      cacheWindowSec: this.assetsTtlSec,
      fromCache: false,
    };
  }

  async getPrice(symbol: string): Promise<FetchOutcome<RhjPriceQuote | null>> {
    const key = symbol.toUpperCase();
    const endpoint = `${this.baseUrl}/prices/${encodeURIComponent(key)}`;
    const cached = this.priceCache.get(key);
    if (cached) {
      const match = cached.value.data.find((q) => q.tokenSymbol.toUpperCase() === key) ?? null;
      return {
        ok: true,
        data: match,
        endpoint,
        observedAt: cached.value.observedAt,
        rawHash: cached.value.rawHash,
        cacheWindowSec: this.pricesTtlSec,
        fromCache: true,
      };
    }
    const res = await this.fetchJson(endpoint, z.object({ quotes: z.array(RhjPriceQuoteSchema) }));
    if (!res.ok) {
      return { ok: false, endpoint, observedAt: res.observedAt, cacheWindowSec: this.pricesTtlSec, statusCode: res.statusCode, error: res.error };
    }
    const entry: RawFetch<RhjPriceQuote[]> = { data: res.value.data.quotes, rawHash: res.value.rawHash, observedAt: res.value.observedAt };
    this.priceCache.set(key, entry);
    const match = entry.data.find((q) => q.tokenSymbol.toUpperCase() === key) ?? null;
    return {
      ok: true,
      data: match,
      endpoint,
      observedAt: entry.observedAt,
      rawHash: entry.rawHash,
      cacheWindowSec: this.pricesTtlSec,
      fromCache: false,
    };
  }

  async getCorporateActions(): Promise<FetchOutcome<RhjCorporateAction[]>> {
    const endpoint = `${this.baseUrl}/corporate-actions`;
    const cached = this.corpActionsCache.get("all");
    if (cached) {
      return {
        ok: true,
        data: cached.value.data,
        endpoint,
        observedAt: cached.value.observedAt,
        rawHash: cached.value.rawHash,
        cacheWindowSec: this.corpActionsTtlSec,
        fromCache: true,
      };
    }
    const res = await this.fetchJson(endpoint, z.object({ corpActions: z.array(RhjCorporateActionSchema) }));
    if (!res.ok) {
      return { ok: false, endpoint, observedAt: res.observedAt, cacheWindowSec: this.corpActionsTtlSec, statusCode: res.statusCode, error: res.error };
    }
    const entry: RawFetch<RhjCorporateAction[]> = { data: res.value.data.corpActions, rawHash: res.value.rawHash, observedAt: res.value.observedAt };
    this.corpActionsCache.set("all", entry);
    return {
      ok: true,
      data: entry.data,
      endpoint,
      observedAt: entry.observedAt,
      rawHash: entry.rawHash,
      cacheWindowSec: this.corpActionsTtlSec,
      fromCache: false,
    };
  }

  clearCache(): void {
    this.assetsCache.clear();
    this.priceCache.clear();
    this.corpActionsCache.clear();
  }
}
