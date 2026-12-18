import { describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { StockTokenCouncil } from "../src/council/council.js";
import { MemoryKv } from "../src/store/kv.js";
import { classifySource, UsageTracker } from "../src/store/usage.js";
import { makeCoinGeckoClient } from "./fixtures/coingecko-fixture.js";
import { makeMockService, SIGNER_KEY } from "./fixtures/mock-service.js";

const NOW = Date.parse("2026-12-17T18:00:00Z");

describe("usage source", () => {
  it("sorts requests by where they came from", () => {
    expect(classifySource({ path: "/v1/council", secFetchSite: "same-origin", userAgent: "Mozilla/5.0" })).toBe("site");
    expect(classifySource({ path: "/v1/council", secFetchSite: "cross-site", secFetchMode: "navigate", userAgent: "Mozilla/5.0" })).toBe("browser");
    expect(classifySource({ path: "/v1/council", userAgent: "curl/8.5" })).toBe("agent");
    expect(classifySource({ path: "/v1/council", userAgent: "python-httpx/0.27" })).toBe("agent");
    expect(classifySource({ path: "/v1/council", mcp: true })).toBe("mcp");
    expect(classifySource({ path: "/v1/agent/cron", userAgent: "vercel-cron/1.0" })).toBe("cron");
  });
});

describe("usage tracker", () => {
  it("counts calls and distinct callers without keeping IPs", async () => {
    const kv = new MemoryKv();
    const usage = new UsageTracker(kv, "salt", () => NOW);
    await usage.recordCall({ method: "GET", route: "/v1/council", source: "agent", ip: "1.1.1.1" });
    await usage.recordCall({ method: "GET", route: "/v1/council", source: "agent", ip: "1.1.1.1" });
    await usage.recordCall({ method: "POST", route: "/v1/council/check-trade", source: "mcp", ip: "2.2.2.2" });
    await usage.recordCall({ method: "GET", route: "/v1/council/tokens", source: "site", ip: "3.3.3.3" });

    const snap = await usage.snapshot({ days: 3 });
    expect(snap.since).toBe("2026-12-17T18:00:00.000Z");
    expect(snap.calls.total).toBe(4);
    expect(snap.calls.today).toBe(4);
    expect(snap.calls.by_source).toMatchObject({ agent: 2, mcp: 1, site: 1, browser: 0, cron: 0 });
    expect(snap.calls.by_endpoint).toEqual({ "GET /v1/council": 2, "POST /v1/council/check-trade": 1, "GET /v1/council/tokens": 1 });
    expect(snap.callers).toEqual({ total: 3, today: 3, outside_total: 2 });
    expect(snap.days).toEqual([
      { date: "2026-12-15", calls: 0, outside_calls: 0 },
      { date: "2026-12-16", calls: 0, outside_calls: 0 },
      { date: "2026-12-17", calls: 4, outside_calls: 3 },
    ]);
    expect(JSON.stringify(snap)).not.toMatch(/1\.1\.1\.1|2\.2\.2\.2/);
  });
});

describe("/v1/stats", () => {
  it("counts API calls by route pattern and labels council runs with their source", async () => {
    const service = makeMockService();
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: service, signerPrivateKey: SIGNER_KEY });
    const usage = new UsageTracker(new MemoryKv(), "salt");
    council.onSealed = (run) => usage.recordRun(run);
    const app = createApp(service, { council, usage });

    const agent = { "user-agent": "my-agent/1.0", "x-forwarded-for": "9.9.9.9" };
    const run = await (await app.request("/v1/council?symbols=NVDA&summary=false", { headers: agent })).json();
    expect((await app.request(`/v1/council/runs/${run.run_id}`, { headers: agent })).status).toBe(200);
    await app.request("/v1/council/status", { headers: { "sec-fetch-site": "same-origin", "user-agent": "Mozilla/5.0", "x-forwarded-for": "8.8.8.8" } });
    await app.request("/v1/health");
    await app.request("/v1/does-not-exist", { headers: agent });

    const res = await app.request("/v1/stats");
    expect(res.status).toBe(200);
    const snap = await res.json();
    expect(snap.calls.total).toBe(3);
    expect(snap.calls.by_endpoint).toEqual({ "GET /v1/council": 1, "GET /v1/council/runs/:id": 1, "GET /v1/council/status": 1 });
    expect(snap.calls.by_source).toMatchObject({ agent: 2, site: 1 });
    expect(snap.callers).toMatchObject({ total: 2, outside_total: 1 });
    expect(snap.council.runs).toBe(1);
    expect(snap.recent[0]).toMatchObject({ kind: "council", source: "agent", symbols: ["NVDA"], run_id: run.run_id });
  });

  it("is absent when no tracker is configured", async () => {
    expect((await createApp(makeMockService()).request("/v1/stats")).status).toBe(404);
  });
});

