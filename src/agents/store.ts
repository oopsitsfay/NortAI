// Where personal agents live: the agent's settings, its last scan and its alerts, in the shared KV store.
// Without Redis these are kept in memory and lost on restart (the page says so).
import { z } from "zod";
import type { KvStore } from "../store/kv";
import { isTokenNetwork, validTokenAddress } from "../markets/token-check";
import {
  MAX_WATCH_TOKENS,
  MAX_WATCH_WALLETS,
  type PortfolioScan,
  type TokenSnapshot,
  snapshotsOf,
  validSolanaWallet,
  type WatchAlert,
  type WatchedToken,
  type WatchRules,
  WatchRulesSchema,
} from "./wallet";

export const AGENT_SCHEMA = "nortai/agent@0.1";
export const MAX_AGENT_ALERTS = 50;
const INDEX_KEY = "nortai:agents:index";
const MAX_INDEX = 1000;

export interface AgentProfile {
  schema: typeof AGENT_SCHEMA;
  owner: string;
  name: string;
  /** The agent's own Privy wallet (Solana), when it has one. Watched like any other wallet. */
  agent_wallet: string | null;
  wallets: string[];
  tokens: WatchedToken[];
  rules: Partial<WatchRules>;
  created_at: string;
  updated_at: string;
}

export const AgentInputSchema = z.object({
  name: z.string().trim().min(1).max(40),
  agent_wallet: z.string().trim().nullable().optional(),
  wallets: z.array(z.string().trim()).max(MAX_WATCH_WALLETS),
  tokens: z.array(z.object({ network: z.string(), address: z.string().trim().max(64) })).max(MAX_WATCH_TOKENS),
  rules: WatchRulesSchema.partial().optional(),
});
export type AgentInput = z.infer<typeof AgentInputSchema>;

/** Keeps only real addresses; returns a problem in words if something was dropped. */
export function cleanAgentInput(input: AgentInput): { value: Omit<AgentProfile, "schema" | "owner" | "created_at" | "updated_at">; problem: string | null } {
  const wallets = [...new Set(input.wallets.filter(Boolean))];
  const goodWallets = wallets.filter(validSolanaWallet);
  const tokens = input.tokens.filter((t) => isTokenNetwork(t.network) && validTokenAddress(t.network, t.address)) as WatchedToken[];
  const agentWallet = input.agent_wallet && validSolanaWallet(input.agent_wallet) ? input.agent_wallet : null;
  let problem: string | null = null;
  if (goodWallets.length < wallets.length) problem = "Only Solana wallet addresses can be watched for now. For a token on another chain, add it by contract.";
  else if (tokens.length < input.tokens.length) problem = "One of the tokens isn't a valid contract address for its network.";
  return { value: { name: input.name, agent_wallet: agentWallet, wallets: goodWallets, tokens, rules: input.rules ?? {} }, problem };
}

export class AgentStore {
  constructor(private readonly kv: KvStore) {}

  get persistent(): boolean {
    return this.kv.kind === "redis";
  }

  private key(owner: string, part?: string): string {
    return `nortai:agent:${owner}${part ? `:${part}` : ""}`;
  }

  getProfile(owner: string): Promise<AgentProfile | null> {
    return this.kv.get<AgentProfile>(this.key(owner));
  }

  async saveProfile(owner: string, value: ReturnType<typeof cleanAgentInput>["value"], nowIso = new Date().toISOString()): Promise<AgentProfile> {
    const prev = await this.getProfile(owner);
    const profile: AgentProfile = { schema: AGENT_SCHEMA, owner, ...value, created_at: prev?.created_at ?? nowIso, updated_at: nowIso };
    await this.kv.set(this.key(owner), profile);
    const index = (await this.kv.get<string[]>(INDEX_KEY)) ?? [];
    if (!index.includes(owner)) await this.kv.set(INDEX_KEY, [owner, ...index].slice(0, MAX_INDEX));
    return profile;
  }

  async deleteAgent(owner: string): Promise<void> {
    await this.kv.set(this.key(owner), null, { ttlSec: 1 });
    await this.kv.set(this.key(owner, "scan"), null, { ttlSec: 1 });
    const index = (await this.kv.get<string[]>(INDEX_KEY)) ?? [];
    await this.kv.set(INDEX_KEY, index.filter((o) => o !== owner));
  }

  owners(): Promise<string[]> {
    return this.kv.get<string[]>(INDEX_KEY).then((v) => v ?? []);
  }

  lastScan(owner: string): Promise<PortfolioScan | null> {
    return this.kv.get<PortfolioScan>(this.key(owner, "scan"));
  }

  async previousSnapshots(owner: string): Promise<Record<string, TokenSnapshot>> {
    const last = await this.lastScan(owner);
    return last ? snapshotsOf(last) : {};
  }

  async saveScan(owner: string, scan: PortfolioScan): Promise<void> {
    await this.kv.set(this.key(owner, "scan"), scan);
    // Oldest first so the newest ends up at the front of the list.
    for (const a of [...scan.alerts].reverse()) await this.kv.pushCapped(this.key(owner, "alerts"), JSON.stringify(a), MAX_AGENT_ALERTS);
  }

  async alerts(owner: string, count = MAX_AGENT_ALERTS): Promise<WatchAlert[]> {
    const raw = await this.kv.list(this.key(owner, "alerts"), count);
    return raw.flatMap((r) => {
      try {
        return [JSON.parse(r) as WatchAlert];
      } catch {
        return [];
      }
    });
  }
}
