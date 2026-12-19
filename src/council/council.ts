// Orchestrates one council run: gathers CoinGecko data for each ticker on Solana (xStocks) and Robinhood
// Chain, reads nortAI's own signed proof for the real stock, runs the four agents and the super agent,
// optionally asks the swappable AI model for a summary, and seals everything into the signed record.
import { randomBytes } from "node:crypto";
import type { Hex } from "viem";
import type { ChatModel } from "../adapters/ai-summary";
import {
  CATEGORY_ROBINHOOD_CHAIN_STOCKS,
  CATEGORY_XSTOCKS,
  ONCHAIN_NETWORK_SOLANA,
  PLATFORM_SOLANA,
  type CgMarket,
  type CoinGeckoClient,
  type OnchainTokenQuote,
} from "../adapters/coingecko";
import type { FetchOutcome } from "../adapters/robinhood-rhj";
import { buildVerdict } from "../core/verdict";
import { MemoryKv, type KvStore } from "../store/kv";
import type { AssetStateEvidence } from "../schema/types";
import type { EvidenceService } from "../service";
import { runAgents } from "./agents";
import { SolanaAnchor, SolanaAnchorReader } from "./anchor";
import { buildCouncilRecord, verifyCouncilRun, type CouncilVerification } from "./record";
import { fetchJupiterQuote, type TradeQuote } from "./jupiter";
import { gateTrade, type TradeCheck, type TradeIntent } from "./trade-gate";
import { decide, SUPER_AGENT_SYSTEM_PROMPT, superAgentPrompt } from "./super-agent";
import {
  COUNCIL_RULES_VERSION,
  COUNCIL_SCHEMA,
  DEFAULT_COUNCIL_THRESHOLDS,
  type CouncilAssetInput,
  type CouncilRun,
  type CouncilSourceRef,
  type CouncilSummary,
  type CouncilThresholds,
  type StockReference,
  type Venue,
  type VenueQuote,
  VENUES,
} from "./types";

import { assetClass, type AssetClass } from "./asset-class";

export const DEFAULT_COUNCIL_SYMBOLS = ["NVDA", "TSLA", "AAPL", "GOOGL", "AMZN"];
/** Solana first. Robinhood Chain is checked only when asked for. */
export const DEFAULT_COUNCIL_VENUES: Venue[] = ["solana"];

export function normaliseCouncilVenues(raw: string[] | undefined): { ok: true; venues: Venue[] } | { ok: false; message: string } {
  if (!raw || raw.length === 0) return { ok: true, venues: [...DEFAULT_COUNCIL_VENUES] };
  const out: Venue[] = [];
  for (const r of raw) {
    const v = r.trim().toLowerCase().replace(/[\s-]+/g, "_");
    const venue = v === "robinhood" ? "robinhood_chain" : v;
    if (!(VENUES as readonly string[]).includes(venue)) return { ok: false, message: `"${r}" is not a supported chain. Use solana or robinhood_chain.` };
    if (!out.includes(venue as Venue)) out.push(venue as Venue);
  }
  // Keep a stable order so records and cache keys don't depend on how the caller listed them.
  return { ok: true, venues: VENUES.filter((v) => out.includes(v)) };
}
export const MAX_COUNCIL_SYMBOLS = 10;
/** How many of the busiest stock tokens a default run checks, and how long that pick is kept. */
export const DEFAULT_PICK_COUNT = 10;
export const DEFAULT_PICK_TTL_MS = 15 * 60_000;

/** The busiest tokens with real trading, by 24h volume. */
export function pickBusiest(tokens: StockTokenListing[], count = DEFAULT_PICK_COUNT): string[] {
  return [...tokens]
    .filter((t) => (t.volume_24h_usd ?? 0) > 0)
    .sort((a, b) => (b.volume_24h_usd ?? 0) - (a.volume_24h_usd ?? 0))
    .slice(0, count)
    .map((t) => t.ticker);
}
const TICKER_RE = /^[A-Z][A-Z0-9.]{0,9}$/;

