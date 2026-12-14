import { describe, expect, it } from "vitest";
import {
  DEFAULT_WATCH_RULES,
  diffSnapshots,
  parseTokenAccounts,
  SolanaHoldingsReader,
  type TokenSnapshot,
  validSolanaWallet,
  WalletWatchService,
} from "../src/agents/wallet";
import type { CoinGeckoClient } from "../src/adapters/coingecko";
import type { TokenCheck, TokenCheckService } from "../src/markets/token-check";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const LARP = "GpJzUgLSzRR18nGvqmn3LWpkbnvcpiRc68ySmEkYpump";
const WALLET = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";

const account = (mint: string, amount: string, decimals: number, uiAmount: number | null) => ({
  account: { data: { parsed: { info: { mint, tokenAmount: { amount, decimals, uiAmount } } } } },
});

describe("parseTokenAccounts", () => {
  it("sums accounts per mint and drops empty accounts and NFTs", () => {
    const raw = {
      result: {
        value: [
          account(BONK, "1000000", 5, 10),
          account(BONK, "500000", 5, 5),
          account(LARP, "0", 6, 0),
          account("NFTmint1111111111111111111111111111111111111", "1", 0, 1),
        ],
      },
    };
    expect(parseTokenAccounts(raw)).toEqual([{ network: "solana", mint: BONK, amount: 15, decimals: 5 }]);
  });

  it("returns nothing for an RPC error or junk", () => {
    expect(parseTokenAccounts({ error: { message: "nope" } })).toEqual([]);
    expect(parseTokenAccounts("junk")).toEqual([]);
  });
});

describe("validSolanaWallet", () => {
  it("accepts base58 addresses only", () => {
    expect(validSolanaWallet(WALLET)).toBe(true);
    expect(validSolanaWallet("0x7cf83e00000000000000000000000000000000aa")).toBe(false);
    expect(validSolanaWallet("hello")).toBe(false);
  });
});

const snap = (over: Partial<TokenSnapshot> = {}): TokenSnapshot => ({
  network: "solana",
  address: LARP,
  symbol: "LARP",
  name: "Larp",
  image: null,
  score: 80,
  level: "low",
  headline: "Lower rug risk on LARP.",
  liquidity_usd: 100_000,
  top10_pct: 30,
  honeypot: false,
  creator_holding_pct: 1,
  creator_sells: 0,
  creator_last_at: null,
  price_usd: 1,
  price_change_24h_pct: 0,
  amount: 10,
  value_usd: 10,
  checked_at: "2026-12-14T10:00:00.000Z",
  ...over,
});

describe("diffSnapshots", () => {
  const rules = DEFAULT_WATCH_RULES;
  const later = { checked_at: "2026-12-14T11:00:00.000Z" };

  it("on a first look, alerts only on a token that is already risky", () => {
    expect(diffSnapshots(null, snap(), rules)).toEqual([]);
    const a = diffSnapshots(null, snap({ level: "high", score: 20 }), rules);
    expect(a.map((x) => [x.kind, x.severity])).toEqual([["risky_holding", "danger"]]);
    expect(diffSnapshots(null, snap({ level: "medium", score: 50 }), rules)).toEqual([]);
    expect(diffSnapshots(null, snap({ level: "medium", score: 50 }), { ...rules, alert_level: "medium" })).toHaveLength(1);
  });

  it("flags a honeypot first, even on a first look", () => {
    expect(diffSnapshots(null, snap({ honeypot: true }), rules)[0]!.kind).toBe("honeypot");
    expect(diffSnapshots(snap(), snap({ ...later, honeypot: true }), rules)[0]!.kind).toBe("honeypot");
  });

  it("alerts when the level rises into the alert level", () => {
    const a = diffSnapshots(snap(), snap({ ...later, level: "high", score: 30 }), rules);
    expect(a[0]).toMatchObject({ kind: "level_up", severity: "danger" });
    expect(a[0]!.text).toContain("went from low to high risk");
  });

  it("alerts on a big score drop that doesn't change the level", () => {
    const a = diffSnapshots(snap({ score: 95 }), snap({ ...later, score: 75 }), rules);
    expect(a.map((x) => x.kind)).toEqual(["score_drop"]);
    expect(diffSnapshots(snap({ score: 85 }), snap({ ...later, score: 75 }), rules)).toEqual([]);
  });

  it("alerts on liquidity being pulled", () => {
    const a = diffSnapshots(snap(), snap({ ...later, liquidity_usd: 10_000 }), rules);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ kind: "liquidity_drop", severity: "danger" });
    expect(a[0]!.text).toContain("fell 90%");
    expect(diffSnapshots(snap(), snap({ ...later, liquidity_usd: 45_000 }), rules)[0]).toMatchObject({ severity: "warn" });
    expect(diffSnapshots(snap(), snap({ ...later, liquidity_usd: 80_000 }), rules)).toEqual([]);
  });

  it("alerts when the creator starts selling, once per new sell", () => {
    const sold = snap({ ...later, creator_sells: 1, creator_last_at: "2026-12-14T10:30:00.000Z" });
    expect(diffSnapshots(snap(), sold, rules).map((x) => x.kind)).toEqual(["creator_sold"]);
    // Same sell seen again: no new alert.
    expect(diffSnapshots(sold, { ...sold, checked_at: "2026-12-14T12:00:00.000Z" }, rules)).toEqual([]);
    // A newer sell: alert again.
    const again = { ...sold, creator_sells: 2, creator_last_at: "2026-12-14T11:30:00.000Z", checked_at: "2026-12-14T12:00:00.000Z" };
    expect(diffSnapshots(sold, again, rules).map((x) => x.kind)).toEqual(["creator_sold"]);
    expect(diffSnapshots(snap(), sold, { ...rules, creator_sells: false })).toEqual([]);
  });

  it("alerts when holders concentrate", () => {
    expect(diffSnapshots(snap(), snap({ ...later, top10_pct: 50 }), rules).map((x) => x.kind)).toEqual(["top10_rise"]);
  });
});

