// Personal watch agents.
//
//   GET    /v1/agents/status     what this server supports (Privy sign-in, storage, scheduled scans)
//   POST   /v1/wallet/scan       scan wallets and tokens now, no sign-in; send `previous` to get alerts
//   GET    /v1/me/agent          your agent, its last scan and alerts        (X-Privy-Token)
//   PUT    /v1/me/agent          create or change your agent                 (X-Privy-Token)
//   DELETE /v1/me/agent          delete your agent                           (X-Privy-Token)
//   POST   /v1/me/agent/scan     scan now and keep the result and alerts     (X-Privy-Token)
//   GET    /v1/agents/cron       scan agents that are due (Authorization: Bearer $CRON_SECRET)
import type { Context, Env, Hono } from "hono";
import { z } from "zod";
import { AgentInputSchema, AgentStore, cleanAgentInput } from "../agents/store";
import {
  MAX_WATCH_TOKENS,
  MAX_WATCH_WALLETS,
  type PortfolioScan,
  SnapshotSchema,
  type TokenSnapshot,
  WalletWatchService,
  WatchRulesSchema,
  type WatchedToken,
} from "../agents/wallet";
import { createPrivyVerifier, privyAppId, type PrivyVerifier } from "../auth/privy";
import type { StockTokenCouncil } from "../council/council";
import { TokenCheckService } from "../markets/token-check";
import { createKvFromEnv, type KvStore } from "../store/kv";

/** A scan is kept for this long before a new one is run for the same agent. */
export const AGENT_SCAN_MIN_SEC = 60;
/** Scheduled scans: how stale an agent's last scan must be, and how many agents one run may scan. */
export const CRON_DUE_SEC = 50 * 60;
export const CRON_MAX_AGENTS = 3;

const ScanBodySchema = z.object({
  wallets: z.array(z.string().trim().max(64)).max(MAX_WATCH_WALLETS).default([]),
  tokens: z.array(z.object({ network: z.string(), address: z.string().trim().max(64) })).max(MAX_WATCH_TOKENS).default([]),
  previous: z.record(z.string().max(80), SnapshotSchema).optional(),
  rules: WatchRulesSchema.partial().optional(),
});

export interface AgentRouteOptions {
  kv?: KvStore;
  /** Override sign-in checks (tests). */
  verifyPrivy?: PrivyVerifier | null;
  /** Override the watch service (tests). */
  watch?: WalletWatchService;
  cronSecret?: string | null;
}

export function createWalletWatch(council: StockTokenCouncil | undefined, kv?: KvStore): WalletWatchService | undefined {
  if (!council) return undefined;
  return new WalletWatchService(new TokenCheckService(council.coingecko, council.chat, kv), council.coingecko);
}

function err(c: Context, status: 400 | 401 | 404 | 429 | 503, code: string, message: string) {
  return c.json({ error: { code, message } }, status);
}

