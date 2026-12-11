import { describe, expect, it } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { RobinhoodChainReader, type OnchainReadOutcome } from "../src/adapters/chain-rpc.js";
import { ChainlinkRddClient, type MatchedStockFeed } from "../src/adapters/chainlink-rdd.js";
import { RobinhoodRhjClient } from "../src/adapters/robinhood-rhj.js";
import { createApp } from "../src/api/app.js";
import { TokenGateManager } from "../src/auth/tiers.js";
import { AlertMonitor, detectEvidenceAlerts } from "../src/core/alerts.js";
import { buildUnsignedEvidence } from "../src/core/engine.js";
import { sealEvidence } from "../src/core/proof.js";
import { zonedToEpoch } from "../src/core/time.js";
import { EvidenceService } from "../src/service.js";

const SIGNER_KEY = generatePrivateKey();
const HOLDER_KEY = generatePrivateKey();
const HOLDER_ACC = privateKeyToAccount(HOLDER_KEY);
const FREE_KEY = generatePrivateKey();
const FREE_ACC = privateKeyToAccount(FREE_KEY);
const TOKEN_ADDR = "0x1111111111111111111111111111111111111111" as const;

const SYMS = ["NVDA", "GOOGL", "AAPL", "TSLA", "META", "MSFT"];

function makeGatedService() {
  const nowIso = new Date().toISOString();
  const mockRhjFetch = async (url: string) => {
    if (url.endsWith("/assets")) {
      return new Response(
        JSON.stringify({
          assets: SYMS.map((s, i) => ({
            id: "0x" + String(i + 1).padStart(64, "0"),
            tokenSymbol: s,
            tokenName: `${s} • Robinhood Token`,
            deployments: [{ contractAddress: `0x00000000000000000000000000000000000000${10 + i}`, chainId: 4663 }],
            currentMultiplier: "1.000000000000000000",
            pendingMultiplier: "",
            status: "ASSET_STATUS_ACTIVE",
            tradingCapabilities: {
              market: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
              extended: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
              overnight: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
            },
            tokenDecimals: 18,
          })),
        }),
        { status: 200 },
      );
    }
    if (url.includes("/prices/")) {
      const sym = url.split("/prices/")[1]!.toUpperCase();
      return new Response(
        JSON.stringify({
          quotes: [
            {
              tokenSymbol: sym,
              bid: "200.00",
              ask: "200.10",
              tokenBid: "200.00",
              tokenAsk: "200.10",
              currency: "USD",
              isTradingHalt: sym === "TSLA",
              generatedAt: nowIso,
            },
          ],
        }),
        { status: 200 },
      );
    }
    if (url.endsWith("/corporate-actions")) {
      return new Response(
        JSON.stringify({
          corpActions: [
            {
              id: "0xca01",
              type: "CORPORATE_ACTION_TYPE_CASH_DIVIDEND",
              status: "CORPORATE_ACTION_STATUS_IN_PROGRESS",
              processDate: { year: 2026, month: 12, day: 14 },
              tokenSymbol: "GOOGL",
              details: { cashDividend: { underlyingSymbol: "GOOGL", rate: "0.22" } },
            },
          ],
        }),
        { status: 200 },
      );
    }
    return new Response("not found", { status: 404 });
  };

  const mockRddFetch = async () =>
    new Response(
      JSON.stringify(
        SYMS.map((s, i) => ({
          name: `Robinhood ${s} / USD`,
          path: `robinhood-${s.toLowerCase()}-usd`,
          proxyAddress: `0x00000000000000000000000000000000000002${10 + i}`,
          decimals: 8,
          heartbeat: 86400,
          threshold: 0.5,
          docs: { assetClass: "Equity", baseAsset: s, marketHours: "us_equities_24/5", quoteAsset: "USD" },
        })),
      ),
      { status: 200 },
    );

  const mockRpc = {
    rpcUrl: "https://mock.rpc",
    sequencerFeedAddress: null,
    async readAssetState(token: `0x${string}`, feeds: MatchedStockFeed[]): Promise<OnchainReadOutcome> {
      const nowSec = Math.floor(Date.now() / 1000);
      const sym = feeds[0]?.symbol ?? "NVDA";
      const idx = Math.max(0, SYMS.indexOf(sym));
      return {
        ok: true,
        rpcUrl: "https://mock.rpc",
        observedAt: nowIso,
        block: { chain_id: 4663, number: "135440000", hash: "0x" + "cd".repeat(32), timestamp: nowIso },
        token: {
          contract: token,
          uiMultiplier: "1000000000000000000",
          newUIMultiplier: "1000000000000000000",
          effectiveAt: nowSec - 3600,
          oraclePaused: false,
          transfersPaused: false,
          decimals: 18,
          symbol: sym,
          uid: "0x" + String(idx + 1).padStart(64, "0"),
          totalSupply: "1000000000000000000000",
          errors: {},
        },
        feeds: feeds.map((feed) => ({
          feed,
          roundId: "10",
          answer: "20005000000",
          startedAt: nowSec - 20,
          updatedAt: nowSec - 15,
          answeredInRound: "10",
          decimals: 8,
          description: feed.name,
        })),
        sequencer: { feedAddress: null, status: "unconfigured", startedAt: null, updatedAt: null },
      };
    },
  } as unknown as RobinhoodChainReader;

  const balances = new Map<string, bigint>([
    [HOLDER_ACC.address.toLowerCase(), 25_000n * 10n ** 18n], // >= 10,000 -> holder
    [FREE_ACC.address.toLowerCase(), 500n * 10n ** 18n], // < 10,000 -> free
  ]);

  const tokenGate = new TokenGateManager({
    tokenAddress: TOKEN_ADDR,
    tokenSymbol: "EVL",
    authSecret: "test-secret-key",
    balanceReader: async (addr) => balances.get(addr.toLowerCase()) ?? 0n,
  });

  return new EvidenceService({
    rhj: new RobinhoodRhjClient({ fetchImpl: mockRhjFetch }),
    rdd: new ChainlinkRddClient({ fetchImpl: mockRddFetch }),
    rpc: mockRpc,
    signerPrivateKey: SIGNER_KEY,
    tokenGate,
    alertMonitor: new AlertMonitor(),
  });
}

