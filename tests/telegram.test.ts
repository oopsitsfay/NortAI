import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { registerTelegramRoutes } from "../src/api/telegram-routes";
import { diffVerdicts, escapeHtml, formatAlert, formatCouncil, formatMarkets, TelegramBot, xName } from "../src/bot/telegram";
import { marketAgent, pegAgent } from "../src/council/agents";
import { assetClass } from "../src/council/asset-class";
import { pickBusiest, type StockTokenListing } from "../src/council/council";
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
    const text = formatAlert([{ symbol: "TSLA", from: "clear", decision: run.decisions[0]! }], run);
    expect(text).toContain("<b>TSLAx</b> · now <b>caution</b>");
    expect(text).toContain("(was checks out)");
    expect(text).toContain("&lt;halt&gt;");
    expect(text).toContain("⛓ anchored on Solana");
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
    expect(answer.text).toContain("🛡 <b>Safety</b>\nNo mint authority &lt;ok&gt;");
    expect(answer.text).toContain("🟢 <b>nort</b>\nLooks fine.");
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

describe("redesigned screens", () => {
  const listing = (ticker: string, extra: Partial<StockTokenListing> = {}): StockTokenListing => ({
    ticker,
    token: `${ticker}x`,
    name: ticker,
    coin_id: ticker.toLowerCase(),
    price_usd: 100,
    volume_24h_usd: 1_000_000,
    change_24h_pct: 1.5,
    asset_class: assetClass(ticker),
    ...extra,
  });

  it("groups the council into stocks, funds and private companies, with prices", () => {
    const run = runOf("cr_g", [decision("NVDA", "caution", "Solana needs care: corporate action in progress."), decision("SPY", "clear"), decision("ANT", "caution")]);
    const text = formatCouncil(run, [listing("NVDA"), listing("SPY"), listing("ANT")], Date.parse("2026-12-19T00:02:00Z"));
    const stocks = text.indexOf("<b>Stocks</b>");
    const funds = text.indexOf("<b>ETFs &amp; funds</b>") >= 0 ? text.indexOf("<b>ETFs &amp; funds</b>") : text.indexOf("<b>ETFs & funds</b>");
    const priv = text.indexOf("<b>Private companies</b>");
    expect(stocks).toBeGreaterThan(-1);
    expect(funds).toBeGreaterThan(stocks);
    expect(priv).toBeGreaterThan(funds);
    expect(text).toContain("$100.00  ▲1.5%");
    expect(text).toContain("checked 2 min ago");
  });

  it("opens a token from a button, with trade-check buttons", async () => {
    const tg = fakeTelegram();
    const run = runOf("cr_1", [decision("NVDA", "caution", "Solana needs care: corporate action in progress.")]);
    const bot = new TelegramBot({
      token: "t",
      kv: new MemoryKv(),
      fetchImpl: tg.fetchImpl,
      council: { latest: async () => run, listTokens: async () => [listing("NVDA", { name: "NVIDIA" })] },
    });
    const update = { callback_query: { id: "q1", data: "t:NVDA", message: { message_id: 5, chat: { id: 42 } } } };
    expect(await bot.handleUpdate(update)).toBe("42");
    expect(tg.calls.some((u) => u.endsWith("/answerCallbackQuery"))).toBe(true);
    const sent = tg.sent.at(-1) as unknown as { text: string; reply_markup: { inline_keyboard: { text: string; callback_data?: string }[][] } };
    expect(sent.text).toContain("<b>NVDAx</b> · NVIDIA · <i>stock</i>");
    expect(sent.reply_markup.inline_keyboard[0]!.map((b) => b.callback_data)).toEqual(["tc:NVDA:buy:100", "tc:NVDA:buy:1000", "tc:NVDA:buy:10000"]);
  });

  it("holds a cooldown between trade checks per chat", async () => {
    const tg = fakeTelegram();
    let checks = 0;
    const run = runOf("cr_1", [decision("NVDA", "clear")]);
    const bot = new TelegramBot({
      token: "t",
      kv: new MemoryKv(),
      fetchImpl: tg.fetchImpl,
      council: {
        latest: async () => run,
        checkTrade: async (intent) => {
          checks++;
          return { ...run, trade_check: { intent, action: "allow", line: "Allow: fine.", reasons: [], estimate: { quoted_price_usd: null, token_amount: null, pool_reserve_usd: 4e6, price_impact_pct: 0.12, price_impact_source: "jupiter", route: [], share_of_24h_volume_pct: 0.3 } } } as never;
        },
      },
    });
    const press = (data: string) => bot.handleUpdate({ callback_query: { id: "q", data, message: { chat: { id: 9 } } } });
    await press("tc:NVDA:buy:1000");
    await press("tc:NVDA:buy:1000");
    await press("tc:NVDA:buy:777");
    expect(checks).toBe(1);
    expect(tg.sent.some((s) => s.text.includes("✅ Allow") && s.text.includes("price impact 0.12% (Jupiter quote)"))).toBe(true);
    expect(tg.sent.some((s) => s.text.includes("One trade check every 30 seconds"))).toBe(true);
  });

  it("shows markets and stats", () => {
    const m = formatMarkets([listing("AAPL", { change_24h_pct: 3 }), listing("COIN", { change_24h_pct: -4 }), listing("DUST", { volume_24h_usd: 5 })]);
    expect(m).toContain("<b>Up most</b>");
    expect(m.indexOf("AAPLx")).toBeLessThan(m.indexOf("<b>Down most</b>"));
    expect(m.split("<b>Up most</b>")[1]).not.toContain("DUSTx");
  });
});

describe("asset classes and the default pick", () => {
  it("classifies private companies and funds by ticker", () => {
    expect(assetClass("ANT")).toBe("private");
    expect(assetClass("SPCX")).toBe("private");
    expect(assetClass("SPY")).toBe("fund");
    expect(assetClass("COPX")).toBe("fund");
    expect(assetClass("NVDA")).toBe("stock");
  });

  it("picks the busiest tokens with real volume", () => {
    const l = (ticker: string, v: number | null) => ({ ticker, volume_24h_usd: v }) as StockTokenListing;
    expect(pickBusiest([l("A", 5), l("B", 50), l("C", 0), l("D", null), l("E", 20)], 2)).toEqual(["B", "E"]);
  });

  it("the market and peg agents give a private company its own caution", () => {
    const input = { symbol: "ANT", venues: ["solana"], solana: { price_usd: 900, source_id: "s" }, reference: undefined } as never;
    const market = marketAgent(input);
    expect(market[0]!.tone).toBe("caution");
    expect(market[0]!.headline).toBe("private company, no public stock");
    const peg = pegAgent(input, Date.now(), {} as never);
    expect(peg[0]!.headline).toBe("price set only by trading");
  });
});
