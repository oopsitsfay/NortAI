// nort on Telegram. Two jobs:
//   1. A bot people can talk to. Telegram sends each message to POST /v1/telegram/webhook; the bot answers
//      commands (/council, /subscribe, ...) and passes anything else to the same chat service as /chat.
//   2. Alerts. Every newly sealed council run is compared with the last verdicts the bot announced; when a
//      stock token's verdict changes, the change goes to every subscribed chat and to TELEGRAM_CHAT_ID.
//
// Setup: make a bot with @BotFather, then set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in Vercel, and
// point Telegram at the webhook once (see docs/telegram.md). TELEGRAM_CHAT_ID (a channel or group) is optional.
// The bot never holds funds and never signs anything; it only reads, like the rest of nort.
import type { CouncilRun, SuperDecision } from "../council/types";
import type { ChatResponse } from "../chat/service";
import type { KvStore } from "../store/kv";

export const TELEGRAM_API = "https://api.telegram.org";
/** Most chats that can subscribe to alerts. */
export const MAX_SUBSCRIBERS = 1000;
/** A chat waits this long between questions, so one chat can't run up the data bill. */
export const CHAT_COOLDOWN_SEC = 4;
/** Longest message nort reads from a chat. */
export const MAX_INCOMING = 500;
const TELEGRAM_TEXT_MAX = 4000;

const KV = {
  subscribers: "tg:subscribers",
  lastVerdicts: "tg:last_verdicts",
  announced: (runId: string) => `tg:announced:${runId}`,
  cooldown: (chatId: string) => `tg:cooldown:${chatId}`,
  commandsSet: "tg:commands:v1",
};

export const BOT_COMMANDS = [
  { command: "council", description: "Latest verdicts on Solana stock tokens" },
  { command: "subscribe", description: "Get an alert when a verdict changes" },
  { command: "unsubscribe", description: "Stop alerts" },
  { command: "help", description: "What nort can do" },
];

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** The parts of a Telegram update nort reads. */
export interface TelegramUpdate {
  update_id?: number;
  message?: {
    message_id?: number;
    text?: string;
    chat?: { id?: number | string; type?: string };
  };
}

export interface ChatLike {
  readonly enabled: boolean;
  reply(req: { message: string; ai?: boolean }): Promise<ChatResponse>;
}

export interface CouncilLike {
  latest(): Promise<CouncilRun | null>;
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
  fetchImpl?: FetchLike;
  now?: () => number;
}

/** Escapes text for Telegram's HTML parse mode. */
export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const TONE_MARK: Record<SuperDecision["tone"], string> = { clear: "🟢", caution: "🟠", problem: "🔴", unavailable: "⚪" };
const TONE_WORD: Record<SuperDecision["tone"], string> = { clear: "checks out", caution: "caution", problem: "fails checks", unavailable: "no data" };

/** The Solana xStock name for a ticker ("NVDA" -> "NVDAx"). */
export function xName(symbol: string): string {
  return symbol.endsWith("x") ? symbol : `${symbol}x`;
}

function decisionLine(d: SuperDecision): string {
  return `${TONE_MARK[d.tone]} <b>${escapeHtml(xName(d.symbol))}</b> · ${TONE_WORD[d.tone]}\n${escapeHtml(d.line)}`;
}

function proofLine(run: CouncilRun, siteUrl: string): string {
  const parts = [`run <code>${escapeHtml(run.run_id)}</code>`];
  if (run.signature) parts.push("signed");
  const anchor = run.anchor?.explorer_url ? ` · <a href="${escapeHtml(run.anchor.explorer_url)}">anchored on Solana</a>` : "";
  return `${parts.join(" · ")}${anchor}\n<a href="${escapeHtml(siteUrl)}/#council">${escapeHtml(siteUrl.replace(/^https?:\/\//, ""))}</a>`;
}

