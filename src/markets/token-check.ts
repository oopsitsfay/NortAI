// Token check: paste any token's contract address (CA) and the council looks it up on CoinGecko's
// on-chain data and checks it for rug-pull signs. The Safety agent reads the contract and holder facts
// (mint and freeze authority, honeypot flag, creator wallet and holdings, holder spread), the liquidity
// agent the pools, the market agent the trading, and nortAI sums it up with a rug-risk score.
//
// The score and every reason come from fixed rules (`assessToken`), so the same data always gives the same
// answer. An AI write-up is optional, labelled, and hashed with its input. Nothing here says a token is
// safe: a low-risk score only means none of the checked warning signs showed up.
import { keccak256, stringToBytes } from "viem";
import { z } from "zod";
import type { ChatModel } from "../adapters/ai-summary";
import type { CoinGeckoClient } from "../adapters/coingecko";
import type { FetchOutcome } from "../adapters/robinhood-rhj";
import type { KvStore } from "../store/kv";
import { money, num, parsePools, parseTrades, pct, PoolsSchema, TradesSchema, type BriefTone, type HotPool, type PoolTrade, type RadarSource } from "./radar";

export const TOKEN_CHECK_SCHEMA = "nortai/token-check@0.1";
export const TOKEN_RULES_VERSION = "token-rules@1.0.0";

/** Networks the token check supports, by CoinGecko on-chain network id. */
export const TOKEN_NETWORKS = {
  solana: { label: "Solana", kind: "solana" },
  eth: { label: "Ethereum", kind: "evm" },
  base: { label: "Base", kind: "evm" },
  bsc: { label: "BNB Chain", kind: "evm" },
} as const;
export type TokenNetwork = keyof typeof TOKEN_NETWORKS;

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function isTokenNetwork(v: string): v is TokenNetwork {
  return Object.prototype.hasOwnProperty.call(TOKEN_NETWORKS, v);
}

/** True when `address` has the right shape for `network`. */
export function validTokenAddress(network: TokenNetwork, address: string): boolean {
  return TOKEN_NETWORKS[network].kind === "solana" ? SOLANA_ADDRESS.test(address) : EVM_ADDRESS.test(address);
}

/** Guesses the network from an address alone: base58 is Solana, 0x is EVM (Base by default). */
export function guessNetwork(address: string): TokenNetwork | null {
  if (SOLANA_ADDRESS.test(address)) return "solana";
  if (EVM_ADDRESS.test(address)) return "base";
  return null;
}

export type TokenAgent = "safety" | "liquidity" | "market" | "price" | "super";

export interface TokenFinding {
  agent: TokenAgent;
  tone: BriefTone;
  title: string;
  detail: string;
  /** Points taken off the 100-point score; 0 for notes that don't count. */
  penalty: number;
}

export interface TokenHolder {
  rank: number;
  address: string;
  label: string | null;
  percentage: number | null;
  value_usd: number | null;
}

export interface CreatorActivity {
  address: string;
  /** Trades by the creator's wallet among the recent trades on the main pool. */
  buys: number;
  sells: number;
  bought_usd: number;
  sold_usd: number;
  last_at: string | null;
  /** How many recent trades were looked at. */
  trades_checked: number;
}

/** Facts the rules read. Everything is nullable: CoinGecko doesn't know everything for every token. */
export interface TokenFacts {
  network: TokenNetwork;
  address: string;
  name: string | null;
  symbol: string | null;
  image: string | null;
  price_usd: number | null;
  fdv_usd: number | null;
  market_cap_usd: number | null;
  volume_24h_usd: number | null;
  /** Sum of the reserves of the token's top pools. */
  liquidity_usd: number | null;
  mint_authority: boolean | null;
  freeze_authority: boolean | null;
  honeypot: boolean | null;
  creator_address: string | null;
  creator_holding_pct: number | null;
  holders_count: number | null;
  top10_pct: number | null;
  gt_score: number | null;
  verified: boolean;
  socials: { websites: string[]; twitter: string | null; telegram: string | null; discord: string | null };
  categories: string[];
  launchpad: { on_launchpad: boolean; graduated: boolean; graduation_pct: number | null } | null;
  coingecko_coin_id: string | null;
  description: string | null;
}

export type RugLevel = "low" | "medium" | "high" | "unknown";

