// Market radar: what moves beyond stock tokens. Top gainers and losers, meme coins and the hottest
// Solana pools, read from CoinGecko, plus nortAI's brief: the four agents each say what they see, and
// the super agent sums it up in one line. The brief is fixed rules, so the same data always gives the
// same brief; an AI rewrite is optional, labelled, and hashed with its input.
import { keccak256, stringToBytes } from "viem";
import { z } from "zod";
import type { ChatModel } from "../adapters/ai-summary";
import type { CoinGeckoClient } from "../adapters/coingecko";
import type { FetchOutcome } from "../adapters/robinhood-rhj";
import type { KvStore } from "../store/kv";

export const RADAR_SCHEMA = "nortai/market-radar@0.1";
export const RADAR_RULES_VERSION = "radar-rules@1.0.0";

export type BriefTone = "clear" | "caution" | "problem" | "info";
export type BriefAgent = "price" | "peg" | "liquidity" | "market" | "super";

export interface Mover {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  price_usd: number | null;
  change_24h_pct: number | null;
  volume_24h_usd: number | null;
  rank: number | null;
}

export interface MemeCoin extends Mover {
  change_1h_pct: number | null;
  market_cap_usd: number | null;
  /** Last 7 days of hourly prices, thinned to about 42 points. */
  sparkline: number[];
}

export interface TxCount {
  buys: number;
  sells: number;
}

export interface HotPool {
  address: string;
  name: string;
  dex: string | null;
  base_symbol: string;
  base_image: string | null;
  price_usd: number | null;
  change_pct: { m5: number | null; h1: number | null; h24: number | null };
  reserve_usd: number | null;
  volume_usd: { m5: number | null; h1: number | null; h24: number | null };
  txns: { m5: TxCount; h1: TxCount; h24: TxCount };
  fdv_usd: number | null;
  created_at: string | null;
  /** The base token's contract address, when CoinGecko says which token it is. */
  base_address?: string | null;
}

export interface PoolTrade {
  tx_hash: string;
  at: string;
  kind: "buy" | "sell";
  volume_usd: number | null;
  price_usd: number | null;
  trader: string;
}

/** One candle: time (unix seconds, period start), open, high, low, close, and volume in USD when known. */
export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number | null;
}

export interface BriefItem {
  agent: BriefAgent;
  tone: BriefTone;
  title: string;
  detail: string;
  /** What the item is about, so the page can point at it. */
  ref: { kind: "coin" | "pool" | "section"; id: string } | null;
}

export interface RadarSource {
  name: string;
  endpoint: string;
  observed_at: string;
  raw_hash: string | null;
  ok: boolean;
  error?: string;
  /** True when CoinGecko failed and nortAI served its last good copy instead. */
  stale?: boolean;
}

export interface RadarBrief {
  headline: string;
  mood: "risk_on" | "risk_off" | "mixed" | "quiet";
  items: BriefItem[];
  ai: { text: string; provider: string; model: string; input_hash: string; text_hash: string } | null;
  ai_note: string | null;
}

export interface MarketRadar {
  schema: typeof RADAR_SCHEMA;
  rules_version: typeof RADAR_RULES_VERSION;
  checked_at: string;
  gainers: Mover[];
  losers: Mover[];
  memes: MemeCoin[];
  pools: HotPool[];
  brief: RadarBrief;
  sources: RadarSource[];
  /** keccak256 of the sources' raw hashes, in order: one value that pins every input. */
  input_hash: string;
  /** True when any section is an older copy because CoinGecko didn't answer. */
  stale: boolean;
  /** How gainers and losers were picked: CoinGecko's own list, or nortAI's fallback from the top 250 coins. */
  movers_method: "coingecko_top_gainers_losers" | "computed_from_top_250";
}

/* ------------------------------------------------------------------ parsing */

const n = z.number().nullable().optional();
const s = z.string().nullable().optional();

const MoverSchema = z.object({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  image: s,
  market_cap_rank: n,
  usd: n,
  usd_24h_vol: n,
  usd_24h_change: n,
});
const MoversSchema = z.object({ top_gainers: z.array(MoverSchema), top_losers: z.array(MoverSchema) });

const MemeSchema = z.array(
  z.object({
    id: z.string(),
    symbol: z.string(),
    name: z.string(),
    image: s,
    current_price: n,
    market_cap: n,
    market_cap_rank: n,
    total_volume: n,
    price_change_percentage_24h_in_currency: n,
    price_change_percentage_1h_in_currency: n,
    price_change_percentage_24h: n,
    sparkline_in_7d: z.object({ price: z.array(z.number().nullable()) }).nullable().optional(),
  }),
);

