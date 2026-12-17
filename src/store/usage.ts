// Public usage counters: how many calls nortAI answers, from how many distinct callers, which endpoints,
// what the council decided and how many runs were anchored on Solana. Shown on /stats and /v1/stats.
//
// Privacy: a caller is counted by a salted SHA-256 of its IP address. The hash is only fed into a distinct
// count (HyperLogLog in Redis); no IP, hash or user agent is ever stored in a readable form or returned.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import type { CouncilRun } from "../council/types";
import type { KvStore } from "./kv";

/** Where a call came from. */
export type UsageSource = "agent" | "mcp" | "site" | "browser" | "cron";

export const USAGE_SOURCES: UsageSource[] = ["agent", "mcp", "site", "browser", "cron"];

export interface UsageEvent {
  kind: "check_trade" | "council";
  at: string;
  source: UsageSource | null;
  symbols: string[];
  /** check_trade: allow / caution / block. council: the strictest tone across symbols. */
  verdict: string;
  side?: string;
  amount_usd?: number;
  price_impact_pct?: number | null;
  run_id: string;
  anchor_tx: string | null;
}

export interface UsageSnapshot {
  since: string | null;
  storage: "redis" | "memory";
  calls: { total: number; today: number; by_source: Record<string, number>; by_endpoint: Record<string, number> };
  callers: { total: number; today: number; outside_total: number };
  days: { date: string; calls: number; outside_calls: number }[];
  council: { runs: number; trade_checks: number; verdicts: Record<string, number> };
  anchors: { sent: number; last: { tx: string; explorer_url: string; run_id: string; at: string } | null };
  recent: UsageEvent[];
}

const K = {
  since: "usage:since",
  total: "usage:calls", // hash: total, <source>
  endpoints: "usage:endpoints", // hash: "<METHOD> <route>"
  days: "usage:days", // hash: <date> and <date>:outside
  callers: "usage:callers",
  outsideCallers: "usage:callers:outside",
  callersDay: (d: string) => `usage:callers:${d}`,
  council: "usage:council", // hash: runs, trade_checks
  verdicts: "usage:verdicts", // hash
  anchors: "usage:anchors", // hash: sent
  lastAnchor: "usage:anchor:last",
  feed: "usage:feed",
};

/** The source of the request being answered, so a run sealed during it can be labelled. */
export const usageContext = new AsyncLocalStorage<{ source: UsageSource }>();

const FEED_MAX = 40;
const DAY_TTL_SEC = 40 * 86_400;

/** Sources that count as someone other than the site itself or its scheduler. */
export const OUTSIDE_SOURCES: UsageSource[] = ["agent", "mcp", "browser"];

/** Sorts a request into a source from its headers. Never stores them. */
export function classifySource(h: { path: string; secFetchSite?: string | null; secFetchMode?: string | null; userAgent?: string | null; mcp?: boolean }): UsageSource {
  if (h.mcp) return "mcp";
  const ua = (h.userAgent ?? "").toLowerCase();
  if (ua.includes("vercel-cron") || h.path.endsWith("/cron")) return "cron";
  if (h.secFetchSite === "same-origin") return "site";
  if (h.secFetchMode === "navigate" || (h.secFetchSite && ua.includes("mozilla"))) return "browser";
  return "agent";
}

