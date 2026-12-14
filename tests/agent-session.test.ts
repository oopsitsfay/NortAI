import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import {
  AgentSessionStore,
  normaliseWatchlist,
  verifyAgentSessionExport,
  type AgentSessionExport,
} from "../src/core/agent-session.js";
import { verifyEvidenceOffline } from "../src/core/proof.js";
import { createMcpServer } from "../src/mcp/server.js";
import type { AssetStateEvidence } from "../src/schema/types.js";
import { makeMockService, SIGNER_ADDR, type MockMarketState } from "./fixtures/mock-service.js";

function setup(market: MockMarketState = { isTradingHalt: false }) {
  const service = makeMockService(false, market);
  return { service, app: createApp(service) };
}

async function createSession(app: ReturnType<typeof createApp>, watchlist: string[] = ["NVDA"]) {
  const res = await app.request("/v1/agent-sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ watchlist, label: "test" }),
  });
  expect(res.status).toBe(201);
  return (await res.json()) as { session: { id: string; watchlist: string[] }; key: string };
}

describe("watchlist normalisation", () => {
  it("upper-cases tickers, lower-cases addresses, de-duplicates and caps", () => {
    const res = normaliseWatchlist([" nvda", "NVDA", "googl", "0xABCDEF0000000000000000000000000000000001"]);
    expect(res).toEqual({ ok: true, watchlist: ["NVDA", "GOOGL", "0xabcdef0000000000000000000000000000000001"] });
    expect(normaliseWatchlist(["NVDA; DROP"]).ok).toBe(false);
    expect(normaliseWatchlist("NVDA").ok).toBe(false);
    const capped = normaliseWatchlist(["A", "B", "C"], 2);
    expect(capped.ok).toBe(false);
    if (!capped.ok) expect(capped.code).toBe("watchlist_limit_exceeded");
  });
});

describe("agent session store", () => {
  it("expires idle sessions and rejects wrong keys", () => {
    let now = 1_000_000;
    const store = new AgentSessionStore({ ttlSec: 60, now: () => now });
    const { session, key } = store.create({ watchlist: ["NVDA"] });
    expect(store.authorize(session.id, key)?.id).toBe(session.id);
    expect(store.authorize(session.id, "nsk_wrong")).toBeNull();
    expect(store.authorize(session.id, undefined)).toBeNull();
    now += 61_000;
    expect(store.get(session.id)).toBeNull();
  });

  it("evicts the least recently used session past maxSessions", () => {
    const store = new AgentSessionStore({ maxSessions: 2 });
    const a = store.create();
    const b = store.create();
    store.authorize(a.session.id, a.key); // a becomes most recent
    store.create();
    expect(store.get(a.session.id)).not.toBeNull();
    expect(store.get(b.session.id)).toBeNull();
  });
});