/** The whole council run as one message. */
export function formatCouncil(run: CouncilRun, siteUrl: string): string {
  const lines = run.decisions.map(decisionLine);
  return `<b>nort council</b> · stock tokens on Solana\n\n${lines.join("\n\n")}\n\n${proofLine(run, siteUrl)}`;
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

export function formatAlert(changes: VerdictChange[], run: CouncilRun, siteUrl: string): string {
  const lines = changes.map((c) => {
    const was = c.from && c.from !== c.decision.tone ? `  <i>(was ${TONE_WORD[c.from]})</i>` : "";
    return `${decisionLine(c.decision)}${was}`;
  });
  return `<b>nort alert</b> · a stock token verdict changed\n\n${lines.join("\n\n")}\n\n${proofLine(run, siteUrl)}`;
}

/** A chat answer as plain Telegram text: each agent's reply, nort's last. */
export function formatChat(res: ChatResponse): string {
  const parts = res.replies
    .filter((r) => r.text.trim())
    .map((r) => (r.agent === "super" ? `<b>nort</b>: ${escapeHtml(r.text)}` : `<b>${escapeHtml(r.agent)} agent</b>: ${escapeHtml(r.text)}`));
  const text = parts.join("\n\n") || "I couldn't find an answer to that. Try a contract address or a token name.";
  return text.length > TELEGRAM_TEXT_MAX ? `${text.slice(0, TELEGRAM_TEXT_MAX - 1)}…` : text;
}

export const HELP_TEXT = [
  "<b>nort</b> · your agent's second opinion",
  "",
  "Paste a contract address or name a token and the council checks it: contract, holders, liquidity and trading.",
  "",
  "/council · latest verdicts on Solana stock tokens",
  "/subscribe · an alert when a stock token's verdict changes",
  "/unsubscribe · stop alerts",
  "",
  "Read-only. Not financial advice.",
].join("\n");

export class TelegramBot {
  private readonly fetchImpl: FetchLike;
  private readonly siteUrl: string;
  private readonly now: () => number;

  constructor(private readonly opts: TelegramBotOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.siteUrl = (opts.siteUrl ?? "https://nortai.vercel.app").replace(/\/+$/, "");
    this.now = opts.now ?? Date.now;
  }

  async send(chatId: string, html: string): Promise<boolean> {
    try {
      const res = await this.fetchImpl(`${TELEGRAM_API}/bot${this.opts.token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: html, parse_mode: "HTML", disable_web_page_preview: true }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        // Never log the URL: it holds the bot token.
        console.warn(`[nortai] telegram send failed: HTTP ${res.status}`);
        return false;
      }
      return true;
    } catch (err) {
      console.warn(`[nortai] telegram send failed: ${err instanceof Error ? err.name : "error"}`);
      return false;
    }
  }

  /** Registers the command menu once. */
  private async ensureCommands(): Promise<void> {
    const first = await this.opts.kv.setIfAbsent(KV.commandsSet, true).catch(() => false);
    if (!first) return;
    await this.fetchImpl(`${TELEGRAM_API}/bot${this.opts.token}/setMyCommands`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ commands: BOT_COMMANDS }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => undefined);
  }

  async subscribers(): Promise<string[]> {
    return (await this.opts.kv.get<string[]>(KV.subscribers).catch(() => null)) ?? [];
  }

  private async setSubscribers(ids: string[]): Promise<void> {
    await this.opts.kv.set(KV.subscribers, ids.slice(-MAX_SUBSCRIBERS));
  }

  /** Answers one incoming message. Returns the chat id it answered, or null when the update had nothing to answer. */
  async handleUpdate(update: TelegramUpdate): Promise<string | null> {
    const msg = update.message;
    const rawId = msg?.chat?.id;
    const text = msg?.text?.trim();
    if (rawId === undefined || rawId === null || !text) return null;
    const chatId = String(rawId);
    await this.ensureCommands();

    // "/council@nort_bot args" -> "council"
    const cmd = text.startsWith("/") ? text.slice(1).split(/[\s@]/)[0]!.toLowerCase() : null;
    const args = cmd ? text.replace(/^\/\S+\s*/, "") : text;

    if (cmd === "start" || cmd === "help") {
      await this.send(chatId, HELP_TEXT);
      return chatId;
    }
    if (cmd === "subscribe") {
      const ids = await this.subscribers();
      if (!ids.includes(chatId)) {
        if (ids.length >= MAX_SUBSCRIBERS) {
          await this.send(chatId, "Alerts are full right now. Try again later.");
          return chatId;
        }
        await this.setSubscribers([...ids, chatId]);
      }
      await this.send(chatId, "You're subscribed. nort will message you when a Solana stock token's verdict changes. /unsubscribe to stop.");
      return chatId;
    }
    if (cmd === "unsubscribe" || cmd === "stop") {
      const ids = await this.subscribers();
      if (ids.includes(chatId)) await this.setSubscribers(ids.filter((x) => x !== chatId));
      await this.send(chatId, "Alerts are off for this chat.");
      return chatId;
    }
    if (cmd === "council") {
      const run = this.opts.council ? await this.opts.council.latest().catch(() => null) : null;
      await this.send(chatId, run ? formatCouncil(run, this.siteUrl) : "No council run yet. Open the site once and one will run.");
      return chatId;
    }

    // Everything else is a question for the agents. "/check x" is the same as "check x".
    const question = (cmd === "check" ? `check ${args}` : cmd ? text.slice(1) : args).slice(0, MAX_INCOMING).trim();
    if (!question) {
      await this.send(chatId, HELP_TEXT);
      return chatId;
    }
    if (!this.opts.chat?.enabled) {
      await this.send(chatId, "The agents are offline on this server right now.");
      return chatId;
    }
    const free = await this.opts.kv.setIfAbsent(KV.cooldown(chatId), this.now(), { ttlSec: CHAT_COOLDOWN_SEC }).catch(() => true);
    if (!free) {
      await this.send(chatId, "One question at a time. Try again in a few seconds.");
      return chatId;
    }
    try {
      const res = await this.opts.chat.reply({ message: question });
      await this.send(chatId, formatChat(res));
    } catch {
      await this.send(chatId, "Something went wrong reading the data. Try again in a minute.");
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

    const text = formatAlert(changes, run, this.siteUrl);
    const targets = new Set(await this.subscribers());
    if (this.opts.channelId) targets.add(this.opts.channelId);
    let sent = 0;
    for (const id of targets) if (await this.send(id, text)) sent++;
    return { changes: changes.length, sent };
  }
}

/** The bot, when TELEGRAM_BOT_TOKEN is set. */
export function createTelegramBotFromEnv(
  deps: { kv: KvStore; chat?: ChatLike; council?: CouncilLike },
  env: Record<string, string | undefined> = process.env,
): TelegramBot | null {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  return new TelegramBot({
    token,
    kv: deps.kv,
    chat: deps.chat,
    council: deps.council,
    channelId: env.TELEGRAM_CHAT_ID?.trim() || null,
    siteUrl: env.PUBLIC_SITE_URL?.trim() || "https://nortai.vercel.app",
  });
}
