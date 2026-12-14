import { describe, expect, it } from "vitest";
import { planMessage } from "../src/chat/intent";
import { ChatService, walletReplies } from "../src/chat/service";
import type { PortfolioScan, TokenSnapshot, WalletWatchService } from "../src/agents/wallet";
import type { TokenCheck, TokenCheckService } from "../src/markets/token-check";
import type { MarketRadarService } from "../src/markets/radar";

const WALLET = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";

describe("wallet questions in chat", () => {
  it("reads wallet questions", () => {
    expect(planMessage(`check wallet ${WALLET}`)).toEqual([{ tool: "wallet", wallets: [WALLET] }]);
    expect(planMessage(`what does ${WALLET} hold?`)).toEqual([{ tool: "wallet", wallets: [WALLET] }]);
    expect(planMessage("how's my bag?", { wallets: [WALLET] })).toEqual([{ tool: "wallet", wallets: "context" }]);
    expect(planMessage("check my wallet")).toEqual([{ tool: "help", reason: "need_wallet" }]);
  });

  it("keeps token questions as they were", () => {
    expect(planMessage(WALLET)[0]!.tool).toBe("token");
    expect(planMessage("who holds it? top wallets", { token: { network: "solana", address: WALLET, symbol: "X" } })[0]).toMatchObject({ tool: "token", focus: "holders" });
    expect(planMessage("is bonk safe?")[0]).toMatchObject({ tool: "token" });
  });
});

const snap = (symbol: string, level: TokenSnapshot["level"], score: number, value: number, change = 0): TokenSnapshot =>
  ({ network: "solana", address: `${symbol}1111111111111111111111111111111111111`, symbol, name: symbol, image: null, score, level, headline: `High rug risk on ${symbol}: the creator sold.`, value_usd: value, price_change_24h_pct: change }) as TokenSnapshot;

const scan = (holdings: TokenSnapshot[], over: Partial<PortfolioScan> = {}): PortfolioScan =>
  ({
    schema: "nortai/wallet-scan@0.1",
    scanned_at: "2026-12-14T00:00:00.000Z",
    wallets: [{ address: WALLET, network: "solana", ok: true, error: null, tokens_found: holdings.length }],
    holdings,
    skipped: 0,
    total_value_usd: holdings.reduce((s, h) => s + (h.value_usd ?? 0), 0),
    counts: { low: 0, medium: 0, high: 0, unknown: 0 },
    alerts: [],
    headline: `${holdings.length} tokens checked.`,
    ...over,
  }) as PortfolioScan;

describe("walletReplies", () => {
  it("names the risky tokens and sums up with a portfolio card", () => {
    const r = walletReplies(scan([snap("BONK", "low", 87, 500, 20), snap("LARP", "high", 25, 3)]), true);
    expect(r[0]).toMatchObject({ agent: "safety" });
    expect(r[0]!.text).toBe("LARP is high risk (25/100): the creator sold.");
    expect(r[1]!.text).toBe("BONK +20.0% in 24h.");
    expect(r[2]!.cards?.[0]).toMatchObject({ kind: "portfolio", title: "Your bag", total_value_usd: 503 });
  });

  it("says when nothing could be read", () => {
    const failed = scan([], { wallets: [{ address: WALLET, network: "solana", ok: false, error: "Solana RPC answered 429.", tokens_found: 0 }] });
    expect(walletReplies(failed, false)[0]!.text).toBe("I didn't find tokens worth checking in that wallet. Solana RPC answered 429.");
  });
});

describe("ChatService with wallets", () => {
  const notFound = { found: false, facts: { symbol: null }, rug: { headline: "Not a token." }, findings: [] } as unknown as TokenCheck;
  const tokens = { enabled: true, check: async () => notFound, search: async () => ({ ok: true, data: [] }) } as unknown as TokenCheckService;
  const wallets = { scan: async () => scan([snap("LARP", "high", 25, 3)]) } as unknown as WalletWatchService;
  const svc = new ChatService(tokens, {} as MarketRadarService, undefined, undefined, wallets);

  it("treats a pasted address that isn't a token as a wallet", async () => {
    const res = await svc.reply({ message: WALLET });
    expect(res.replies[0]!.text).toBe("That's a wallet, not a token. Here's what it holds.");
    expect(res.replies.at(-1)!.cards?.[0]).toMatchObject({ kind: "portfolio", title: "Wallet holdings" });
  });

  it("answers 'my bag' from the wallets in context", async () => {
    const res = await svc.reply({ message: "how's my bag?", context: { wallets: [WALLET] } });
    expect(res.replies.at(-1)!.cards?.[0]).toMatchObject({ kind: "portfolio", title: "Your bag" });
    expect(res.context.wallets).toEqual([WALLET]);
  });
});