const strNum = z.union([z.string(), z.number()]).nullable().optional();
const TxSchema = z.object({ buys: z.number().optional(), sells: z.number().optional() }).optional();
export const PoolsSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      attributes: z.object({
        address: z.string(),
        name: z.string(),
        base_token_price_usd: strNum,
        fdv_usd: strNum,
        pool_created_at: s,
        reserve_in_usd: strNum,
        price_change_percentage: z.record(z.string(), strNum).optional(),
        volume_usd: z.record(z.string(), strNum).optional(),
        transactions: z.record(z.string(), TxSchema).optional(),
      }),
      relationships: z
        .object({
          base_token: z.object({ data: z.object({ id: z.string() }).nullable() }).optional(),
          dex: z.object({ data: z.object({ id: z.string() }).nullable() }).optional(),
        })
        .optional(),
    }),
  ),
  included: z
    .array(z.object({ id: z.string(), type: z.string(), attributes: z.record(z.string(), z.unknown()).optional() }))
    .optional(),
});

export const TradesSchema = z.object({
  data: z.array(
    z.object({
      attributes: z.object({
        tx_hash: z.string(),
        block_timestamp: z.string(),
        kind: z.string(),
        volume_in_usd: strNum,
        price_to_in_usd: strNum,
        price_from_in_usd: strNum,
        tx_from_address: z.string(),
      }),
    }),
  ),
});

const PoolOhlcvSchema = z.object({
  data: z.object({ attributes: z.object({ ohlcv_list: z.array(z.array(z.number())) }) }),
});
const CoinOhlcSchema = z.array(z.array(z.number()));

export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : null;
}

function thin(points: (number | null)[], target = 42): number[] {
  const clean = points.filter((p): p is number => typeof p === "number" && Number.isFinite(p));
  if (clean.length <= target) return clean;
  const step = (clean.length - 1) / (target - 1);
  return Array.from({ length: target }, (_, i) => clean[Math.round(i * step)] as number);
}

/** Top 250 coins by market cap, used to work out gainers and losers when the dedicated endpoint isn't available. */
const MarketsSchema = z.array(
  z.object({
    id: z.string(),
    symbol: z.string(),
    name: z.string(),
    image: s,
    current_price: n,
    total_volume: n,
    market_cap_rank: n,
    price_change_percentage_24h: n,
  }),
);

/** Gainers and losers from a market list. Coins under $1M of daily volume are left out, like CoinGecko's own list. */
export function moversFromMarkets(rows: z.infer<typeof MarketsSchema>, count = 10): { gainers: Mover[]; losers: Mover[] } {
  const list: Mover[] = rows
    .filter((r) => r.price_change_percentage_24h != null && (r.total_volume ?? 0) >= 1_000_000)
    .map((r) => ({
      id: r.id,
      symbol: r.symbol.toUpperCase(),
      name: r.name,
      image: r.image ?? null,
      price_usd: r.current_price ?? null,
      change_24h_pct: r.price_change_percentage_24h ?? null,
      volume_24h_usd: r.total_volume ?? null,
      rank: r.market_cap_rank ?? null,
    }));
  const byChange = [...list].sort((a, b) => b.change_24h_pct! - a.change_24h_pct!);
  return {
    gainers: byChange.filter((m) => m.change_24h_pct! > 0).slice(0, count),
    losers: byChange.filter((m) => m.change_24h_pct! < 0).reverse().slice(0, count),
  };
}

function toMover(m: z.infer<typeof MoverSchema>): Mover {
  return {
    id: m.id,
    symbol: m.symbol.toUpperCase(),
    name: m.name,
    image: m.image ?? null,
    price_usd: m.usd ?? null,
    change_24h_pct: m.usd_24h_change ?? null,
    volume_24h_usd: m.usd_24h_vol ?? null,
    rank: m.market_cap_rank ?? null,
  };
}

function tx(v: z.infer<typeof TxSchema>): TxCount {
  return { buys: v?.buys ?? 0, sells: v?.sells ?? 0 };
}