export interface TokenCheck {
  schema: typeof TOKEN_CHECK_SCHEMA;
  rules_version: typeof TOKEN_RULES_VERSION;
  checked_at: string;
  found: boolean;
  facts: TokenFacts;
  pools: HotPool[];
  main_pool: string | null;
  top_holders: TokenHolder[];
  creator: CreatorActivity | null;
  findings: TokenFinding[];
  rug: { score: number | null; level: RugLevel; headline: string };
  ai: { text: string; provider: string; model: string; input_hash: string; text_hash: string } | null;
  ai_note: string | null;
  sources: RadarSource[];
  input_hash: string;
  stale: boolean;
}

/* ------------------------------------------------------------------ the rules */

export const TOKEN_THRESHOLDS = {
  creatorHoldingCaution: 3,
  creatorHoldingProblem: 10,
  top10Caution: 35,
  top10Problem: 60,
  holdersFew: 100,
  liquidityProblemUsd: 10_000,
  liquidityCautionUsd: 50_000,
  /** Liquidity under this share of FDV: a small sell moves the price a lot. */
  liquidityToFdvCaution: 0.02,
  poolBrandNewHours: 1,
  poolNewHours: 24,
  hourDropProblemPct: -50,
  gtScoreLow: 30,
  gtScoreGood: 70,
  /** Sells outnumbering buys by this much in the last hour. */
  sellPressure: 2,
} as const;

const Tt = TOKEN_THRESHOLDS;

function hoursSince(iso: string | null, nowMs: number): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? (nowMs - t) / 3_600_000 : null;
}

function short(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : addr;
}

