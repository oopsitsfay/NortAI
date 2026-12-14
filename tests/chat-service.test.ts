import { describe, expect, it } from "vitest";
import { ChatService, parseAiPlan, type ChatResponse } from "../src/chat/service.js";
import type { MarketRadar, MarketRadarService } from "../src/markets/radar.js";
import type { TokenCheck, TokenCheckService, TokenNetwork, TokenSearchResult } from "../src/markets/token-check.js";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const DEV = "7JXZxeQ2TUjJyZw1mdME2GYNeWvyUE6SmiSw39NJMxZs";

function check(address: string, symbol: string, score: number, level: TokenCheck["rug"]["level"]): TokenCheck {
  return {
    found: true,
    facts: {
      network: "solana", address, name: symbol, symbol, image: null, price_usd: 0.00002, fdv_usd: 1e9, market_cap_usd: null, volume_24h_usd: 1e6,
      liquidity_usd: 400_000, mint_authority: false, freeze_authority: false, honeypot: null, creator_address: DEV, creator_holding_pct: 1.5,
      holders_count: 1000, top10_pct: 40, gt_score: 60, verified: false, socials: { websites: [], twitter: null, telegram: null, discord: null },
      categories: [], launchpad: null, coingecko_coin_id: null, description: null,
    },
    pools: [{ address: "2A9RTeo7fxQgnpj4KTcNKkd7L5ZhphKPfeHWYpscAKh3", name: `${symbol} / SOL`, dex: "raydium", base_symbol: symbol, base_image: null, price_usd: 0.00002,
      change_pct: { m5: 0, h1: 1, h24: -3 }, reserve_usd: 400_000, volume_usd: { m5: 0, h1: 0, h24: 0 },
      txns: { m5: { buys: 0, sells: 0 }, h1: { buys: 0, sells: 0 }, h24: { buys: 0, sells: 0 } }, fdv_usd: 1e9, created_at: null }],
    main_pool: "2A9RTeo7fxQgnpj4KTcNKkd7L5ZhphKPfeHWYpscAKh3",
    top_holders: [{ rank: 1, address: DEV, label: null, percentage: 12, value_usd: null }],
    creator: { address: DEV, buys: 0, sells: 2, bought_usd: 0, sold_usd: 5000, last_at: null, trades_checked: 100 },
    findings: [
      { agent: "super", tone: level === "high" ? "problem" : "clear", title: `${symbol} headline`, detail: "", penalty: 0 },
      { agent: "safety", tone: "clear", title: "Mint authority is off", detail: "", penalty: 0 },
      { agent: "safety", tone: "caution", title: "The top 10 wallets hold 40%", detail: "Fairly concentrated.", penalty: 8 },
      { agent: "liquidity", tone: "clear", title: "$400k of liquidity", detail: "", penalty: 0 },
    ],
    rug: { score, level, headline: `${symbol} headline` },
  } as unknown as TokenCheck;
}

const checks: Record<string, TokenCheck> = { [BONK]: check(BONK, "Bonk", 87, "low"), [WIF]: check(WIF, "WIF", 30, "high") };
const searchable: Record<string, TokenSearchResult[]> = {
  bonk: [{ network: "solana", address: BONK, symbol: "Bonk", name: "Bonk", image: null, price_usd: 1, liquidity_usd: 1, volume_24h_usd: 1, pool: "p", listed: true }],
  wif: [{ network: "solana", address: WIF, symbol: "WIF", name: "dogwifhat", image: null, price_usd: 1, liquidity_usd: 1, volume_24h_usd: 1, pool: "p", listed: true }],
};
const calls: string[] = [];
const tokens = {
  enabled: true,
  search: async (q: string) => ({ ok: true, data: searchable[q.toLowerCase()] ?? [] }),
  check: async (_n: TokenNetwork, a: string) => (calls.push(a), checks[a]!),
} as unknown as TokenCheckService;
const radar = {
  enabled: true,
  run: async () =>
    ({
      gainers: [{ id: "x", symbol: "X", name: "X", image: null, price_usd: 1, change_24h_pct: 40, volume_24h_usd: 5e6, rank: 1 }],
      losers: [], memes: [], pools: [],
      brief: { headline: "Risk is on.", mood: "risk_on", items: [{ agent: "price", tone: "info", title: "X led", detail: "", ref: null }] },
    }) as unknown as MarketRadar,
} as unknown as MarketRadarService;