export function registerAgentRoutes<E extends Env>(app: Hono<E>, council: StockTokenCouncil | undefined, opts: AgentRouteOptions = {}): void {
  const kv = opts.kv ?? createKvFromEnv();
  const store = new AgentStore(kv);
  const watch = opts.watch ?? createWalletWatch(council, kv);
  const verify = opts.verifyPrivy !== undefined ? opts.verifyPrivy : createPrivyVerifier();
  const cronSecret = opts.cronSecret !== undefined ? opts.cronSecret : process.env.CRON_SECRET || null;
  // One scan at a time per agent on this server.
  const running = new Map<string, Promise<PortfolioScan>>();

  const user = async (c: Context): Promise<string | null> => {
    if (!verify) return null;
    const token = c.req.header("x-privy-token")?.trim();
    if (!token) return null;
    const u = await verify(token);
    return u?.userId ?? null;
  };

  const scanAgent = (owner: string, wallets: string[], tokens: WatchedToken[], rules: Parameters<WalletWatchService["scan"]>[0]["rules"]) => {
    const inFlight = running.get(owner);
    if (inFlight) return inFlight;
    const p = (async () => {
      const previous = await store.previousSnapshots(owner);
      const scan = await watch!.scan({ wallets, tokens, previous, rules });
      await store.saveScan(owner, scan);
      return scan;
    })().finally(() => running.delete(owner));
    running.set(owner, p);
    return p;
  };

  app.get("/v1/agents/status", (c) =>
    c.json({
      privy_enabled: Boolean(verify),
      privy_app_id: verify ? privyAppId() : null,
      storage: store.persistent ? "redis" : "memory_only",
      scheduled_scans: Boolean(cronSecret),
      scan_enabled: Boolean(watch?.enabled),
      solana_rpc: process.env.SOLANA_RPC_URL ? "custom" : "public",
      limits: { wallets: MAX_WATCH_WALLETS, tokens: MAX_WATCH_TOKENS },
    }),
  );

  app.post("/v1/wallet/scan", async (c) => {
    if (!watch?.enabled) return err(c, 503, "scan_unavailable", "Wallet scans need a CoinGecko key on this server.");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return err(c, 400, "invalid_json", 'Send JSON: { "wallets": ["<solana address>"], "tokens": [{ "network": "solana", "address": "…" }] }.');
    }
    const body = ScanBodySchema.safeParse(raw);
    if (!body.success) return err(c, 400, "invalid_request", `Send up to ${MAX_WATCH_WALLETS} wallets and ${MAX_WATCH_TOKENS} tokens.`);
    if (body.data.wallets.length === 0 && body.data.tokens.length === 0) return err(c, 400, "nothing_to_scan", "Add a wallet or a token to scan.");
    const scan = await watch.scan({
      wallets: body.data.wallets,
      tokens: body.data.tokens as WatchedToken[],
      previous: body.data.previous as Record<string, TokenSnapshot> | undefined,
      rules: body.data.rules,
    });
    return c.json(scan);
  });

  app.get("/v1/me/agent", async (c) => {
    if (!verify) return err(c, 503, "privy_not_configured", "Sign-in isn't set up on this server: set PRIVY_APP_ID.");
    const owner = await user(c);
    if (!owner) return err(c, 401, "sign_in_required", "Sign in to see your agent.");
    const [profile, last_scan, alerts] = await Promise.all([store.getProfile(owner), store.lastScan(owner), store.alerts(owner)]);
    return c.json({ profile, last_scan, alerts, storage: store.persistent ? "redis" : "memory_only" });
  });

  app.put("/v1/me/agent", async (c) => {
    if (!verify) return err(c, 503, "privy_not_configured", "Sign-in isn't set up on this server: set PRIVY_APP_ID.");
    const owner = await user(c);
    if (!owner) return err(c, 401, "sign_in_required", "Sign in to set up your agent.");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return err(c, 400, "invalid_json", "Send JSON.");
    }
    const body = AgentInputSchema.safeParse(raw);
    if (!body.success) return err(c, 400, "invalid_request", `Give your agent a name (up to 40 characters), up to ${MAX_WATCH_WALLETS} wallets and ${MAX_WATCH_TOKENS} tokens.`);
    const { value, problem } = cleanAgentInput(body.data);
    const profile = await store.saveProfile(owner, value);
    return c.json({ profile, problem });
  });

  app.delete("/v1/me/agent", async (c) => {
    if (!verify) return err(c, 503, "privy_not_configured", "Sign-in isn't set up on this server.");
    const owner = await user(c);
    if (!owner) return err(c, 401, "sign_in_required", "Sign in first.");
    await store.deleteAgent(owner);
    return c.json({ deleted: true });
  });

  app.post("/v1/me/agent/scan", async (c) => {
    if (!verify) return err(c, 503, "privy_not_configured", "Sign-in isn't set up on this server.");
    if (!watch?.enabled) return err(c, 503, "scan_unavailable", "Wallet scans need a CoinGecko key on this server.");
    const owner = await user(c);
    if (!owner) return err(c, 401, "sign_in_required", "Sign in first.");
    const profile = await store.getProfile(owner);
    if (!profile) return err(c, 404, "no_agent", "Set up your agent first.");
    const last = await store.lastScan(owner);
    if (last && Date.now() - Date.parse(last.scanned_at) < AGENT_SCAN_MIN_SEC * 1000) {
      return c.json({ scan: last, cached: true, alerts: await store.alerts(owner) });
    }
    const wallets = [...new Set([...(profile.agent_wallet ? [profile.agent_wallet] : []), ...profile.wallets])];
    const scan = await scanAgent(owner, wallets, profile.tokens, profile.rules);
    return c.json({ scan, cached: false, alerts: await store.alerts(owner) });
  });

  app.get("/v1/agents/cron", async (c) => {
    if (!cronSecret) return err(c, 503, "cron_not_configured", "Set CRON_SECRET to turn on scheduled scans.");
    if (c.req.header("authorization") !== `Bearer ${cronSecret}`) return err(c, 401, "unauthorized", "Wrong or missing cron secret.");
    if (!watch?.enabled) return err(c, 503, "scan_unavailable", "Wallet scans need a CoinGecko key on this server.");
    const now = Date.now();
    const owners = await store.owners();
    const due: string[] = [];
    for (const owner of owners) {
      if (due.length >= CRON_MAX_AGENTS) break;
      const last = await store.lastScan(owner);
      if (!last || now - Date.parse(last.scanned_at) >= CRON_DUE_SEC * 1000) due.push(owner);
    }
    const results: Array<{ owner: string; alerts: number; error?: string }> = [];
    for (const owner of due) {
      const profile = await store.getProfile(owner);
      if (!profile) continue;
      try {
        const wallets = [...new Set([...(profile.agent_wallet ? [profile.agent_wallet] : []), ...profile.wallets])];
        const scan = await scanAgent(owner, wallets, profile.tokens, profile.rules);
        results.push({ owner: owner.slice(0, 16), alerts: scan.alerts.length });
      } catch (e) {
        results.push({ owner: owner.slice(0, 16), alerts: 0, error: e instanceof Error ? e.message : String(e) });
      }
    }
    return c.json({ agents: owners.length, scanned: results.length, results });
  });
}