/** The agents on one token. Pure: no clock except `nowMs`, no network. */
export function assessToken(
  input: { facts: TokenFacts; pools: HotPool[]; creator: CreatorActivity | null; found: boolean },
  nowMs: number,
): { findings: TokenFinding[]; rug: TokenCheck["rug"] } {
  const { facts: f, pools, creator } = input;
  const items: TokenFinding[] = [];
  const add = (agent: TokenAgent, tone: BriefTone, title: string, detail: string, penalty = 0) =>
    items.push({ agent, tone, title, detail, penalty });
  const name = f.symbol ?? short(f.address);

  if (!input.found) {
    const headline = `CoinGecko has no on-chain data for this address on ${TOKEN_NETWORKS[f.network].label}. Check the address and the network.`;
    return { findings: [{ agent: "super", tone: "caution", title: headline, detail: "", penalty: 0 }], rug: { score: null, level: "unknown", headline } };
  }

  /* Safety agent: what the contract and the creator can do. */
  if (f.mint_authority === true) add("safety", "problem", "Mint authority is on", "The creator can still print more tokens and dilute every holder.", 30);
  else if (f.mint_authority === false) add("safety", "clear", "Mint authority is off", "No one can print more of this token.");
  if (f.freeze_authority === true) add("safety", "problem", "Freeze authority is on", "The creator can freeze wallets, so holders could be stopped from selling.", 30);
  else if (f.freeze_authority === false) add("safety", "clear", "Freeze authority is off", "No one can freeze holders' tokens.");
  if (f.honeypot === true) add("safety", "problem", "Flagged as a honeypot", "This token is flagged as one you can buy but not sell.", 60);
  else if (f.honeypot === false) add("safety", "clear", "Not flagged as a honeypot", "The honeypot check found no block on selling.");

  if (f.creator_holding_pct !== null) {
    const p = f.creator_holding_pct;
    if (p >= Tt.creatorHoldingProblem) add("safety", "problem", `The creator holds ${p.toFixed(1)}% of the supply`, "One sale from that wallet could crash the price.", 25);
    else if (p >= Tt.creatorHoldingCaution) add("safety", "caution", `The creator holds ${p.toFixed(1)}% of the supply`, "Worth watching that wallet for sells.", 10);
    else if (p < 0.5 && creator && creator.sells > 0) add("safety", "caution", `The creator holds ${p.toFixed(2)}% and has been selling`, "They may have sold out already: a common step before a token is abandoned.");
    else add("safety", "clear", `The creator holds ${p.toFixed(2)}% of the supply`, "A small share, so a creator sale moves the price less.");
  }

  if (creator && creator.sells > 0) {
    add(
      "safety",
      "problem",
      `The creator's wallet sold ${money(creator.sold_usd)} recently`,
      `${creator.sells} sell${creator.sells > 1 ? "s" : ""} from the creator's wallet in the last ${creator.trades_checked} trades on the main pool.`,
      25,
    );
  } else if (creator && creator.buys > 0) {
    add("safety", "info", `The creator's wallet bought ${money(creator.bought_usd)} recently`, `${creator.buys} buy${creator.buys > 1 ? "s" : ""} in the last ${creator.trades_checked} trades on the main pool.`);
  }

  if (f.top10_pct !== null) {
    const p = f.top10_pct;
    const note = "This can include pools and exchange wallets.";
    if (p >= Tt.top10Problem) add("safety", "problem", `The top 10 wallets hold ${p.toFixed(0)}%`, `Supply is very concentrated. ${note}`, 20);
    else if (p >= Tt.top10Caution) add("safety", "caution", `The top 10 wallets hold ${p.toFixed(0)}%`, `Supply is fairly concentrated. ${note}`, 8);
    else add("safety", "clear", `The top 10 wallets hold ${p.toFixed(0)}%`, "Supply is spread out.");
  }
  if (f.holders_count !== null && f.holders_count < Tt.holdersFew) {
    add("safety", "caution", `Only ${f.holders_count} holders`, "Few holders means a few wallets decide the price.", 8);
  }

  const hasSocials = f.socials.websites.length > 0 || f.socials.twitter || f.socials.telegram || f.socials.discord;
  if (!hasSocials) add("safety", "caution", "No website or socials listed", "Nothing links this token to a project or a team.", 5);

  if (f.gt_score !== null) {
    if (f.gt_score < Tt.gtScoreLow) add("safety", "caution", `Low GeckoTerminal trust score: ${f.gt_score.toFixed(0)}/100`, "The score weighs pool, trading, age, info and holders.", 10);
    else if (f.gt_score >= Tt.gtScoreGood) add("safety", "clear", `GeckoTerminal trust score: ${f.gt_score.toFixed(0)}/100`, "A good score on pool, trading, age, info and holders.");
  }

  /* Liquidity agent. */
  const liq = f.liquidity_usd;
  if (liq !== null) {
    if (liq < Tt.liquidityProblemUsd) add("liquidity", "problem", `Only ${money(liq)} of liquidity`, "A small sale can move the price a lot, and the pool can be emptied fast.", 20);
    else if (liq < Tt.liquidityCautionUsd) add("liquidity", "caution", `${money(liq)} of liquidity`, "Thin: expect big price moves on modest trades.", 8);
    else add("liquidity", "clear", `${money(liq)} of liquidity`, `Across ${pools.length} pool${pools.length === 1 ? "" : "s"}.`);
    if (f.fdv_usd && f.fdv_usd > 0 && liq / f.fdv_usd < Tt.liquidityToFdvCaution) {
      add("liquidity", "caution", "On-chain liquidity is small for the token's value", `${money(liq)} in its top pools against a ${money(f.fdv_usd)} fully diluted value. Big coins also trade on exchanges, which this doesn't count.`, 5);
    }
  } else {
    add("liquidity", "caution", "No pool liquidity found", "nortAI couldn't find a pool with a known reserve.", 10);
  }
  if (f.launchpad?.on_launchpad && !f.launchpad.graduated) {
    add("liquidity", "caution", "Still on its launchpad", "It hasn't graduated to an open pool yet, so trading runs on the launchpad's curve.", 5);
  }

  /* Market agent. */
  const main = pools[0] ?? null;
  if (main) {
    const age = hoursSince(main.created_at, nowMs);
    if (age !== null && age < Tt.poolBrandNewHours) add("market", "problem", `The main pool is ${Math.max(1, Math.round(age * 60))} minutes old`, "Most rugs happen in a token's first hours.", 15);
    else if (age !== null && age < Tt.poolNewHours) add("market", "caution", `The main pool is ${Math.round(age)} hours old`, "Still very new.", 8);
    const h1 = main.txns.h1;
    if (h1.sells >= 10 && h1.sells >= h1.buys * Tt.sellPressure) {
      add("market", "caution", `Selling pressure: ${h1.sells} sells to ${h1.buys} buys this hour`, "More people are getting out than in.", 8);
    } else if (h1.buys + h1.sells > 0) {
      const pl = (k: number, w: string) => `${k} ${w}${k === 1 ? "" : "s"}`;
      add("market", "info", `${pl(h1.buys, "buy")} and ${pl(h1.sells, "sell")} this hour`, `On ${main.name}.`);
    }
    if (main.change_pct.h1 !== null && main.change_pct.h1 <= Tt.hourDropProblemPct) {
      add("market", "problem", `Down ${pct(main.change_pct.h1)} in the last hour`, "A drop this fast often means a big holder sold out.", 15);
    }
  }

  /* Price agent: context only, no penalty. */
  if (main?.change_pct.h24 !== null && main?.change_pct.h24 !== undefined) {
    add("price", "info", `${pct(main.change_pct.h24)} in 24 hours`, f.price_usd !== null ? `Price $${f.price_usd >= 1 ? f.price_usd.toFixed(2) : f.price_usd.toPrecision(3)}.` : "");
  }

  /* Missing data is not a pass: with most safety facts unknown, the score can't say "lower risk". */
  const unknownSafety = [f.mint_authority, f.freeze_authority, f.honeypot, f.creator_holding_pct, f.top10_pct].filter((v) => v === null).length;
  const blind = unknownSafety >= 4;
  if (blind) add("safety", "caution", "Most safety checks have no data", "CoinGecko has no contract or holder data for this token yet, so nortAI can't rule out the usual rug tricks.", 20);

  /* nortAI. */
  const counted = items.filter((i) => i.penalty > 0 || i.tone === "clear");
  const penalty = items.reduce((sum, i) => sum + i.penalty, 0);
  let score = counted.length === 0 ? null : Math.max(0, Math.min(100, 100 - penalty));
  // Deal-breakers: a honeypot, or a creator who can both print and freeze, is high risk whatever else looks fine.
  const dealBreaker = f.honeypot === true || (f.mint_authority === true && f.freeze_authority === true);
  if (score !== null && dealBreaker) score = Math.min(score, 20);
  if (score !== null && blind) score = Math.min(score, 69);
  const level: RugLevel = score === null ? "unknown" : score >= 70 ? "low" : score >= 40 ? "medium" : "high";
  const problems = items.filter((i) => i.tone === "problem").sort((a, b) => b.penalty - a.penalty);
  const cautions = items.filter((i) => i.tone === "caution").sort((a, b) => b.penalty - a.penalty);
  const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  let headline: string;
  if (level === "unknown") headline = `Not enough data to judge ${name}.`;
  else if (level === "high") headline = `High rug risk on ${name}: ${problems.slice(0, 2).map((p) => lower(p.title)).join(", and ")}.`;
  else if (level === "medium") {
    const top = [...problems, ...cautions].slice(0, 2).map((p) => lower(p.title));
    headline = `Some risk on ${name}: ${top.join(", and ")}.`;
  } else {
    headline = cautions.length
      ? `Lower rug risk on ${name}, but ${lower(cautions[0]!.title)}.`
      : `Lower rug risk on ${name}: none of the warning signs nortAI checks showed up.`;
  }
  items.unshift({ agent: "super", tone: level === "high" ? "problem" : level === "medium" ? "caution" : level === "low" ? "clear" : "info", title: headline, detail: "", penalty: 0 });
  return { findings: items, rug: { score, level, headline } };
}

