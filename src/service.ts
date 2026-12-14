// Service orchestrator wiring live adapters, pure evidence engine, proof signer, and optional verifiable AI summary interpreter.
import type { Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ROBINHOOD_CHAIN_ID, RobinhoodChainReader } from "./adapters/chain-rpc";
import { ChainlinkRddClient, type MatchedStockFeed } from "./adapters/chainlink-rdd";
import { RobinhoodRhjClient } from "./adapters/robinhood-rhj";
import { TokenGateManager } from "./auth/tiers";
import { AgentSessionStore, type AgentSessionView, type TranscriptEntry } from "./core/agent-session";
import { AlertMonitor } from "./core/alerts";
import { buildUnsignedEvidence, resolveAssetIdentity, type UnsignedAssetStateEvidence } from "./core/engine";
import { runNormalisation } from "./core/normalize";
import { sealEvidence, verifyEvidenceOffline, verifyOnchainAnchor, type VerificationReport } from "./core/proof";
import { resolveMarketSession, resolveTokenizationWindow } from "./core/session";
import { evaluateSignals, type SignalThresholds } from "./core/signals";
import type { AssetStateEvidence, Interpretation } from "./schema/types";

export interface InterpreterAdapter {
  readonly enabled: boolean;
  readonly model: string;
  /** Model provider, e.g. "openai_compatible", "anthropic" or "confidential_gateway". */
  readonly provider?: string;
  /** Inference endpoint recorded as the source of the summary. */
  readonly endpoint?: string;
  explain(evidence: UnsignedAssetStateEvidence): Promise<Interpretation>;
}

export interface EvidenceServiceOptions {
  rhj?: RobinhoodRhjClient;
  rdd?: ChainlinkRddClient;
  rpc?: RobinhoodChainReader;
  signerPrivateKey?: Hex;
  interpreter?: InterpreterAdapter;
  thresholds?: Partial<SignalThresholds>;
  tokenGate?: TokenGateManager;
  alertMonitor?: AlertMonitor;
  agentSessions?: AgentSessionStore;
}

export interface AgentSessionStatesResult {
  checked_at: string;
  session: AgentSessionView;
  requested: number;
  returned: number;
  changed: string[];
  items: { entry: TranscriptEntry; evidence: AssetStateEvidence }[];
}

export interface AssetDirectoryEntry {
  symbol: string;
  name: string;
  contract: string | null;
  chain_id: number;
  status: string;
  current_multiplier: string;
  pending_multiplier: string | null;
  isin: string | null;
  logo_url: string | null;
  chainlink_feeds: {
    name: string;
    proxy_address: string;
    schedule: MatchedStockFeed["schedule"];
    multiplier_adjusted: true | "unverified";
    heartbeat_sec: number | null;
    deviation_threshold_pct: number | null;
  }[];
}

export class EvidenceService {
  readonly rhj: RobinhoodRhjClient;
  readonly rdd: ChainlinkRddClient;
  readonly rpc: RobinhoodChainReader;
  readonly signerPrivateKey?: Hex;
  readonly signerAddress: string | null;
  readonly interpreter?: InterpreterAdapter;
  readonly thresholds?: Partial<SignalThresholds>;
  readonly tokenGate: TokenGateManager;
  readonly alertMonitor: AlertMonitor;
  readonly agentSessions: AgentSessionStore;

  constructor(opts: EvidenceServiceOptions = {}) {
    this.rhj = opts.rhj ?? new RobinhoodRhjClient();
    this.rdd = opts.rdd ?? new ChainlinkRddClient();
    this.rpc = opts.rpc ?? new RobinhoodChainReader();
    this.signerPrivateKey = opts.signerPrivateKey;
    this.signerAddress = opts.signerPrivateKey ? privateKeyToAccount(opts.signerPrivateKey).address : null;
    this.interpreter = opts.interpreter;
    this.thresholds = opts.thresholds;
    this.tokenGate = opts.tokenGate ?? new TokenGateManager();
    this.alertMonitor = opts.alertMonitor ?? new AlertMonitor();
    this.agentSessions = opts.agentSessions ?? new AgentSessionStore();
  }

  getMarketSession(nowMs = Date.now()) {
    return {
      checked_at: new Date(nowMs).toISOString(),
      end_user_clock: resolveMarketSession(nowMs, "robinhood_end_user"),
      oracle_24_5_clock: resolveMarketSession(nowMs, "chainlink_24_5_feed"),
      tokenization_window: resolveTokenizationWindow(nowMs),
    };
  }

