// nort on Telegram. Two jobs:
//   1. A bot people can talk to. Telegram sends each message and button press to POST /v1/telegram/webhook.
//      Commands and buttons open the council, one token's findings, a trade check, market movers and live
//      stats; anything else goes to the same chat service as /chat.
//   2. Alerts. Every newly sealed council run is compared with the last verdicts the bot announced; when a
//      stock token's verdict changes, the change goes to every subscribed chat and to TELEGRAM_CHAT_ID.
//
// Setup: docs/telegram.md. The bot never holds funds and never signs anything; it only reads, like the rest
// of nort.
import { ASSET_CLASS_LABEL, assetClass, type AssetClass } from "../council/asset-class";
import type { StockTokenListing } from "../council/council";
import type { TradeCheck, TradeIntent } from "../council/trade-gate";
import type { AgentFinding, CouncilRun, SuperDecision } from "../council/types";
import type { ChatResponse } from "../chat/service";
import type { KvStore } from "../store/kv";
import type { UsageSnapshot } from "../store/usage";

export const TELEGRAM_API = "https://api.telegram.org";
/** Most chats that can subscribe to alerts. */
export const MAX_SUBSCRIBERS = 1000;
/** A chat waits this long between questions, so one chat can't run up the data bill. */
export const CHAT_COOLDOWN_SEC = 4;
/** A chat waits this long between trade checks (each one runs the council fresh and asks Jupiter for a quote). */
export const TRADE_COOLDOWN_SEC = 30;
/** Longest message nort reads from a chat. */
export const MAX_INCOMING = 500;
const TELEGRAM_TEXT_MAX = 4000;
const TRADE_SIZES = [100, 1_000, 10_000];

const KV = {
  subscribers: "tg:subscribers",
  lastVerdicts: "tg:last_verdicts",
  announced: (runId: string) => `tg:announced:${runId}`,
  cooldown: (chatId: string) => `tg:cooldown:${chatId}`,
  tradeCooldown: (chatId: string) => `tg:trade_cooldown:${chatId}`,
  profileSet: "tg:profile:v2",
};

export const BOT_COMMANDS = [
  { command: "council", description: "Live verdicts on the busiest stock tokens" },
  { command: "token", description: "One stock token in detail, e.g. /token NVDA" },
  { command: "markets", description: "What's moving in stock tokens on Solana" },
  { command: "alerts", description: "Turn verdict-change alerts on or off" },
  { command: "stats", description: "Live usage, counted in the open" },
  { command: "help", description: "What nort can do" },
];

export const BOT_SHORT_DESCRIPTION = "Your agent's second opinion. Live verdicts on stock tokens and a rug check on any token, signed and anchored on Solana.";
export const BOT_DESCRIPTION = [
  "nort is a council of agents that checks a trade before you make it.",
  "",
  "📊 Live verdicts on the busiest stock tokens on Solana",
  "🔎 A rug check on any token by contract address",
  "🔔 An alert when a verdict changes",
  "",
  "Every verdict is signed and anchored on Solana. Read-only, not financial advice.",
].join("\n");

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** The parts of a Telegram update nort reads. */
export interface TelegramUpdate {
  update_id?: number;
  message?: { message_id?: number; text?: string; chat?: { id?: number | string; type?: string } };
  callback_query?: {
    id?: string;
    data?: string;
    message?: { message_id?: number; chat?: { id?: number | string } };
  };
}

export interface ChatLike {
  readonly enabled: boolean;
  reply(req: { message: string; ai?: boolean }): Promise<ChatResponse>;
}

export interface CouncilLike {
  latest(): Promise<CouncilRun | null>;
  listTokens?(): Promise<StockTokenListing[]>;
  defaultSymbols?(): Promise<string[]>;
  run?(symbols: string[], opts?: { includeSummary?: boolean }): Promise<CouncilRun>;
  checkTrade?(intent: TradeIntent): Promise<CouncilRun & { trade_check: TradeCheck }>;
}

export interface TelegramBotOptions {
  token: string;
  kv: KvStore;
  /** Where the site lives, for links in messages. */
  siteUrl?: string;
  /** A channel or group that gets every alert, e.g. "@nort_alerts" or "-100123...". */
  channelId?: string | null;
  chat?: ChatLike;
  council?: CouncilLike;
  stats?: () => Promise<UsageSnapshot>;
  fetchImpl?: FetchLike;
  now?: () => number;
}

