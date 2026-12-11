// Hono REST API exposing Stock Token evidence, session clocks, bulk states, verifiable alerts,
// non-custodial wallet token-gating, verification, OpenAPI 3.1, llms.txt, and the Live Proof Explorer UI.
import { Hono } from "hono";
import { cors } from "hono/cors";
import { ROBINHOOD_CHAIN_ID } from "../adapters/chain-rpc.js";
import type { AuthSessionPayload, TierId } from "../auth/tiers.js";
import type { AlertKind } from "../core/alerts.js";
import { ENGINE_VERSION, SCHEMA_ID, type AssetStateEvidence } from "../schema/types.js";
import type { EvidenceService } from "../service.js";
import { renderExplorerHtml } from "../ui/explorer.js";

type AppEnv = {
  Variables: {
    authSession: AuthSessionPayload | null;
    tier: TierId;
  };
};

function buildOpenApiSpec() {
  return {
    openapi: "3.1.0",
    info: {
      title: "Evidence Layer — Robinhood Chain Stock Tokens",
      version: ENGINE_VERSION,
      description:
        "Read-only, session-aware, agent-readable proof and signal layer for Stock Tokens on Robinhood Chain (chain ID 4663). Separates raw observations, deterministic derivations/signals, and optional OffRouter model interpretation.",
    },
    paths: {
      "/": { get: { summary: "Live Stock Token Proof Explorer web UI", responses: { "200": { description: "HTML Explorer" } } } },
      "/v1/health": { get: { summary: "Service health, signer identity, and token-gating mode", responses: { "200": { description: "Health object" } } } },
      "/v1/tiers": { get: { summary: "Utility token tiers, rate limits, bulk caps, and caller's resolved tier", responses: { "200": { description: "Tier configuration" } } } },
      "/v1/auth/nonce": { post: { summary: "Request a one-time EIP-191 non-custodial wallet sign-in nonce", responses: { "200": { description: "Challenge message" } } } },
      "/v1/auth/verify": { post: { summary: "Verify wallet signature, read on-chain ERC-20 balanceOf(), and issue tier bearer token", responses: { "200": { description: "Bearer token and tier" } } } },
      "/v1/session": {
        get: {
          summary: "Current documented market session clocks and Stock Token tokenization window",
          parameters: [{ name: "at", in: "query", required: false, schema: { type: "string", format: "date-time" } }],
          responses: { "200": { description: "Market session context" } },
        },
      },
      "/v1/assets": {
        get: {
          summary: "List official Robinhood Chain Stock Tokens and matched Chainlink feeds",
          parameters: [{ name: "with_feeds", in: "query", required: false, schema: { type: "boolean" } }],
          responses: { "200": { description: "Asset directory" } },
        },
      },
      "/v1/assets/states": {
        get: {
          summary: "Bulk fetch signed evidence packages for multiple Stock Tokens (tier-capped)",
          parameters: [
            { name: "symbols", in: "query", required: false, schema: { type: "string" }, description: "Comma-separated tickers or 0x addresses (e.g. NVDA,GOOGL,TSLA)." },
            { name: "with_feeds", in: "query", required: false, schema: { type: "boolean" }, description: "Fetch all Chainlink-fed Stock Tokens (requires Holder or Builder tier)." },
          ],
          responses: { "200": { description: "Bulk signed evidence packages" } },
        },
      },
      "/v1/assets/{symbolOrAddress}/state": {
        get: {
          summary: "Evidence-backed session, normalised observations, deterministic signals, and signed proof for one Stock Token",
          parameters: [
            { name: "symbolOrAddress", in: "path", required: true, schema: { type: "string" } },
            { name: "explain", in: "query", required: false, schema: { type: "boolean" } },
          ],
          responses: {
            "200": {
              description: `Sealed ${SCHEMA_ID} package`,
              headers: {
                "X-Evidence-Hash": { schema: { type: "string" } },
                "X-Evidence-Signer": { schema: { type: "string" } },
              },
            },
          },
        },
      },
      "/v1/alerts": {
        get: {
          summary: "Proof-linked alert feed (session transitions, corporate actions, halts, oracle pauses, feed divergences)",
          parameters: [
            { name: "severity", in: "query", required: false, schema: { type: "string", enum: ["info", "warning", "critical"] } },
            { name: "symbol", in: "query", required: false, schema: { type: "string" } },
            { name: "kind", in: "query", required: false, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer" } },
            { name: "scan", in: "query", required: false, schema: { type: "boolean" }, description: "Trigger a live batch scan before returning alerts." },
          ],
          responses: { "200": { description: "Proof-linked alerts with X/Telegram formatting" } },
        },
      },
      "/v1/verify": {
        post: {
          summary: "Verify an evidence package (RFC 8785 hash, EIP-712 signature, deterministic rule recomputation, and optional on-chain block anchor)",
          responses: { "200": { description: "Verification report" } },
        },
      },
    },
  };
}

function buildLlmsTxt(service: EvidenceService) {
  const tiers = service.tokenGate.describePublicTiers();
  return `# Evidence Layer — Agent-Readable Financial Infrastructure

Read-only, session-aware proof and signal layer for Stock Tokens on Robinhood Chain (chain ID ${ROBINHOOD_CHAIN_ID}).

## Endpoints
- GET / — Live Stock Token Proof Explorer web UI
- GET /v1/session[?at=ISO8601] — Current Robinhood end-user session, Chainlink 24/5 oracle clock, and CET/CEST tokenization window (computed from documented rules only).
- GET /v1/assets[?with_feeds=true] — Official Robinhood Chain Stock Tokens (212 total) and matched Chainlink feeds.
- GET /v1/assets/{symbolOrAddress}/state[?explain=true] — Signed evidence package (${SCHEMA_ID}) separating observations, derivations, signals, and optional OffRouter model_interpretation.
- GET /v1/assets/states?symbols=NVDA,GOOGL,TSLA — Bulk signed states (capped by hold-to-access tier).
- GET /v1/alerts[?severity=warning&symbol=GOOGL&scan=true] — Proof-linked alerts with X and Telegram bot formatting.
- POST /v1/verify — Independently verify hash, EIP-712 signature (signer: ${service.signerAddress ?? "unsigned"}), deterministic derivations/signals, and optional on-chain block anchor.
- GET /v1/tiers | POST /v1/auth/nonce | POST /v1/auth/verify — Non-custodial hold-to-access tier verification (mode: ${tiers.mode}).
- GET /openapi.json — OpenAPI 3.1 schema.

## Boundaries
- Strictly read-only. No custody, no transaction signing, no financial advice.
- Never conflate raw underlying-equity quotes with multiplier-adjusted Stock Token prices.
`;
}

export function createApp(service: EvidenceService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use(
    "/v1/*",
    cors({
      origin: "*",
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization"],
      exposeHeaders: [
        "X-Evidence-Hash",
        "X-Evidence-Signer",
        "X-RateLimit-Tier",
        "X-RateLimit-Limit",
        "X-RateLimit-Remaining",
        "X-RateLimit-Reset",
      ],
    }),
  );

  // Resolve optional bearer session & enforce per-tier rate limits across /v1/* routes.
  app.use("/v1/*", async (c, next) => {
    const authHeader = c.req.header("authorization");
    let session: AuthSessionPayload | null = null;
    if (authHeader?.startsWith("Bearer ")) {
      session = service.tokenGate.verifyBearerToken(authHeader.slice(7).trim());
    }
    const tier: TierId = session?.tier ?? "free";
    c.set("authSession", session);
    c.set("tier", tier);

    // Rate-limit key: authenticated wallet or forwarded IP (skip health & tiers discovery).
    const path = c.req.path;
    if (path !== "/v1/health" && path !== "/v1/tiers") {
      const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? c.req.header("x-real-ip") ?? "local";
      const rateKey = session ? `wallet:${session.address.toLowerCase()}` : `ip:${ip}`;
      const rl = service.tokenGate.checkRateLimit(rateKey, tier);
      c.header("X-RateLimit-Tier", rl.tier);
      c.header("X-RateLimit-Limit", String(rl.limit));
      c.header("X-RateLimit-Remaining", String(rl.remaining));
      c.header("X-RateLimit-Reset", String(rl.resetAtSec));
      if (!rl.allowed) {
        return c.json(
          {
            error: {
              code: "rate_limit_exceeded",
              tier: rl.tier,
              limit_per_min: rl.limit,
              reset_at_unix: rl.resetAtSec,
              message: `Rate limit exceeded for tier "${rl.tier}" (${rl.limit} req/min). Verify a utility-token holding wallet via /v1/auth/nonce for higher limits.`,
            },
          },
          429,
        );
      }
    }

    await next();
  });

  // Live Stock Token Proof Explorer UI
  app.get("/", (c) => c.html(renderExplorerHtml(service)));

  app.get("/v1/health", (c) => {
    return c.json({
      status: "ok",
      schema: SCHEMA_ID,
      engine_version: ENGINE_VERSION,
      chain_id: ROBINHOOD_CHAIN_ID,
      signer: service.signerAddress,
      offrouter_interpretation_enabled: Boolean(service.interpreter?.enabled),
      offrouter_model: service.interpreter?.enabled ? service.interpreter.model : null,
      token_gating_mode: service.tokenGate.isActive ? "active" : "pre_launch",
      tracked_alert_assets: service.alertMonitor.trackedCount,
      read_only: true,
    });
  });

  app.get("/v1/tiers", (c) => {
    const session = c.get("authSession");
    const tier = c.get("tier");
    return c.json({
      ...service.tokenGate.describePublicTiers(),
      caller: {
        authenticated: Boolean(session),
        wallet: session?.address ?? null,
        tier,
        balance_raw: session?.balance_raw ?? null,
        policy: {
          rate_limit_per_min: service.tokenGate.policies[tier].rate_limit_per_min,
          max_bulk_assets: service.tokenGate.policies[tier].max_bulk_assets,
          alerts_access: service.tokenGate.policies[tier].alerts_access,
          weekly_explain_quota: service.tokenGate.policies[tier].weekly_explain_quota,
          x402_discount_pct: service.tokenGate.policies[tier].x402_discount_pct,
        },
      },
    });
  });

  app.post("/v1/auth/nonce", async (c) => {
    let body: { address?: string };
    try {
      body = (await c.req.json()) as { address?: string };
    } catch {
      return c.json({ error: { code: "invalid_json", message: "Expected JSON body { address }." } }, 400);
    }
    const issued = body.address ? service.tokenGate.issueNonce(body.address.trim()) : null;
    if (!issued) {
      return c.json({ error: { code: "invalid_address", message: "Provide a valid 0x EVM address." } }, 400);
    }
    return c.json(issued);
  });

  app.post("/v1/auth/verify", async (c) => {
    let body: { address?: string; signature?: string };
    try {
      body = (await c.req.json()) as { address?: string; signature?: string };
    } catch {
      return c.json({ error: { code: "invalid_json", message: "Expected JSON body { address, signature }." } }, 400);
    }
    if (!body.address || !body.signature) {
      return c.json({ error: { code: "missing_fields", message: "Both address and signature are required." } }, 400);
    }
    const res = await service.tokenGate.verifyWalletAndIssueToken(body.address.trim(), body.signature.trim());
    if (!res.ok) {
      return c.json({ error: { code: res.code, message: res.message } }, res.code === "balance_read_failed" ? 502 : 401);
    }
    return c.json({
      token: res.token,
      token_type: "Bearer",
      token_gating_active: res.token_gating_active,
      session: res.session,
      policy: {
        id: res.policy.id,
        label: res.policy.label,
        rate_limit_per_min: res.policy.rate_limit_per_min,
        max_bulk_assets: res.policy.max_bulk_assets,
        alerts_access: res.policy.alerts_access,
        weekly_explain_quota: res.policy.weekly_explain_quota,
        x402_discount_pct: res.policy.x402_discount_pct,
      },
    });
  });

  app.get("/v1/session", (c) => {
    const atParam = c.req.query("at");
    let nowMs = Date.now();
    if (atParam) {
      const parsed = Date.parse(atParam);
      if (!Number.isFinite(parsed)) {
        return c.json({ error: { code: "invalid_timestamp", message: `Invalid ISO-8601 timestamp: ${atParam}` } }, 400);
      }
      nowMs = parsed;
    }
    return c.json(service.getMarketSession(nowMs));
  });

  app.get("/v1/assets", async (c) => {
    const withFeeds = c.req.query("with_feeds") === "true" || c.req.query("with_feeds") === "1";
    const res = await service.listAssets({ onlyWithFeeds: withFeeds });
    if (!res.ok) {
      return c.json({ error: { code: "upstream_unavailable", message: res.error } }, 502);
    }
    return c.json(res);
  });

  // Bulk signed states endpoint (must be registered BEFORE /v1/assets/:symbolOrAddress/state)
  app.get("/v1/assets/states", async (c) => {
    const tier = c.get("tier");
    const maxAllowed = service.tokenGate.policies[tier].max_bulk_assets;
    const symbolsParam = c.req.query("symbols");
    const withFeeds = c.req.query("with_feeds") === "true" || c.req.query("with_feeds") === "1";

    let list: string[] = [];
    if (symbolsParam) {
      list = symbolsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (withFeeds) {
      const dir = await service.listAssets({ onlyWithFeeds: true });
      if (!dir.ok) return c.json({ error: { code: "upstream_unavailable", message: dir.error } }, 502);
      list = dir.assets.map((a) => a.symbol);
    } else {
      return c.json(
        { error: { code: "missing_symbols", message: "Pass ?symbols=NVDA,GOOGL,TSLA or ?with_feeds=true." } },
        400,
      );
    }

    if (list.length === 0) {
      return c.json({ error: { code: "empty_symbols", message: "No valid symbols provided." } }, 400);
    }
    if (list.length > maxAllowed) {
      return c.json(
        {
          error: {
            code: "tier_limit_exceeded",
            tier,
            requested: list.length,
            max_bulk_assets: maxAllowed,
            message: `Tier "${tier}" allows up to ${maxAllowed} assets per bulk call (requested ${list.length}). Authenticate a Holder or Builder wallet at /v1/auth/nonce -> /v1/auth/verify to unlock larger bulk queries.`,
          },
        },
        403,
      );
    }

    const bulk = await service.getAssetStates(list);
    return c.json({ tier, max_bulk_assets: maxAllowed, ...bulk });
  });

  app.get("/v1/assets/:symbolOrAddress/state", async (c) => {
    const symbolOrAddress = c.req.param("symbolOrAddress")?.trim();
    if (!symbolOrAddress) {
      return c.json({ error: { code: "missing_asset", message: "Asset symbol or contract address is required." } }, 400);
    }
    const explain = c.req.query("explain") === "true" || c.req.query("explain") === "1";
    const session = c.get("authSession");
    const tier = c.get("tier");

    // Enforce weekly funded OffRouter quota when token gating is active and caller requests ?explain=true.
    if (explain && service.tokenGate.isActive && service.interpreter?.enabled) {
      if (!session) {
        return c.json(
          {
            error: {
              code: "explain_requires_holder_tier",
              message: "Funded OffRouter explanations require a verified Holder or Builder wallet session (/v1/auth/nonce -> /v1/auth/verify).",
            },
          },
          403,
        );
      }
      const q = service.tokenGate.consumeExplainQuota(session.address, tier);
      if (!q.allowed) {
        return c.json(
          {
            error: {
              code: "explain_quota_exceeded",
              tier,
              used: q.used,
              weekly_quota: q.quota,
              message: `Weekly funded explanation quota reached for tier "${tier}" (${q.used}/${q.quota}).`,
            },
          },
          429,
        );
      }
    }

    const pkg = await service.getAssetState(symbolOrAddress, { includeInterpretation: explain });
    c.header("X-Evidence-Hash", pkg.evidence.content_hash);
    if (pkg.evidence.signature) c.header("X-Evidence-Signer", pkg.evidence.signature.signer);
    return c.json(pkg);
  });

  app.get("/v1/alerts", async (c) => {
    const tier = c.get("tier");
    const doScan = c.req.query("scan") === "true" || c.req.query("scan") === "1";
    const severity = c.req.query("severity") as "info" | "warning" | "critical" | undefined;
    const symbol = c.req.query("symbol");
    const kind = c.req.query("kind") as AlertKind | undefined;
    const limit = Math.max(1, Math.min(200, Number(c.req.query("limit") ?? 50)));

    let scanned = 0;
    if (doScan) {
      const cap = service.tokenGate.policies[tier].max_bulk_assets;
      const dir = await service.listAssets({ onlyWithFeeds: true });
      if (dir.ok) {
        // Prioritize notable multi-feed / corporate-action tickers on smaller free scans, or full list on holder/builder.
        const priority = ["GOOGL", "NVDA", "TSLA", "META", "ANT", "AAPL", "MSFT", "TSM", "SNDK", "SPY"];
        const allSyms = dir.assets.map((a) => a.symbol);
        const ordered = [
          ...priority.filter((s) => allSyms.includes(s)),
          ...allSyms.filter((s) => !priority.includes(s)),
        ].slice(0, cap);
        const bulk = await service.getAssetStates(ordered);
        scanned = bulk.returned;
      }
    }

    const alerts = service.alertMonitor.list({ severity, symbol: symbol || undefined, kind, limit });
    return c.json({
      checked_at: new Date().toISOString(),
      tier,
      alerts_access: service.tokenGate.policies[tier].alerts_access,
      tracked_assets: service.alertMonitor.trackedCount,
      scanned_now: scanned,
      count: alerts.length,
      alerts,
    });
  });

  app.post("/v1/verify", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: { code: "invalid_json", message: "Request body must be valid JSON." } }, 400);
    }
    if (!body || typeof body !== "object") {
      return c.json({ error: { code: "invalid_body", message: "Expected an evidence package or { evidence, expected_signer?, onchain? }." } }, 400);
    }
    const obj = body as Record<string, unknown>;
    const pkg = ("evidence" in obj && "schema" in obj ? obj : obj.evidence) as AssetStateEvidence | undefined;
    if (!pkg || typeof pkg !== "object" || !pkg.evidence?.content_hash) {
      return c.json({ error: { code: "invalid_evidence", message: "Missing evidence.content_hash in payload." } }, 400);
    }
    const expectedSigner = typeof obj.expected_signer === "string" ? obj.expected_signer : undefined;
    const onchain = obj.onchain === true;
    const report = await service.verify(pkg, { expectedSigner, onchain });
    return c.json(report, report.valid ? 200 : 422);
  });

  app.get("/openapi.json", (c) => c.json(buildOpenApiSpec()));
  app.get("/llms.txt", (c) => c.text(buildLlmsTxt(service)));

  return app;
}