  async listAssets(opts: { onlyWithFeeds?: boolean } = {}): Promise<{
    ok: true;
    total: number;
    with_chainlink_feeds: number;
    assets: AssetDirectoryEntry[];
  } | { ok: false; error: string }> {
    const assetsRes = await this.rhj.getAssets();
    if (!assetsRes.ok) return { ok: false, error: assetsRes.error };

    const symSet = new Set(assetsRes.data.map((a) => a.tokenSymbol.toUpperCase()));
    const feedsRes = await this.rdd.getStockFeedsBySymbol(symSet);
    const feedMap = feedsRes.ok ? feedsRes.data : new Map<string, MatchedStockFeed[]>();

    const entries: AssetDirectoryEntry[] = assetsRes.data
      .map((a) => {
        const dep = a.deployments.find((d) => d.chainId === ROBINHOOD_CHAIN_ID);
        const feeds = feedMap.get(a.tokenSymbol.toUpperCase()) ?? [];
        return {
          symbol: a.tokenSymbol,
          name: a.tokenName,
          contract: dep?.contractAddress ?? null,
          chain_id: ROBINHOOD_CHAIN_ID,
          status: a.status,
          current_multiplier: a.currentMultiplier,
          pending_multiplier: a.pendingMultiplier || null,
          isin: a.isin ?? null,
          logo_url: a.logoUrl ?? null,
          chainlink_feeds: feeds.map((f) => ({
            name: f.name,
            proxy_address: f.proxyAddress,
            schedule: f.schedule,
            multiplier_adjusted: f.multiplierAdjusted,
            heartbeat_sec: f.heartbeatSec,
            deviation_threshold_pct: f.deviationThresholdPct,
          })),
        };
      })
      .sort((a, b) => a.symbol.localeCompare(b.symbol));

    const withFeedsCount = entries.filter((e) => e.chainlink_feeds.length > 0).length;
    const filtered = opts.onlyWithFeeds ? entries.filter((e) => e.chainlink_feeds.length > 0) : entries;

    return {
      ok: true,
      total: entries.length,
      with_chainlink_feeds: withFeedsCount,
      assets: filtered,
    };
  }

  async getAssetState(
    symbolOrAddress: string,
    opts: { includeInterpretation?: boolean; nowMs?: number } = {},
  ): Promise<AssetStateEvidence> {
    const unsigned = await this.buildUnsignedState(symbolOrAddress, opts);
    const sealed = await sealEvidence(unsigned, this.signerPrivateKey);
    this.alertMonitor.ingest(sealed);
    return sealed;
  }

  /** Collects observations and evaluates rules for one asset without sealing (agent_session stays null). */
  private async buildUnsignedState(
    symbolOrAddress: string,
    opts: { includeInterpretation?: boolean; nowMs?: number } = {},
  ): Promise<UnsignedAssetStateEvidence> {
    const nowMs = opts.nowMs ?? Date.now();
    const assetsOutcome = await this.rhj.getAssets();
    const knownSymbols = assetsOutcome.ok ? new Set(assetsOutcome.data.map((a) => a.tokenSymbol.toUpperCase())) : undefined;
    const feedsOutcome = await this.rdd.getStockFeedsBySymbol(knownSymbols);

    const { identity, contractAddress } = resolveAssetIdentity(symbolOrAddress, assetsOutcome);

    const matchedSymbol = identity.symbol;
    const matchedFeeds =
      feedsOutcome.ok && matchedSymbol ? feedsOutcome.data.get(matchedSymbol.toUpperCase()) ?? [] : [];

    // Fetch price, corporate actions, and single-block on-chain state concurrently when asset is resolved.
    const [priceOutcome, corpActionsOutcome, onchainOutcome] = await Promise.all([
      matchedSymbol && identity.status === "matched_to_official_asset_record" ? this.rhj.getPrice(matchedSymbol) : Promise.resolve(null),
      identity.status === "matched_to_official_asset_record" ? this.rhj.getCorporateActions() : Promise.resolve(null),
      contractAddress && identity.status === "matched_to_official_asset_record"
        ? this.rpc.readAssetState(contractAddress, matchedFeeds)
        : Promise.resolve(null),
    ]);

    const unsigned = buildUnsignedEvidence({
      query: symbolOrAddress,
      nowMs,
      assetsOutcome,
      priceOutcome,
      corpActionsOutcome,
      feedsOutcome,
      onchainOutcome,
      includeInterpretation: Boolean(opts.includeInterpretation),
      thresholds: this.thresholds,
    });

    if (opts.includeInterpretation && this.interpreter?.enabled) {
      try {
        const interpretation = await this.interpreter.explain(unsigned);
        unsigned.interpretation = interpretation;
        unsigned.sources.push({
          id: "src_ai_summary_inference",
          kind: "inference_gateway",
          name: `AI summary (${interpretation.provider}, ${interpretation.model})`,
          endpoint: this.interpreter.endpoint,
          observed_at: interpretation.generated_at,
        });
      } catch (err) {
        const failedAt = new Date().toISOString();
        unsigned.sources.push({
          id: "src_ai_summary_inference",
          kind: "inference_gateway",
          name: `AI summary (${this.interpreter.model})`,
          endpoint: this.interpreter.endpoint,
          observed_at: failedAt,
        });
        unsigned.observations.push({
          id: "obs_ai_summary_interpretation",
          type: "model_interpretation_attempt",
          status: "error",
          source_id: "src_ai_summary_inference",
          value: null,
          observed_at: failedAt,
          error: err instanceof Error ? err.message : String(err),
        });
        const norm = runNormalisation(unsigned.observations);
        unsigned.derivations = norm.derivations;
        unsigned.signals = evaluateSignals({
          nowMs,
          identity: unsigned.asset_identity,
          session: unsigned.session,
          observations: unsigned.observations,
          normalisation: norm,
          thresholds: this.thresholds,
        });
      }
    }

    return unsigned;
  }