export const TOKEN_SYSTEM_PROMPT = `You are nortAI, the super agent of a crypto token-safety council. The safety, liquidity, market and price agents checked one token with fixed rules and wrote findings.
Explain the result to a trader in plain English.
Strict rules:
- Use ONLY the facts in the JSON input. Never invent numbers, names, wallets or times.
- Start with the rug-risk level and the main reason, then the next most important points.
- Never call a token safe, never promise anything, and never tell anyone to buy, sell or hold.
- 3 to 4 short sentences, no lists, no headings.`;

/* ------------------------------------------------------------------ parsing */

const n = z.number().nullable().optional();
const s = z.string().nullable().optional();
const strNum = z.union([z.string(), z.number()]).nullable().optional();
const yesNo = z.union([z.string(), z.boolean()]).nullable().optional();

const TokenInfoSchema = z.object({
  data: z.object({
    attributes: z.object({
      address: z.string(),
      name: s,
      symbol: s,
      image_url: s,
      coingecko_coin_id: s,
      websites: z.array(z.string()).nullable().optional(),
      twitter_handle: s,
      telegram_handle: s,
      discord_url: s,
      description: s,
      gt_score: n,
      gt_verified: z.boolean().nullable().optional(),
      categories: z.array(z.string()).nullable().optional(),
      holders: z
        .object({
          count: n,
          distribution_percentage: z.record(z.string(), strNum).nullable().optional(),
        })
        .nullable()
        .optional(),
      mint_authority: yesNo,
      freeze_authority: yesNo,
      is_honeypot: yesNo,
      developer_address: s,
      developer_holding_percentage: strNum,
      launchpad_details: z
        .object({ graduation_percentage: strNum, completed: z.boolean().nullable().optional() })
        .nullable()
        .optional(),
    }),
  }),
});

