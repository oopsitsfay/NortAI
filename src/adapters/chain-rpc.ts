// On-chain reader for Robinhood Chain (chain ID 4663).
// Pins a single block (number + hash + timestamp) and reads token state, all matched Chainlink feeds,
// and an optional L2 Sequencer Uptime Feed via Multicall3 at that exact block.
import { createPublicClient, defineChain, http, parseAbi, type Chain, type PublicClient } from "viem";
import type { BlockRef } from "../schema/types.js";
import type { MatchedStockFeed } from "./chainlink-rdd.js";

export const ROBINHOOD_CHAIN_ID = 4663;
export const DEFAULT_ROBINHOOD_RPC_URL = "https://rpc.mainnet.chain.robinhood.com";
export const MULTICALL3_ADDRESS = "0xcA11bde05977b3631167028862bE2a173976CA11" as const;

export const robinhoodChain: Chain = defineChain({
  id: ROBINHOOD_CHAIN_ID,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [DEFAULT_ROBINHOOD_RPC_URL] } },
  blockExplorers: { default: { name: "Blockscout", url: "https://robinhoodchain.blockscout.com" } },
  contracts: {
    multicall3: { address: MULTICALL3_ADDRESS },
  },
});

export const STOCK_TOKEN_ABI = parseAbi([
  "function uiMultiplier() view returns (uint256)",
  "function newUIMultiplier() view returns (uint256)",
  "function effectiveAt() view returns (uint256)",
  "function oraclePaused() view returns (bool)",
  "function paused() view returns (bool)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
  "function uid() view returns (bytes32)",
  "function totalSupply() view returns (uint256)",
]);

export const AGGREGATOR_V3_ABI = parseAbi([
  "function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)",
  "function decimals() view returns (uint8)",
  "function description() view returns (string)",
]);

export interface OnchainTokenSnapshot {
  contract: `0x${string}`;
  uiMultiplier: string | null;
  newUIMultiplier: string | null;
  effectiveAt: number | null;
  oraclePaused: boolean | null;
  transfersPaused: boolean | null;
  decimals: number | null;
  symbol: string | null;
  uid: string | null;
  totalSupply: string | null;
  errors: Record<string, string>;
}

export interface OnchainFeedSnapshot {
  feed: MatchedStockFeed;
  roundId: string | null;
  answer: string | null;
  startedAt: number | null;
  updatedAt: number | null;
  answeredInRound: string | null;
  decimals: number | null;
  description: string | null;
  error?: string;
}

export interface OnchainSequencerSnapshot {
  feedAddress: `0x${string}` | null;
  status: "up" | "down" | "unconfigured" | "error";
  startedAt: number | null;
  updatedAt: number | null;
  error?: string;
}

export interface OnchainSnapshot {
  ok: true;
  rpcUrl: string;
  observedAt: string;
  block: BlockRef;
  token: OnchainTokenSnapshot;
  feeds: OnchainFeedSnapshot[];
  sequencer: OnchainSequencerSnapshot;
}

export interface OnchainError {
  ok: false;
  rpcUrl: string;
  observedAt: string;
  error: string;
}

export type OnchainReadOutcome = OnchainSnapshot | OnchainError;

export interface ChainRpcOptions {
  rpcUrl?: string;
  sequencerFeedAddress?: `0x${string}` | null;
  client?: PublicClient;
}

export class RobinhoodChainReader {
  readonly rpcUrl: string;
  readonly sequencerFeedAddress: `0x${string}` | null;
  private readonly client: PublicClient;

  constructor(opts: ChainRpcOptions = {}) {
    this.rpcUrl = opts.rpcUrl ?? process.env.ROBINHOOD_RPC_URL ?? DEFAULT_ROBINHOOD_RPC_URL;
    this.sequencerFeedAddress = opts.sequencerFeedAddress ?? (process.env.SEQUENCER_UPTIME_FEED as `0x${string}` | undefined) ?? null;
    this.client =
      opts.client ??
      createPublicClient({
        chain: robinhoodChain,
        transport: http(this.rpcUrl, { timeout: 12_000, retryCount: 1 }),
      });
  }

