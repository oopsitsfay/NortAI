import { describe, expect, it } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { RobinhoodChainReader, type OnchainReadOutcome } from "../src/adapters/chain-rpc.js";
import { ChainlinkRddClient, type MatchedStockFeed } from "../src/adapters/chainlink-rdd.js";
import { OffRouterInterpreter } from "../src/adapters/offrouter.js";
import { RobinhoodRhjClient } from "../src/adapters/robinhood-rhj.js";
import { createApp } from "../src/api/app.js";
import { createMcpServer } from "../src/mcp/server.js";
import type { AssetStateEvidence } from "../src/schema/types.js";
import { EvidenceService } from "../src/service.js";

const SIGNER_KEY = generatePrivateKey();
const SIGNER_ADDR = privateKeyToAccount(SIGNER_KEY).address;
const NVDA_CONTRACT = "0x9190000000000000000000000000000000000001" as const;
const NVDA_UID = "0x0000000000000000000000000000000000000000000000000000000000000042";

function makeMockService(withOffrouter = false) {
  const nowIso = new Date().toISOString();
  const mockRhjFetch = async (url: string) => {
    if (url.endsWith("/assets")) {
      return new Response(
        JSON.stringify({
          assets: [
            {
              id: NVDA_UID,
              tokenSymbol: "NVDA",
              tokenName: "NVIDIA • Robinhood Token",
              deployments: [{ contractAddress: NVDA_CONTRACT, chainId: 4663 }],
              currentMultiplier: "1.000000000000000000",
              pendingMultiplier: "",
              status: "ASSET_STATUS_ACTIVE",
              tradingCapabilities: {
                market: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
                extended: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
                overnight: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
              },
              tokenDecimals: 18,
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/prices/NVDA")) {
      return new Response(
        JSON.stringify({
          quotes: [
            {
              tokenSymbol: "NVDA",
              bid: "150.00",
              ask: "150.10",
              tokenBid: "150.00",
              tokenAsk: "150.10",
              currency: "USD",
              isTradingHalt: false,
              generatedAt: nowIso,
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.endsWith("/corporate-actions")) {
      return new Response(JSON.stringify({ corpActions: [] }), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };

  const mockRddFetch = async () =>
    new Response(
      JSON.stringify([
        {
          name: "Robinhood NVDA / USD",
          path: "robinhood-nvda-usd-shared-svr",
          proxyAddress: "0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15",
          decimals: 8,
          heartbeat: 86400,
          threshold: 0.5,
          docs: { assetClass: "Equity", baseAsset: "NVDA", marketHours: "us_equities_24/5", quoteAsset: "USD" },
        },
        {
          name: "GLD / USD",
          path: "gld-usd",
          proxyAddress: "0x470A51258068043bd43dC0a56245625C9fE86eB0",
          decimals: 8,
          heartbeat: 86400,
          threshold: 0.5,
          docs: { assetClass: "Crypto", baseAsset: "GLD", marketHours: "Crypto", quoteAsset: "USD" },
        },
      ]),
      { status: 200 },
    );

  const mockRpc = {
    rpcUrl: "https://mock.rpc",
    sequencerFeedAddress: null,
    async readAssetState(_token: `0x${string}`, feeds: MatchedStockFeed[]): Promise<OnchainReadOutcome> {
      const nowSec = Math.floor(Date.now() / 1000);
      return {
        ok: true,
        rpcUrl: "https://mock.rpc",
        observedAt: nowIso,
        block: { chain_id: 4663, number: "135423999", hash: "0x" + "ef".repeat(32), timestamp: nowIso },
        token: {
          contract: NVDA_CONTRACT,
          uiMultiplier: "1000000000000000000",
          newUIMultiplier: "1000000000000000000",
          effectiveAt: nowSec - 3600,
          oraclePaused: false,
          transfersPaused: false,
          decimals: 18,
          symbol: "NVDA",
          uid: NVDA_UID,
          totalSupply: "5000000000000000000000",
          errors: {},
        },
        feeds: feeds.map((feed) => ({
          feed,
          roundId: "100",
          answer: "15005000000", // $150.05
          startedAt: nowSec - 20,
          updatedAt: nowSec - 15,
          answeredInRound: "100",
          decimals: 8,
          description: feed.name,
        })),
        sequencer: { feedAddress: null, status: "unconfigured", startedAt: null, updatedAt: null },
      };
    },
  } as unknown as RobinhoodChainReader;

  const mockOffrouterFetch = async () =>
    new Response(
      JSON.stringify({
        id: "own_abc123",
        choices: [{ message: { content: "NVDA matched official records and both price sources agree at $150.05." } }],
      }),
      {
        status: 200,
        headers: {
          "content-type": "application/json",
          "x-offrouter-receipt": "own_abc123",
          "x-offrouter-receipt-url": "https://offrouter.org/v1/private/receipts/own_abc123",
          "x-offrouter-attestation": "https://offrouter.org/v1/private/attestation?model=locksley-27b",
        },
      },
    );

  return new EvidenceService({
    rhj: new RobinhoodRhjClient({ fetchImpl: mockRhjFetch }),
    rdd: new ChainlinkRddClient({ fetchImpl: mockRddFetch }),
    rpc: mockRpc,
    signerPrivateKey: SIGNER_KEY,
    interpreter: withOffrouter
      ? new OffRouterInterpreter({ apiKey: "off_sk_test", fetchImpl: mockOffrouterFetch })
      : undefined,
  });
}

describe("REST API & MCP wiring", () => {
  it("serves health, session, assets, openapi, and llms.txt", async () => {
    const service = makeMockService();
    const app = createApp(service);

    const health = await app.request("/v1/health");
    expect(health.status).toBe(200);
    expect((await health.json()).signer).toBe(SIGNER_ADDR);

    const session = await app.request("/v1/session?at=2026-12-11T15:00:00Z");
    expect(session.status).toBe(200);
    const sBody = await session.json();
    expect(sBody.end_user_clock.name).toBe("regular");
    expect(sBody.tokenization_window.open).toBe(true);

    const badSession = await app.request("/v1/session?at=not-a-date");
    expect(badSession.status).toBe(400);

    const assets = await app.request("/v1/assets?with_feeds=true");
    expect(assets.status).toBe(200);
    const aBody = await assets.json();
    expect(aBody.assets).toHaveLength(1);
    expect(aBody.assets[0].symbol).toBe("NVDA");

    expect((await app.request("/openapi.json")).status).toBe(200);
    expect((await (await app.request("/llms.txt")).text())).toContain("GET /v1/assets/{symbolOrAddress}/state");
  });

  it("produces a sealed evidence package that passes POST /v1/verify and fails when tampered", async () => {
    const service = makeMockService();
    const app = createApp(service);

    const res = await app.request("/v1/assets/NVDA/state");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Evidence-Signer")).toBe(SIGNER_ADDR);
    const pkg = (await res.json()) as AssetStateEvidence;
    expect(pkg.asset_identity.status).toBe("matched_to_official_asset_record");
    expect(pkg.interpretation).toBeNull();
    expect(pkg.agent_session).toBeNull();

    const verifyOk = await app.request("/v1/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ evidence: pkg, expected_signer: SIGNER_ADDR }),
    });
    expect(verifyOk.status).toBe(200);
    expect((await verifyOk.json()).valid).toBe(true);

    // Tamper and verify -> 422
    const tampered = structuredClone(pkg);
    tampered.asset_identity.symbol = "FAKE";
    const verifyFail = await app.request("/v1/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ evidence: tampered }),
    });
    expect(verifyFail.status).toBe(422);
    expect((await verifyFail.json()).valid).toBe(false);
  });

  it("attaches strictly labelled OffRouter interpretation + receipt when ?explain=true", async () => {
    const service = makeMockService(true);
    const app = createApp(service);

    const res = await app.request("/v1/assets/NVDA/state?explain=true");
    expect(res.status).toBe(200);
    const pkg = (await res.json()) as AssetStateEvidence;
    expect(pkg.interpretation).not.toBeNull();
    expect(pkg.interpretation?.labelled).toBe("model_interpretation");
    expect(pkg.interpretation?.provider).toBe("offrouter");
    expect(pkg.interpretation?.receipt_id).toBe("own_abc123");
    expect(pkg.interpretation?.attestation_url).toContain("locksley-27b");

    // Package with interpretation included still verifies cleanly!
    const verifyRes = await app.request("/v1/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ evidence: pkg, expected_signer: SIGNER_ADDR }),
    });
    expect(verifyRes.status).toBe(200);
    expect((await verifyRes.json()).valid).toBe(true);
  });

  it("constructs the MCP server cleanly", () => {
    const mcp = createMcpServer(makeMockService());
    expect(mcp).toBeDefined();
  });
});