const TokenDataSchema = z.object({
  data: z.object({
    attributes: z.object({
      name: s,
      symbol: s,
      image_url: s,
      price_usd: strNum,
      fdv_usd: strNum,
      market_cap_usd: strNum,
      total_reserve_in_usd: strNum,
      volume_usd: z.record(z.string(), strNum).nullable().optional(),
    }),
  }),
});

const HoldersSchema = z.object({
  data: z.object({
    attributes: z.object({
      holders: z.array(
        z.object({ rank: z.number(), address: z.string(), label: s, percentage: strNum, value: strNum }),
      ),
    }),
  }),
});

const SearchSchema = PoolsSchema;

/** "yes" / "no" / true / false / "unknown" to a boolean or null. */
export function yesNoToBool(v: string | boolean | null | undefined): boolean | null {
  if (v === true || v === false) return v;
  if (typeof v !== "string") return null;
  const t = v.trim().toLowerCase();
  if (t === "yes" || t === "true") return true;
  if (t === "no" || t === "false") return false;
  return null;
}

function realImage(url: string | null | undefined): string | null {
  return url && url.startsWith("http") && !url.includes("missing") ? url : null;
}

export function creatorActivity(creator: string | null, trades: PoolTrade[]): CreatorActivity | null {
  if (!creator || trades.length === 0) return null;
  const mine = trades.filter((t) => t.trader.toLowerCase() === creator.toLowerCase());
  return {
    address: creator,
    buys: mine.filter((t) => t.kind === "buy").length,
    sells: mine.filter((t) => t.kind === "sell").length,
    bought_usd: mine.filter((t) => t.kind === "buy").reduce((a, t) => a + (t.volume_usd ?? 0), 0),
    sold_usd: mine.filter((t) => t.kind === "sell").reduce((a, t) => a + (t.volume_usd ?? 0), 0),
    last_at: mine[0]?.at ?? null,
    trades_checked: trades.length,
  };
}

export interface TokenSearchResult {
  network: TokenNetwork;
  address: string;
  symbol: string;
  name: string;
  image: string | null;
  price_usd: number | null;
  liquidity_usd: number | null;
  volume_24h_usd: number | null;
  pool: string;
  /** True when CoinGecko lists this token as a coin: copycats with the same name usually aren't. */
  listed: boolean;
}

/** A symbol without a leading "$", lower-cased, for comparing names. */
export function normSymbol(s: string): string {
  return s.trim().replace(/^\$+/, "").toLowerCase();
}

/**
 * Orders search results so the real token comes first: an exact name match that CoinGecko lists, then any
 * exact match, then listed tokens, then by 24h volume. Reported liquidity is not used: it can be faked.
 */
export function rankSearchResults(results: TokenSearchResult[], query: string): TokenSearchResult[] {
  const q = normSymbol(query);
  const exact = (r: TokenSearchResult) => normSymbol(r.symbol) === q || r.name.trim().toLowerCase() === q || r.address.toLowerCase() === q;
  const key = (r: TokenSearchResult): number[] => [exact(r) && r.listed ? 1 : 0, exact(r) ? 1 : 0, r.listed ? 1 : 0, r.volume_24h_usd ?? 0];
  return [...results].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < ka.length; i++) if (kb[i]! !== ka[i]!) return kb[i]! - ka[i]!;
    return 0;
  });
}

/* ------------------------------------------------------------------ runner */

export class TokenCheckService {
  constructor(
    private readonly cg: CoinGeckoClient,
    private readonly chat?: ChatModel,
    private readonly kv?: KvStore,
  ) {}

  get enabled(): boolean {
    return this.cg.enabled;
  }

