import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { registerTelegramRoutes } from "../src/api/telegram-routes";
import { diffVerdicts, escapeHtml, formatAlert, TelegramBot, xName } from "../src/bot/telegram";
import type { ChatResponse } from "../src/chat/service";
import type { CouncilRun, SuperDecision } from "../src/council/types";
import { MemoryKv } from "../src/store/kv";

const decision = (symbol: string, tone: SuperDecision["tone"], line = `${symbol} line`): SuperDecision =>
  ({ symbol, tone, line, venues: [], rules_version: "council-rules@1.0.0" }) as unknown as SuperDecision;

const runOf = (id: string, decisions: SuperDecision[], extra: Partial<CouncilRun> = {}): CouncilRun =>
  ({
    run_id: id,
    checked_at: "2026-12-19T00:00:00Z",
    symbols: decisions.map((d) => d.symbol),
    decisions,
    findings: [],
    entries: [],
    head_hash: "0xabc",
    signature: null,
    anchor: { explorer_url: "https://explorer.solana.com/tx/abc" },
    ...extra,
  }) as unknown as CouncilRun;

function fakeTelegram() {
  const sent: { chat_id: string; text: string }[] = [];
  const calls: string[] = [];
  const fetchImpl = async (url: string, init?: RequestInit) => {
    calls.push(url.replace(/bot[^/]+/, "bot<token>"));
    if (url.endsWith("/sendMessage")) sent.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  return { sent, calls, fetchImpl };
}

const chatAnswer: ChatResponse = {
  schema: "nortai/chat@0.1",
  checked_at: "",
  replies: [
    { agent: "safety", text: "No mint authority <ok>" },
    { agent: "super", text: "Looks fine." },
  ],
  context: { token: null, wallets: null },
  suggestions: [],
  ai: { planned: false, wrote: false, model: null, note: null },
} as unknown as ChatResponse;

function makeBot(extra: { channelId?: string } = {}) {
  const tg = fakeTelegram();
  const kv = new MemoryKv();
  const questions: string[] = [];
  const bot = new TelegramBot({
    token: "123:secret",
    kv,
    channelId: extra.channelId ?? null,
    fetchImpl: tg.fetchImpl,
    chat: { enabled: true, reply: async (r) => (questions.push(r.message), chatAnswer) },
    council: { latest: async () => runOf("cr_1", [decision("NVDA", "caution", "Solana needs care: corporate action in progress.")]) },
  });
  return { bot, kv, tg, questions };
}

const msg = (text: string, chat = 42) => ({ message: { text, chat: { id: chat, type: "private" } } });

describe("telegram formatting", () => {
  it("escapes html and names xStocks", () => {
    expect(escapeHtml("a<b>&c")).toBe("a&lt;b&gt;&amp;c");
    expect(xName("NVDA")).toBe("NVDAx");
    expect(xName("NVDAx")).toBe("NVDAx");
  });

  it("an alert names the change and links the anchor", () => {
    const run = runOf("cr_9", [decision("TSLA", "caution", "Solana needs care: <halt>")]);
    const text = formatAlert([{ symbol: "TSLA", from: "clear", decision: run.decisions[0]! }], run, "https://nortai.vercel.app");
    expect(text).toContain("<b>TSLAx</b> · caution");
    expect(text).toContain("(was checks out)");
    expect(text).toContain("&lt;halt&gt;");
    expect(text).toContain("https://explorer.solana.com/tx/abc");
  });
});

describe("diffVerdicts", () => {
  it("with nothing remembered, only non-clear verdicts are news", () => {
    const run = runOf("cr_1", [decision("NVDA", "caution"), decision("TSLA", "clear")]);
    expect(diffVerdicts(null, run).map((c) => c.symbol)).toEqual(["NVDA"]);
  });

  it("flags tone changes and new reasons, not repeats", () => {
    const prev = { NVDA: { tone: "caution" as const, line: "a" }, TSLA: { tone: "clear" as const, line: "x" }, AAPL: { tone: "caution" as const, line: "b" } };
    const run = runOf("cr_2", [decision("NVDA", "caution", "a"), decision("TSLA", "problem", "y"), decision("AAPL", "caution", "c")]);
    expect(diffVerdicts(prev, run).map((c) => [c.symbol, c.from])).toEqual([
      ["TSLA", "clear"],
      ["AAPL", "caution"],
    ]);
  });
});

describe("TelegramBot.announceRun", () => {
  it("sends a change once per run to subscribers and the channel, then stays quiet on repeats", async () => {
    const { bot, tg } = makeBot({ channelId: "@nort_alerts" });
    await bot.handleUpdate(msg("/subscribe"));
    tg.sent.length = 0;

    const first = runOf("cr_a", [decision("NVDA", "caution"), decision("TSLA", "clear")]);
    expect(await bot.announceRun(first)).toEqual({ changes: 1, sent: 2 });
    expect(new Set(tg.sent.map((s) => s.chat_id))).toEqual(new Set(["42", "@nort_alerts"]));

    // The same run again (another instance) and an identical later run announce nothing.
    expect(await bot.announceRun(first)).toEqual({ changes: 0, sent: 0 });
    expect(await bot.announceRun(runOf("cr_b", [decision("NVDA", "caution"), decision("TSLA", "clear")]))).toEqual({ changes: 0, sent: 0 });

    // A real change goes out.
    expect((await bot.announceRun(runOf("cr_c", [decision("NVDA", "clear"), decision("TSLA", "clear")]))).changes).toBe(1);
  });

  it("never announces trade checks", async () => {
    const { bot, tg } = makeBot({ channelId: "@c" });
    const run = runOf("cr_t", [decision("NVDA", "problem")], { trade_check: { verdict: "block" } as never });
    expect(await bot.announceRun(run)).toEqual({ changes: 0, sent: 0 });
    expect(tg.sent).toHaveLength(0);
  });
});

describe("TelegramBot.handleUpdate", () => {
  it("subscribes and unsubscribes a chat", async () => {
    const { bot } = makeBot();
    await bot.handleUpdate(msg("/subscribe@nort_bot"));
    expect(await bot.subscribers()).toEqual(["42"]);
    await bot.handleUpdate(msg("/subscribe"));
    expect(await bot.subscribers()).toEqual(["42"]);
    await bot.handleUpdate(msg("/unsubscribe"));
    expect(await bot.subscribers()).toEqual([]);
  });

  it("answers /council from the latest run without starting a new one", async () => {
    const { bot, tg } = makeBot();
    await bot.handleUpdate(msg("/council"));
    expect(tg.sent.at(-1)?.text).toContain("NVDAx");
    expect(tg.sent.at(-1)?.text).toContain("corporate action in progress");
  });

  it("passes questions to the chat service and holds a short cooldown per chat", async () => {
    const { bot, tg, questions } = makeBot();
    await bot.handleUpdate(msg("is bonk safe?"));
    await bot.handleUpdate(msg("/check BONK"));
    await bot.handleUpdate(msg("is wif safe?", 7));
    expect(questions).toEqual(["is bonk safe?", "is wif safe?"]);
    expect(tg.sent.map((s) => s.text).some((t) => t.includes("One question at a time"))).toBe(true);
    const answer = tg.sent.find((s) => s.text.includes("Looks fine."))!;
    expect(answer.text).toContain("<b>safety agent</b>: No mint authority &lt;ok&gt;");
    expect(answer.text).toContain("<b>nort</b>: Looks fine.");
  });

  it("registers the command menu once and ignores updates without text", async () => {
    const { bot, tg } = makeBot();
    expect(await bot.handleUpdate({ message: { chat: { id: 1 } } })).toBeNull();
    await bot.handleUpdate(msg("/help"));
    await bot.handleUpdate(msg("/help"));
    expect(tg.calls.filter((u) => u.endsWith("/setMyCommands"))).toHaveLength(1);
  });
});

describe("POST /v1/telegram/webhook", () => {
  it("refuses a wrong secret and answers with the right one", async () => {
    const { bot, tg } = makeBot();
    const app = new Hono();
    registerTelegramRoutes(app, bot, { secret: "s3cret" });
    const post = (secret: string | null) =>
      app.request("/v1/telegram/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", ...(secret ? { "x-telegram-bot-api-secret-token": secret } : {}) },
        body: JSON.stringify(msg("/help")),
      });
    expect((await post(null)).status).toBe(401);
    expect((await post("nope")).status).toBe(401);
    expect(tg.sent).toHaveLength(0);
    expect((await post("s3cret")).status).toBe(200);
    expect(tg.sent).toHaveLength(1);
  });

  it("is off without a bot or a secret", async () => {
    const app = new Hono();
    registerTelegramRoutes(app, null, { secret: "x" });
    expect((await app.request("/v1/telegram/webhook", { method: "POST", body: "{}" })).status).toBe(503);
  });
});