describe("hosted MCP over HTTP", () => {
  const post = (body: unknown, ip = "7.7.7.7") =>
    new Request("http://x/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    });

  it("initializes, lists tools and runs a tool, counting each as mcp", async () => {
    const { handleMcpRequest, mcpCallLabels } = await import("../src/mcp/http.js");
    const service = makeMockService();
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: service, signerPrivateKey: SIGNER_KEY });
    const usage = new UsageTracker(new MemoryKv(), "salt");
    council.onSealed = (run) => usage.recordRun(run);
    const deps = { service, council, usage };

    const init = await handleMcpRequest(
      post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }),
      deps,
    );
    expect(init.status).toBe(200);
    expect(init.headers.get("access-control-allow-origin")).toBe("*");
    expect((await init.json()).result.serverInfo.name).toBe("nortai");

    const list = await (await handleMcpRequest(post({ jsonrpc: "2.0", id: 2, method: "tools/list" }), deps)).json();
    const names = list.result.tools.map((t: { name: string }) => t.name);
    expect(names).toEqual(expect.arrayContaining(["check_trade", "run_stock_token_council", "ask_nortai"]));

    const call = await (
      await handleMcpRequest(post({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "run_stock_token_council", arguments: { symbols: ["NVDA"] } } }), deps)
    ).json();
    expect(call.result.isError).toBeFalsy();

    const snap = await usage.snapshot();
    expect(snap.calls.by_source.mcp).toBe(3);
    expect(snap.calls.by_endpoint).toMatchObject({ "MCP initialize": 1, "MCP tools/list": 1, "MCP tools/call run_stock_token_council": 1 });
    expect(snap.recent[0]).toMatchObject({ kind: "council", source: "mcp" });

    expect(mcpCallLabels([{ method: "notifications/initialized" }, { method: "tools/call", params: { name: "check_trade" } }])).toEqual(["tools/call check_trade"]);
  });

  it("answers a plain GET with a short guide and rejects bad bodies", async () => {
    const { handleMcpRequest } = await import("../src/mcp/http.js");
    const deps = { service: makeMockService() };
    const info = await (await handleMcpRequest(new Request("http://x/mcp"), deps)).json();
    expect(info.transport).toBe("streamable-http");
    const bad = await handleMcpRequest(new Request("http://x/mcp", { method: "POST", body: "{" }), deps);
    expect(bad.status).toBe(400);
    expect((await handleMcpRequest(new Request("http://x/mcp", { method: "OPTIONS" }), deps)).status).toBe(204);
  });
});

describe("MCP client names", () => {
  it("keeps only a clean app name and counts connections and callers", async () => {
    const { clientLabel } = await import("../src/store/usage.js");
    expect(clientLabel("claude-ai")).toBe("Claude");
    expect(clientLabel("Cursor")).toBe("Cursor");
    expect(clientLabel("my <script>agent</script> v2!!")).toBe("my scriptagentscript v2");
    expect(clientLabel(42)).toBe("unknown");
    expect(clientLabel("x".repeat(80))).toHaveLength(32);

    const { handleMcpRequest, mcpClientNames } = await import("../src/mcp/http.js");
    expect(mcpClientNames([{ method: "initialize", params: { clientInfo: { name: "cursor", version: "1" } } }, { method: "tools/list" }])).toEqual(["cursor"]);

    const usage = new UsageTracker(new MemoryKv(), "salt");
    const deps = { service: makeMockService(), usage };
    const init = (name: string, ip: string) =>
      handleMcpRequest(
        new Request("http://x/mcp", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "x-forwarded-for": ip },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name, version: "9.9" } } }),
        }),
        deps,
      );
    await init("claude-ai", "1.1.1.1");
    await init("claude-ai", "1.1.1.1");
    await init("claude-ai", "2.2.2.2");
    await init("cursor", "3.3.3.3");
    const snap = await usage.snapshot();
    expect(snap.mcp_clients).toEqual([
      { name: "Claude", connections: 3, callers: 2 },
      { name: "Cursor", connections: 1, callers: 1 },
    ]);
    expect(JSON.stringify(snap)).not.toContain("9.9");
  });

  it("caps the number of distinct names", async () => {
    const usage = new UsageTracker(new MemoryKv(), "salt");
    for (let i = 0; i < 65; i++) await usage.recordClient(`bot-${i}`, null);
    const names = (await usage.snapshot()).mcp_clients.map((c) => c.name);
    expect((await usage.snapshot()).mcp_clients.find((c) => c.name === "other")?.connections).toBe(5);
    expect(names.length).toBeLessThanOrEqual(20);
  });
});
