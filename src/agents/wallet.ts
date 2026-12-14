// Watch agent, part 1: what a wallet holds and how risky each token is, and what changed since the last look.
//
// Holdings come from a Solana RPC (SOLANA_RPC_URL, default the public mainnet endpoint). Prices come from
// CoinGecko's on-chain prices; each token worth checking goes through the same rug check as /check. The
// comparison with the last scan (`diffSnapshots`) is pure, so alerts are the same wherever a scan runs.
import { z } from "zod";
import type { CoinGeckoClient } from "../adapters/coingecko";
import type { FetchLike } from "../adapters/robinhood-rhj";
import {
  isTokenNetwork,
  type RugLevel,
  type TokenCheck,
  type TokenCheckService,
  type TokenNetwork,
  validTokenAddress,
} from "../markets/token-check";

export const WALLET_SCAN_SCHEMA = "nortai/wallet-scan@0.1";
export const DEFAULT_SOLANA_RPC_URL = "https://api.mainnet-beta.solana.com";

/** The SPL Token program and Token-2022: a wallet's tokens can sit under either. */
export const SOLANA_TOKEN_PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"] as const;

/** Wrapped SOL and the big stablecoins: worth counting in the bag, not worth a rug check. */
export const SOLANA_SKIP_CHECK = new Set([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

export function validSolanaWallet(address: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address.trim());
}

export interface WalletHolding {
  network: "solana";
  mint: string;
  /** Token units (already divided by decimals). */
  amount: number;
  decimals: number;
}

const TokenAccountsSchema = z.object({
  result: z
    .object({
      value: z.array(
        z.object({
          account: z.object({
            data: z.object({
              parsed: z
                .object({
                  info: z.object({
                    mint: z.string(),
                    tokenAmount: z.object({ amount: z.string(), decimals: z.number(), uiAmount: z.number().nullable().optional() }),
                  }),
                })
                .optional(),
            }),
          }),
        }),
      ),
    })
    .optional(),
  error: z.object({ message: z.string() }).optional(),
});

/** Sums a wallet's token accounts by mint, drops empty accounts and NFTs (0 decimals, 1 unit). Pure. */
export function parseTokenAccounts(raw: unknown): WalletHolding[] {
  const parsed = TokenAccountsSchema.safeParse(raw);
  if (!parsed.success || !parsed.data.result) return [];
  const byMint = new Map<string, WalletHolding>();
  for (const acc of parsed.data.result.value) {
    const info = acc.account.data.parsed?.info;
    if (!info) continue;
    const { amount, decimals } = info.tokenAmount;
    if (amount === "0") continue;
    if (decimals === 0 && amount === "1") continue;
    const units = info.tokenAmount.uiAmount ?? Number(amount) / 10 ** decimals;
    if (!Number.isFinite(units) || units <= 0) continue;
    const prev = byMint.get(info.mint);
    byMint.set(info.mint, { network: "solana", mint: info.mint, amount: (prev?.amount ?? 0) + units, decimals });
  }
  return [...byMint.values()];
}

export class SolanaHoldingsReader {
  readonly rpcUrl: string;
  constructor(
    rpcUrl?: string,
    private readonly fetchImpl: FetchLike = fetch,
    private readonly timeoutMs = 10_000,
  ) {
    this.rpcUrl = rpcUrl || process.env.SOLANA_RPC_URL || DEFAULT_SOLANA_RPC_URL;
  }

  async holdings(owner: string): Promise<{ ok: true; data: WalletHolding[] } | { ok: false; error: string }> {
    if (!validSolanaWallet(owner)) return { ok: false, error: "Not a Solana wallet address." };
    const merged = new Map<string, WalletHolding>();
    for (const programId of SOLANA_TOKEN_PROGRAMS) {
      const body = { jsonrpc: "2.0", id: 1, method: "getTokenAccountsByOwner", params: [owner, { programId }, { encoding: "jsonParsed" }] };
      let raw: unknown;
      try {
        const res = await this.fetchImpl(this.rpcUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (!res.ok) return { ok: false, error: `Solana RPC answered ${res.status}.` };
        raw = await res.json();
      } catch (e) {
        return { ok: false, error: `Could not reach the Solana RPC: ${e instanceof Error ? e.message : String(e)}` };
      }
      const err = (raw as { error?: { message?: string } } | null)?.error;
      if (err) return { ok: false, error: `Solana RPC: ${err.message ?? "error"}` };
      for (const h of parseTokenAccounts(raw)) {
        const prev = merged.get(h.mint);
        merged.set(h.mint, prev ? { ...prev, amount: prev.amount + h.amount } : h);
      }
    }
    return { ok: true, data: [...merged.values()] };
  }
}

/* ------------------------------------------------------------------ snapshots and alerts */

export interface WatchRules {
  /** Alert when a token reaches this level (and on any move into "high"). */
  alert_level: "medium" | "high";
  /** Alert when the score falls by at least this many points. */
  score_drop: number;
  /** Alert when liquidity falls by at least this share, in percent. */
  liquidity_drop_pct: number;
  /** Alert when the top 10 wallets' share rises by at least this many points. */
  top10_rise_pts: number;
  /** Alert when the creator's wallet sells. */
  creator_sells: boolean;
  /** Holdings worth less than this (USD) are not checked. */
  min_value_usd: number;
}

export const DEFAULT_WATCH_RULES: WatchRules = {
  alert_level: "high",
  score_drop: 15,
  liquidity_drop_pct: 50,
  top10_rise_pts: 15,
  creator_sells: true,
  min_value_usd: 1,
};

export const WatchRulesSchema = z.object({
  alert_level: z.enum(["medium", "high"]),
  score_drop: z.number().min(1).max(100),
  liquidity_drop_pct: z.number().min(1).max(100),
  top10_rise_pts: z.number().min(1).max(100),
  creator_sells: z.boolean(),
  min_value_usd: z.number().min(0).max(1_000_000),
});

export function resolveRules(r?: Partial<WatchRules> | null): WatchRules {
  const merged = { ...DEFAULT_WATCH_RULES, ...(r ?? {}) };
  const ok = WatchRulesSchema.safeParse(merged);
  return ok.success ? ok.data : DEFAULT_WATCH_RULES;
}

export interface TokenSnapshot {
  network: TokenNetwork;
  address: string;
  symbol: string | null;
  name: string | null;
  image: string | null;
  score: number | null;
  level: RugLevel;
  headline: string;
  liquidity_usd: number | null;
  top10_pct: number | null;
  honeypot: boolean | null;
  creator_holding_pct: number | null;
  creator_sells: number;
  creator_last_at: string | null;
  price_usd: number | null;
  price_change_24h_pct: number | null;
  /** Units held (null for a token watched by contract, not held in a watched wallet). */
  amount: number | null;
  value_usd: number | null;
  checked_at: string;
}

export const SnapshotSchema = z.object({
  network: z.string(),
  address: z.string().max(64),
  symbol: z.string().max(60).nullable(),
  name: z.string().max(120).nullable(),
  image: z.string().max(500).nullable().optional().default(null),
  score: z.number().nullable(),
  level: z.enum(["low", "medium", "high", "unknown"]),
  headline: z.string().max(400).optional().default(""),
  liquidity_usd: z.number().nullable(),
  top10_pct: z.number().nullable(),
  honeypot: z.boolean().nullable(),
  creator_holding_pct: z.number().nullable(),
  creator_sells: z.number(),
  creator_last_at: z.string().nullable(),
  price_usd: z.number().nullable().optional().default(null),
  price_change_24h_pct: z.number().nullable().optional().default(null),
  amount: z.number().nullable(),
  value_usd: z.number().nullable(),
  checked_at: z.string(),
});

export function snapshotKey(network: string, address: string): string {
  return `${network}:${address}`;
}

export function snapshotOf(check: TokenCheck, held?: { amount: number; price_usd: number | null } | null): TokenSnapshot {
  const f = check.facts;
  const price = f.price_usd ?? held?.price_usd ?? null;
  const pool = check.pools.find((p) => p.address === check.main_pool) ?? check.pools[0];
  return {
    network: f.network,
    address: f.address,
    symbol: f.symbol,
    name: f.name,
    image: f.image,
    score: check.rug.score,
    level: check.rug.level,
    headline: check.rug.headline,
    liquidity_usd: f.liquidity_usd,
    top10_pct: f.top10_pct,
    honeypot: f.honeypot,
    creator_holding_pct: f.creator_holding_pct,
    creator_sells: check.creator?.sells ?? 0,
    creator_last_at: check.creator?.last_at ?? null,
    price_usd: price,
    price_change_24h_pct: pool?.change_pct.h24 ?? null,
    amount: held ? held.amount : null,
    value_usd: held && price !== null ? held.amount * price : null,
    checked_at: check.checked_at,
  };
}

export type AlertKind = "risky_holding" | "level_up" | "honeypot" | "score_drop" | "liquidity_drop" | "creator_sold" | "top10_rise";

export interface WatchAlert {
  id: string;
  at: string;
  network: TokenNetwork;
  address: string;
  symbol: string | null;
  kind: AlertKind;
  severity: "warn" | "danger";
  text: string;
}

const LEVEL_RANK: Record<RugLevel, number> = { unknown: 0, low: 1, medium: 2, high: 3 };

function fmtUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}k`;
  return `$${n.toFixed(0)}`;
}

/** The reason part of a check headline ("High rug risk on X: the creator sold." -> "The creator sold."). */
export function headlineReason(headline: string): string {
  const i = headline.indexOf(": ");
  const r = (i >= 0 ? headline.slice(i + 2) : headline).trim();
  return r ? r[0]!.toUpperCase() + r.slice(1) : "";
}

/**
 * What changed for one token between two scans, as alerts. With no earlier scan, only a token that is
 * already risky raises one. Pure.
 */
export function diffSnapshots(prev: TokenSnapshot | null | undefined, next: TokenSnapshot, rules: WatchRules): WatchAlert[] {
  const out: WatchAlert[] = [];
  const sym = next.symbol ?? `${next.address.slice(0, 4)}…`;
  const score = next.score !== null ? `${next.score}/100` : "no score";
  const add = (kind: AlertKind, severity: WatchAlert["severity"], text: string) =>
    out.push({ id: `${kind}:${next.network}:${next.address}:${next.checked_at}`, at: next.checked_at, network: next.network, address: next.address, symbol: next.symbol, kind, severity, text });
  const alertAt = LEVEL_RANK[rules.alert_level];

  if (!prev) {
    if (next.honeypot) add("honeypot", "danger", `${sym} is flagged as a honeypot: you may not be able to sell it.`);
    else if (LEVEL_RANK[next.level] >= alertAt)
      add("risky_holding", next.level === "high" ? "danger" : "warn", `${sym} is ${next.level} risk (${score}). ${headlineReason(next.headline)}`.trim());
    return out;
  }

  if (next.honeypot && !prev.honeypot) {
    add("honeypot", "danger", `${sym} is now flagged as a honeypot: you may not be able to sell it.`);
  } else if (LEVEL_RANK[next.level] > LEVEL_RANK[prev.level] && prev.level !== "unknown" && LEVEL_RANK[next.level] >= alertAt) {
    add("level_up", next.level === "high" ? "danger" : "warn", `${sym} went from ${prev.level} to ${next.level} risk (${score}). ${headlineReason(next.headline)}`.trim());
  } else if (prev.score !== null && next.score !== null && prev.score - next.score >= rules.score_drop) {
    add("score_drop", "warn", `${sym}'s score fell ${prev.score - next.score} points, from ${prev.score} to ${next.score}. ${headlineReason(next.headline)}`.trim());
  }

  if (prev.liquidity_usd !== null && next.liquidity_usd !== null && prev.liquidity_usd >= 1_000) {
    const drop = ((prev.liquidity_usd - next.liquidity_usd) / prev.liquidity_usd) * 100;
    if (drop >= rules.liquidity_drop_pct) {
      add(
        "liquidity_drop",
        drop >= 80 ? "danger" : "warn",
        `${sym}'s liquidity fell ${Math.round(drop)}%, from ${fmtUsd(prev.liquidity_usd)} to ${fmtUsd(next.liquidity_usd)}.${drop >= 80 ? " Liquidity being pulled is how most rugs end." : ""}`,
      );
    }
  }

  if (rules.creator_sells && next.creator_sells > 0) {
    const newer = !prev.creator_last_at || (next.creator_last_at !== null && next.creator_last_at > prev.creator_last_at);
    if (prev.creator_sells === 0 || (newer && next.creator_sells >= prev.creator_sells)) {
      add("creator_sold", "danger", `The creator's wallet on ${sym} is selling: ${next.creator_sells} sell${next.creator_sells > 1 ? "s" : ""} in recent trades.`);
    }
  }

  if (prev.top10_pct !== null && next.top10_pct !== null && next.top10_pct - prev.top10_pct >= rules.top10_rise_pts) {
    add("top10_rise", "warn", `The top 10 wallets on ${sym} now hold ${Math.round(next.top10_pct)}%, up from ${Math.round(prev.top10_pct)}%.`);
  }
  return out;
}