  /**
   * Reads token state, all matched Chainlink feeds, and the optional sequencer feed
   * at a single pinned block (or at an explicit blockNumber for reproducible verification).
   */
  async readAssetState(
    tokenAddress: `0x${string}`,
    feeds: MatchedStockFeed[],
    pinnedBlockNumber?: bigint,
  ): Promise<OnchainReadOutcome> {
    const observedAt = new Date().toISOString();
    let blockHeader: { number: bigint | null; hash: string | null; timestamp: bigint };
    try {
      blockHeader =
        pinnedBlockNumber !== undefined
          ? await this.client.getBlock({ blockNumber: pinnedBlockNumber })
          : await this.client.getBlock();
    } catch (err) {
      return { ok: false, rpcUrl: this.rpcUrl, observedAt, error: `getBlock failed: ${err instanceof Error ? err.message : String(err)}` };
    }
    if (blockHeader.number === null || !blockHeader.hash) {
      return { ok: false, rpcUrl: this.rpcUrl, observedAt, error: "RPC returned pending block without number/hash" };
    }

    const block: BlockRef = {
      chain_id: ROBINHOOD_CHAIN_ID,
      number: blockHeader.number.toString(),
      hash: blockHeader.hash,
      timestamp: new Date(Number(blockHeader.timestamp) * 1000).toISOString(),
    };

    const tokenFns = [
      "uiMultiplier",
      "newUIMultiplier",
      "effectiveAt",
      "oraclePaused",
      "paused",
      "decimals",
      "symbol",
      "uid",
      "totalSupply",
    ] as const;

    const contracts: { address: `0x${string}`; abi: typeof STOCK_TOKEN_ABI | typeof AGGREGATOR_V3_ABI; functionName: string }[] = [
      ...tokenFns.map((functionName) => ({ address: tokenAddress, abi: STOCK_TOKEN_ABI, functionName })),
    ];

    for (const f of feeds) {
      contracts.push(
        { address: f.proxyAddress, abi: AGGREGATOR_V3_ABI, functionName: "latestRoundData" },
        { address: f.proxyAddress, abi: AGGREGATOR_V3_ABI, functionName: "decimals" },
        { address: f.proxyAddress, abi: AGGREGATOR_V3_ABI, functionName: "description" },
      );
    }

    if (this.sequencerFeedAddress) {
      contracts.push({ address: this.sequencerFeedAddress, abi: AGGREGATOR_V3_ABI, functionName: "latestRoundData" });
    }

    let results: { status: "success"; result: unknown }[] | ({ status: "success"; result: unknown } | { status: "failure"; error: Error })[];
    try {
      results = (await this.client.multicall({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        contracts: contracts as any,
        allowFailure: true,
        blockNumber: blockHeader.number,
      })) as typeof results;
    } catch (err) {
      return { ok: false, rpcUrl: this.rpcUrl, observedAt, error: `multicall failed: ${err instanceof Error ? err.message : String(err)}` };
    }

    const errors: Record<string, string> = {};
    const take = <T>(index: number, label: string): T | null => {
      const r = results[index];
      if (!r || r.status !== "success") {
        errors[label] = r && "error" in r ? r.error.message : "call failed";
        return null;
      }
      return r.result as T;
    };

    const uiMult = take<bigint>(0, "uiMultiplier");
    const newUiMult = take<bigint>(1, "newUIMultiplier");
    const effAt = take<bigint>(2, "effectiveAt");
    const oraclePaused = take<boolean>(3, "oraclePaused");
    const transfersPaused = take<boolean>(4, "paused");
    const decimals = take<number>(5, "decimals");
    const symbol = take<string>(6, "symbol");
    const uid = take<string>(7, "uid");
    const totalSupply = take<bigint>(8, "totalSupply");

    const token: OnchainTokenSnapshot = {
      contract: tokenAddress,
      uiMultiplier: uiMult !== null ? uiMult.toString() : null,
      newUIMultiplier: newUiMult !== null ? newUiMult.toString() : null,
      effectiveAt: effAt !== null ? Number(effAt) : null,
      oraclePaused,
      transfersPaused,
      decimals: decimals !== null ? Number(decimals) : null,
      symbol,
      uid,
      totalSupply: totalSupply !== null ? totalSupply.toString() : null,
      errors,
    };

    let offset = tokenFns.length;
    const feedSnapshots: OnchainFeedSnapshot[] = [];
    for (const f of feeds) {
      const roundRes = results[offset];
      const decRes = results[offset + 1];
      const descRes = results[offset + 2];
      offset += 3;

      if (!roundRes || roundRes.status !== "success") {
        feedSnapshots.push({
          feed: f,
          roundId: null,
          answer: null,
          startedAt: null,
          updatedAt: null,
          answeredInRound: null,
          decimals: decRes?.status === "success" ? Number(decRes.result) : f.decimals,
          description: descRes?.status === "success" ? String(descRes.result) : null,
          error: roundRes && "error" in roundRes ? roundRes.error.message : "latestRoundData failed",
        });
        continue;
      }
      const [roundId, answer, startedAt, updatedAt, answeredInRound] = roundRes.result as [bigint, bigint, bigint, bigint, bigint];
      feedSnapshots.push({
        feed: f,
        roundId: roundId.toString(),
        answer: answer.toString(),
        startedAt: Number(startedAt),
        updatedAt: Number(updatedAt),
        answeredInRound: answeredInRound.toString(),
        decimals: decRes?.status === "success" ? Number(decRes.result) : f.decimals,
        description: descRes?.status === "success" ? String(descRes.result) : null,
      });
    }

    let sequencer: OnchainSequencerSnapshot;
    if (!this.sequencerFeedAddress) {
      sequencer = { feedAddress: null, status: "unconfigured", startedAt: null, updatedAt: null };
    } else {
      const seqRes = results[offset];
      if (!seqRes || seqRes.status !== "success") {
        sequencer = {
          feedAddress: this.sequencerFeedAddress,
          status: "error",
          startedAt: null,
          updatedAt: null,
          error: seqRes && "error" in seqRes ? seqRes.error.message : "sequencer feed failed",
        };
      } else {
        const [, answer, startedAt, updatedAt] = seqRes.result as [bigint, bigint, bigint, bigint, bigint];
        sequencer = {
          feedAddress: this.sequencerFeedAddress,
          status: answer === 0n ? "up" : "down",
          startedAt: Number(startedAt),
          updatedAt: Number(updatedAt),
        };
      }
    }

    return { ok: true, rpcUrl: this.rpcUrl, observedAt, block, token, feeds: feedSnapshots, sequencer };
  }

  /** Fetches just the block header for verifying block hash / detecting reorgs. */
  async getBlockHeader(blockNumber: bigint): Promise<BlockRef | null> {
    try {
      const b = await this.client.getBlock({ blockNumber });
      if (b.number === null || !b.hash) return null;
      return {
        chain_id: ROBINHOOD_CHAIN_ID,
        number: b.number.toString(),
        hash: b.hash,
        timestamp: new Date(Number(b.timestamp) * 1000).toISOString(),
      };
    } catch {
      return null;
    }
  }
}
