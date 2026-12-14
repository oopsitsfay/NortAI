import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { registerAgentRoutes } from "../src/api/agent-routes";
import type { PortfolioScan, WalletWatchService } from "../src/agents/wallet";
import { MemoryKv } from "../src/store/kv";

const WALLET = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const USER = "did:privy:cmabcdefgh12345678";

function setup(opts: { privy?: boolean; cron?: string | null } = {}) {
  const calls: Array<{ wallets: string[]; previous: number }> = [];
  let n = 0;
  const watch = {
    enabled: true,
    scan: async (input: { wallets: string[]; previous?: Record<string, unknown> }) => {
      calls.push({ wallets: input.wallets, previous: Object.keys(input.previous ?? {}).length });
      n++;
      const level = n > 1 ? "high" : "low";
      return {
        schema: "nortai/wallet-scan@0.1",
        scanned_at: new Date().toISOString(),
        wallets: [],
        holdings: [{ network: "solana", address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", symbol: "Bonk", level }],
        skipped: 0,
        total_value_usd: 1,
        counts: { low: 1, medium: 0, high: 0, unknown: 0 },
        alerts: n > 1 ? [{ id: `a${n}`, kind: "level_up", severity: "danger", text: "Bonk went from low to high risk." }] : [],
        headline: "1 token checked.",
      } as unknown as PortfolioScan;
    },
  } as unknown as WalletWatchService;
  const app = new Hono();
  registerAgentRoutes(app, undefined, {
    kv: new MemoryKv(),
    watch,
    verifyPrivy: opts.privy === false ? null : async (t) => (t === "good" ? { userId: USER } : null),
    cronSecret: opts.cron === undefined ? "s3cret" : opts.cron,
  });
  const req = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    app.request(path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { req, calls };
}

describe("agent routes", () => {
  it("reports what the server supports", async () => {
    const { req } = setup({ privy: false, cron: null });
    const s = await (await req("GET", "/v1/agents/status")).json();
    expect(s).toMatchObject({ privy_enabled: false, storage: "memory_only", scheduled_scans: false, scan_enabled: true });
  });

  it("scans wallets without sign-in and validates the body", async () => {
    const { req, calls } = setup();
    expect((await req("POST", "/v1/wallet/scan", { wallets: [] })).status).toBe(400);
    expect((await req("POST", "/v1/wallet/scan", { wallets: Array(6).fill(WALLET) })).status).toBe(400);
    const res = await req("POST", "/v1/wallet/scan", { wallets: [WALLET] });
    expect(res.status).toBe(200);
    expect((await res.json()).headline).toBe("1 token checked.");
    expect(calls[0]!.wallets).toEqual([WALLET]);
  });

  it("needs a valid Privy token for your agent", async () => {
    const { req } = setup();
    expect((await req("GET", "/v1/me/agent")).status).toBe(401);
    expect((await req("GET", "/v1/me/agent", undefined, { "x-privy-token": "bad" })).status).toBe(401);
    const none = await (await req("GET", "/v1/me/agent", undefined, { "x-privy-token": "good" })).json();
    expect(none.profile).toBeNull();
    const off = setup({ privy: false });
    expect((await off.req("GET", "/v1/me/agent", undefined, { "x-privy-token": "good" })).status).toBe(503);
  });

  it("saves an agent, drops bad addresses and says why", async () => {
    const { req } = setup();
    const h = { "x-privy-token": "good" };
    const res = await req("PUT", "/v1/me/agent", { name: "Rug radar", wallets: [WALLET, "0xabc"], tokens: [{ network: "base", address: "0x" + "1".repeat(40) }, { network: "solana", address: "nope" }] }, h);
    const body = await res.json();
    expect(body.profile).toMatchObject({ name: "Rug radar", wallets: [WALLET], tokens: [{ network: "base" }] });
    expect(body.problem).toContain("Only Solana wallet addresses");
    expect((await req("PUT", "/v1/me/agent", { name: "", wallets: [], tokens: [] }, h)).status).toBe(400);
  });

  it("scans your agent, keeps alerts, and reuses a fresh scan", async () => {
    const { req, calls } = setup();
    const h = { "x-privy-token": "good" };
    expect((await req("POST", "/v1/me/agent/scan", undefined, h)).status).toBe(404);
    await req("PUT", "/v1/me/agent", { name: "A", agent_wallet: WALLET, wallets: [WALLET], tokens: [] }, h);
    const first = await (await req("POST", "/v1/me/agent/scan", undefined, h)).json();
    expect(first.cached).toBe(false);
    expect(calls[0]).toEqual({ wallets: [WALLET], previous: 0 });
    const again = await (await req("POST", "/v1/me/agent/scan", undefined, h)).json();
    expect(again.cached).toBe(true);
    expect(calls).toHaveLength(1);
    const got = await (await req("GET", "/v1/me/agent", undefined, h)).json();
    expect(got.last_scan.headline).toBe("1 token checked.");
  });

  it("runs scheduled scans only with the cron secret, passing the last scan as previous", async () => {
    const { req, calls } = setup();
    const h = { "x-privy-token": "good" };
    await req("PUT", "/v1/me/agent", { name: "A", wallets: [WALLET], tokens: [] }, h);
    expect((await req("GET", "/v1/agents/cron")).status).toBe(401);
    const run = await (await req("GET", "/v1/agents/cron", undefined, { authorization: "Bearer s3cret" })).json();
    expect(run).toMatchObject({ agents: 1, scanned: 1 });
    // Not due again straight away.
    const run2 = await (await req("GET", "/v1/agents/cron", undefined, { authorization: "Bearer s3cret" })).json();
    expect(run2.scanned).toBe(0);
    expect(calls).toHaveLength(1);
    expect((await setup({ cron: null }).req("GET", "/v1/agents/cron")).status).toBe(503);
  });

  it("stores alerts newest first", async () => {
    const { req } = setup();
    const h = { "x-privy-token": "good" };
    await req("PUT", "/v1/me/agent", { name: "A", wallets: [WALLET], tokens: [] }, h);
    await req("POST", "/v1/wallet/scan", { wallets: [WALLET] }); // n=1, not stored
    await req("POST", "/v1/me/agent/scan", undefined, h); // n=2: an alert
    const got = await (await req("GET", "/v1/me/agent", undefined, h)).json();
    expect(got.alerts.map((a: { id: string }) => a.id)).toEqual(["a2"]);
  });
});