describe("chat service", () => {
  it("runs a rug check by name, then answers follow-ups about the same token", async () => {
    const svc = new ChatService(tokens, radar);
    const first = await svc.reply({ message: "is bonk safe?" });
    expect(first.replies.map((r) => r.agent)).toEqual(["safety", "liquidity", "super"]);
    expect(first.replies.at(-1)?.cards?.[0]).toMatchObject({ kind: "token", symbol: "Bonk", score: 87 });
    expect(first.context.token).toEqual({ network: "solana", address: BONK, symbol: "Bonk" });
    expect(first.suggestions).toContain("Who holds Bonk?");
    expect(first.ai.note).toContain("Rules only");

    const dev = await svc.reply({ message: "did the dev sell?", context: first.context });
    expect(dev.replies[0]?.text).toContain("sold 2 times ($5.0k)");
    const holders = await svc.reply({ message: "who holds it", context: first.context });
    expect(holders.replies[0]?.text).toContain("(the creator)");
    expect(holders.replies[0]?.cards?.[0]?.kind).toBe("holders");
    const chart = await svc.reply({ message: "show the chart", context: first.context });
    expect(chart.replies[0]?.cards?.[0]).toMatchObject({ kind: "chart", network: "solana" });
  });

  it("compares two tokens", async () => {
    const r = await new ChatService(tokens, radar).reply({ message: "bonk vs wif" });
    const last = r.replies.at(-1)!;
    expect(last.text).toContain("Bonk scores 87/100 (lower risk); WIF scores 30/100 (high risk). Bonk shows fewer");
    expect(last.cards?.[0]?.kind).toBe("compare");
  });

  it("answers market questions and says when a token can't be found", async () => {
    const svc = new ChatService(tokens, radar);
    const g = await svc.reply({ message: "top gainers" });
    expect(g.replies[0]?.text).toContain("X +40.0%");
    expect((await svc.reply({ message: "how's the market?" })).replies.at(-1)?.text).toBe("Risk is on.");
    expect((await svc.reply({ message: "is zzqx safe" })).replies[0]?.text).toContain('couldn\'t find a token called "zzqx"');
  });

  it("uses the AI model to plan what the rules can't read, and to write nortAI's line", async () => {
    const prompts: string[] = [];
    const chat = {
      provider: "openai_compatible" as const, enabled: true, model: "m", endpoint: "", disabledReason: null,
      complete: async (system: string, user: string) => {
        prompts.push(user);
        const text = system.includes("route questions") ? '{"steps":[{"tool":"token","token":{"kind":"query","query":"bonk","network":null},"focus":"full"}]}' : "Bonk looks lower risk, though the top wallets hold 40%.";
        return { provider: "openai_compatible" as const, model: "m", text, input_hash: "0x", text_hash: "0x", receipt_id: null, receipt_url: null, attestation_url: null, privacy_note: "", generated_at: "" };
      },
    };
    const r: ChatResponse = await new ChatService(tokens, radar, undefined, chat).reply({ message: "thoughts on that dog coin with the hat? the one everyone loves lately" });
    expect(r.ai).toMatchObject({ planned: true, wrote: true, model: "m" });
    expect(r.replies.at(-1)).toMatchObject({ agent: "super", ai: true, text: "Bonk looks lower risk, though the top wallets hold 40%." });
    expect(r.replies.at(-1)?.cards?.[0]?.kind).toBe("token");
    expect(prompts[1]).toContain("safety: The top 10 wallets hold 40%");
  });

  it("only trusts well-formed AI plans", () => {
    expect(parseAiPlan("not json")).toBeNull();
    expect(parseAiPlan('{"steps":[{"tool":"token","token":{"kind":"address","address":"0xnope","network":"base"}}]}')).toBeNull();
    expect(parseAiPlan('Sure! {"steps":[{"tool":"radar","focus":"pools"}]}')).toEqual([{ tool: "radar", focus: "pools" }]);
    expect(parseAiPlan(`{"steps":[{"tool":"token","token":{"kind":"address","address":"${BONK}","network":"eth"}}]}`)).toBeNull();
  });
});