/** Newest trades first. CoinGecko returns up to 300 trades from the last 24 hours. */
export function parseTrades(raw: z.infer<typeof TradesSchema>): PoolTrade[] {
  return raw.data.map((t) => {
    const a = t.attributes;
    const kind = a.kind === "sell" ? "sell" : "buy";
    return {
      tx_hash: a.tx_hash,
      at: a.block_timestamp,
      kind,
      volume_usd: num(a.volume_in_usd),
      price_usd: num(kind === "buy" ? a.price_to_in_usd : a.price_from_in_usd),
      trader: a.tx_from_address,
    };
  });
}

export function parsePools(raw: z.infer<typeof PoolsSchema>): HotPool[] {
  const tokens = new Map<string, Record<string, unknown>>();
  for (const inc of raw.included ?? []) if (inc.type === "token") tokens.set(inc.id, inc.attributes ?? {});
  return raw.data.map((p) => {
    const a = p.attributes;
    const baseId = p.relationships?.base_token?.data?.id ?? "";
    const base = tokens.get(baseId) ?? {};
    const pc = a.price_change_percentage ?? {};
    const vol = a.volume_usd ?? {};
    const t = a.transactions ?? {};
    return {
      address: a.address,
      name: a.name,
      dex: p.relationships?.dex?.data?.id ?? null,
      base_symbol: typeof base.symbol === "string" ? base.symbol : a.name.split(" / ")[0] ?? a.name,
      base_image: typeof base.image_url === "string" && base.image_url.startsWith("http") ? base.image_url : null,
      price_usd: num(a.base_token_price_usd),
      change_pct: { m5: num(pc.m5), h1: num(pc.h1), h24: num(pc.h24) },
      reserve_usd: num(a.reserve_in_usd),
      volume_usd: { m5: num(vol.m5), h1: num(vol.h1), h24: num(vol.h24) },
      txns: { m5: tx(t.m5), h1: tx(t.h1), h24: tx(t.h24) },
      fdv_usd: num(a.fdv_usd),
      created_at: a.pool_created_at ?? null,
      base_address: baseId.includes("_") ? baseId.slice(baseId.indexOf("_") + 1) : null,
    };
  });
}

/* --------------------------------------------------------------- the brief */

export const RADAR_THRESHOLDS = {
  /** 24h volume over this many times the pool's reserve: the pool is thin for the trading it sees. */
  turnoverCaution: 15,
  turnoverProblem: 60,
  /** Pool reserve under this is a problem whatever the volume. */
  reserveProblemUsd: 25_000,
  /** A 24h mover on less volume than this is easy to push around. */
  moverThinVolumeUsd: 1_000_000,
  /** Pools younger than this count as new. */
  newPoolHours: 48,
} as const;