type Button = { text: string; callback_data: string } | { text: string; url: string };
type Keyboard = Button[][];

/* ------------------------------------------------------------------ formatting */

/** Escapes text for Telegram's HTML parse mode. */
export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** The Solana xStock name for a ticker ("NVDA" -> "NVDAx"). */
export function xName(symbol: string): string {
  return symbol.endsWith("x") ? symbol : `${symbol}x`;
}

const TONE_MARK: Record<SuperDecision["tone"], string> = { clear: "✅", caution: "⚠️", problem: "⛔", unavailable: "▫️" };
const TONE_WORD: Record<SuperDecision["tone"], string> = { clear: "checks out", caution: "caution", problem: "fails checks", unavailable: "no data" };
const AGENT_MARK: Record<string, string> = { price: "🔵", peg: "🟣", liquidity: "🟠", market: "🔴", safety: "🛡", super: "🟢" };
const AGENT_NAME: Record<string, string> = { price: "Price", peg: "Peg", liquidity: "Liquidity", market: "Market", safety: "Safety", super: "nort" };
const ACTION_MARK: Record<TradeCheck["action"], string> = { allow: "✅ Allow", caution: "⚠️ Caution", block: "⛔ Block" };
const SESSION_WORD: Record<string, string> = {
  regular: "market open",
  pre_market: "pre-market",
  after_hours: "after hours",
  overnight: "overnight session",
  closed: "market closed",
};

function fmtUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e4) return `$${Math.round(n / 1e3)}k`;
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toPrecision(3)}`;
}

function fmtChange(p: number | null | undefined): string {
  if (p === null || p === undefined || !Number.isFinite(p)) return "";
  return `${p >= 0 ? "▲" : "▼"}${Math.abs(p).toFixed(1)}%`;
}

function ago(iso: string, nowMs: number): string {
  const s = Math.max(0, Math.round((nowMs - Date.parse(iso)) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} d ago`;
}

/** The reasons behind a verdict, without the "Solana needs care:" lead. */
function reasonOf(d: SuperDecision): string {
  const r = d.venues.flatMap((v) => v.reasons).filter((x, i, all) => all.indexOf(x) === i);
  return r.length > 0 ? r.join(", ") : d.line;
}

/** The real market's session, read from the market agent's findings. */
function sessionOf(run: CouncilRun): string | null {
  const f = run.findings.find((x) => x.agent === "market" && typeof x.data?.session === "string");
  return f ? (SESSION_WORD[f.data.session as string] ?? null) : null;
}

function tokenLine(d: SuperDecision, t: StockTokenListing | undefined): string {
  const price = t ? `  ${fmtUsd(t.price_usd)}  ${fmtChange(t.change_24h_pct)}` : "";
  const head = `${TONE_MARK[d.tone]} <b>${escapeHtml(xName(d.symbol))}</b>${escapeHtml(price)}`;
  return d.tone === "clear" ? head : `${head}\n      └ <i>${escapeHtml(reasonOf(d))}</i>`;
}

function proofFooter(run: CouncilRun): string {
  const bits = [run.signature ? "🔏 signed" : null, run.anchor?.explorer_url ? "⛓ anchored on Solana" : null, `run <code>${escapeHtml(run.run_id)}</code>`];
  return bits.filter(Boolean).join(" · ");
}

/** The whole council run, grouped by what each token follows. */
export function formatCouncil(run: CouncilRun, tokens: StockTokenListing[] = [], nowMs = Date.now()): string {
  const byTicker = new Map(tokens.map((t) => [t.ticker, t]));
  const groups: Record<AssetClass, SuperDecision[]> = { stock: [], fund: [], private: [] };
  for (const d of run.decisions) groups[assetClass(d.symbol)].push(d);
  const counts = { clear: 0, caution: 0, problem: 0 };
  for (const d of run.decisions) if (d.tone in counts) counts[d.tone as keyof typeof counts]++;
  const session = sessionOf(run);
  const sections = (Object.keys(groups) as AssetClass[])
    .filter((k) => groups[k].length > 0)
    .map((k) => `<b>${escapeHtml(ASSET_CLASS_LABEL[k])}</b>\n${groups[k].map((d) => tokenLine(d, byTicker.get(d.symbol))).join("\n")}`);
  const tally = [`✅ ${counts.clear}`, `⚠️ ${counts.caution}`, `⛔ ${counts.problem}`].join("   ");
  return [
    `🏛 <b>nort council</b> · stock tokens on Solana`,
    `<i>checked ${ago(run.checked_at, nowMs)}${session ? ` · ${session}` : ""}</i>`,
    "",
    tally,
    "",
    sections.join("\n\n"),
    "",
    proofFooter(run),
  ].join("\n");
}

