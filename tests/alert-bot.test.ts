import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildOAuth1Header, dispatchAlerts } from "../src/bot/dispatch.js";
import type { EvidenceAlert } from "../src/core/alerts.js";
import vercelApp from "../src/index.js";

function sampleAlert(id: string, severity: EvidenceAlert["severity"], symbol: string): EvidenceAlert {
  return {
    id,
    kind: "corporate_action",
    severity,
    symbol,
    contract: "0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3",
    detected_at: "2026-12-11T10:00:00.000Z",
    title: "Corporate action: in progress corporate action",
    summary: "1 corporate action(s) marked IN_PROGRESS.",
    details: {},
    proof_ref: {
      content_hash: "0x" + "ab".repeat(32),
      signer: "0x1111111111111111111111111111111111111111",
      block_number: "135451844",
      block_hash: "0x" + "cd".repeat(32),
      checked_at: "2026-12-11T10:00:00.000Z",
    },
    formatted: {
      x_post: `[NOTICE] $${symbol} (Robinhood Chain): Corporate action in progress. Proof: 0xabababab…abab`,
      telegram_markdown: `*[NOTICE] ${symbol}* — Corporate action in progress.`,
    },
  };
}

describe("Vercel Hono Entrypoint & Alert Bot Dispatcher", () => {
  it("exports a working default Hono app at src/index.ts with CORS on /v1/*", async () => {
    const index = await vercelApp.request("/");
    expect(index.status).toBe(200);
    const body = (await index.json()) as { name: string; links: Record<string, string> };
    expect(body.name).toContain("NortAI");
    expect(body.links.openapi).toBe("/openapi.json");

    const health = await vercelApp.request("/v1/health", {
      headers: { Origin: "https://example.com" },
    });
    expect(health.status).toBe(200);
    expect(health.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("generates an RFC 5849 OAuth 1.0a Authorization header for X API v2", () => {
    const header = buildOAuth1Header(
      "POST",
      "https://api.x.com/2/tweets",
      { apiKey: "ck", apiSecret: "cs", accessToken: "tk", accessSecret: "ts" },
      { nonce: "fixednonce", timestamp: "1796985600" },
    );
    expect(header).toMatch(/^OAuth /);
    expect(header).toContain('oauth_consumer_key="ck"');
    expect(header).toContain('oauth_signature_method="HMAC-SHA1"');
    expect(header).toContain('oauth_signature="');
  });

  it("filters by severity, dispatches to Telegram + X, and deduplicates across runs", async () => {
    const dir = mkdtempSync(join(tmpdir(), "evl-bot-"));
    const statePath = join(dir, "state.json");
    const calls: { url: string; headers: Record<string, string>; body: unknown }[] = [];

    const mockFetch = async (url: string, init?: RequestInit) => {
      calls.push({
        url,
        headers: (init?.headers as Record<string, string>) ?? {},
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    try {
      const alerts = [
        sampleAlert("alt_info_1", "info", "SPY"),
        sampleAlert("alt_warn_1", "warning", "GOOGL"),
        sampleAlert("alt_crit_1", "critical", "TSLA"),
      ];

      const r1 = await dispatchAlerts(alerts, {
        minSeverity: "warning",
        statePath,
        explorerUrl: "https://evidence.example.com",
        telegram: { botToken: "tg_tok", chatId: "@testchan" },
        x: { apiKey: "k", apiSecret: "s", accessToken: "t", accessSecret: "ts" },
        fetchImpl: mockFetch,
      });

      expect(r1.dry_run).toBe(false);
      expect(r1.eligible_new).toBe(2); // info filtered out
      expect(r1.dispatched).toBe(2);
      expect(r1.channels.telegram).toBe(2);
      expect(r1.channels.x).toBe(2);
      expect(calls.some((c) => c.url.includes("api.telegram.org/bottg_tok/sendMessage"))).toBe(true);
      expect(calls.some((c) => c.url === "https://api.x.com/2/tweets" && c.headers.Authorization?.startsWith("OAuth "))).toBe(true);

      // Second run with the same alerts must dispatch 0 (deduplicated via state file)
      const r2 = await dispatchAlerts(alerts, {
        minSeverity: "warning",
        statePath,
        telegram: { botToken: "tg_tok", chatId: "@testchan" },
        fetchImpl: mockFetch,
      });
      expect(r2.eligible_new).toBe(0);
      expect(r2.dispatched).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