describe("agent sessions over REST", () => {
  it("requires the session key on every session route", async () => {
    const { app } = setup();
    const { session } = await createSession(app);
    expect((await app.request(`/v1/agent-sessions/${session.id}`)).status).toBe(401);
    const wrong = await app.request(`/v1/agent-sessions/${session.id}/states`, { headers: { "x-agent-session-key": "nsk_nope" } });
    expect(wrong.status).toBe(404);
  });

  it("caps the watchlist by tier", async () => {
    const { app } = setup();
    const res = await app.request("/v1/agent-sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ watchlist: ["A", "B", "C", "D", "E", "F"] }),
    });
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("watchlist_limit_exceeded");
  });

  it("binds each served package to a verifiable hash-chained transcript with change cursors", async () => {
    const market: MockMarketState = { isTradingHalt: false };
    const { app } = setup(market);
    const { session, key } = await createSession(app, ["nvda"]);
    expect(session.watchlist).toEqual(["NVDA"]);
    const headers = { "x-agent-session-key": key };

    const first = await (await app.request(`/v1/agent-sessions/${session.id}/states`, { headers })).json();
    expect(first.returned).toBe(1);
    expect(first.changed).toEqual(["NVDA"]);
    const pkg1 = first.items[0].evidence as AssetStateEvidence;
    expect(pkg1.agent_session).toEqual({ id: session.id, seq: 1, prev_hash: null });
    expect(first.items[0].entry.content_hash).toBe(pkg1.evidence.content_hash);

    // The session slot is covered by the signed content hash.
    const offline = await verifyEvidenceOffline(pkg1, { expectedSigner: SIGNER_ADDR });
    expect(offline.valid).toBe(true);
    const moved = structuredClone(pkg1);
    moved.agent_session = { id: session.id, seq: 7, prev_hash: null };
    expect((await verifyEvidenceOffline(moved)).valid).toBe(false);

    // Unchanged signals -> not flagged, and only_changed filters it out.
    const second = await (await app.request(`/v1/agent-sessions/${session.id}/states?only_changed=true`, { headers })).json();
    expect(second.returned).toBe(1);
    expect(second.changed).toEqual([]);
    expect(second.items).toHaveLength(0);
    expect(second.session.seq).toBe(2);

    // A trading halt changes the signals -> flagged.
    market.isTradingHalt = true;
    const third = await (await app.request(`/v1/agent-sessions/${session.id}/states`, { headers })).json();
    expect(third.changed).toEqual(["NVDA"]);
    const pkg3 = third.items[0].evidence as AssetStateEvidence;
    expect(pkg3.agent_session?.seq).toBe(3);
    expect(pkg3.agent_session?.prev_hash).toBe(second.session.head_hash);

    const transcript = await (await app.request(`/v1/agent-sessions/${session.id}/transcript?after_seq=1`, { headers })).json();
    expect(transcript.entries.map((e: { seq: number }) => e.seq)).toEqual([2, 3]);

    const exported = (await (await app.request(`/v1/agent-sessions/${session.id}/export`, { headers })).json()) as AgentSessionExport;
    expect(JSON.stringify(exported)).not.toContain(key);
    expect(exported.session.seq).toBe(3);

    const verified = await app.request("/v1/agent-sessions/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ export: exported, packages: [pkg1, pkg3] }),
    });
    expect(verified.status).toBe(200);
    expect((await verified.json()).valid).toBe(true);

    // Tampering with any entry breaks the chain.
    const tampered = structuredClone(exported);
    tampered.transcript[1]!.changed = true;
    const report = verifyAgentSessionExport(tampered);
    expect(report.valid).toBe(false);
    expect(report.checks.find((c) => c.name === "entry_hashes")?.passed).toBe(false);

    const dropped = structuredClone(exported);
    dropped.transcript.splice(1, 1);
    expect(verifyAgentSessionExport(dropped).checks.find((c) => c.name === "chain_links")?.passed).toBe(false);

    // A package from another position does not match.
    const wrongPkg = verifyAgentSessionExport(exported, { packages: [{ ...pkg1, agent_session: { ...pkg1.agent_session!, seq: 3 } }] });
    expect(wrongPkg.valid).toBe(false);
  });

  it("edits the watchlist with PUT and PATCH", async () => {
    const { app } = setup();
    const { session, key } = await createSession(app, ["NVDA"]);
    const headers = { "content-type": "application/json", "x-agent-session-key": key };

    const put = await app.request(`/v1/agent-sessions/${session.id}/watchlist`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ symbols: ["tsla", "googl"] }),
    });
    expect((await put.json()).session.watchlist).toEqual(["TSLA", "GOOGL"]);

    const patch = await app.request(`/v1/agent-sessions/${session.id}/watchlist`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ add: ["nvda"], remove: ["TSLA"] }),
    });
    expect((await patch.json()).session.watchlist).toEqual(["GOOGL", "NVDA"]);

    const tooMany = await app.request(`/v1/agent-sessions/${session.id}/watchlist`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ add: ["A", "B", "C", "D"] }),
    });
    expect(tooMany.status).toBe(403);
  });

  it("saves and restores a session on another instance, then keeps extending the same chain", async () => {
    const a = setup();
    const { session, key } = await createSession(a.app);
    const headers = { "x-agent-session-key": key };
    await a.app.request(`/v1/agent-sessions/${session.id}/states`, { headers });
    const exported = await (await a.app.request(`/v1/agent-sessions/${session.id}/export`, { headers })).json();

    // Same instance: id already live.
    const dup = await a.app.request("/v1/agent-sessions/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(exported),
    });
    expect(dup.status).toBe(409);

    const b = setup();
    const bad = structuredClone(exported);
    bad.transcript[0].content_hash = "0x" + "00".repeat(32);
    const rejected = await b.app.request("/v1/agent-sessions/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(bad),
    });
    expect(rejected.status).toBe(422);

    const restored = await b.app.request("/v1/agent-sessions/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ export: exported }),
    });
    expect(restored.status).toBe(201);
    const rBody = await restored.json();
    expect(rBody.session.id).toBe(session.id);
    expect(rBody.key).not.toBe(key);
    expect(rBody.session.cursors.NVDA.seq).toBe(1);

    // Old key does not work on the new instance; the new one does and the chain continues.
    expect((await b.app.request(`/v1/agent-sessions/${session.id}`, { headers })).status).toBe(404);
    const next = await (await b.app.request(`/v1/agent-sessions/${session.id}/states`, { headers: { "x-agent-session-key": rBody.key } })).json();
    expect(next.items[0].entry.seq).toBe(2);
    expect(next.items[0].entry.changed).toBe(false);
    expect(next.items[0].entry.prev_hash).toBe(exported.session.head_hash);

    const del = await b.app.request(`/v1/agent-sessions/${session.id}`, { method: "DELETE", headers: { "x-agent-session-key": rBody.key } });
    expect(del.status).toBe(200);
    expect((await b.app.request(`/v1/agent-sessions/${session.id}`, { headers: { "x-agent-session-key": rBody.key } })).status).toBe(404);
  });

  it("serialises concurrent reads of the same session into one unbroken chain", async () => {
    const { app } = setup();
    const { session, key } = await createSession(app, ["NVDA"]);
    const headers = { "x-agent-session-key": key };
    await Promise.all([1, 2, 3, 4].map(() => app.request(`/v1/agent-sessions/${session.id}/states`, { headers })));
    const exported = await (await app.request(`/v1/agent-sessions/${session.id}/export`, { headers })).json();
    expect(exported.transcript).toHaveLength(4);
    expect(verifyAgentSessionExport(exported).valid).toBe(true);
  });

  it("documents the routes and registers the MCP tools", async () => {
    const { service, app } = setup();
    const spec = await (await app.request("/openapi.json")).json();
    expect(spec.paths["/v1/agent-sessions/{id}/states"]).toBeDefined();
    expect(await (await app.request("/llms.txt")).text()).toContain("/v1/agent-sessions");
    expect(createMcpServer(service)).toBeDefined();
  });

  it("runs the agent session flow through the MCP tools", async () => {
    const { service } = setup();
    const server = createMcpServer(service);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "test", version: "0.0.0" });
    await client.connect(clientTransport);

    const text = (r: unknown) => JSON.parse((r as { content: { text: string }[] }).content[0]!.text);
    const created = text(await client.callTool({ name: "create_agent_session", arguments: { watchlist: ["nvda"] } }));
    const args = { session_id: created.session.id, session_key: created.key };

    const states = text(await client.callTool({ name: "get_agent_session_states", arguments: args }));
    expect(states.changed).toEqual(["NVDA"]);

    const updated = text(await client.callTool({ name: "update_agent_watchlist", arguments: { ...args, add: ["googl"] } }));
    expect(updated.watchlist).toEqual(["NVDA", "GOOGL"]);

    const exported = text(await client.callTool({ name: "export_agent_session", arguments: args }));
    const report = text(
      await client.callTool({
        name: "verify_agent_session",
        arguments: { export_json: JSON.stringify(exported), packages_json: JSON.stringify([states.items[0].evidence]) },
      }),
    );
    expect(report.valid).toBe(true);

    const denied = await client.callTool({ name: "get_agent_session_transcript", arguments: { ...args, session_key: "nsk_wrong" } });
    expect(denied.isError).toBe(true);
    await client.close();
  });
});