/** One token: its verdict, price and what each agent found. */
export function formatToken(symbol: string, run: CouncilRun, t: StockTokenListing | undefined): string {
  const d = run.decisions.find((x) => x.symbol === symbol);
  const cls = assetClass(symbol);
  const kind = cls === "fund" ? "ETF / fund" : cls === "private" ? "private company" : "stock";
  const lines = [`<b>${escapeHtml(xName(symbol))}</b> · ${escapeHtml(t?.name ?? symbol)} · <i>${kind}</i>`];
  if (t) lines.push(escapeHtml(`${fmtUsd(t.price_usd)}  ${fmtChange(t.change_24h_pct)}  ·  ${fmtUsd(t.volume_24h_usd)} traded in 24h`));
  if (d) lines.push("", `${TONE_MARK[d.tone]} <b>${TONE_WORD[d.tone][0]!.toUpperCase()}${TONE_WORD[d.tone].slice(1)}</b>: ${escapeHtml(d.tone === "clear" ? "every agent checks out." : reasonOf(d))}`);
  const findings = run.findings.filter((f) => f.symbol === symbol && (f.venue === "solana" || f.venue === "both"));
  if (findings.length > 0) {
    lines.push("");
    for (const f of findings) lines.push(`${AGENT_MARK[f.agent] ?? "•"} <b>${AGENT_NAME[f.agent] ?? f.agent}</b> · ${escapeHtml(f.headline)}${f.tone === "clear" ? "" : ` ${f.tone === "problem" ? "⛔" : "⚠️"}`}`);
    const why = findings.filter((f) => f.tone !== "clear").flatMap((f: AgentFinding) => f.reasoning.map((r) => `${AGENT_NAME[f.agent] ?? f.agent}: ${r}`));
    if (why.length > 0) lines.push(`<blockquote expandable>${escapeHtml(why.join("\n"))}</blockquote>`);
  }
  lines.push("", proofFooter(run));
  return lines.join("\n");
}

export function formatTrade(tc: TradeCheck, run: CouncilRun): string {
  const e = tc.estimate;
  const lines = [
    `🛡 <b>Trade check</b> · ${tc.intent.side} ${escapeHtml(fmtUsd(tc.intent.amount_usd))} of <b>${escapeHtml(xName(tc.intent.symbol))}</b>`,
    "",
    `<b>${ACTION_MARK[tc.action]}</b>`,
    escapeHtml(tc.line),
  ];
  const facts = [
    e.price_impact_pct !== null ? `price impact ${e.price_impact_pct.toFixed(2)}%${e.price_impact_source === "jupiter" ? " (Jupiter quote)" : " (estimate)"}` : null,
    e.pool_reserve_usd !== null ? `${fmtUsd(e.pool_reserve_usd)} in pools` : null,
    e.share_of_24h_volume_pct !== null ? `${e.share_of_24h_volume_pct.toFixed(1)}% of a day's volume` : null,
  ].filter(Boolean);
  if (facts.length > 0) lines.push("", ...facts.map((f) => `• ${escapeHtml(f!)}`));
  lines.push("", proofFooter(run));
  return lines.join("\n");
}

export function formatMarkets(tokens: StockTokenListing[]): string {
  const traded = tokens.filter((t) => (t.volume_24h_usd ?? 0) >= 10_000 && t.change_24h_pct !== null);
  const row = (t: StockTokenListing) => `<b>${escapeHtml(t.token)}</b>  ${escapeHtml(`${fmtUsd(t.price_usd)}  ${fmtChange(t.change_24h_pct)}`)}`;
  const busiest = [...tokens].sort((a, b) => (b.volume_24h_usd ?? 0) - (a.volume_24h_usd ?? 0)).slice(0, 5);
  const up = [...traded].sort((a, b) => (b.change_24h_pct ?? 0) - (a.change_24h_pct ?? 0)).slice(0, 5);
  const down = [...traded].sort((a, b) => (a.change_24h_pct ?? 0) - (b.change_24h_pct ?? 0)).slice(0, 5);
  return [
    `🔥 <b>Stock tokens on Solana</b> · last 24h`,
    `<i>${tokens.length} tokens live · from CoinGecko</i>`,
    "",
    `<b>Busiest</b>`,
    ...busiest.map((t) => `${row(t)}  ·  ${escapeHtml(fmtUsd(t.volume_24h_usd))}`),
    "",
    `<b>Up most</b>`,
    ...up.map(row),
    "",
    `<b>Down most</b>`,
    ...down.map(row),
  ].join("\n");
}