  /**
   * Fetches signed states for every asset on an agent session's watchlist. Observations are collected
   * concurrently; packages are then sealed one by one with the session's next chain slot and appended
   * to its hash-chained transcript. Returns null when the session does not exist.
   */
  async getAgentSessionStates(
    sessionId: string,
    opts: { nowMs?: number; concurrency?: number } = {},
  ): Promise<AgentSessionStatesResult | null> {
    return this.agentSessions.withLock(sessionId, async () => {
      const session = this.agentSessions.get(sessionId);
      if (!session) return null;
      const nowMs = opts.nowMs ?? Date.now();
      const concurrency = Math.max(1, Math.min(8, opts.concurrency ?? 4));
      const list = session.watchlist;
      if (list.length > 0) {
        await Promise.all([this.rhj.getAssets(), this.rhj.getCorporateActions(), this.rdd.getFeeds()]);
      }

      const unsignedAll: UnsignedAssetStateEvidence[] = [];
      for (let i = 0; i < list.length; i += concurrency) {
        const batch = list.slice(i, i + concurrency);
        unsignedAll.push(...(await Promise.all(batch.map((q) => this.buildUnsignedState(q, { nowMs })))));
      }

      const items: AgentSessionStatesResult["items"] = [];
      for (const unsigned of unsignedAll) {
        const slot = this.agentSessions.nextSlot(sessionId);
        if (!slot) break; // session deleted mid-scan
        unsigned.agent_session = slot;
        const sealed = await sealEvidence(unsigned, this.signerPrivateKey);
        this.alertMonitor.ingest(sealed);
        const entry = this.agentSessions.append(sessionId, sealed);
        items.push({ entry, evidence: sealed });
      }

      const after = this.agentSessions.get(sessionId) ?? session;
      return {
        checked_at: new Date(nowMs).toISOString(),
        session: after,
        requested: list.length,
        returned: items.length,
        changed: items.filter((i) => i.entry.changed).map((i) => i.entry.asset),
        items,
      };
    });
  }

  /** Batched bulk state fetch for multiple Stock Tokens, sharing registry/feed/corp-action lookups. */
  async getAssetStates(
    symbolsOrAddresses: string[],
    opts: { nowMs?: number; concurrency?: number } = {},
  ): Promise<{ checked_at: string; requested: number; returned: number; items: AssetStateEvidence[] }> {
    const nowMs = opts.nowMs ?? Date.now();
    const concurrency = Math.max(1, Math.min(8, opts.concurrency ?? 4));
    // Pre-warm shared cached endpoints once before running per-asset calls.
    await Promise.all([this.rhj.getAssets(), this.rhj.getCorporateActions(), this.rdd.getFeeds()]);

    const items: AssetStateEvidence[] = [];
    for (let i = 0; i < symbolsOrAddresses.length; i += concurrency) {
      const batch = symbolsOrAddresses.slice(i, i + concurrency);
      const batchRes = await Promise.all(batch.map((q) => this.getAssetState(q, { nowMs, includeInterpretation: false })));
      items.push(...batchRes);
    }

    return {
      checked_at: new Date(nowMs).toISOString(),
      requested: symbolsOrAddresses.length,
      returned: items.length,
      items,
    };
  }

  async verify(
    pkg: AssetStateEvidence,
    opts: { expectedSigner?: string; onchain?: boolean } = {},
  ): Promise<VerificationReport> {
    const report = await verifyEvidenceOffline(pkg, { expectedSigner: opts.expectedSigner });
    if (opts.onchain) {
      const chainChecks = await verifyOnchainAnchor(pkg, this.rpc);
      report.checks.push(...chainChecks);
      report.valid = report.checks.every((c) => c.passed);
    }
    return report;
  }
}