  /** Finds tokens by name, symbol or address across the supported networks (or one). */
  async search(query: string, network?: TokenNetwork): Promise<FetchOutcome<TokenSearchResult[]>> {
    const q = query.trim().slice(0, 64);
    const path = `/onchain/search/pools?query=${encodeURIComponent(q)}&include=base_token&page=1${network ? `&network=${network}` : ""}`;
    const res = await this.cg.getPath(path, SearchSchema, (raw) => {
      const tokens = new Map<string, Record<string, unknown>>();
      for (const inc of raw.included ?? []) if (inc.type === "token") tokens.set(inc.id, inc.attributes ?? {});
      const out = new Map<string, TokenSearchResult>();
      for (const p of raw.data) {
        const baseId = p.relationships?.base_token?.data?.id ?? "";
        const sep = baseId.indexOf("_");
        const net = baseId.slice(0, sep);
        const address = baseId.slice(sep + 1);
        if (!isTokenNetwork(net) || !address) continue;
        const key = `${net}:${address}`;
        const reserve = num(p.attributes.reserve_in_usd);
        const prev = out.get(key);
        if (prev && (prev.volume_24h_usd ?? 0) >= (num(p.attributes.volume_usd?.h24) ?? 0)) continue;
        const t = tokens.get(baseId) ?? {};
        out.set(key, {
          network: net,
          address,
          symbol: typeof t.symbol === "string" ? t.symbol : p.attributes.name.split(" / ")[0] ?? "",
          name: typeof t.name === "string" ? t.name : p.attributes.name,
          image: realImage(typeof t.image_url === "string" ? t.image_url : null),
          price_usd: num(p.attributes.base_token_price_usd),
          liquidity_usd: reserve,
          volume_24h_usd: num(p.attributes.volume_usd?.h24),
          pool: p.attributes.address,
          listed: typeof t.coingecko_coin_id === "string" && t.coingecko_coin_id.length > 0,
        });
      }
      return rankSearchResults([...out.values()], q).slice(0, 8);
    }, 300);
    return res;
  }

  async check(network: TokenNetwork, address: string, opts: { ai?: boolean; nowMs?: number } = {}): Promise<TokenCheck> {
    const key = `nortai:token:${network}:${address}:${opts.ai ? "ai" : "rules"}`;
    const shared = this.kv && this.kv.kind !== "memory" && opts.nowMs === undefined ? this.kv : null;
    if (shared) {
      const hit = await shared.get<TokenCheck>(key).catch(() => null);
      if (hit) return hit;
    }
    const result = await this.build(network, address, opts);
    if (shared && result.found && !result.stale) await shared.set(key, result, { ttlSec: 60 }).catch(() => undefined);
    return result;
  }