export function formatStats(s: UsageSnapshot): string {
  const mcp = s.calls.by_source.mcp ?? 0;
  const clients = s.mcp_clients.slice(0, 3).map((c) => c.name).join(", ");
  return [
    `📈 <b>nort, counted in the open</b>`,
    "",
    `<b>${s.calls.total.toLocaleString("en-US")}</b> API + MCP calls (${s.calls.today} today)`,
    `<b>${mcp.toLocaleString("en-US")}</b> through MCP`,
    `<b>${s.callers.outside_total.toLocaleString("en-US")}</b> distinct callers from outside`,
    `<b>${s.anchors.sent.toLocaleString("en-US")}</b> council runs anchored on Solana`,
    clients ? `\n<i>plugged in: ${escapeHtml(clients)}</i>` : "",
    "",
    `No IPs stored. Real traffic only.`,
  ].join("\n");
}

export interface VerdictChange {
  symbol: string;
  from: SuperDecision["tone"] | null;
  decision: SuperDecision;
}

type Remembered = Record<string, { tone: SuperDecision["tone"]; line: string }>;

/**
 * What changed between the verdicts the bot last announced and a new run. A symbol counts as changed when its
 * tone moves, or its reason changes while it is not clear. With nothing remembered, every non-clear verdict is
 * new, so the first alert says what needs care right now.
 */
export function diffVerdicts(previous: Remembered | null, run: CouncilRun): VerdictChange[] {
  const out: VerdictChange[] = [];
  for (const d of run.decisions) {
    const prev = previous?.[d.symbol] ?? null;
    if (!prev) {
      if (d.tone !== "clear" && d.tone !== "unavailable") out.push({ symbol: d.symbol, from: null, decision: d });
      continue;
    }
    if (prev.tone !== d.tone) out.push({ symbol: d.symbol, from: prev.tone, decision: d });
    else if (d.tone !== "clear" && prev.line !== d.line) out.push({ symbol: d.symbol, from: prev.tone, decision: d });
  }
  return out;
}

export function formatAlert(changes: VerdictChange[], run: CouncilRun, tokens: StockTokenListing[] = []): string {
  const byTicker = new Map(tokens.map((t) => [t.ticker, t]));
  const blocks = changes.map((c) => {
    const t = byTicker.get(c.symbol);
    const now = `now <b>${TONE_WORD[c.decision.tone]}</b>`;
    const was = c.from && c.from !== c.decision.tone ? ` <i>(was ${TONE_WORD[c.from]})</i>` : "";
    const price = t ? `\n${escapeHtml(`${fmtUsd(t.price_usd)}  ${fmtChange(t.change_24h_pct)}`)}` : "";
    const why = c.decision.tone === "clear" ? "" : `\n└ ${escapeHtml(reasonOf(c.decision))}`;
    return `${TONE_MARK[c.decision.tone]} <b>${escapeHtml(xName(c.symbol))}</b> · ${now}${was}${why}${price}`;
  });
  return [`🔔 <b>nort alert</b> · ${changes.length === 1 ? "a verdict changed" : `${changes.length} verdicts changed`}`, "", blocks.join("\n\n"), "", proofFooter(run)].join("\n");
}

/** A chat answer: each agent's reply under its colour, nort's last. */
export function formatChat(res: ChatResponse): string {
  const parts = res.replies
    .filter((r) => r.text.trim())
    .map((r) => `${AGENT_MARK[r.agent] ?? "•"} <b>${AGENT_NAME[r.agent] ?? escapeHtml(r.agent)}</b>\n${escapeHtml(r.text)}`);
  const text = parts.join("\n\n") || "I couldn't find an answer to that. Try a contract address or a token name.";
  return text.length > TELEGRAM_TEXT_MAX ? `${text.slice(0, TELEGRAM_TEXT_MAX - 1)}…` : text;
}

