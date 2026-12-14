import { describe, expect, it } from "vitest";
import type { HotPool } from "../src/markets/radar.js";
import {
  assessToken,
  creatorActivity,
  guessNetwork,
  validTokenAddress,
  yesNoToBool,
  type TokenFacts,
} from "../src/markets/token-check.js";

const NOW = Date.parse("2026-12-14T12:00:00Z");
const SOL = "4CvVh1yYcYmPuXGSoqcUhQRub5ru27Wh5k9KfVsibR9d";
const DEV = "7JXZxeQ2TUjJyZw1mdME2GYNeWvyUE6SmiSw39NJMxZs";

function facts(over: Partial<TokenFacts> = {}): TokenFacts {
  return {
    network: "solana",
    address: SOL,
    name: "Test",
    symbol: "TEST",
    image: null,
    price_usd: 0.01,
    fdv_usd: 2_000_000,
    market_cap_usd: null,
    volume_24h_usd: 500_000,
    liquidity_usd: 400_000,
    mint_authority: false,
    freeze_authority: false,
    honeypot: false,
    creator_address: DEV,
    creator_holding_pct: 0.5,
    holders_count: 5000,
    top10_pct: 20,
    gt_score: 80,
    verified: false,
    socials: { websites: ["https://test.xyz"], twitter: "test", telegram: null, discord: null },
    categories: [],
    launchpad: null,
    coingecko_coin_id: null,
    description: null,
    ...over,
  };
}

function pool(over: Partial<HotPool> = {}): HotPool {
  return {
    address: "2A9RTeo7fxQgnpj4KTcNKkd7L5ZhphKPfeHWYpscAKh3",
    name: "TEST / SOL",
    dex: "raydium",
    base_symbol: "TEST",
    base_image: null,
    price_usd: 0.01,
    change_pct: { m5: 0, h1: 1, h24: 5 },
    reserve_usd: 400_000,
    volume_usd: { m5: 100, h1: 1000, h24: 500_000 },
    txns: { m5: { buys: 3, sells: 2 }, h1: { buys: 40, sells: 30 }, h24: { buys: 900, sells: 800 } },
    fdv_usd: 2_000_000,
    created_at: new Date(NOW - 30 * 24 * 3600_000).toISOString(),
    ...over,
  };
}

describe("token check rules", () => {
  it("scores a clean, established token as lower risk", () => {
    const { rug, findings } = assessToken({ facts: facts(), pools: [pool()], creator: null, found: true }, NOW);
    expect(rug.level).toBe("low");
    expect(rug.score).toBe(100);
    expect(rug.headline).toContain("Lower rug risk on TEST");
    expect(findings[0]?.agent).toBe("super");
    expect(findings.some((f) => f.title === "Mint authority is off")).toBe(true);
  });

  it("flags a classic rug setup as high risk with the worst reasons first", () => {
    const { rug, findings } = assessToken(
      {
        facts: facts({ mint_authority: true, freeze_authority: true, creator_holding_pct: 22, top10_pct: 80, liquidity_usd: 6000, socials: { websites: [], twitter: null, telegram: null, discord: null } }),
        pools: [pool({ reserve_usd: 6000, created_at: new Date(NOW - 20 * 60_000).toISOString() })],
        creator: { address: DEV, buys: 0, sells: 2, bought_usd: 0, sold_usd: 3100, last_at: null, trades_checked: 100 },
        found: true,
      },
      NOW,
    );
    expect(rug.level).toBe("high");
    expect(rug.score).toBe(0);
    expect(rug.headline).toBe("High rug risk on TEST: mint authority is on, and freeze authority is on.");
    expect(findings.find((f) => f.title.startsWith("The creator's wallet sold"))?.tone).toBe("problem");
    expect(findings.find((f) => f.title.startsWith("The main pool is 20 minutes old"))?.tone).toBe("problem");
  });

  it("a honeypot alone makes it high risk", () => {
    const { rug } = assessToken({ facts: facts({ honeypot: true }), pools: [pool()], creator: null, found: true }, NOW);
    expect(rug.level).toBe("high");
  });

  it("is honest when there is nothing to judge", () => {
    const missing = assessToken({ facts: facts(), pools: [], creator: null, found: false }, NOW);
    expect(missing.rug.level).toBe("unknown");
    expect(missing.rug.score).toBeNull();
    const bare = facts({
      mint_authority: null, freeze_authority: null, honeypot: null, creator_holding_pct: null, top10_pct: null, gt_score: null, liquidity_usd: null,
      socials: { websites: ["https://x.io"], twitter: null, telegram: null, discord: null },
    });
    const thin = assessToken({ facts: bare, pools: [], creator: null, found: true }, NOW);
    expect(thin.rug.level).not.toBe("low");
  });

  it("reads the creator's trades", () => {
    const t = (trader: string, kind: "buy" | "sell", usd: number) => ({ tx_hash: "x", at: "2026-12-14T11:00:00Z", kind, volume_usd: usd, price_usd: 1, trader });
    const a = creatorActivity(DEV, [t(DEV.toLowerCase(), "sell", 500), t("other", "buy", 10), t(DEV, "buy", 20)]);
    expect(a).toMatchObject({ buys: 1, sells: 1, sold_usd: 500, bought_usd: 20, trades_checked: 3 });
    expect(creatorActivity(null, [])).toBeNull();
  });

  it("validates addresses and guesses networks", () => {
    expect(guessNetwork(SOL)).toBe("solana");
    expect(guessNetwork("0x532f27101965dd16442e59d40670faf5ebb142e4")).toBe("base");
    expect(guessNetwork("hello")).toBeNull();
    expect(validTokenAddress("eth", SOL)).toBe(false);
    expect(validTokenAddress("solana", "0x532f27101965dd16442e59d40670faf5ebb142e4")).toBe(false);
    expect(yesNoToBool("Yes")).toBe(true);
    expect(yesNoToBool("unknown")).toBeNull();
    expect(yesNoToBool(false)).toBe(false);
  });
});