export function normaliseCouncilSymbols(raw: string[] | undefined): { ok: true; symbols: string[] } | { ok: false; message: string } {
  const list = (raw && raw.length > 0 ? raw : DEFAULT_COUNCIL_SYMBOLS).map((s) => s.trim().toUpperCase()).filter(Boolean);
  const unique = [...new Set(list)];
  const bad = unique.find((s) => !TICKER_RE.test(s));
  if (bad) return { ok: false, message: `"${bad}" is not a stock ticker.` };
  if (unique.length > MAX_COUNCIL_SYMBOLS) return { ok: false, message: `At most ${MAX_COUNCIL_SYMBOLS} tickers per council run.` };
  return { ok: true, symbols: unique };
}

export interface StockTokenListing {
  /** The stock ticker the council takes, e.g. "NVDA". */
  ticker: string;
  /** The token's own symbol, e.g. "NVDAx". */
  token: string;
  name: string;
  coin_id: string;
  price_usd: number | null;
  volume_24h_usd: number | null;
  change_24h_pct: number | null;
  /** stock, fund (ETFs, index and commodity funds) or private (a private company with no public stock). */
  asset_class: AssetClass;
}

/** Turns CoinGecko's xStocks category into the tickers the council takes, busiest first. Wrapped copies are left out. */
export function stockTokenListings(markets: CgMarket[]): StockTokenListing[] {
  const seen = new Set<string>();
  const out: StockTokenListing[] = [];
  for (const m of markets) {
    if (/^wrapped\b/i.test(m.name)) continue;
    const sym = m.symbol.toUpperCase();
    if (!sym.endsWith("X") || sym.length < 2) continue;
    const ticker = sym.slice(0, -1);
    if (!TICKER_RE.test(ticker) || seen.has(ticker)) continue;
    seen.add(ticker);
    out.push({
      ticker,
      token: `${ticker}x`,
      name: m.name.replace(/\s*xStock$/i, ""),
      coin_id: m.id,
      price_usd: m.current_price ?? null,
      volume_24h_usd: m.total_volume ?? null,
      change_24h_pct: m.price_change_percentage_24h ?? null,
      asset_class: assetClass(ticker),
    });
  }
  return out.sort((a, b) => (b.volume_24h_usd ?? 0) - (a.volume_24h_usd ?? 0));
}