export const HELP_TEXT = [
  "<b>nort</b> · your agent's second opinion",
  "",
  "A council of agents checks a trade before you make it, then gives one plain answer. Every verdict is signed and anchored on Solana.",
  "",
  "🏛 /council · live verdicts on the busiest stock tokens",
  "🔎 /token NVDA · one token in detail, plus a trade check",
  "🔥 /markets · what's moving",
  "🔔 /alerts · a message when a verdict changes",
  "📈 /stats · live usage",
  "",
  "Or just paste a contract address, or ask \"is bonk safe?\"",
  "",
  "<i>Read-only. Not financial advice.</i>",
].join("\n");

/* ------------------------------------------------------------------ bot */

export class TelegramBot {
  private readonly fetchImpl: FetchLike;
  private readonly siteUrl: string;
  private readonly now: () => number;

  constructor(private readonly opts: TelegramBotOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.siteUrl = (opts.siteUrl ?? "https://nortai.vercel.app").replace(/\/+$/, "");
    this.now = opts.now ?? Date.now;
  }

  private async api(method: string, body: Record<string, unknown>): Promise<boolean> {
    try {
      const res = await this.fetchImpl(`${TELEGRAM_API}/bot${this.opts.token}/${method}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      // Never log the URL: it holds the bot token.
      if (!res.ok) console.warn(`[nortai] telegram ${method} failed: HTTP ${res.status}`);
      return res.ok;
    } catch (err) {
      console.warn(`[nortai] telegram ${method} failed: ${err instanceof Error ? err.name : "error"}`);
      return false;
    }
  }

  async send(chatId: string, html: string, keyboard?: Keyboard): Promise<boolean> {
    return this.api("sendMessage", {
      chat_id: chatId,
      text: html,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
    });
  }

  private async edit(chatId: string, messageId: number, html: string, keyboard?: Keyboard): Promise<boolean> {
    return this.api("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: html,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
    });
  }

  /** Sets the bot's command menu and its profile texts once. */
  private async ensureProfile(): Promise<void> {
    const first = await this.opts.kv.setIfAbsent(KV.profileSet, true).catch(() => false);
    if (!first) return;
    await Promise.all([
      this.api("setMyCommands", { commands: BOT_COMMANDS }),
      this.api("setMyShortDescription", { short_description: BOT_SHORT_DESCRIPTION }),
      this.api("setMyDescription", { description: BOT_DESCRIPTION }),
    ]);
  }

  async subscribers(): Promise<string[]> {
    return (await this.opts.kv.get<string[]>(KV.subscribers).catch(() => null)) ?? [];
  }

  private async setSubscribers(ids: string[]): Promise<void> {
    await this.opts.kv.set(KV.subscribers, ids.slice(-MAX_SUBSCRIBERS));
  }

  private async tokens(): Promise<StockTokenListing[]> {
    return (await this.opts.council?.listTokens?.().catch(() => [] as StockTokenListing[])) ?? [];
  }

  /* -------------------------------------------------------------- keyboards */

  private menuKeyboard(subscribed: boolean): Keyboard {
    return [
      [
        { text: "🏛 Council", callback_data: "council" },
        { text: "🔥 Markets", callback_data: "markets" },
      ],
      [
        { text: subscribed ? "🔕 Alerts off" : "🔔 Alerts on", callback_data: subscribed ? "unsub" : "sub" },
        { text: "📈 Live stats", callback_data: "stats" },
      ],
      [
        { text: "🌐 Open nort", url: this.siteUrl },
        { text: "🔌 Plug in your agent", url: `${this.siteUrl}/#for-agents` },
      ],
    ];
  }

  private councilKeyboard(run: CouncilRun): Keyboard {
    const tickers = run.decisions.map((d) => d.symbol);
    const rows: Keyboard = [];
    for (let i = 0; i < tickers.length; i += 5) rows.push(tickers.slice(i, i + 5).map((s) => ({ text: xName(s), callback_data: `t:${s}` })));
    const last: Button[] = [{ text: "🔄 Refresh", callback_data: "council" }];
    if (run.anchor?.explorer_url) last.push({ text: "🧾 Proof on Solana", url: run.anchor.explorer_url });
    rows.push(last);
    return rows;
  }