describe("Non-Custodial Token Gating, Bulk Caps & Explorer UI", () => {
  it("authenticates a holder wallet via EIP-191, rejects nonce replay, and unlocks bulk limits", async () => {
    const app = createApp(makeGatedService());

    // Anonymous free caller requesting 6 symbols -> 403 tier_limit_exceeded (free max = 5)
    const denied = await app.request(`/v1/assets/states?symbols=${SYMS.join(",")}`);
    expect(denied.status).toBe(403);
    expect((await denied.json()).error.code).toBe("tier_limit_exceeded");

    // Step 1: Request nonce for holder wallet
    const nonceRes = await app.request("/v1/auth/nonce", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: HOLDER_ACC.address }),
    });
    expect(nonceRes.status).toBe(200);
    const { message } = (await nonceRes.json()) as { message: string };

    // Step 2: Sign challenge with wallet and verify
    const signature = await HOLDER_ACC.signMessage({ message });
    const verRes = await app.request("/v1/auth/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: HOLDER_ACC.address, signature }),
    });
    expect(verRes.status).toBe(200);
    const verBody = await verRes.json();
    expect(verBody.policy.id).toBe("holder");
    expect(verBody.token).toMatch(/^evl_/);

    // Replay with the same nonce fails
    const replay = await app.request("/v1/auth/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: HOLDER_ACC.address, signature }),
    });
    expect(replay.status).toBe(401);

    // Holder bearer token unlocks 6-symbol bulk request!
    const allowed = await app.request(`/v1/assets/states?symbols=${SYMS.join(",")}`, {
      headers: { Authorization: `Bearer ${verBody.token}` },
    });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("X-RateLimit-Tier")).toBe("holder");
    const bulk = await allowed.json();
    expect(bulk.returned).toBe(6);

    // Alerts endpoint immediately contains GOOGL corp action & TSLA halt detected during bulk read!
    const alertsRes = await app.request("/v1/alerts");
    expect(alertsRes.status).toBe(200);
    const alertsBody = await alertsRes.json();
    expect(alertsBody.alerts.some((a: { symbol: string; kind: string }) => a.symbol === "GOOGL" && a.kind === "corporate_action")).toBe(true);
    expect(alertsBody.alerts.some((a: { symbol: string; kind: string }) => a.symbol === "TSLA" && a.kind === "availability_alert")).toBe(true);
    for (const a of alertsBody.alerts) {
      expect(a.formatted.x_post.length).toBeLessThanOrEqual(280);
      expect(a.proof_ref.content_hash).toMatch(/^0x[0-9a-f]{64}$/);
    }
  });

  it("keeps low-balance wallets on free tier", async () => {
    const app = createApp(makeGatedService());
    const { message } = (await (
      await app.request("/v1/auth/nonce", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: FREE_ACC.address }),
      })
    ).json()) as { message: string };
    const signature = await FREE_ACC.signMessage({ message });
    const ver = await (
      await app.request("/v1/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: FREE_ACC.address, signature }),
      })
    ).json();
    expect(ver.policy.id).toBe("free");
  });

  it("detects session transitions between snapshots and serves the Live Proof Explorer HTML at /", async () => {
    const service = makeGatedService();
    const tReg = zonedToEpoch(2026, 12, 11, 15, 59, "America/New_York");
    const tPost = zonedToEpoch(2026, 12, 11, 16, 1, "America/New_York");
    const makePkg = async (nowMs: number) =>
      sealEvidence(
        buildUnsignedEvidence({
          query: "NVDA",
          nowMs,
          assetsOutcome: { ok: true, data: [], endpoint: "rhj", observedAt: new Date(nowMs).toISOString(), rawHash: "0x01", cacheWindowSec: 300, fromCache: false },
          priceOutcome: null,
          corpActionsOutcome: null,
          feedsOutcome: null,
          onchainOutcome: null,
        }),
        SIGNER_KEY,
      );
    const prev = await makePkg(tReg);
    const next = await makePkg(tPost);
    const alerts = detectEvidenceAlerts(prev, next);
    expect(alerts.some((a) => a.kind === "session_transition" && a.title.includes("regular → after_hours"))).toBe(true);

    const app = createApp(service);
    const uiRes = await app.request("/");
    expect(uiRes.status).toBe(200);
    const html = await uiRes.text();
    expect(html).toContain("Evidence Layer");
    expect(html).toContain("Verify Proof (Offline)");
    expect(html).toContain("Tamper Test");
    expect(html).toContain("Verify Any Proof");
    expect(html).toContain("Price Basis Reconciliation");
    expect(html).toContain("24-Hour US Eastern Session Map");
  });
});
