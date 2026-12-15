// REST routes for the stock token council (agent track): run the council, read past runs, verify a record.
import type { Env, Hono } from "hono";
import { DEFAULT_COUNCIL_VENUES, MAX_COUNCIL_SYMBOLS, normaliseCouncilSymbols, normaliseCouncilVenues, type StockTokenCouncil } from "../council/council";
import { verifyCouncilRun } from "../council/record";
import type { CouncilRun } from "../council/types";
import { AGENTS, COUNCIL_RULES_VERSION, COUNCIL_SCHEMA } from "../council/types";

export function registerCouncilRoutes<E extends Env>(app: Hono<E>, council: StockTokenCouncil | undefined, signer: string | null, signerPersistent = false): void {
  const off = () => ({
    error: { code: "council_unavailable", message: "The stock token council is not configured on this server." },
  });

  app.get("/v1/council/status", async (c) => {
    if (!council) return c.json(off(), 503);
    return c.json({
      schema: COUNCIL_SCHEMA,
      rules_version: COUNCIL_RULES_VERSION,
      agents: [...AGENTS, "super"],
      max_symbols: MAX_COUNCIL_SYMBOLS,
      default_venues: DEFAULT_COUNCIL_VENUES,
      supported_venues: ["solana", "robinhood_chain"],
      coingecko: { key_set: council.coingecko.enabled, plan: council.coingecko.plan },
      summary_model: council.chat
        ? { provider: council.chat.provider, model: council.chat.model || null, enabled: council.chat.enabled, note: council.chat.disabledReason }
        : { provider: null, model: null, enabled: false, note: "no model configured" },
      signer,
      signer_persistent: signerPersistent,
      thresholds: council.thresholds,
      storage: council.persistent ? "saved" : "memory_only",
      anchor: council.anchor
        ? { enabled: true, chain: "solana", cluster: council.anchor.cluster, payer: await council.anchor.payer() }
        : { enabled: false, chain: "solana", cluster: null, payer: null },
      runs: await council.history(),
    });
  });

  app.get("/v1/council", async (c) => {
    if (!council) return c.json(off(), 503);
    const raw = c.req.query("symbols");
    const parsed = normaliseCouncilSymbols(raw ? raw.split(",") : undefined);
    if (!parsed.ok) return c.json({ error: { code: "invalid_symbols", message: parsed.message } }, 400);
    const rawVenues = c.req.query("venues");
    const venues = normaliseCouncilVenues(rawVenues ? rawVenues.split(",") : undefined);
    if (!venues.ok) return c.json({ error: { code: "invalid_venues", message: venues.message } }, 400);
    const run = await council.run(parsed.symbols, {
      venues: venues.venues,
      includeSummary: c.req.query("summary") !== "false",
      fresh: c.req.query("fresh") === "true",
    });
    c.header("X-Council-Head", run.head_hash);
    if (run.signature) c.header("X-Council-Signer", run.signature.signer);
    if (run.anchor) c.header("X-Council-Anchor", run.anchor.tx_signature);
    return c.json(run);
  });

  app.get("/v1/council/latest", async (c) => {
    if (!council) return c.json(off(), 503);
    const run = await council.latest();
    if (!run) return c.json({ error: { code: "no_runs", message: "The council hasn't run yet. Call GET /v1/council." } }, 404);
    return c.json(run);
  });

  app.get("/v1/council/runs/:id", async (c) => {
    if (!council) return c.json(off(), 503);
    const run = await council.get(c.req.param("id"));
    if (!run) return c.json({ error: { code: "not_found", message: "No council run with that id on this server." } }, 404);
    return c.json(run);
  });

  app.post("/v1/council/verify", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: { code: "invalid_json", message: "Request body must be valid JSON." } }, 400);
    }
    const obj = (body ?? {}) as Record<string, unknown>;
    const run = ("entries" in obj ? obj : obj.run) as CouncilRun | undefined;
    if (!run || typeof run !== "object" || !Array.isArray(run.entries)) {
      return c.json({ error: { code: "invalid_run", message: "Expected a council run or { run, expected_signer? }." } }, 400);
    }
    const expectedSigner = typeof obj.expected_signer === "string" ? obj.expected_signer : undefined;
    const report = council ? await council.verify(run, { expectedSigner }) : await verifyCouncilRun(run, { expectedSigner });
    return c.json(report, report.valid ? 200 : 422);
  });
}