  private tokenKeyboard(symbol: string, run: CouncilRun): Keyboard {
    const rows: Keyboard = [TRADE_SIZES.map((n) => ({ text: `🛡 Check ${fmtUsd(n)} buy`, callback_data: `tc:${symbol}:buy:${n}` }))];
    const nav: Button[] = [{ text: "⬅️ Council", callback_data: "council" }];
    if (run.anchor?.explorer_url) nav.push({ text: "🧾 Proof", url: run.anchor.explorer_url });
    rows.push(nav);
    return rows;
  }

  /* -------------------------------------------------------------- screens */

  private async welcome(chatId: string): Promise<void> {
    const subscribed = (await this.subscribers()).includes(chatId);
    const caption = [
      "<b>nort</b> · your agent's second opinion",
      "",
      "A council of agents checks a trade before you make it, then gives one plain answer. Every verdict is signed and anchored on Solana.",
      "",
      "🏛 Live verdicts on the busiest stock tokens",
      "🔎 Paste any contract for a rug check",
      "🔔 An alert when a verdict changes",
    ].join("\n");
    const sent = await this.api("sendPhoto", {
      chat_id: chatId,
      photo: `${this.siteUrl}/telegram/welcome.png`,
      caption,
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: this.menuKeyboard(subscribed) },
    });
    if (!sent) await this.send(chatId, caption, this.menuKeyboard(subscribed));
  }

  private async council(chatId: string, editId?: number): Promise<void> {
    const c = this.opts.council;
    let run = c ? await c.latest().catch(() => null) : null;
    // The latest run may be someone's custom pick or a one-token trade check: show the default set instead.
    if (c?.defaultSymbols && c.run) {
      const wanted = await c.defaultSymbols().catch(() => null);
      if (wanted && (!run || run.trade_check || wanted.some((s) => !run!.symbols.includes(s)))) {
        run = (await c.run(wanted, { includeSummary: false }).catch(() => null)) ?? run;
      }
    }
    if (!run) {
      await this.send(chatId, "No council run yet. Try again in a minute.");
      return;
    }
    const text = formatCouncil(run, await this.tokens(), this.now());
    const kb = this.councilKeyboard(run);
    if (editId !== undefined && (await this.edit(chatId, editId, text, kb))) return;
    await this.send(chatId, text, kb);
  }

  private async token(chatId: string, rawSymbol: string): Promise<void> {
    const symbol = rawSymbol.trim().toUpperCase().replace(/^\$/, "");
    const tokens = await this.tokens();
    const ticker = tokens.find((t) => t.ticker === symbol || t.token.toUpperCase() === symbol)?.ticker ?? (/^[A-Z][A-Z0-9.]{0,9}$/.test(symbol) ? symbol : null);
    if (!ticker) {
      await this.send(chatId, "Send a ticker, like <code>/token NVDA</code>.");
      return;
    }
    if (tokens.length > 0 && !tokens.some((t) => t.ticker === ticker)) {
      await this.send(chatId, `<b>${escapeHtml(xName(ticker))}</b> isn't a stock token on Solana. For any other token, paste its contract address.`);
      return;
    }
    const c = this.opts.council;
    let run = c ? await c.latest().catch(() => null) : null;
    if (!run?.decisions.some((d) => d.symbol === ticker) && c?.run) run = await c.run([ticker], { includeSummary: false }).catch(() => null);
    if (!run?.decisions.some((d) => d.symbol === ticker)) {
      await this.send(chatId, "Couldn't check that token right now. Try again in a minute.");
      return;
    }
    await this.send(chatId, formatToken(ticker, run, tokens.find((t) => t.ticker === ticker)), this.tokenKeyboard(ticker, run));
  }

  private async trade(chatId: string, symbol: string, side: string, amount: number): Promise<void> {
    const c = this.opts.council;
    if (!c?.checkTrade || (side !== "buy" && side !== "sell") || !TRADE_SIZES.includes(amount)) return;
    const free = await this.opts.kv.setIfAbsent(KV.tradeCooldown(chatId), true, { ttlSec: TRADE_COOLDOWN_SEC }).catch(() => true);
    if (!free) {
      await this.send(chatId, "One trade check every 30 seconds. Try again shortly.");
      return;
    }
    try {
      const run = await c.checkTrade({ symbol, side, amount_usd: amount, venue: "solana" });
      const kb: Keyboard = [[{ text: `⬅️ ${xName(symbol)}`, callback_data: `t:${symbol}` }, ...(run.anchor?.explorer_url ? [{ text: "🧾 Proof", url: run.anchor.explorer_url }] : [])]];
      await this.send(chatId, formatTrade(run.trade_check, run), kb);
    } catch {
      await this.send(chatId, "The trade check couldn't run right now. Try again in a minute.");
    }
  }

  private async markets(chatId: string): Promise<void> {
    const tokens = await this.tokens();
    if (tokens.length === 0) {
      await this.send(chatId, "Market data isn't available right now.");
      return;
    }
    const busiest = [...tokens].sort((a, b) => (b.volume_24h_usd ?? 0) - (a.volume_24h_usd ?? 0)).slice(0, 5);
    await this.send(chatId, formatMarkets(tokens), [busiest.map((t) => ({ text: t.token, callback_data: `t:${t.ticker}` }))]);
  }

  private async stats(chatId: string): Promise<void> {
    const s = this.opts.stats ? await this.opts.stats().catch(() => null) : null;
    if (!s) {
      await this.send(chatId, "Stats aren't available right now.");
      return;
    }
    await this.send(chatId, formatStats(s), [[{ text: "📈 Full stats", url: `${this.siteUrl}/stats` }]]);
  }

  private async setAlerts(chatId: string, on: boolean): Promise<void> {
    const ids = await this.subscribers();
    if (on && !ids.includes(chatId)) {
      if (ids.length >= MAX_SUBSCRIBERS) {
        await this.send(chatId, "Alerts are full right now. Try again later.");
        return;
      }
      await this.setSubscribers([...ids, chatId]);
    }
    if (!on && ids.includes(chatId)) await this.setSubscribers(ids.filter((x) => x !== chatId));
    await this.send(
      chatId,
      on
        ? "🔔 <b>Alerts on.</b> nort will message you when a verdict on a stock token changes, with the reason and the proof."
        : "🔕 <b>Alerts off</b> for this chat.",
      [[on ? { text: "🔕 Turn off", callback_data: "unsub" } : { text: "🔔 Turn on", callback_data: "sub" }, { text: "🏛 Council", callback_data: "council" }]],
    );
  }

  private async ask(chatId: string, question: string): Promise<void> {
    if (!this.opts.chat?.enabled) {
      await this.send(chatId, "The agents are offline on this server right now.");
      return;
    }
    const free = await this.opts.kv.setIfAbsent(KV.cooldown(chatId), this.now(), { ttlSec: CHAT_COOLDOWN_SEC }).catch(() => true);
    if (!free) {
      await this.send(chatId, "One question at a time. Try again in a few seconds.");
      return;
    }
    await this.api("sendChatAction", { chat_id: chatId, action: "typing" });
    try {
      const res = await this.opts.chat.reply({ message: question });
      await this.send(chatId, formatChat(res));
    } catch {
      await this.send(chatId, "Something went wrong reading the data. Try again in a minute.");
    }
  }

  /* -------------------------------------------------------------- routing */

  /** Answers one incoming message or button press. Returns the chat id it answered, or null when there was nothing to answer. */
  async handleUpdate(update: TelegramUpdate): Promise<string | null> {
    if (update.callback_query) return this.handleButton(update.callback_query);
    const msg = update.message;
    const rawId = msg?.chat?.id;
    const text = msg?.text?.trim();
    if (rawId === undefined || rawId === null || !text) return null;
    const chatId = String(rawId);
    await this.ensureProfile();

    // "/council@nort_bot args" -> "council"
    const cmd = text.startsWith("/") ? text.slice(1).split(/[\s@]/)[0]!.toLowerCase() : null;
    const args = cmd ? text.replace(/^\/\S+\s*/, "").trim() : text;

    switch (cmd) {
      case "start":
        await this.welcome(chatId);
        return chatId;
      case "help":
        await this.send(chatId, HELP_TEXT, this.menuKeyboard((await this.subscribers()).includes(chatId)));
        return chatId;
      case "subscribe":
        await this.setAlerts(chatId, true);
        return chatId;
      case "unsubscribe":
      case "stop":
        await this.setAlerts(chatId, false);
        return chatId;
      case "alerts": {
        const on = (await this.subscribers()).includes(chatId);
        await this.setAlerts(chatId, args === "off" ? false : args === "on" ? true : !on);
        return chatId;
      }
      case "council":
        await this.council(chatId);
        return chatId;
      case "token":
        await this.token(chatId, args);
        return chatId;
      case "markets":
        await this.markets(chatId);
        return chatId;
      case "stats":
        await this.stats(chatId);
        return chatId;
    }

    // "$NVDAx" or "NVDAx" on its own opens that stock token.
    const single = text.match(/^\$?([A-Za-z][A-Za-z0-9.]{0,9})$/);
    if (!cmd && single && /x$/.test(single[1]!) && (await this.tokens()).some((t) => t.token.toLowerCase() === single[1]!.toLowerCase())) {
      await this.token(chatId, single[1]!.slice(0, -1));
      return chatId;
    }

    // Everything else is a question for the agents. "/check x" is the same as "check x".
    const question = (cmd === "check" ? `check ${args}` : cmd ? text.slice(1) : args).slice(0, MAX_INCOMING).trim();
    if (!question) {
      await this.send(chatId, HELP_TEXT);
      return chatId;
    }
    await this.ask(chatId, question);
    return chatId;
  }

  private async handleButton(q: NonNullable<TelegramUpdate["callback_query"]>): Promise<string | null> {
    const rawId = q.message?.chat?.id;
    if (q.id) await this.api("answerCallbackQuery", { callback_query_id: q.id });
    if (rawId === undefined || rawId === null || !q.data) return null;
    const chatId = String(rawId);
    const [kind, a, b, c] = q.data.split(":");
    switch (kind) {
      case "council":
        await this.council(chatId, q.message?.message_id);
        break;
      case "markets":
        await this.markets(chatId);
        break;
      case "stats":
        await this.stats(chatId);
        break;
      case "sub":
        await this.setAlerts(chatId, true);
        break;
      case "unsub":
        await this.setAlerts(chatId, false);
        break;
      case "t":
        if (a) await this.token(chatId, a);
        break;
      case "tc":
        if (a && b && c) await this.trade(chatId, a, b, Number(c));
        break;
      default:
        return null;
    }
    return chatId;
  }

  /**
   * Called for every newly sealed council run. Announces verdict changes once per run, even when several
   * server instances see the same run. Trade checks are personal, so they are never announced.
   */
  async announceRun(run: CouncilRun): Promise<{ changes: number; sent: number }> {
    if (run.trade_check) return { changes: 0, sent: 0 };
    const kv = this.opts.kv;
    const fresh = await kv.setIfAbsent(KV.announced(run.run_id), true, { ttlSec: 7 * 86_400 }).catch(() => false);
    if (!fresh) return { changes: 0, sent: 0 };
    const previous = await kv.get<Remembered>(KV.lastVerdicts).catch(() => null);
    const changes = diffVerdicts(previous, run);
    const next: Remembered = { ...(previous ?? {}) };
    for (const d of run.decisions) next[d.symbol] = { tone: d.tone, line: d.line };
    await kv.set(KV.lastVerdicts, next).catch(() => undefined);
    if (changes.length === 0) return { changes: 0, sent: 0 };

    const text = formatAlert(changes, run, await this.tokens());
    const kb: Keyboard = [
      changes.slice(0, 4).map((ch) => ({ text: `🔎 ${xName(ch.symbol)}`, callback_data: `t:${ch.symbol}` })),
      [{ text: "🏛 Council", callback_data: "council" }, ...(run.anchor?.explorer_url ? [{ text: "🧾 Proof on Solana", url: run.anchor.explorer_url }] : [])],
    ];
    const targets = new Set(await this.subscribers());
    if (this.opts.channelId) targets.add(this.opts.channelId);
    let sent = 0;
    for (const id of targets) if (await this.send(id, text, kb)) sent++;
    return { changes: changes.length, sent };
  }
}

/** The bot, when TELEGRAM_BOT_TOKEN is set. */
export function createTelegramBotFromEnv(
  deps: { kv: KvStore; chat?: ChatLike; council?: CouncilLike; stats?: () => Promise<UsageSnapshot> },
  env: Record<string, string | undefined> = process.env,
): TelegramBot | null {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  return new TelegramBot({
    token,
    kv: deps.kv,
    chat: deps.chat,
    council: deps.council,
    stats: deps.stats,
    channelId: env.TELEGRAM_CHAT_ID?.trim() || null,
    siteUrl: env.PUBLIC_SITE_URL?.trim() || "https://nortai.vercel.app",
  });
}