/** Picks the CoinGecko market for a ticker in a stock token category (xStocks use a trailing "x", e.g. NVDAx). */
export function matchMarket(markets: CgMarket[], ticker: string): CgMarket | null {
  const t = ticker.toUpperCase();
  const candidates = markets.filter((m) => {
    const s = m.symbol.toUpperCase();
    return s === t || s === `${t}X` || s === `${t}.X`;
  });
  if (candidates.length === 0) return null;
  return candidates.reduce((best, m) => ((m.market_cap ?? 0) > (best.market_cap ?? 0) ? m : best));
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Reads the real-stock reference out of a signed nortAI evidence package. */
export function referenceFromEvidence(pkg: AssetStateEvidence, symbol: string): StockReference | null {
  if (pkg.asset_identity.status !== "matched_to_official_asset_record") return null;
  const drv = (id: string) => pkg.derivations.find((d) => d.id === id && d.status === "ok");
  const implied = pkg.derivations.find((d) => d.type === "implied_underlying_share_price" && d.status === "ok");
  const share = num(drv("drv_rhj_underlying_mid")?.value) ?? num(implied?.value);
  const multObs = pkg.observations.find((o) => o.id === "obs_rhj_current_multiplier" && o.status === "ok");
  const multiplier = num(drv("drv_onchain_multiplier")?.value) ?? num(multObs?.value);
  const token =
    num(drv("drv_rhj_normalised_token_mid")?.value) ?? num(drv("drv_rhj_reported_token_mid")?.value) ?? (share !== null && multiplier !== null ? share * multiplier : null);
  return {
    symbol,
    evidence_hash: pkg.evidence.content_hash,
    signer: pkg.evidence.signature?.signer ?? null,
    share_price_usd: share,
    token_price_usd: token,
    multiplier,
    session: pkg.session.end_user_clock.name,
    trading_halt: pkg.session.trading_halt,
    verdict: buildVerdict(pkg),
    source_id: `nortai_evidence_${symbol}`,
  };
}

function sourceFrom<T>(id: string, name: string, o: FetchOutcome<T>): CouncilSourceRef {
  return o.ok
    ? { id, name, endpoint: o.endpoint, observed_at: o.observedAt, raw_hash: o.rawHash, ok: true }
    : { id, name, endpoint: o.endpoint, observed_at: o.observedAt, raw_hash: null, ok: false, error: o.error };
}

function venueQuote(venue: Venue, m: CgMarket, sourceId: string, onchain: VenueQuote["onchain"]): VenueQuote {
  return {
    venue,
    coin_id: m.id,
    symbol: m.symbol,
    name: m.name,
    price_usd: m.current_price ?? null,
    volume_24h_usd: m.total_volume ?? null,
    market_cap_usd: m.market_cap ?? null,
    change_24h_pct: m.price_change_percentage_24h ?? null,
    last_updated: m.last_updated ?? null,
    source_id: sourceId,
    onchain,
  };
}

export interface StockTokenCouncilOptions {
  coingecko: CoinGeckoClient;
  evidence: EvidenceService;
  /** Swappable model the super agent uses for its written summary (optional). */
  chat?: ChatModel;
  signerPrivateKey?: Hex;
  thresholds?: Partial<CouncilThresholds>;
  /** Reuse a run for the same tickers for this long (default 60 s) so page views don't hammer CoinGecko. */
  cacheTtlSec?: number;
  /** Runs kept in memory (default 50). */
  maxRuns?: number;
  /** Where runs and the record's chain head are saved so they survive restarts (default: memory only). */
  kv?: KvStore;
  /** Gets a real quote for a pre-trade check (default: Jupiter). */
  quoteTrade?: (q: { mint: string; side: TradeIntent["side"]; amountUsd: number; nowMs: number }) => Promise<TradeQuote>;
  /** Writes each run's head hash to Solana (off when not given). */
  anchor?: SolanaAnchor | null;
  /** Looks anchors up when verifying (default: the public RPCs). */
  anchorReader?: SolanaAnchorReader;
}

export interface CouncilRunListing {
  run_id: string;
  checked_at: string;
  symbols: string[];
  head_hash: string;
  prev_run_head: string | null;
}

const KV_RUN = (id: string) => `nortai:council:run:${id}`;
const KV_RUNS = "nortai:council:runs";
const KV_HEAD = "nortai:council:head";
/** The run that follows a given head. Claimed with set-if-absent, so exactly one run links to each head. */
const KV_NEXT = (prevHead: string | null) => `nortai:council:next:${prevHead ?? "genesis"}`;
/** How far one run will walk forward past heads other instances claimed before giving up on a clean link. */
const MAX_LINK_STEPS = 50;
/** Saved runs are kept for 30 days. */
const KV_RUN_TTL_SEC = 30 * 24 * 3600;
/** The latest run for a cache key, shared by every server instance so they answer from one run. */
const KV_RECENT = (key: string) => `nortai:council:recent:${key}`;
/** Held by the one instance building a run for a cache key, so others wait for it instead of running too. */
const KV_BUILDING = (key: string) => `nortai:council:building:${key}`;
const BUILDING_TTL_SEC = 45;
const BUILDING_WAIT_MS = 20_000;
const BUILDING_POLL_MS = 250;

export interface CouncilRunOptions {
  nowMs?: number;
  /** Chains to check (default Solana only). */
  venues?: Venue[];
  includeSummary?: boolean;
  /** Skip the short-lived run cache. */
  fresh?: boolean;
  /** Answer a pre-trade check for this trade (the run then covers that one token). */
  trade?: TradeIntent;
}

export class StockTokenCouncil {
  readonly coingecko: CoinGeckoClient;
  readonly evidence: EvidenceService;
  readonly chat?: ChatModel;
  readonly thresholds: CouncilThresholds;
  private readonly signerPrivateKey?: Hex;
  private readonly cacheTtlMs: number;
  private readonly maxRuns: number;
  private readonly runs: CouncilRun[] = [];
  private readonly cacheKeys = new Map<string, { run: CouncilRun; atMs: number }>();
  private chainTail: Promise<unknown> = Promise.resolve();
  readonly kv: KvStore;
  readonly anchor: SolanaAnchor | null;
  readonly anchorReader: SolanaAnchorReader;
  private readonly quoteTrade: NonNullable<StockTokenCouncilOptions["quoteTrade"]>;

  constructor(opts: StockTokenCouncilOptions) {
    this.coingecko = opts.coingecko;
    this.evidence = opts.evidence;
    this.chat = opts.chat;
    this.signerPrivateKey = opts.signerPrivateKey;
    this.thresholds = { ...DEFAULT_COUNCIL_THRESHOLDS, ...opts.thresholds };
    this.cacheTtlMs = (opts.cacheTtlSec ?? 60) * 1000;
    this.maxRuns = opts.maxRuns ?? 50;
    this.kv = opts.kv ?? new MemoryKv();
    this.anchor = opts.anchor ?? null;
    this.anchorReader = opts.anchorReader ?? new SolanaAnchorReader();
    this.quoteTrade = opts.quoteTrade ?? ((q) => fetchJupiterQuote(q));
  }

  /**
   * Verifies a run: everything verifyCouncilRun checks, plus its Solana anchor when it has one.
   * A confirmed anchor adds a passing check; a wrong or failed one fails the record. One still waiting
   * for Solana is reported without counting against the record.
   */
  async verify(run: CouncilRun, opts: { expectedSigner?: string } = {}): Promise<CouncilVerification> {
    const report = await verifyCouncilRun(run, opts);
    if (!run?.anchor || !report.head_hash) return { ...report, anchor: null };
    const anchor = await this.anchorReader.check(run.anchor, run);
    const checks = [...report.checks];
    if (anchor.status === "confirmed") checks.push({ name: "solana_anchor", passed: true, detail: anchor.detail });
    if (anchor.status === "mismatch" || anchor.status === "failed" || anchor.status === "missing") {
      checks.push({ name: "solana_anchor", passed: false, detail: anchor.detail });
    }
    return { ...report, checks, valid: checks.every((c) => c.passed), anchor };
  }

  /** True when runs are saved somewhere that survives a restart. */
  /** Called once for every newly sealed run (not for cached answers). Used for public usage counts. */
  onSealed: ((run: CouncilRun) => void | Promise<void>) | null = null;

  get persistent(): boolean {
    return this.kv.kind !== "memory";
  }

  get summaryEnabled(): boolean {
    return Boolean(this.chat?.enabled);
  }

  /** The newest run, from this instance or the saved store. */
  async latest(): Promise<CouncilRun | null> {
    const head = await this.kv.get<{ run_id: string }>(KV_HEAD).catch(() => null);
    const local = this.runs[this.runs.length - 1] ?? null;
    if (head && head.run_id !== local?.run_id) return (await this.get(head.run_id)) ?? local;
    return local;
  }

  async get(runId: string): Promise<CouncilRun | null> {
    const local = this.runs.find((r) => r.run_id === runId);
    if (local) return local;
    if (!/^cr_[0-9a-f]{16}$/.test(runId)) return null;
    return this.kv.get<CouncilRun>(KV_RUN(runId)).catch(() => null);
  }

  /** Recent runs, newest first. */
  async history(limit = 50): Promise<CouncilRunListing[]> {
    const saved = await this.kv.list(KV_RUNS, limit).catch(() => [] as string[]);
    const out: CouncilRunListing[] = [];
    const seen = new Set<string>();
    for (const raw of saved) {
      try {
        const l = JSON.parse(raw) as CouncilRunListing;
        if (!seen.has(l.run_id)) out.push(l), seen.add(l.run_id);
      } catch {
        // skip a damaged entry
      }
    }
    for (const r of [...this.runs].reverse()) {
      if (seen.has(r.run_id)) continue;
      out.push(listing(r));
      seen.add(r.run_id);
    }
    return out.sort((a, b) => b.checked_at.localeCompare(a.checked_at)).slice(0, limit);
  }

  async run(symbols: string[], opts: CouncilRunOptions = {}): Promise<CouncilRun> {
    const includeSummary = opts.includeSummary ?? true;
    const venues = opts.venues && opts.venues.length > 0 ? VENUES.filter((v) => opts.venues!.includes(v)) : [...DEFAULT_COUNCIL_VENUES];
    const key = `${symbols.join(",")}|${venues.join(",")}|${includeSummary && this.summaryEnabled}`;
    const nowMs = opts.nowMs ?? Date.now();
    const cacheable = !opts.fresh && !opts.trade && opts.nowMs === undefined;
    if (!cacheable) return this.build(symbols, venues, key, includeSummary, nowMs, opts.trade);

    const hit = this.cacheKeys.get(key);
    if (hit && nowMs - hit.atMs < this.cacheTtlMs) return hit.run;
    // Two requests for the same tokens at the same moment share one run: one signed record, one anchor.
    const pending = this.inflight.get(key);
    if (pending) return pending;
    const p = this.sharedOrBuild(symbols, venues, key, includeSummary, nowMs).finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  private readonly inflight = new Map<string, Promise<CouncilRun>>();

  /**
   * Answers from a run another server instance just made, or waits for one it is making, before building a
   * new run. Without this, instances that miss their own memory cache at the same moment each seal and
   * anchor their own copy of the same check. If the store can't be reached, it just builds the run.
   */
  private async sharedOrBuild(symbols: string[], venues: Venue[], key: string, includeSummary: boolean, nowMs: number): Promise<CouncilRun> {
    const shared = await this.recentShared(key, nowMs);
    if (shared) return shared;
    const claimed = await this.kv.setIfAbsent(KV_BUILDING(key), { at: nowMs }, { ttlSec: BUILDING_TTL_SEC }).catch(() => true);
    if (!claimed) {
      const deadline = Date.now() + BUILDING_WAIT_MS;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, BUILDING_POLL_MS));
        const done = await this.recentShared(key, Date.now());
        if (done) return done;
      }
    }
    return this.build(symbols, venues, key, includeSummary, Date.now(), undefined);
  }

  /** The run another instance saved for this cache key, if it is still fresh. */
  private async recentShared(key: string, nowMs: number): Promise<CouncilRun | null> {
    const recent = await this.kv.get<{ run_id: string; at_ms: number }>(KV_RECENT(key)).catch(() => null);
    if (!recent || nowMs - recent.at_ms >= this.cacheTtlMs) return null;
    const run = await this.get(recent.run_id);
    if (!run) return null;
    this.cacheKeys.set(key, { run, atMs: recent.at_ms });
    return run;
  }

  private async build(
    symbols: string[],
    venues: Venue[],
    key: string,
    includeSummary: boolean,
    nowMs: number,
    trade: TradeIntent | undefined,
  ): Promise<CouncilRun> {
    const gathered = await this.gather(symbols, venues);
    const findings = gathered.inputs.flatMap((i) => runAgents(i, nowMs, this.thresholds));
    const decisions = symbols.map((s) => decide(s, findings, venues));
    const tradeInput = trade ? gathered.inputs.find((i) => i.symbol === trade.symbol) : undefined;
    const mint = tradeInput?.solana?.onchain?.address;
    const tradeQuote: TradeQuote | null =
      trade && mint ? await this.quoteTrade({ mint, side: trade.side, amountUsd: trade.amount_usd, nowMs }) : null;
    const tradeCheck: TradeCheck | null = trade
      ? gateTrade(trade, tradeInput, findings, decisions.find((d) => d.symbol === trade.symbol), tradeQuote)
      : null;

    let summary: CouncilSummary | null = null;
    let summaryNote: string | null = null;
    if (!includeSummary) summaryNote = "AI summary not requested.";
    else if (!this.chat || !this.chat.enabled) summaryNote = `AI summary off: ${this.chat?.disabledReason ?? "no model configured"}`;
    else {
      try {
        const r = await this.chat.complete(SUPER_AGENT_SYSTEM_PROMPT, superAgentPrompt(decisions, findings), { maxTokens: 300 });
        summary = {
          labelled: "model_interpretation",
          provider: r.provider,
          model: r.model,
          text: r.text,
          input_hash: r.input_hash,
          text_hash: r.text_hash,
          receipt_id: r.receipt_id,
          privacy_note: r.privacy_note,
          generated_at: r.generated_at,
        };
      } catch (err) {
        summaryNote = `AI summary failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    }

    // Seal runs one at a time so each links to the previous run's head. Within one instance the chainTail
    // queue orders runs; across instances each run claims the slot after its head in the store, and if
    // another instance's run got there first it follows that link and seals again on top of it.
    const runId = `cr_${randomBytes(8).toString("hex")}`;
    const sealed = this.chainTail.then(async () => {
      const build = (prevHead: string | null) =>
        buildCouncilRecord({
          header: {
            schema: COUNCIL_SCHEMA,
            run_id: runId,
            checked_at: new Date(nowMs).toISOString(),
            symbols,
            rules_version: COUNCIL_RULES_VERSION,
            thresholds: this.thresholds,
            sources: gathered.sources,
            prev_run_head: prevHead,
            ...(trade ? { trade, trade_quote: tradeQuote } : {}),
          },
          inputs: gathered.inputs,
          findings,
          decisions,
          summary,
          summaryNote,
          tradeCheck,
          signerPrivateKey: this.signerPrivateKey,
        });
      const run = await this.sealLinked(build);
      if (this.anchor) {
        try {
          run.anchor = await this.anchor.anchor(run);
          run.anchor_note = null;
        } catch (err) {
          run.anchor = null;
          run.anchor_note = `Not anchored on Solana: ${err instanceof Error ? err.message : String(err)}`;
        }
      }
      this.runs.push(run);
      if (this.runs.length > this.maxRuns) this.runs.splice(0, this.runs.length - this.maxRuns);
      if (!trade) this.cacheKeys.set(key, { run, atMs: nowMs });
      await this.save(run);
      if (!trade) {
        await this.kv
          .set(KV_RECENT(key), { run_id: run.run_id, at_ms: nowMs }, { ttlSec: Math.ceil(this.cacheTtlMs / 1000) + 5 })
          .catch(() => undefined);
      }
      if (this.onSealed) await Promise.resolve(this.onSealed(run)).catch(() => undefined);
      return run;
    });
    this.chainTail = sealed.catch(() => undefined);
    return sealed;
  }

  private defaultPick: { symbols: string[]; atMs: number } | null = null;

  /**
   * The tickers a council run checks when the caller names none: the busiest stock tokens on Solana by 24h
   * volume, picked fresh every few minutes, so the home page, the bot and the alerts follow real trading.
   * The pick is held for DEFAULT_PICK_TTL_MS so repeated calls share one cached run. Falls back to a fixed
   * list when CoinGecko can't be reached.
   */
  async defaultSymbols(nowMs = Date.now()): Promise<string[]> {
    if (this.defaultPick && nowMs - this.defaultPick.atMs < DEFAULT_PICK_TTL_MS) return this.defaultPick.symbols;
    const tokens = await this.listTokens().catch(() => [] as StockTokenListing[]);
    const busiest = pickBusiest(tokens);
    const symbols = busiest.length >= 3 ? busiest : [...DEFAULT_COUNCIL_SYMBOLS];
    this.defaultPick = { symbols, atMs: nowMs };
    return symbols;
  }

  /** Every stock token live on Solana that the council can check, busiest first. */
  async listTokens(): Promise<StockTokenListing[]> {
    const res = await this.coingecko.getCategoryMarkets(CATEGORY_XSTOCKS);
    return res.ok ? stockTokenListings(res.data) : [];
  }

  /**
   * The pre-trade guardrail: runs the council fresh for one token, then answers allow, caution or block for
   * the trade. The answer is sealed in the run's signed record, so the asking agent can keep it as proof.
   */
  async checkTrade(intent: TradeIntent): Promise<CouncilRun & { trade_check: TradeCheck }> {
    const run = await this.run([intent.symbol], { trade: intent, includeSummary: false, fresh: true });
    return run as CouncilRun & { trade_check: TradeCheck };
  }

  /**
   * Builds the run on the latest head and claims the link after that head, so two instances sealing at the
   * same moment can't both link to the same parent. A run that loses the claim reads the winner's head and
   * seals again on top of it. If the store can't be reached, the run links to the best head it knows.
   */
  private async sealLinked(build: (prevHead: string | null) => Promise<CouncilRun>): Promise<CouncilRun> {
    let prev = await this.headHash();
    for (let step = 0; step < MAX_LINK_STEPS; step++) {
      const run = await build(prev);
      let claimed: boolean;
      try {
        claimed = await this.kv.setIfAbsent(KV_NEXT(prev), { run_id: run.run_id, head_hash: run.head_hash }, { ttlSec: KV_RUN_TTL_SEC });
      } catch (err) {
        console.warn(`[nortai] could not claim the council chain link: ${err instanceof Error ? err.message : String(err)}`);
        return run;
      }
      if (claimed) {
        // Move the saved head now, before the slow anchoring step, so other instances link after this run.
        await this.kv.set(KV_HEAD, { run_id: run.run_id, head_hash: run.head_hash }).catch(() => undefined);
        return run;
      }
      const next = await this.kv.get<{ run_id: string; head_hash: string }>(KV_NEXT(prev)).catch(() => null);
      if (!next || next.run_id === run.run_id) return run;
      prev = next.head_hash;
    }
    console.warn("[nortai] council chain link: too many concurrent runs, sealing on the last head seen");
    return build(prev);
  }

  /** The head hash the next run links to: the saved head if there is one, else this instance's last run. */
  private async headHash(): Promise<string | null> {
    const saved = await this.kv.get<{ run_id: string; head_hash: string }>(KV_HEAD).catch(() => null);
    return saved?.head_hash ?? this.runs[this.runs.length - 1]?.head_hash ?? null;
  }

  /** Saves a run. A store failure never fails the run: it stays in memory and the record is still valid. */
  private async save(run: CouncilRun): Promise<void> {
    try {
      await this.kv.set(KV_RUN(run.run_id), run, { ttlSec: KV_RUN_TTL_SEC });
      await this.kv.pushCapped(KV_RUNS, JSON.stringify(listing(run)), 200);
    } catch (err) {
      console.warn(`[nortai] could not save council run ${run.run_id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Collects every agent input and the sources they came from. */
  private async gather(symbols: string[], venues: Venue[]): Promise<{ inputs: CouncilAssetInput[]; sources: CouncilSourceRef[] }> {
    const wantSol = venues.includes("solana");
    const wantRh = venues.includes("robinhood_chain");
    const [xstocks, rhChain, evidence] = await Promise.all([
      wantSol ? this.coingecko.getCategoryMarkets(CATEGORY_XSTOCKS) : Promise.resolve(null),
      wantRh ? this.coingecko.getCategoryMarkets(CATEGORY_ROBINHOOD_CHAIN_STOCKS) : Promise.resolve(null),
      // nortAI's signed proof supplies the real-stock reference (price, multiplier, session, corporate actions).
      // Private companies have no real stock to prove, so they are left out of this call.
      this.evidence.getAssetStates(symbols.filter((s) => assetClass(s) !== "private")).catch(() => null),
    ]);
    const sources: CouncilSourceRef[] = [];
    if (xstocks) sources.push(sourceFrom("cg_markets_xstocks", "CoinGecko markets: xStocks (Solana)", xstocks));
    if (rhChain) sources.push(sourceFrom("cg_markets_robinhood_chain", "CoinGecko markets: Robinhood Chain stocks", rhChain));

    const solMarkets = new Map<string, CgMarket>();
    const rhMarkets = new Map<string, CgMarket>();
    for (const s of symbols) {
      const sm = xstocks?.ok ? matchMarket(xstocks.data, s) : null;
      const rm = rhChain?.ok ? matchMarket(rhChain.data, s) : null;
      if (sm) solMarkets.set(s, sm);
      if (rm && rm.id !== sm?.id) rhMarkets.set(s, rm);
    }

    // Solana pool depth: coin ids -> Solana mint addresses -> on-chain price, volume and reserves.
    let solAddresses: Record<string, string> = {};
    let onchain: Record<string, OnchainTokenQuote> = {};
    const solIds = [...solMarkets.values()].map((m) => m.id);
    if (solIds.length > 0) {
      const addrs = await this.coingecko.getPlatformAddresses(PLATFORM_SOLANA, solIds);
      sources.push(sourceFrom("cg_coin_platforms", "CoinGecko coin list with platforms", addrs));
      if (addrs.ok) {
        solAddresses = addrs.data;
        const list = Object.values(solAddresses);
        if (list.length > 0) {
          const prices = await this.coingecko.getOnchainTokenPrices(ONCHAIN_NETWORK_SOLANA, list);
          sources.push(sourceFrom("cg_onchain_solana", "CoinGecko on-chain token prices (Solana)", prices));
          if (prices.ok) onchain = prices.data;
        }
      }
    }

    const inputs: CouncilAssetInput[] = symbols.map((symbol) => {
      const pkg = evidence?.items.find((p) => (p.asset_identity.symbol ?? p.query.input).toUpperCase() === symbol) ?? null;
      const reference = pkg ? referenceFromEvidence(pkg, symbol) : null;
      if (pkg) {
        sources.push({
          id: `nortai_evidence_${symbol}`,
          name: `nortAI signed evidence: ${symbol}`,
          endpoint: `/v1/assets/${symbol}/state`,
          observed_at: pkg.session.checked_at,
          raw_hash: pkg.evidence.content_hash,
          ok: pkg.asset_identity.status === "matched_to_official_asset_record",
        });
      }
      const sm = solMarkets.get(symbol);
      const rm = rhMarkets.get(symbol);
      let solOnchain: VenueQuote["onchain"] = null;
      if (sm) {
        const addr = solAddresses[sm.id];
        const q = addr ? onchain[addr] ?? onchain[addr.toLowerCase()] : undefined;
        if (addr && q) solOnchain = { address: addr, ...q, source_id: "cg_onchain_solana" };
      }
      return {
        symbol,
        venues,
        solana: sm ? venueQuote("solana", sm, "cg_markets_xstocks", solOnchain) : null,
        robinhood_chain: rm ? venueQuote("robinhood_chain", rm, "cg_markets_robinhood_chain", null) : null,
        reference,
      };
    });
    return { inputs, sources };
  }
}

function listing(r: CouncilRun): CouncilRunListing {
  return { run_id: r.run_id, checked_at: r.checked_at, symbols: r.symbols, head_hash: r.head_hash, prev_run_head: r.entries[0]?.prev_hash ?? null };
}

/** Builds the council from environment settings (COINGECKO_API_KEY, COINGECKO_API_PLAN) and nortAI's service. */
export function createDefaultCouncil(service: EvidenceService, coingecko: CoinGeckoClient, chat?: ChatModel, kv?: KvStore): StockTokenCouncil {
  return new StockTokenCouncil({
    coingecko,
    evidence: service,
    chat,
    signerPrivateKey: service.signerPrivateKey,
    kv,
    anchor: SolanaAnchor.fromEnv(),
  });
}