/* ------------------------------------------------------------------ the scan */

export interface WatchedToken {
  network: TokenNetwork;
  address: string;
}

export interface PortfolioScan {
  schema: typeof WALLET_SCAN_SCHEMA;
  scanned_at: string;
  wallets: Array<{ address: string; network: "solana"; ok: boolean; error: string | null; tokens_found: number }>;
  /** Checked tokens, biggest holdings first; tokens watched by contract come after. */
  holdings: TokenSnapshot[];
  /** Small or unpriced holdings that were not checked. */
  skipped: number;
  total_value_usd: number;
  counts: Record<RugLevel, number>;
  alerts: WatchAlert[];
  headline: string;
}

export const MAX_WATCH_WALLETS = 5;
export const MAX_WATCH_TOKENS = 10;
export const MAX_CHECKS_PER_SCAN = 15;

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export function scanHeadline(s: Pick<PortfolioScan, "holdings" | "total_value_usd" | "counts" | "alerts">): string {
  if (s.holdings.length === 0) return "No tokens to check yet.";
  const risky = s.holdings.filter((h) => h.level === "high").map((h) => h.symbol ?? h.address.slice(0, 4));
  const parts = [`${s.holdings.length} token${s.holdings.length > 1 ? "s" : ""} checked`];
  if (s.total_value_usd > 0) parts.push(`${fmtUsd(s.total_value_usd)} in all`);
  let line = parts.join(", ") + ".";
  if (risky.length) line += ` High risk: ${risky.slice(0, 4).join(", ")}${risky.length > 4 ? ` and ${risky.length - 4} more` : ""}.`;
  else if (s.counts.medium) line += ` ${s.counts.medium} at medium risk, none high.`;
  else line += " Nothing high risk.";
  if (s.alerts.length) line += ` ${s.alerts.length} new alert${s.alerts.length > 1 ? "s" : ""}.`;
  return line;
}