  private async build(network: TokenNetwork, address: string, opts: { ai?: boolean; nowMs?: number }): Promise<TokenCheck> {
    const nowMs = opts.nowMs ?? Date.now();
    const base = `/onchain/networks/${network}/tokens/${encodeURIComponent(address)}`;
    const [info, data, poolsRes, holders] = await Promise.all([
      this.cg.getPath(`${base}/info`, TokenInfoSchema, (r) => r.data.attributes, 300),
      this.cg.getPath(base, TokenDataSchema, (r) => r.data.attributes, 30),
      this.cg.getPath(`${base}/pools?page=1&include=base_token,dex`, PoolsSchema, (r) => parsePools(r).slice(0, 5), 30),
      this.cg.getPath(`${base}/top_holders`, HoldersSchema, (r) => r.data.attributes.holders.slice(0, 10), 300),
    ]);

    const pools = poolsRes.ok ? [...poolsRes.data].sort((a, b) => (b.reserve_usd ?? 0) - (a.reserve_usd ?? 0)) : [];
    const main = pools[0] ?? null;
    const i = info.ok ? info.data : null;
    const d = data.ok ? data.data : null;

    // The creator's recent trades on the main pool: did they sell into buyers?
    let trades: FetchOutcome<PoolTrade[]> | null = null;
    if (main && i?.developer_address) {
      trades = await this.cg.getPath(`/onchain/networks/${network}/pools/${encodeURIComponent(main.address)}/trades`, TradesSchema, parseTrades, 30);
    }

    const dist = i?.holders?.distribution_percentage ?? null;
    const reserves = pools.map((p) => p.reserve_usd).filter((v): v is number => v !== null);
    const facts: TokenFacts = {
      network,
      address,
      name: i?.name ?? d?.name ?? null,
      symbol: i?.symbol ?? d?.symbol ?? main?.base_symbol ?? null,
      image: realImage(i?.image_url ?? d?.image_url),
      price_usd: num(d?.price_usd) ?? main?.price_usd ?? null,
      fdv_usd: num(d?.fdv_usd) ?? main?.fdv_usd ?? null,
      market_cap_usd: num(d?.market_cap_usd),
      volume_24h_usd: num(d?.volume_usd?.h24) ?? main?.volume_usd.h24 ?? null,
      liquidity_usd: reserves.length ? reserves.reduce((a, b) => a + b, 0) : num(d?.total_reserve_in_usd),
      mint_authority: yesNoToBool(i?.mint_authority),
      freeze_authority: yesNoToBool(i?.freeze_authority),
      honeypot: yesNoToBool(i?.is_honeypot),
      creator_address: i?.developer_address ?? null,
      creator_holding_pct: num(i?.developer_holding_percentage),
      holders_count: i?.holders?.count ?? null,
      top10_pct: dist ? num(dist.top_10) : null,
      gt_score: i?.gt_score ?? null,
      verified: Boolean(i?.gt_verified),
      socials: {
        websites: (i?.websites ?? []).filter((w) => /^https?:\/\//.test(w)).slice(0, 3),
        twitter: i?.twitter_handle ?? null,
        telegram: i?.telegram_handle ?? null,
        discord: i?.discord_url ?? null,
      },
      categories: (i?.categories ?? []).slice(0, 6),
      launchpad: i?.launchpad_details
        ? {
            on_launchpad: (i.categories ?? []).some((c) => /pump|launch|bonk|moon/i.test(c)),
            graduated: Boolean(i.launchpad_details.completed),
            graduation_pct: num(i.launchpad_details.graduation_percentage),
          }
        : null,
      coingecko_coin_id: i?.coingecko_coin_id ?? null,
      description: i?.description ? i.description.slice(0, 400) : null,
    };
    const found = info.ok || data.ok || pools.length > 0;
    const creator = trades?.ok ? creatorActivity(facts.creator_address, trades.data) : null;
    const { findings, rug } = assessToken({ facts, pools, creator, found }, nowMs);

    const src = (name: string, o: FetchOutcome<unknown> | null): RadarSource | null =>
      o && {
        name,
        endpoint: o.endpoint.replace(/^https?:\/\/[^/]+\/api\/v3/, ""),
        observed_at: o.observedAt,
        raw_hash: o.ok ? o.rawHash : null,
        ok: o.ok,
        ...(o.ok ? (o.stale ? { stale: true } : {}) : { error: o.error }),
      };
    const sources = [
      src("CoinGecko · token info and safety", info),
      src("CoinGecko · token price", data),
      src("CoinGecko · token pools", poolsRes),
      src("CoinGecko · top holders", holders),
      src("CoinGecko · main pool trades", trades),
    ].filter((x): x is RadarSource => x !== null);

    let ai: TokenCheck["ai"] = null;
    let aiNote: string | null = null;
    if (opts.ai && found) {
      if (!this.chat?.enabled) aiNote = "Written by nortAI's rules. Add an AI model on the server for a written explanation.";
      else {
        const user = `Token: ${facts.symbol ?? address} on ${TOKEN_NETWORKS[network].label}\nRug risk: ${rug.level} (${rug.score ?? "n/a"}/100)\nFindings:\n${JSON.stringify(
          findings.map((x) => ({ agent: x.agent, tone: x.tone, title: x.title, detail: x.detail })),
        )}`;
        try {
          const r = await this.chat.complete(TOKEN_SYSTEM_PROMPT, user, { maxTokens: 260 });
          ai = { text: r.text, provider: this.chat.provider, model: r.model || this.chat.model, input_hash: r.input_hash, text_hash: r.text_hash };
        } catch {
          aiNote = "The AI model didn't answer, so this is nortAI's rule-written check.";
        }
      }
    }

    return {
      schema: TOKEN_CHECK_SCHEMA,
      rules_version: TOKEN_RULES_VERSION,
      checked_at: new Date(nowMs).toISOString(),
      found,
      facts,
      pools,
      main_pool: main?.address ?? null,
      top_holders: holders.ok
        ? holders.data.map((h) => ({ rank: h.rank, address: h.address, label: h.label ?? null, percentage: num(h.percentage), value_usd: num(h.value) }))
        : [],
      creator,
      findings,
      rug,
      ai,
      ai_note: aiNote,
      sources,
      input_hash: keccak256(stringToBytes(sources.map((x) => x.raw_hash ?? "0x").join("|"))),
      stale: sources.some((x) => x.stale),
    };
  }
}
