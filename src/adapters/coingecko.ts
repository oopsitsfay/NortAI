// CoinGecko API adapter for the stock token council.
// Reads the key from COINGECKO_API_KEY (never logged, never put in URLs or records). COINGECKO_API_PLAN picks
// the base URL and header: "pro" (default, Analyst and paid plans) uses pro-api.coingecko.com with
// x-cg-pro-api-key; "demo" uses api.coingecko.com with x-cg-demo-api-key.
// Like the Robinhood adapter, every response's exact bytes are hashed (keccak256) so the council's record
// can say precisely which data each agent read.
import { keccak256, stringToBytes } from "viem";
import { z } from "zod";
import { TtlCache } from "./cache";
import type { FetchLike, FetchOutcome } from "./robinhood-rhj";

export const COINGECKO_PRO_BASE_URL = "https://pro-api.coingecko.com/api/v3";
export const COINGECKO_DEMO_BASE_URL = "https://api.coingecko.com/api/v3";

/** CoinGecko category ids for stock tokens. */
export const CATEGORY_XSTOCKS = "xstocks-ecosystem";
export const CATEGORY_ROBINHOOD_CHAIN_STOCKS = "robinhood-chain-stocks-ecosystem";
/** CoinGecko onchain network id for Solana. */
export const ONCHAIN_NETWORK_SOLANA = "solana";
/** CoinGecko asset platform id for Solana (used in /coins/list?include_platform=true). */
export const PLATFORM_SOLANA = "solana";

export const COINGECKO_MARKETS_CACHE_SEC = 60;
export const COINGECKO_ONCHAIN_CACHE_SEC = 30;
export const COINGECKO_COIN_LIST_CACHE_SEC = 6 * 3600;
/** When CoinGecko errors or rate-limits, the last good copy is served for up to this long, marked stale. */
export const COINGECKO_MAX_STALE_SEC = 30 * 60;

const num = z.number().nullable().optional();

export const CgMarketSchema = z.object({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  current_price: num,
  market_cap: num,
  total_volume: num,
  price_change_percentage_24h: num,
  last_updated: z.string().nullable().optional(),
});
export type CgMarket = z.infer<typeof CgMarketSchema>;

const CgCoinListSchema = z.array(
  z.object({
    id: z.string(),
    symbol: z.string(),
    name: z.string(),
    platforms: z.record(z.string(), z.string().nullable()).optional(),
  }),
);

const strMap = z.record(z.string(), z.string().nullable()).optional();
const CgOnchainPriceSchema = z.object({
  data: z.object({
    attributes: z.object({
      token_prices: z.record(z.string(), z.string().nullable()),
      market_cap_usd: strMap,
      h24_volume_usd: strMap,
      total_reserve_in_usd: strMap,
      last_trade_timestamp: z.record(z.string(), z.union([z.string(), z.number()]).nullable()).optional(),
    }),
  }),
});

export interface OnchainTokenQuote {
  price_usd: number | null;
  volume_24h_usd: number | null;
  total_reserve_usd: number | null;
  last_trade_at: string | null;
}

export interface CoinGeckoClientOptions {
  apiKey?: string;
  plan?: "pro" | "demo";
  baseUrl?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  /** Wait before the one retry on HTTP 429 or 5xx (default 700 ms). */
  retryDelayMs?: number;
}

interface RawFetch<T> {
  data: T;
  rawHash: string;
  observedAt: string;
}