function day(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The strictest tone across a run's decisions. */
function runVerdict(run: CouncilRun): string {
  const order = ["problem", "caution", "unavailable", "clear"];
  const tones = run.decisions.map((d) => d.tone as string);
  return order.find((t) => tones.includes(t)) ?? "clear";
}

export class UsageTracker {
  constructor(
    private readonly kv: KvStore,
    private readonly salt: string,
    private readonly now: () => number = Date.now,
  ) {}

  private callerId(ip: string): string {
    return createHash("sha256").update(`${this.salt}:${ip}`).digest("hex").slice(0, 32);
  }

  /** Counts one API call. Never throws: stats must not break an answer. */
  async recordCall(call: { method: string; route: string; source: UsageSource; ip: string | null }): Promise<void> {
    const nowMs = this.now();
    const d = day(nowMs);
    const outside = OUTSIDE_SOURCES.includes(call.source);
    const ops: Promise<unknown>[] = [
      this.kv.hincr(K.total, "total"),
      this.kv.hincr(K.total, call.source),
      this.kv.hincr(K.endpoints, `${call.method} ${call.route}`),
      this.kv.hincr(K.days, d),
    ];
    if (outside) ops.push(this.kv.hincr(K.days, `${d}:outside`));
    if (call.ip) {
      const id = this.callerId(call.ip);
      ops.push(this.kv.addUnique(K.callers, id), this.kv.addUnique(K.callersDay(d), id, { ttlSec: DAY_TTL_SEC }));
      if (outside) ops.push(this.kv.addUnique(K.outsideCallers, id));
    }
    await Promise.all(ops).catch((err) => console.warn(`[nortai] usage: ${err instanceof Error ? err.message : String(err)}`));
    await this.markSince(nowMs);
  }

  private sinceMarked = false;
  private async markSince(nowMs: number): Promise<void> {
    if (this.sinceMarked) return;
    this.sinceMarked = true;
    try {
      if (!(await this.kv.get<string>(K.since))) await this.kv.set(K.since, new Date(nowMs).toISOString());
    } catch {
      this.sinceMarked = false;
    }
  }

  /** Counts one sealed council run: its verdict, whether it was a trade check, and its anchor. */
  async recordRun(run: CouncilRun, source: UsageSource | null = usageContext.getStore()?.source ?? null): Promise<void> {
    try {
      const tc = run.trade_check ?? null;
      const verdict = tc ? tc.action : runVerdict(run);
      const ops: Promise<unknown>[] = [
        this.kv.hincr(K.council, "runs"),
        this.kv.hincr(K.verdicts, tc ? `trade:${verdict}` : `council:${verdict}`),
      ];
      if (tc) ops.push(this.kv.hincr(K.council, "trade_checks"));
      if (run.anchor) {
        ops.push(
          this.kv.hincr(K.anchors, "sent"),
          this.kv.set(K.lastAnchor, { tx: run.anchor.tx_signature, explorer_url: run.anchor.explorer_url, run_id: run.run_id, at: run.anchor.sent_at }),
        );
      }
      const event: UsageEvent = {
        kind: tc ? "check_trade" : "council",
        at: run.checked_at,
        source,
        symbols: run.symbols,
        verdict,
        ...(tc ? { side: tc.intent.side, amount_usd: tc.intent.amount_usd, price_impact_pct: tc.estimate?.price_impact_pct ?? null } : {}),
        run_id: run.run_id,
        anchor_tx: run.anchor?.tx_signature ?? null,
      };
      ops.push(this.kv.pushCapped(K.feed, JSON.stringify(event), FEED_MAX));
      await Promise.all(ops);
    } catch (err) {
      console.warn(`[nortai] usage: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async snapshot(opts: { days?: number } = {}): Promise<UsageSnapshot> {
    const nowMs = this.now();
    const today = day(nowMs);
    const [since, calls, endpoints, days, callers, outsideCallers, callersToday, council, verdicts, anchors, lastAnchor, feed] = await Promise.all([
      this.kv.get<string>(K.since),
      this.kv.hgetall(K.total),
      this.kv.hgetall(K.endpoints),
      this.kv.hgetall(K.days),
      this.kv.countUnique(K.callers),
      this.kv.countUnique(K.outsideCallers),
      this.kv.countUnique(K.callersDay(today)),
      this.kv.hgetall(K.council),
      this.kv.hgetall(K.verdicts),
      this.kv.hgetall(K.anchors),
      this.kv.get<UsageSnapshot["anchors"]["last"]>(K.lastAnchor),
      this.kv.list(K.feed, FEED_MAX),
    ]);
    const nDays = opts.days ?? 14;
    const dayList: UsageSnapshot["days"] = [];
    for (let i = nDays - 1; i >= 0; i--) {
      const d = day(nowMs - i * 86_400_000);
      dayList.push({ date: d, calls: days[d] ?? 0, outside_calls: days[`${d}:outside`] ?? 0 });
    }
    const bySource: Record<string, number> = {};
    for (const s of USAGE_SOURCES) bySource[s] = calls[s] ?? 0;
    return {
      since,
      storage: this.kv.kind,
      calls: { total: calls.total ?? 0, today: days[today] ?? 0, by_source: bySource, by_endpoint: endpoints },
      callers: { total: callers, today: callersToday, outside_total: outsideCallers },
      days: dayList,
      council: { runs: council.runs ?? 0, trade_checks: council.trade_checks ?? 0, verdicts },
      anchors: { sent: anchors.sent ?? 0, last: lastAnchor },
      recent: feed.flatMap((raw) => {
        try {
          return [JSON.parse(raw) as UsageEvent];
        } catch {
          return [];
        }
      }),
    };
  }
}