describe("WalletWatchService.scan", () => {
  const rpc = async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const isLegacy = body.params[1].programId.startsWith("Tokenkeg");
    const value = isLegacy ? [account(BONK, "100000000000", 5, 1_000_000), account(LARP, "5000000", 6, 5)] : [account("Dust1111111111111111111111111111111111111111", "1", 6, 0.000001)];
    return new Response(JSON.stringify({ result: { value } }), { status: 200 });
  };
  const cg = {
    getOnchainTokenPrices: async (_n: string, addrs: string[]) => ({
      ok: true,
      data: Object.fromEntries(addrs.map((a) => [a, { price_usd: a === BONK ? 0.00002 : a === LARP ? 0.1 : 0.0001, volume_24h_usd: null, total_reserve_usd: null, last_trade_at: null }])),
    }),
  } as unknown as CoinGeckoClient;
  const check = (address: string, score: number, level: "low" | "high", symbol: string): TokenCheck =>
    ({
      checked_at: "2026-12-14T11:00:00.000Z",
      found: true,
      facts: { network: "solana", address, symbol, name: symbol, image: null, price_usd: null, liquidity_usd: 50_000, top10_pct: 40, honeypot: false, creator_holding_pct: 0 },
      pools: [],
      main_pool: null,
      creator: null,
      rug: { score, level, headline: `${symbol} headline` },
    }) as unknown as TokenCheck;
  const tokens = {
    enabled: true,
    check: async (_n: string, address: string) => (address === BONK ? check(BONK, 87, "low", "Bonk") : check(LARP, 25, "high", "LARP")),
  } as unknown as TokenCheckService;

  it("reads the wallet, skips dust, checks the rest and raises alerts", async () => {
    const svc = new WalletWatchService(tokens, cg, new SolanaHoldingsReader("http://rpc", rpc));
    const s = await svc.scan({ wallets: [WALLET, "not-a-wallet"] });
    expect(s.wallets).toEqual([{ address: WALLET, network: "solana", ok: true, error: null, tokens_found: 3 }]);
    // LARP ($0.50) and the dust token are under the $1 minimum.
    expect(s.holdings.map((h) => [h.symbol, h.value_usd])).toEqual([["Bonk", 20]]);
    expect(s.skipped).toBe(2);
    expect(s.total_value_usd).toBeCloseTo(20.5, 3);
    expect(s.alerts).toEqual([]);
    expect(s.headline).toContain("1 token checked");

    const low = await svc.scan({ wallets: [WALLET], rules: { min_value_usd: 0.1 } });
    expect(low.holdings.map((h) => h.symbol)).toEqual(["Bonk", "LARP"]);
    expect(low.alerts.map((a) => a.kind)).toEqual(["risky_holding"]);
    expect(low.headline).toContain("High risk: LARP");
  });

  it("reports a wallet the RPC can't read", async () => {
    const down = async () => new Response("no", { status: 503 });
    const svc = new WalletWatchService(tokens, cg, new SolanaHoldingsReader("http://rpc", down));
    const s = await svc.scan({ wallets: [WALLET] });
    expect(s.wallets[0]).toMatchObject({ ok: false, error: "Solana RPC answered 503." });
    expect(s.headline).toBe("No tokens to check yet.");
  });
});
