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
export type UsageSource = "agent" | "mcp" | "site" | "browser" | "cron" | "telegram";

export const USAGE_SOURCES: UsageSource[] = ["agent", "mcp", "site", "browser", "cron", "telegram"];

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
  /** MCP client apps that connected (the name each app sends when it connects), busiest first. */
  mcp_clients: { name: string; connections: number; callers: number }[];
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
  clients: "usage:mcp_clients", // hash: client name -> connections
  clientCallers: (name: string) => `usage:mcp_clients:callers:${name}`,
};

/** The source of the request being answered, so a run sealed during it can be labelled. */
export const usageContext = new AsyncLocalStorage<{ source: UsageSource }>();

const FEED_MAX = 40;
const DAY_TTL_SEC = 40 * 86_400;

/** Sources that count as someone other than the site itself or its scheduler. */
export const OUTSIDE_SOURCES: UsageSource[] = ["agent", "mcp", "browser", "telegram"];

/** Well-known MCP client names, as apps send them, mapped to the name people know. */
const CLIENT_NAMES: Record<string, string> = {
  "claude-ai": "Claude",
  "claude.ai": "Claude",
  claude: "Claude",
  "claude-code": "Claude Code",
  "claude code": "Claude Code",
  "claude-desktop": "Claude Desktop",
  cursor: "Cursor",
  "cursor-vscode": "Cursor",
  windsurf: "Windsurf",
  vscode: "VS Code",
  "visual studio code": "VS Code",
  "github-copilot": "GitHub Copilot",
  cline: "Cline",
  "roo-code": "Roo Code",
  continue: "Continue",
  zed: "Zed",
  goose: "Goose",
  chatgpt: "ChatGPT",
  "openai-mcp": "ChatGPT",
  "mcp-inspector": "MCP Inspector",
  "mcp-remote": "mcp-remote",
};
const MAX_CLIENT_NAMES = 60;

/**
 * Turns the name an MCP client sends when it connects into a short public label. Only the app's name is
 * kept (never its version or anything else it sends), cleaned to letters, digits and a few marks.
 */
export function clientLabel(raw: unknown): string {
  if (typeof raw !== "string") return "unknown";
  const key = raw.trim().toLowerCase();
  if (CLIENT_NAMES[key]) return CLIENT_NAMES[key];
  const clean = raw
    .trim()
    .replace(/[^A-Za-z0-9 ._-]/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 32)
    .trim();
  return clean || "unknown";
}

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

  /** Counts one MCP connection (an initialize request) under the app's name, and its caller. */
  async recordClient(rawName: unknown, ip: string | null): Promise<void> {
    try {
      let name = clientLabel(rawName);
      const known = await this.kv.hgetall(K.clients);
      // Names are free text from callers: past a cap, new ones are counted together so the list stays short.
      if (!(name in known) && Object.keys(known).length >= MAX_CLIENT_NAMES) name = "other";
      const ops: Promise<unknown>[] = [this.kv.hincr(K.clients, name)];
      if (ip) ops.push(this.kv.addUnique(K.clientCallers(name), this.callerId(ip)));
      await Promise.all(ops);
    } catch (err) {
      console.warn(`[nortai] usage: ${err instanceof Error ? err.message : String(err)}`);
    }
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
    const clientCounts = await this.kv.hgetall(K.clients);
    const mcpClients = await Promise.all(
      Object.entries(clientCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .map(async ([name, connections]) => ({ name, connections, callers: await this.kv.countUnique(K.clientCallers(name)) })),
    );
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
      mcp_clients: mcpClients,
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
