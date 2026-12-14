// Shared mock EvidenceService wired to deterministic RHJ, Chainlink RDD, AI summary gateway and RPC stubs.
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { RobinhoodChainReader, type OnchainReadOutcome } from "../../src/adapters/chain-rpc.js";
import { ChainlinkRddClient, type MatchedStockFeed } from "../../src/adapters/chainlink-rdd.js";
import { AiSummaryInterpreter } from "../../src/adapters/ai-summary.js";
import { RobinhoodRhjClient } from "../../src/adapters/robinhood-rhj.js";
import { EvidenceService } from "../../src/service.js";

/** Mutable knobs a test can flip between reads (e.g. to trigger signal changes). */
export interface MockMarketState {
  isTradingHalt: boolean;
}

export const SIGNER_KEY = generatePrivateKey();
export const SIGNER_ADDR = privateKeyToAccount(SIGNER_KEY).address;
const NVDA_CONTRACT = "0x9190000000000000000000000000000000000001" as const;
const NVDA_UID = "0x0000000000000000000000000000000000000000000000000000000000000042";

export function makeMockService(withAiSummary = false, market: MockMarketState = { isTradingHalt: false }) {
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
              isTradingHalt: market.isTradingHalt,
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

  const mockAiSummaryFetch = async () =>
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
          "x-offrouter-receipt-url": "https://gateway.example/v1/private/receipts/own_abc123",
          "x-offrouter-attestation": "https://gateway.example/v1/private/attestation?model=enclave-model",
        },
      },
    );

  return new EvidenceService({
    rhj: new RobinhoodRhjClient({ fetchImpl: mockRhjFetch, pricesTtlSec: 0 }),
    rdd: new ChainlinkRddClient({ fetchImpl: mockRddFetch }),
    rpc: mockRpc,
    signerPrivateKey: SIGNER_KEY,
    interpreter: withAiSummary
      ? new AiSummaryInterpreter({ provider: "confidential_gateway", apiKey: "test_key", fetchImpl: mockAiSummaryFetch })
      : undefined,
  });
}