function toNum(v: string | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toIso(v: string | number | null | undefined): string | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (Number.isFinite(n)) return new Date(n < 1e12 ? n * 1000 : n).toISOString();
  const t = Date.parse(String(v));
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export class CoinGeckoClient {
  readonly plan: "pro" | "demo";
  readonly baseUrl: string;
  readonly enabled: boolean;
  private readonly apiKey: string | undefined;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly retryDelayMs: number;
  private readonly marketsCache = new TtlCache<RawFetch<CgMarket[]>>(COINGECKO_MARKETS_CACHE_SEC * 1000);
  private readonly coinListCache = new TtlCache<RawFetch<z.infer<typeof CgCoinListSchema>>>(COINGECKO_COIN_LIST_CACHE_SEC * 1000);
  private readonly onchainCache = new TtlCache<RawFetch<Record<string, OnchainTokenQuote>>>(COINGECKO_ONCHAIN_CACHE_SEC * 1000);
  private readonly pathCaches = new Map<number, TtlCache<RawFetch<unknown>>>();

  constructor(opts: CoinGeckoClientOptions = {}) {
    this.apiKey = opts.apiKey ?? (process.env.COINGECKO_API_KEY || undefined);
    const envPlan = (process.env.COINGECKO_API_PLAN ?? "").toLowerCase();
    this.plan = opts.plan ?? (envPlan === "demo" ? "demo" : "pro");
    this.baseUrl = (opts.baseUrl ?? (this.plan === "demo" ? COINGECKO_DEMO_BASE_URL : COINGECKO_PRO_BASE_URL)).replace(/\/+$/, "");
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.retryDelayMs = opts.retryDelayMs ?? 700;
    this.enabled = Boolean(this.apiKey);
  }

  private async fetchJson<T>(
    endpoint: string,
    schema: z.ZodType<T>,
  ): Promise<{ ok: true; value: RawFetch<T> } | { ok: false; statusCode?: number; error: string; observedAt: string }> {
    const observedAt = new Date().toISOString();
    if (!this.apiKey) return { ok: false, error: "COINGECKO_API_KEY is not configured", observedAt };
    let res: Response;
    try {
      res = await this.fetchImpl(endpoint, {
        headers: {
          Accept: "application/json",
          "User-Agent": "nortai/0.3",
          [this.plan === "demo" ? "x-cg-demo-api-key" : "x-cg-pro-api-key"]: this.apiKey,
        },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      return { ok: false, error: `network error: ${err instanceof Error ? err.message : String(err)}`, observedAt };
    }
    if (!res.ok) return { ok: false, statusCode: res.status, error: `HTTP ${res.status}`, observedAt };
    let text: string;
    try {
      text = await res.text();
    } catch (err) {
      return { ok: false, statusCode: res.status, error: `body read failed: ${err instanceof Error ? err.message : String(err)}`, observedAt };
    }
    const rawHash = keccak256(stringToBytes(text));
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, statusCode: res.status, error: "malformed JSON", observedAt };
    }
    const validated = schema.safeParse(parsed);
    if (!validated.success) {
      return {
        ok: false,
        statusCode: res.status,
        error: `schema mismatch: ${validated.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
        observedAt,
      };
    }
    return { ok: true, value: { data: validated.data, rawHash, observedAt } };
  }

  private async cached<T, R>(
    cache: TtlCache<RawFetch<T>>,
    key: string,
    endpoint: string,
    schema: z.ZodType<R>,
    map: (raw: R) => T,
    cacheWindowSec: number,
  ): Promise<FetchOutcome<T>> {
    const hit = cache.get(key);
    if (hit) {
      return { ok: true, data: hit.value.data, endpoint, observedAt: hit.value.observedAt, rawHash: hit.value.rawHash, cacheWindowSec, fromCache: true };
    }
    let res = await this.fetchJson(endpoint, schema);
    // One quick retry on rate limits and server errors.
    if (!res.ok && (res.statusCode === 429 || (res.statusCode ?? 0) >= 500)) {
      await new Promise((r) => setTimeout(r, this.retryDelayMs));
      res = await this.fetchJson(endpoint, schema);
    }
    if (!res.ok) {
      const old = cache.getStale(key);
      if (old && Date.now() - old.fetchedAtMs < COINGECKO_MAX_STALE_SEC * 1000) {
        return {
          ok: true,
          data: old.value.data,
          endpoint,
          observedAt: old.value.observedAt,
          rawHash: old.value.rawHash,
          cacheWindowSec,
          fromCache: true,
          stale: true,
          staleReason: res.error,
        };
      }
      return { ok: false, endpoint, observedAt: res.observedAt, cacheWindowSec, statusCode: res.statusCode, error: res.error };
    }
    const entry: RawFetch<T> = { data: map(res.value.data), rawHash: res.value.rawHash, observedAt: res.value.observedAt };
    cache.set(key, entry);
    return { ok: true, data: entry.data, endpoint, observedAt: entry.observedAt, rawHash: entry.rawHash, cacheWindowSec, fromCache: false };
  }

  /** GET /coins/markets for one category (prices, volume, market cap, last update) in USD. */
  getCategoryMarkets(category: string): Promise<FetchOutcome<CgMarket[]>> {
    const endpoint = `${this.baseUrl}/coins/markets?vs_currency=usd&category=${encodeURIComponent(category)}&per_page=250&page=1`;
    return this.cached(this.marketsCache, category, endpoint, z.array(CgMarketSchema), (d) => d, COINGECKO_MARKETS_CACHE_SEC);
  }

  /** Contract addresses on one platform for the given coin ids, from GET /coins/list?include_platform=true. */
  async getPlatformAddresses(platform: string, coinIds: string[]): Promise<FetchOutcome<Record<string, string>>> {
    const endpoint = `${this.baseUrl}/coins/list?include_platform=true`;
    const list = await this.cached(this.coinListCache, "all", endpoint, CgCoinListSchema, (d) => d, COINGECKO_COIN_LIST_CACHE_SEC);
    if (!list.ok) return list;
    const want = new Set(coinIds);
    const out: Record<string, string> = {};
    for (const c of list.data) {
      const addr = c.platforms?.[platform];
      if (want.has(c.id) && addr) out[c.id] = addr;
    }
    return { ...list, data: out };
  }

  /** GET /onchain/simple/networks/{network}/token_price/{addresses} with volume and pool reserve totals. */
  getOnchainTokenPrices(network: string, addresses: string[]): Promise<FetchOutcome<Record<string, OnchainTokenQuote>>> {
    const sorted = [...new Set(addresses)].sort().slice(0, 100);
    const endpoint =
      `${this.baseUrl}/onchain/simple/networks/${encodeURIComponent(network)}/token_price/${sorted.map(encodeURIComponent).join(",")}` +
      "?include_24hr_vol=true&include_total_reserve_in_usd=true";
    return this.cached(
      this.onchainCache,
      `${network}:${sorted.join(",")}`,
      endpoint,
      CgOnchainPriceSchema,
      (raw) => {
        const a = raw.data.attributes;
        const out: Record<string, OnchainTokenQuote> = {};
        for (const addr of Object.keys(a.token_prices)) {
          out[addr] = {
            price_usd: toNum(a.token_prices[addr]),
            volume_24h_usd: toNum(a.h24_volume_usd?.[addr]),
            total_reserve_usd: toNum(a.total_reserve_in_usd?.[addr]),
            last_trade_at: toIso(a.last_trade_timestamp?.[addr]),
          };
        }
        return out;
      },
      COINGECKO_ONCHAIN_CACHE_SEC,
    );
  }

  /**
   * Any other read-only CoinGecko GET (market radar: movers, meme coins, trending pools, pool trades).
   * `path` starts with "/" and is appended to the base URL; results are cached for `cacheSec`.
   */
  getPath<R, T>(path: string, schema: z.ZodType<R>, map: (raw: R) => T, cacheSec: number): Promise<FetchOutcome<T>> {
    let cache = this.pathCaches.get(cacheSec) as TtlCache<RawFetch<T>> | undefined;
    if (!cache) {
      cache = new TtlCache<RawFetch<T>>(cacheSec * 1000);
      this.pathCaches.set(cacheSec, cache as TtlCache<RawFetch<unknown>>);
    }
    return this.cached(cache, path, `${this.baseUrl}${path}`, schema, map, cacheSec);
  }

  clearCache(): void {
    this.pathCaches.forEach((c) => c.clear());
    this.marketsCache.clear();
    this.coinListCache.clear();
    this.onchainCache.clear();
  }
}