export function money(v: number | null): string {
  if (v === null) return "an unknown amount";
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(0)}k`;
  return `$${v.toFixed(0)}`;
}

export function pct(v: number | null): string {
  if (v === null) return "an unknown amount";
  const r = Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
  return `${v > 0 ? "+" : ""}${r}%`;
}

/** The four agents and nortAI on the radar data. Pure: no clock except `nowMs`, no network. */
export function buildBrief(
  input: { gainers: Mover[]; losers: Mover[]; memes: MemeCoin[]; pools: HotPool[] },
  nowMs: number,
): Omit<RadarBrief, "ai" | "ai_note"> {
  const T = RADAR_THRESHOLDS;
  const items: BriefItem[] = [];
  const { gainers, losers, memes, pools } = input;

  // Price agent: the biggest moves, and whether there's volume behind them.
  const g = gainers[0];
  if (g) {
    const thinVol = (g.volume_24h_usd ?? 0) < T.moverThinVolumeUsd;
    items.push({
      agent: "price",
      tone: thinVol ? "caution" : "info",
      title: `${g.symbol} leads gainers, ${pct(g.change_24h_pct)} in 24h`,
      detail: thinVol
        ? `Only ${money(g.volume_24h_usd)} traded behind it, so a few trades can move it.`
        : `${money(g.volume_24h_usd)} traded behind the move.`,
      ref: { kind: "coin", id: g.id },
    });
  }
  const l = losers[0];
  if (l) {
    items.push({
      agent: "price",
      tone: (l.change_24h_pct ?? 0) <= -30 ? "problem" : "caution",
      title: `${l.symbol} drops most, ${pct(l.change_24h_pct)} in 24h`,
      detail: `${money(l.volume_24h_usd)} traded as it fell.`,
      ref: { kind: "coin", id: l.id },
    });
  }

  // Liquidity agent: pools trading far beyond what they hold.
  const withTurnover = pools
    .map((p) => ({ p, turn: p.reserve_usd && p.volume_usd.h24 ? p.volume_usd.h24 / p.reserve_usd : null }))
    .filter((x) => x.turn !== null) as { p: HotPool; turn: number }[];
  const hot = [...withTurnover].sort((a, b) => b.turn - a.turn)[0];
  if (hot && hot.turn >= T.turnoverCaution) {
    items.push({
      agent: "liquidity",
      tone: hot.turn >= T.turnoverProblem ? "problem" : "caution",
      title: `${hot.p.name} turned over ${Math.round(hot.turn)}× its pool`,
      detail: `${money(hot.p.volume_usd.h24)} traded in 24h against ${money(hot.p.reserve_usd)} in the pool. Big orders will move the price.`,
      ref: { kind: "pool", id: hot.p.address },
    });
  }
  const thinPools = pools.filter((p) => p.reserve_usd !== null && p.reserve_usd < T.reserveProblemUsd);
  if (thinPools.length) {
    items.push({
      agent: "liquidity",
      tone: "problem",
      title: `${thinPools.length} hot pool${thinPools.length > 1 ? "s hold" : " holds"} under ${money(T.reserveProblemUsd)}`,
      detail: `${thinPools.map((p) => p.base_symbol).slice(0, 4).join(", ")}: too shallow for any real size.`,
      ref: { kind: "pool", id: thinPools[0]!.address },
    });
  }
  const deepest = [...pools].sort((a, b) => (b.reserve_usd ?? 0) - (a.reserve_usd ?? 0))[0];
  if (deepest && deepest.reserve_usd) {
    items.push({
      agent: "liquidity",
      tone: "clear",
      title: `Deepest hot pool: ${deepest.name}`,
      detail: `${money(deepest.reserve_usd)} in the pool, ${money(deepest.volume_usd.h24)} traded in 24h.`,
      ref: { kind: "pool", id: deepest.address },
    });
  }

  // Market agent: who's pushing right now, and how new the action is.
  const b5 = pools.reduce((acc, p) => acc + p.txns.m5.buys, 0);
  const s5 = pools.reduce((acc, p) => acc + p.txns.m5.sells, 0);
  if (b5 + s5 > 0) {
    const ratio = b5 / Math.max(1, s5);
    const lead = ratio >= 1.15 ? "Buyers lead" : ratio <= 0.87 ? "Sellers lead" : "Buyers and sellers are even";
    items.push({
      agent: "market",
      tone: "info",
      title: `${lead} in the hot pools`,
      detail: `${b5.toLocaleString("en-US")} buys and ${s5.toLocaleString("en-US")} sells in the last 5 minutes across ${pools.length} pools.`,
      ref: { kind: "section", id: "pools" },
    });
  }
  const fresh = pools.filter((p) => p.created_at && nowMs - Date.parse(p.created_at) < T.newPoolHours * 3600_000);
  if (fresh.length) {
    items.push({
      agent: "market",
      tone: fresh.length >= pools.length / 2 ? "caution" : "info",
      title: `${fresh.length} of ${pools.length} hot pools are under ${T.newPoolHours} hours old`,
      detail: "New pools have little history, so their prices swing hardest.",
      ref: { kind: "section", id: "pools" },
    });
  }
  const memesUp = memes.filter((m) => (m.change_24h_pct ?? 0) > 0).length;
  if (memes.length) {
    const best = [...memes].sort((a, b) => (b.change_1h_pct ?? -1e9) - (a.change_1h_pct ?? -1e9))[0];
    items.push({
      agent: "market",
      tone: "info",
      title: `${memesUp} of ${memes.length} top meme coins are up today`,
      detail: best ? `Fastest this hour: ${best.symbol} at ${pct(best.change_1h_pct)}.` : "",
      ref: { kind: "section", id: "memes" },
    });
  }

  // nortAI: one line from everything above.
  const memeShare = memes.length ? memesUp / memes.length : 0.5;
  const buyShare = b5 + s5 ? b5 / (b5 + s5) : 0.5;
  const risky = items.filter((i) => i.tone === "problem").length;
  const score = (memeShare - 0.5) + (buyShare - 0.5);
  const mood: RadarBrief["mood"] =
    !memes.length && !pools.length ? "quiet" : score > 0.12 ? "risk_on" : score < -0.12 ? "risk_off" : "mixed";
  const moodText = { risk_on: "Risk is on", risk_off: "Risk is off", mixed: "The market is mixed", quiet: "It's quiet" }[mood];
  const headline =
    mood === "quiet"
      ? "No market data came back, so nortAI has nothing to brief on."
      : `${moodText}: ${memesUp} of ${memes.length} meme coins up and ${Math.round(buyShare * 100)}% of hot-pool trades are buys` +
        (risky ? `${mood === "risk_on" ? ", but" : ", and"} ${risky} warning${risky > 1 ? "s" : ""} on thin liquidity or sharp drops.` : ".");
  items.unshift({ agent: "super", tone: risky ? "caution" : "info", title: headline, detail: "", ref: null });

  return { headline, mood, items };
}

export const RADAR_SYSTEM_PROMPT = `You are nortAI, the super agent of a crypto market council. Four agents (price, peg, liquidity, market) wrote a brief from CoinGecko data.
Rewrite the brief for a trader in plain English.
Strict rules:
- Use ONLY the facts in the JSON input. Never invent numbers, names or times.
- Lead with the overall mood, then the biggest risk, then the standout moves.
- Never recommend buying, selling or holding anything, and never call anything safe.
- 3 to 4 short sentences, no lists, no headings.`;

/* ------------------------------------------------------------------ runner */

export class MarketRadarService {
  constructor(
    private readonly cg: CoinGeckoClient,
    private readonly chat?: ChatModel,
    /** Shared store so every server instance reuses one radar for a minute instead of each calling CoinGecko. */
    private readonly kv?: KvStore,
  ) {}

  get enabled(): boolean {
    return this.cg.enabled;
  }

  async run(opts: { ai?: boolean } = {}): Promise<MarketRadar> {
    // Only share through Redis: an in-memory store adds nothing over CoinGecko's own caches.
    const shared = this.kv && this.kv.kind !== "memory" ? this.kv : null;
    const key = `nortai:radar:${opts.ai ? "ai" : "rules"}`;
    if (shared) {
      const hit = await shared.get<MarketRadar>(key).catch(() => null);
      if (hit) return hit;
    }
    const radar = await this.build(opts);
    if (shared && !radar.stale) await shared.set(key, radar, { ttlSec: 60 }).catch(() => undefined);
    return radar;
  }

  private async build(opts: { ai?: boolean }): Promise<MarketRadar> {
    const checkedAt = new Date().toISOString();
    const [moversDirect, memes, pools] = await Promise.all([
      this.cg.getPath("/coins/top_gainers_losers?vs_currency=usd&duration=24h&top_coins=1000", MoversSchema, (r) => ({
        gainers: r.top_gainers.slice(0, 10).map(toMover),
        losers: r.top_losers.slice(0, 10).map(toMover),
      }), 120),
      this.cg.getPath(
        "/coins/markets?vs_currency=usd&category=meme-token&order=market_cap_desc&per_page=12&page=1&sparkline=true&price_change_percentage=1h,24h",
        MemeSchema,
        (r): MemeCoin[] =>
          r.map((m) => ({
            id: m.id,
            symbol: m.symbol.toUpperCase(),
            name: m.name,
            image: m.image ?? null,
            price_usd: m.current_price ?? null,
            change_24h_pct: m.price_change_percentage_24h_in_currency ?? m.price_change_percentage_24h ?? null,
            change_1h_pct: m.price_change_percentage_1h_in_currency ?? null,
            volume_24h_usd: m.total_volume ?? null,
            market_cap_usd: m.market_cap ?? null,
            rank: m.market_cap_rank ?? null,
            sparkline: thin(m.sparkline_in_7d?.price ?? []),
          })),
        120,
      ),
      this.cg.getPath("/onchain/networks/solana/trending_pools?page=1&include=base_token,dex", PoolsSchema, (r) => parsePools(r).slice(0, 12), 60),
    ]);

    // The dedicated gainers/losers endpoint is on paid plans only; otherwise work it out from the top 250 coins.
    let movers: FetchOutcome<{ gainers: Mover[]; losers: Mover[] }> = moversDirect;
    let moversMethod: MarketRadar["movers_method"] = "coingecko_top_gainers_losers";
    if (!moversDirect.ok) {
      movers = await this.cg.getPath(
        "/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&price_change_percentage=24h",
        MarketsSchema,
        (r) => moversFromMarkets(r),
        120,
      );
      moversMethod = "computed_from_top_250";
    }

    const src = (name: string, o: FetchOutcome<unknown>): RadarSource => ({
      name,
      endpoint: o.endpoint.replace(/^https?:\/\/[^/]+\/api\/v3/, ""),
      observed_at: o.observedAt,
      raw_hash: o.ok ? o.rawHash : null,
      ok: o.ok,
      ...(o.ok ? (o.stale ? { stale: true } : {}) : { error: o.error }),
    });
    const sources = [
      src(moversMethod === "coingecko_top_gainers_losers" ? "CoinGecko · top gainers and losers" : "CoinGecko · top 250 coins (gainers and losers worked out by nortAI)", movers),
      src("CoinGecko · meme coins", memes),
      src("CoinGecko · Solana trending pools", pools),
    ];
    const data = {
      gainers: movers.ok ? movers.data.gainers : [],
      losers: movers.ok ? movers.data.losers : [],
      memes: memes.ok ? memes.data : [],
      pools: pools.ok ? pools.data : [],
    };
    const base = buildBrief(data, Date.parse(checkedAt));

    let ai: RadarBrief["ai"] = null;
    let aiNote: string | null = null;
    if (!opts.ai) aiNote = null;
    else if (!this.chat?.enabled) aiNote = "Written by nortAI's rules. Add an AI model on the server for a written version.";
    else {
      const user = `Brief:\n${JSON.stringify(base.items.map((i) => ({ agent: i.agent, tone: i.tone, title: i.title, detail: i.detail })))}`;
      try {
        const r = await this.chat.complete(RADAR_SYSTEM_PROMPT, user, { maxTokens: 260 });
        ai = {
          text: r.text,
          provider: this.chat.provider,
          model: r.model || this.chat.model,
          input_hash: r.input_hash,
          text_hash: r.text_hash,
        };
      } catch {
        aiNote = "The AI model didn't answer, so this is nortAI's rule-written brief.";
      }
    }

    return {
      schema: RADAR_SCHEMA,
      rules_version: RADAR_RULES_VERSION,
      checked_at: checkedAt,
      ...data,
      brief: { ...base, ai, ai_note: aiNote },
      sources,
      input_hash: keccak256(stringToBytes(sources.map((x) => x.raw_hash ?? "0x").join("|"))),
      stale: sources.some((x) => x.stale),
      movers_method: moversMethod,
    };
  }

  async trades(address: string, network = "solana", limit = 40): Promise<FetchOutcome<PoolTrade[]>> {
    return this.cg.getPath(
      `/onchain/networks/${encodeURIComponent(network)}/pools/${encodeURIComponent(address)}/trades`,
      TradesSchema,
      (r): PoolTrade[] => parseTrades(r).slice(0, limit),
      8,
    );
  }

  /** Hourly candles with USD volume for one Solana pool, oldest first. */
  async poolCandles(address: string, hours = 48, network = "solana"): Promise<FetchOutcome<Candle[]>> {
    const limit = Math.max(6, Math.min(200, hours));
    return this.cg.getPath(
      `/onchain/networks/${encodeURIComponent(network)}/pools/${encodeURIComponent(address)}/ohlcv/hour?aggregate=1&limit=${limit}&currency=usd`,
      PoolOhlcvSchema,
      (r): Candle[] =>
        r.data.attributes.ohlcv_list
          .filter((x) => x.length >= 6)
          .map(([t, o, h, l, c, v]) => ({ t: t!, o: o!, h: h!, l: l!, c: c!, v: v ?? null }))
          .sort((a, b) => a.t - b.t),
      30,
    );
  }

  /** Hourly candles for one CoinGecko coin over the last `hours`, oldest first. No per-hour volume. */
  async coinCandles(id: string, hours = 48): Promise<FetchOutcome<Candle[]>> {
    // Round the window to the hour so the cache key (the path) stays put for an hour's worth of calls.
    const to = Math.floor(Date.now() / 3_600_000) * 3600;
    const from = to - Math.max(6, Math.min(168, hours)) * 3600;
    return this.cg.getPath(
      `/coins/${encodeURIComponent(id)}/ohlc/range?vs_currency=usd&from=${from}&to=${to}&interval=hourly`,
      CoinOhlcSchema,
      (r): Candle[] =>
        r
          .filter((x) => x.length >= 5)
          .map(([t, o, h, l, c]) => ({ t: Math.round(t! / 1000), o: o!, h: h!, l: l!, c: c!, v: null }))
          .sort((a, b) => a.t - b.t),
      120,
    );
  }
}