export class WalletWatchService {
  constructor(
    private readonly tokens: TokenCheckService,
    private readonly cg: CoinGeckoClient,
    private readonly solana: SolanaHoldingsReader = new SolanaHoldingsReader(),
  ) {}

  get enabled(): boolean {
    return this.tokens.enabled;
  }

  async scan(input: {
    wallets: string[];
    tokens?: WatchedToken[];
    previous?: Record<string, TokenSnapshot>;
    rules?: Partial<WatchRules> | null;
    nowMs?: number;
  }): Promise<PortfolioScan> {
    const rules = resolveRules(input.rules);
    const wallets = [...new Set(input.wallets.map((w) => w.trim()))].filter(validSolanaWallet).slice(0, MAX_WATCH_WALLETS);
    const extra = (input.tokens ?? [])
      .filter((t) => isTokenNetwork(t.network) && validTokenAddress(t.network, t.address))
      .slice(0, MAX_WATCH_TOKENS);

    // 1. What the wallets hold.
    const walletRows: PortfolioScan["wallets"] = [];
    const held = new Map<string, number>();
    const results = await Promise.all(wallets.map((w) => this.solana.holdings(w)));
    results.forEach((r, i) => {
      walletRows.push({ address: wallets[i]!, network: "solana", ok: r.ok, error: r.ok ? null : r.error, tokens_found: r.ok ? r.data.length : 0 });
      if (r.ok) for (const h of r.data) held.set(h.mint, (held.get(h.mint) ?? 0) + h.amount);
    });

    // 2. Prices, to know which holdings matter.
    const mints = [...held.keys()];
    const prices = new Map<string, number | null>();
    for (let i = 0; i < mints.length; i += 100) {
      const res = await this.cg.getOnchainTokenPrices("solana", mints.slice(i, i + 100));
      if (res.ok) for (const [addr, q] of Object.entries(res.data)) prices.set(addr, q.price_usd);
    }
    const valued = mints.map((mint) => {
      const p = prices.get(mint) ?? null;
      return { mint, amount: held.get(mint)!, price: p, value: p !== null ? p * held.get(mint)! : null };
    });
    let total = valued.reduce((s, v) => s + (v.value ?? 0), 0);
    const worth = valued
      .filter((v) => !SOLANA_SKIP_CHECK.has(v.mint) && v.value !== null && v.value >= rules.min_value_usd)
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    const extraKeys = new Set(extra.map((t) => snapshotKey(t.network, t.address)));
    const fromWallets = worth.filter((v) => !extraKeys.has(snapshotKey("solana", v.mint))).slice(0, Math.max(0, MAX_CHECKS_PER_SCAN - extra.length));
    const skipped = valued.filter((v) => !SOLANA_SKIP_CHECK.has(v.mint)).length - fromWallets.length - worth.filter((v) => extraKeys.has(snapshotKey("solana", v.mint))).length;

    // 3. Check each token.
    type Job = { network: TokenNetwork; address: string; held: { amount: number; price_usd: number | null } | null };
    const jobs: Job[] = [
      ...fromWallets.map((v) => ({ network: "solana" as const, address: v.mint, held: { amount: v.amount, price_usd: v.price } })),
      ...extra.map((t) => {
        const v = t.network === "solana" ? valued.find((x) => x.mint === t.address) : undefined;
        return { network: t.network, address: t.address, held: v ? { amount: v.amount, price_usd: v.price } : null };
      }),
    ];
    const checks = await mapLimit(jobs, 4, async (j) => {
      try {
        const c = await this.tokens.check(j.network, j.address, { nowMs: input.nowMs });
        return c.found ? snapshotOf(c, j.held) : null;
      } catch {
        return null;
      }
    });
    const holdings = checks.filter((s): s is TokenSnapshot => s !== null);
    // Watched-by-contract tokens priced only by their check.
    total += holdings.filter((h) => h.network !== "solana" && h.value_usd !== null).reduce((s, h) => s + (h.value_usd ?? 0), 0);

    // 4. What changed.
    const alerts = holdings.flatMap((h) => diffSnapshots(input.previous?.[snapshotKey(h.network, h.address)], h, rules));
    const counts: Record<RugLevel, number> = { low: 0, medium: 0, high: 0, unknown: 0 };
    for (const h of holdings) counts[h.level]++;
    const sorted = [...holdings].sort((a, b) => (b.value_usd ?? -1) - (a.value_usd ?? -1));
    const scan: PortfolioScan = {
      schema: WALLET_SCAN_SCHEMA,
      scanned_at: new Date(input.nowMs ?? Date.now()).toISOString(),
      wallets: walletRows,
      holdings: sorted,
      skipped: Math.max(0, skipped),
      total_value_usd: total,
      counts,
      alerts,
      headline: "",
    };
    scan.headline = scanHeadline(scan);
    return scan;
  }
}

export function snapshotsOf(scan: PortfolioScan): Record<string, TokenSnapshot> {
  return Object.fromEntries(scan.holdings.map((h) => [snapshotKey(h.network, h.address), h]));
}
