import { describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { createMcpServer } from "../src/mcp/server.js";
import type { AssetStateEvidence } from "../src/schema/types.js";
import { makeMockService, SIGNER_ADDR } from "./fixtures/mock-service.js";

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

  it("attaches strictly labelled AI summary interpretation + receipt when ?explain=true", async () => {
    const service = makeMockService(true);
    const app = createApp(service);

    const res = await app.request("/v1/assets/NVDA/state?explain=true");
    expect(res.status).toBe(200);
    const pkg = (await res.json()) as AssetStateEvidence;
    expect(pkg.interpretation).not.toBeNull();
    expect(pkg.interpretation?.labelled).toBe("model_interpretation");
    expect(pkg.interpretation?.provider).toBe("confidential_ai");
    expect(pkg.interpretation?.receipt_id).toBe("own_abc123");
    expect(pkg.interpretation?.attestation_url).toContain("/private/attestation");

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