describe("token check service", () => {
  const POOL = "2A9RTeo7fxQgnpj4KTcNKkd7L5ZhphKPfeHWYpscAKh3";
  const created = new Date(Date.now() - 10 * 60_000).toISOString();
  const routes: Record<string, unknown> = {
    [`/tokens/${SOL}/info`]: {
      data: {
        attributes: {
          address: SOL, name: "Rug", symbol: "RUG", mint_authority: "yes", freeze_authority: "yes", is_honeypot: "unknown",
          developer_address: DEV, developer_holding_percentage: "0.10", gt_score: 12, websites: [],
          holders: { count: 40, distribution_percentage: { top_10: "88.1" } }, categories: ["Pump Fun"],
          launchpad_details: { graduation_percentage: "40", completed: false },
        },
      },
    },
    [`/tokens/${SOL}`]: { data: { attributes: { name: "Rug", symbol: "RUG", price_usd: "0.0001", fdv_usd: "100000" } } },
    [`/tokens/${SOL}/pools`]: {
      data: [{
        id: `solana_${POOL}`,
        attributes: {
          address: POOL, name: "RUG / SOL", base_token_price_usd: "0.0001", reserve_in_usd: "4000", pool_created_at: created,
          price_change_percentage: { h1: "-60", h24: "-70" }, transactions: { h1: { buys: 5, sells: 40 } },
        },
        relationships: { base_token: { data: { id: `solana_${SOL}` } }, dex: { data: { id: "pump-fun" } } },
      }],
    },
    [`/tokens/${SOL}/top_holders`]: { data: { attributes: { holders: [{ rank: 1, address: DEV, label: null, percentage: "40", value: "40" }] } } },
    [`/pools/${POOL}/trades`]: {
      data: [{ attributes: { tx_hash: "a", block_timestamp: created, kind: "sell", volume_in_usd: "900", price_from_in_usd: "0.0001", tx_from_address: DEV } }],
    },
  };
  const fetchImpl = async (url: string) => {
    const path = new URL(url).pathname.replace(/^\/api\/v3\/onchain\/networks\/solana/, "");
    const body = routes[path];
    return body ? new Response(JSON.stringify(body)) : new Response("{}", { status: 404 });
  };

  it("checks a token end to end, with an AI explanation grounded in the findings", async () => {
    const { CoinGeckoClient } = await import("../src/adapters/coingecko.js");
    const { TokenCheckService } = await import("../src/markets/token-check.js");
    let prompt = "";
    const chat = {
      provider: "openai_compatible" as const, enabled: true, model: "m", endpoint: "", disabledReason: null,
      complete: async (_s: string, user: string) => {
        prompt = user;
        return { provider: "openai_compatible" as const, model: "m", text: "High risk.", input_hash: "0x1", text_hash: "0x2", receipt_id: null, receipt_url: null, attestation_url: null, privacy_note: "", generated_at: "" };
      },
    };
    const svc = new TokenCheckService(new CoinGeckoClient({ apiKey: "k", fetchImpl }), chat);
    const c = await svc.check("solana", SOL, { ai: true });
    expect(c.found).toBe(true);
    expect(c.rug.level).toBe("high");
    expect(c.rug.score).toBeLessThanOrEqual(20);
    expect(c.creator).toMatchObject({ sells: 1, sold_usd: 900 });
    expect(c.top_holders[0]?.address).toBe(DEV);
    expect(c.findings.some((f) => f.title === "The creator holds 0.10% and has been selling")).toBe(true);
    expect(c.ai?.text).toBe("High risk.");
    expect(prompt).toContain("Mint authority is on");
    expect(c.sources.every((s) => s.ok)).toBe(true);

    const missing = await svc.check("solana", "11111111111111111111111111111111", { ai: true });
    expect(missing.found).toBe(false);
    expect(missing.ai).toBeNull();
  });

  it("registers the token tools on the MCP server", async () => {
    const { createMcpServer } = await import("../src/mcp/server.js");
    const { StockTokenCouncil } = await import("../src/council/council.js");
    const { makeCoinGeckoClient } = await import("./fixtures/coingecko-fixture.js");
    const { makeMockService } = await import("./fixtures/mock-service.js");
    const service = makeMockService();
    const mcp = createMcpServer(service, new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: service }));
    const tools = Object.keys((mcp as unknown as { _registeredTools: Record<string, unknown> })._registeredTools);
    expect(tools).toEqual(expect.arrayContaining(["check_token", "search_tokens", "get_market_radar", "run_stock_token_council"]));
  });
});
