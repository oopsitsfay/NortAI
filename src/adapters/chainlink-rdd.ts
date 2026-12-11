// Adapter for Chainlink's official Robinhood Chain feed directory.
// Handles inconsistent metadata cleanly:
//   - Distinguishes 24/5 Robinhood Tokenized Equity feeds (multiplier-adjusted)
//   - Distinguishes 24/7 Smoothed Tokenized Equity feeds (perp-derived off-hours)
//   - Flags equity feeds without an explicit "Robinhood " / tokenized label (e.g. ANT / USD)
//   - Refuses to match crypto feeds (e.g. GLD / USD with assetClass "Crypto") to Stock Tokens.
import { keccak256, stringToBytes } from "viem";
import { z } from "zod";
import { TtlCache } from "./cache.js";
import type { FetchLike, FetchOutcome } from "./robinhood-rhj.js";

export const CHAINLINK_RDD_URL = "https://reference-data-directory.vercel.app/feeds-robinhood-mainnet.json";
export const CHAINLINK_RDD_CACHE_SEC = 600;

const RawFeedSchema = z.object({
  name: z.string(),
  path: z.string().optional().default(""),
  proxyAddress: z.string().nullable().optional(),
  secondaryProxyAddress: z.string().nullable().optional(),
  contractAddress: z.string().nullable().optional(),
  decimals: z.number().int().nullable().optional(),
  heartbeat: z.number().nullable().optional(),
  threshold: z.number().nullable().optional(),
  feedCategory: z.string().nullable().optional(),
  feedType: z.string().nullable().optional(),
  svrDisplayLabel: z.string().nullable().optional(),
  docs: z
    .object({
      assetClass: z.string().nullable().optional(),
      assetSubClass: z.string().nullable().optional(),
      attributeType: z.string().nullable().optional(),
      baseAsset: z.string().nullable().optional(),
      baseAssetEntityId: z.string().nullable().optional(),
      marketHours: z.string().nullable().optional(),
      productTypeCode: z.string().nullable().optional(),
      productSubType: z.string().nullable().optional(),
      quoteAsset: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
});
export type RawChainlinkFeed = z.infer<typeof RawFeedSchema>;

export type FeedScheduleKind = "tokenized_equity_24_5" | "tokenized_equity_24_7_smoothed" | "equity_unverified_basis";

export interface MatchedStockFeed {
  symbol: string;
  name: string;
  path: string;
  proxyAddress: `0x${string}`;
  decimals: number | null;
  heartbeatSec: number | null;
  deviationThresholdPct: number | null;
  schedule: FeedScheduleKind;
  multiplierAdjusted: true | "unverified";
  svrLabel: string | null;
  marketHoursTag: string | null;
  matchReason: string;
}

/**
 * Maps a raw Chainlink RDD feed entry to a Stock Token symbol if and only if it is
 * unambiguously an equity / Robinhood tokenized-equity USD feed.
 */
export function classifyStockTokenFeed(feed: RawChainlinkFeed, knownSymbols?: Set<string>): MatchedStockFeed | null {
  const proxy = feed.proxyAddress;
  if (!proxy || !proxy.startsWith("0x")) return null;
  const docs = feed.docs ?? {};
  const name = feed.name.trim();
  const isRobinhoodNamed = /^Robinhood\s+/i.test(name);
  const is247 = feed.feedType === "247Price" || /\(24\/7\)/i.test(name) || docs.productTypeCode === "247";
  const quote = (docs.quoteAsset ?? (/\bUSD\b/i.test(name) || /-usd/i.test(feed.path) ? "USD" : "")).toUpperCase();
  if (quote && quote !== "USD") return null;

  // Exclude crypto/pegged-asset feeds that aren't explicitly Robinhood tokenized equities (e.g. GLD / USD).
  const assetClass = (docs.assetClass ?? "").toLowerCase();
  const isEquityClass = assetClass === "equity" || assetClass === "equities";
  const isEquityHours = docs.marketHours === "us_equities_24/5";
  if (!isRobinhoodNamed && !isEquityClass && !isEquityHours) return null;

  // Candidate symbol extraction: name takes precedence for "Robinhood <SYM> ...", then baseAsset (stripping "RH" prefix).
  const candidates: { sym: string; reason: string }[] = [];
  const nameMatch = /^Robinhood\s+([A-Z0-9.]+)(?:\s*\/|\s*-|\s*\()/i.exec(name);
  if (nameMatch?.[1]) candidates.push({ sym: nameMatch[1].toUpperCase(), reason: "parsed from Robinhood feed name" });
  if (docs.baseAsset) {
    const rawBase = docs.baseAsset.toUpperCase();
    if (/^RH[A-Z0-9.]+$/.test(rawBase) && isRobinhoodNamed) {
      candidates.push({ sym: rawBase.slice(2), reason: "parsed from docs.baseAsset (stripped RH prefix)" });
    }
    candidates.push({ sym: rawBase, reason: "docs.baseAsset" });
  }
  const plainNameMatch = /^([A-Z0-9.]+)\s*\/\s*USD$/i.exec(name);
  if (!isRobinhoodNamed && plainNameMatch?.[1]) {
    candidates.push({ sym: plainNameMatch[1].toUpperCase(), reason: "parsed from equity feed name" });
  }

  let picked = candidates[0];
  if (knownSymbols) {
    picked = candidates.find((c) => knownSymbols.has(c.sym));
    if (!picked) return null;
  }
  if (!picked) return null;

  let schedule: FeedScheduleKind;
  let multiplierAdjusted: true | "unverified";
  if (isRobinhoodNamed && is247) {
    schedule = "tokenized_equity_24_7_smoothed";
    multiplierAdjusted = true;
  } else if (isRobinhoodNamed || docs.productTypeCode === "primaryTokenizedPrice") {
    schedule = "tokenized_equity_24_5";
    multiplierAdjusted = true;
  } else {
    schedule = "equity_unverified_basis";
    multiplierAdjusted = "unverified";
  }

  return {
    symbol: picked.sym,
    name,
    path: feed.path,
    proxyAddress: proxy as `0x${string}`,
    decimals: feed.decimals ?? null,
    heartbeatSec: feed.heartbeat ?? null,
    deviationThresholdPct: feed.threshold ?? null,
    schedule,
    multiplierAdjusted,
    svrLabel: feed.svrDisplayLabel ?? null,
    marketHoursTag: docs.marketHours ?? null,
    matchReason: picked.reason,
  };
}

export interface ChainlinkRddOptions {
  url?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  ttlSec?: number;
}

export class ChainlinkRddClient {
  private readonly url: string;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly ttlSec: number;
  private readonly cache: TtlCache<{ data: RawChainlinkFeed[]; rawHash: string; observedAt: string }>;

  constructor(opts: ChainlinkRddOptions = {}) {
    this.url = opts.url ?? CHAINLINK_RDD_URL;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.ttlSec = opts.ttlSec ?? CHAINLINK_RDD_CACHE_SEC;
    this.cache = new TtlCache(this.ttlSec * 1000);
  }

  async getFeeds(): Promise<FetchOutcome<RawChainlinkFeed[]>> {
    const cached = this.cache.get("feeds");
    if (cached) {
      return {
        ok: true,
        data: cached.value.data,
        endpoint: this.url,
        observedAt: cached.value.observedAt,
        rawHash: cached.value.rawHash,
        cacheWindowSec: this.ttlSec,
        fromCache: true,
      };
    }
    const observedAt = new Date().toISOString();
    let res: Response;
    try {
      res = await this.fetchImpl(this.url, {
        headers: { Accept: "application/json", "User-Agent": "evidence-layer/0.1" },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      return { ok: false, endpoint: this.url, observedAt, cacheWindowSec: this.ttlSec, error: `network error: ${err instanceof Error ? err.message : String(err)}` };
    }
    if (!res.ok) {
      return { ok: false, endpoint: this.url, observedAt, cacheWindowSec: this.ttlSec, statusCode: res.status, error: `HTTP ${res.status} ${res.statusText}` };
    }
    let text: string;
    try {
      text = await res.text();
    } catch (err) {
      return { ok: false, endpoint: this.url, observedAt, cacheWindowSec: this.ttlSec, statusCode: res.status, error: `body read failed: ${err instanceof Error ? err.message : String(err)}` };
    }
    const rawHash = keccak256(stringToBytes(text));
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (err) {
      return { ok: false, endpoint: this.url, observedAt, cacheWindowSec: this.ttlSec, statusCode: res.status, error: `malformed JSON: ${err instanceof Error ? err.message : String(err)}` };
    }
    const parsed = z.array(RawFeedSchema).safeParse(json);
    if (!parsed.success) {
      return {
        ok: false,
        endpoint: this.url,
        observedAt,
        cacheWindowSec: this.ttlSec,
        statusCode: res.status,
        error: `schema mismatch: ${parsed.error.issues[0]?.message ?? "invalid feed directory"}`,
      };
    }
    this.cache.set("feeds", { data: parsed.data, rawHash, observedAt });
    return {
      ok: true,
      data: parsed.data,
      endpoint: this.url,
      observedAt,
      rawHash,
      cacheWindowSec: this.ttlSec,
      fromCache: false,
    };
  }

  /** Returns all Stock Token feeds grouped by uppercase symbol. */
  async getStockFeedsBySymbol(knownSymbols?: Set<string>): Promise<FetchOutcome<Map<string, MatchedStockFeed[]>>> {
    const res = await this.getFeeds();
    if (!res.ok) return res;
    const map = new Map<string, MatchedStockFeed[]>();
    for (const raw of res.data) {
      const m = classifyStockTokenFeed(raw, knownSymbols);
      if (!m) continue;
      const list = map.get(m.symbol) ?? [];
      list.push(m);
      map.set(m.symbol, list);
    }
    // Deterministic ordering: 24/5 primary first, then 24/7 smoothed, then unverified.
    const rank: Record<FeedScheduleKind, number> = {
      tokenized_equity_24_5: 0,
      tokenized_equity_24_7_smoothed: 1,
      equity_unverified_basis: 2,
    };
    for (const list of map.values()) {
      list.sort((a, b) => rank[a.schedule] - rank[b.schedule] || a.name.localeCompare(b.name));
    }
    return { ...res, data: map };
  }

  clearCache(): void {
    this.cache.clear();
  }
}
