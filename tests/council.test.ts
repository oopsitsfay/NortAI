import { describe, expect, it } from "vitest";
import { createChatModel, hashModelInput, hashModelText, type ChatModel } from "../src/adapters/ai-summary.js";
import { createApp } from "../src/api/app.js";
import { liquidityAgent, marketAgent, pegAgent, priceAgent, runAgents } from "../src/council/agents.js";
import { matchMarket, normaliseCouncilSymbols, normaliseCouncilVenues, StockTokenCouncil } from "../src/council/council.js";
import { verifyCouncilRun } from "../src/council/record.js";
import { decide } from "../src/council/super-agent.js";
import {
  DEFAULT_COUNCIL_THRESHOLDS as T,
  type CouncilAssetInput,
  type CouncilRun,
  type StockReference,
  type VenueQuote,
} from "../src/council/types.js";
import { VERDICT_RULES_VERSION } from "../src/core/verdict.js";
import { makeCoinGeckoClient, NVDAX_SOLANA_MINT } from "./fixtures/coingecko-fixture.js";
import { makeMockService, SIGNER_ADDR, SIGNER_KEY } from "./fixtures/mock-service.js";

const NOW = Date.parse("2026-12-11T16:00:00Z"); // a Friday, regular session in New York
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();

function quote(venue: VenueQuote["venue"], price: number | null, over: Partial<VenueQuote> = {}): VenueQuote {
  return {
    venue,
    coin_id: `${venue}-coin`,
    symbol: venue === "solana" ? "nvdax" : "nvda",
    name: "NVIDIA",
    price_usd: price,
    volume_24h_usd: 2_000_000,
    market_cap_usd: 10_000_000,
    change_24h_pct: 0,
    last_updated: iso(60_000),
    source_id: venue === "solana" ? "cg_markets_xstocks" : "cg_markets_robinhood_chain",
    onchain: null,
    ...over,
  };
}

function reference(over: Partial<StockReference> = {}): StockReference {
  return {
    symbol: "NVDA",
    evidence_hash: "0x" + "ab".repeat(32),
    signer: SIGNER_ADDR,
    share_price_usd: 150,
    token_price_usd: 150,
    multiplier: 1,
    session: "regular",
    trading_halt: false,
    verdict: {
      tone: "clear",
      line: "Price fresh, sources agree, regular session open, no corporate action pending.",
      parts: [
        { topic: "market", text: "regular session open", tone: "clear", signal_ids: ["sig_session_availability"] },
        { topic: "corporate_action", text: "no corporate action pending", tone: "clear", signal_ids: ["sig_corporate_action"] },
      ],
      rules_version: VERDICT_RULES_VERSION,
    },
    source_id: "nortai_evidence_NVDA",
    ...over,
  };
}

function input(over: Partial<CouncilAssetInput> = {}): CouncilAssetInput {
  return {
    symbol: "NVDA",
    venues: ["solana", "robinhood_chain"],
    solana: quote("solana", 150.2),
    robinhood_chain: quote("robinhood_chain", 150.1),
    reference: reference(),
    ...over,
  };
}

describe("council agents", () => {
  it("price agent flags stale prices and cross-chain gaps", () => {
    const f = priceAgent(
      input({ robinhood_chain: quote("robinhood_chain", 160, { last_updated: iso(3 * 3600_000) }) }),
      NOW,
      T,
    );
    expect(f.find((x) => x.venue === "solana")?.tone).toBe("clear");
    const rh = f.find((x) => x.venue === "robinhood_chain");
    expect(rh?.tone).toBe("problem");
    expect(rh?.headline).toBe("price stale (3 h old)");
    const both = f.find((x) => x.venue === "both");
    expect(both?.tone).toBe("problem"); // 150.2 vs 160 is ~6% apart
    // The true gap is -612.5 bps; floating point can round it either way, so allow both.
    expect([-612, -613]).toContain(both?.data.gap_bps);
  });

  it("price agent compares Robinhood tokens per share using the multiplier", () => {
    const f = priceAgent(input({ robinhood_chain: quote("robinhood_chain", 300.4), reference: reference({ multiplier: 2, token_price_usd: 300 }) }), NOW, T);
    expect(f.find((x) => x.venue === "both")?.tone).toBe("clear");
  });

  it("peg agent measures each chain against nortAI's proven stock price", () => {
    const f = pegAgent(input({ solana: quote("solana", 154.5) }), NOW, T);
    const sol = f.find((x) => x.venue === "solana");
    expect(sol?.tone).toBe("problem");
    expect(sol?.headline).toBe("3.00% over the stock");
    expect(f.find((x) => x.venue === "robinhood_chain")?.tone).toBe("clear"); // 150.1 vs 150 is 7 bps
  });

  it("peg agent softens a large gap to a caution while the market is closed", () => {
    const f = pegAgent(input({ solana: quote("solana", 154.5), reference: reference({ session: "closed" }) }), NOW, T);
    const sol = f.find((x) => x.venue === "solana");
    expect(sol?.tone).toBe("caution");
    expect(sol?.reasoning.join(" ")).toContain("closed");
  });

  it("peg agent says so when there is no stock reference", () => {
    const f = pegAgent(input({ reference: null }), NOW, T);
    expect(f.every((x) => x.tone === "no_data")).toBe(true);
  });

  it("liquidity agent flags thin pools and low volume", () => {
    const f = liquidityAgent(
      input({
        solana: quote("solana", 150.2, {
          onchain: { address: "mint", price_usd: 150.2, volume_24h_usd: 30_000, total_reserve_usd: 20_000, last_trade_at: iso(10_000), source_id: "cg_onchain_solana" },
        }),
      }),
      NOW,
      T,
    );
    const sol = f.find((x) => x.venue === "solana");
    expect(sol?.tone).toBe("problem");
    expect(sol?.headline).toBe("thin pools ($20k)");
    expect(f.find((x) => x.venue === "robinhood_chain")?.tone).toBe("clear");
  });

  it("market agent reports halts and reuses the proof's verdict", () => {
    expect(marketAgent(input({ reference: reference({ trading_halt: true }) }))[0]?.tone).toBe("problem");
    const ok = marketAgent(input())[0];
    expect(ok?.tone).toBe("clear");
    expect(ok?.headline).toBe("regular session open, no corporate action pending");
    expect(marketAgent(input({ reference: null }))[0]?.tone).toBe("no_data");
  });

  it("notes a token that isn't listed on a chain", () => {
    const f = runAgents(input({ robinhood_chain: null }), NOW, T);
    expect(f.filter((x) => x.venue === "robinhood_chain").every((x) => x.tone === "no_data")).toBe(true);
    expect(f.some((x) => x.venue === "both" && x.agent === "price")).toBe(false);
  });
});

describe("super agent", () => {
  it("writes one plain line per ticker from the findings", () => {
    const findings = runAgents(
      input({ robinhood_chain: quote("robinhood_chain", 150.1, { last_updated: iso(40 * 60_000) }) }),
      NOW,
      T,
    );
    const d = decide("NVDA", findings, ["solana", "robinhood_chain"]);
    expect(d.tone).toBe("caution");
    expect(d.venues.find((v) => v.venue === "solana")?.status).toBe("pass");
    expect(d.line).toBe("Solana checks out; Robinhood Chain needs care: price 40 min old.");
  });

  it("never calls an unchecked chain clear", () => {
    const d = decide("NVDA", runAgents(input({ reference: null }), NOW, T), ["solana", "robinhood_chain"]);
    expect(d.venues.every((v) => v.status === "care")).toBe(true);
  });

  it("reports a ticker with no listings at all", () => {
    const d = decide("ZZZ", runAgents(input({ symbol: "ZZZ", solana: null, robinhood_chain: null, reference: null }), NOW, T), ["solana", "robinhood_chain"]);
    expect(d.tone).toBe("unavailable");
    expect(d.line).toBe("ZZZ has no stock token listed on CoinGecko on Solana or Robinhood Chain.");
  });

  it("checks only Solana unless Robinhood Chain is asked for", () => {
    const findings = runAgents(input({ venues: ["solana"] }), NOW, T);
    expect(findings.some((f) => f.venue === "robinhood_chain")).toBe(false);
    expect(findings.some((f) => f.agent === "price" && f.venue === "both")).toBe(false);
    const d = decide("NVDA", findings, ["solana"]);
    expect(d.line).toBe("Solana checks out.");
  });
});

describe("council helpers", () => {
  it("matches xStock and Robinhood Chain symbols to tickers", () => {
    const markets = [
      { id: "a", symbol: "nvdax", name: "x", market_cap: 1 },
      { id: "b", symbol: "nvda", name: "y", market_cap: 5 },
      { id: "c", symbol: "nvdaq", name: "z", market_cap: 9 },
    ];
    expect(matchMarket(markets, "NVDA")?.id).toBe("b");
    expect(matchMarket(markets, "TSLA")).toBeNull();
  });

  it("validates tickers", () => {
    expect(normaliseCouncilSymbols(undefined)).toEqual({ ok: true, symbols: ["NVDA", "TSLA", "AAPL", "GOOGL", "AMZN"] });
    expect(normaliseCouncilSymbols(["nvda", " NVDA", "tsla"])).toEqual({ ok: true, symbols: ["NVDA", "TSLA"] });
    expect(normaliseCouncilSymbols(["../etc"]).ok).toBe(false);
    expect(normaliseCouncilSymbols(Array.from({ length: 11 }, (_, i) => `T${i}`)).ok).toBe(false);
    expect(normaliseCouncilVenues(undefined)).toEqual({ ok: true, venues: ["solana"] });
    expect(normaliseCouncilVenues(["robinhood_chain", "Solana"])).toEqual({ ok: true, venues: ["solana", "robinhood_chain"] });
  });
});

function fakeChat(text = "Tesla on Solana fails checks because its pools are thin. NVIDIA checks out on both chains."): ChatModel & { calls: { system: string; user: string }[] } {
  const calls: { system: string; user: string }[] = [];
  return {
    provider: "openai_compatible",
    enabled: true,
    model: "test-model",
    endpoint: "https://models.example/v1/chat/completions",
    disabledReason: null,
    calls,
    async complete(system, user) {
      calls.push({ system, user });
      return {
        provider: "openai_compatible",
        model: "test-model",
        text,
        input_hash: hashModelInput({ provider: "openai_compatible", model: "test-model", system, user }),
        text_hash: hashModelText(text),
        receipt_id: "chatcmpl-1",
        receipt_url: null,
        attestation_url: null,
        privacy_note: "test",
        generated_at: new Date().toISOString(),
      };
    },
  };
}

describe("council run and record", () => {
  async function runCouncil(chat?: ChatModel) {
    const calls: { url: string; key: string | null }[] = [];
    const council = new StockTokenCouncil({
      coingecko: makeCoinGeckoClient({ calls }),
      evidence: makeMockService(),
      chat,
      signerPrivateKey: SIGNER_KEY,
    });
    const run = await council.run(["NVDA", "TSLA"], { venues: ["solana", "robinhood_chain"] });
    return { council, run, calls };
  }

  it("runs every agent on both chains and seals a signed, verifiable record", async () => {
    const chat = fakeChat();
    const { run, calls } = await runCouncil(chat);

    expect(run.symbols).toEqual(["NVDA", "TSLA"]);
    const nvda = run.findings.filter((f) => f.symbol === "NVDA");
    expect(nvda.find((f) => f.agent === "peg" && f.venue === "solana")?.tone).toBe("clear");
    expect(nvda.find((f) => f.agent === "liquidity" && f.venue === "solana")?.data.total_reserve_usd).toBe(1_800_000);
    const tsla = run.decisions.find((d) => d.symbol === "TSLA");
    expect(tsla?.venues.find((v) => v.venue === "solana")?.status).toBe("fail");
    expect(tsla?.venues.find((v) => v.venue === "robinhood_chain")?.status).toBe("unlisted");

    // The AI summary is written from the findings and hashed into the record.
    expect(run.summary?.text).toContain("Tesla");
    expect(chat.calls[0]?.user).toContain("TSLA");
    expect(run.entries.at(-1)?.kind).toBe("ai_summary");

    // Inputs reference nortAI's signed proof and the exact CoinGecko responses.
    const header = run.entries[0]?.payload as { sources: { id: string; raw_hash: string | null }[] };
    expect(header.sources.map((s) => s.id)).toEqual(
      expect.arrayContaining(["cg_markets_xstocks", "cg_markets_robinhood_chain", "cg_coin_platforms", "cg_onchain_solana", "nortai_evidence_NVDA"]),
    );
    expect(header.sources.every((s) => s.raw_hash)).toBe(true);
    expect(run.findings.find((f) => f.agent === "liquidity" && f.symbol === "NVDA" && f.venue === "solana")?.inputs).toContain("cg_onchain_solana");

    // The key goes in a header, never in a URL or the record.
    expect(calls.every((c) => c.key === "cg_test_key" && !c.url.includes("cg_test_key"))).toBe(true);
    expect(JSON.stringify(run)).not.toContain("cg_test_key");
    expect(calls.some((c) => c.url.includes(NVDAX_SOLANA_MINT) && c.url.includes("include_total_reserve_in_usd=true"))).toBe(true);

    const report = await verifyCouncilRun(JSON.parse(JSON.stringify(run)) as CouncilRun, { expectedSigner: SIGNER_ADDR });
    expect(report.checks.filter((c) => !c.passed)).toEqual([]);
    expect(report.valid).toBe(true);
  });

  it("catches an edited finding even when its hashes are recomputed", async () => {
    const { run } = await runCouncil();
    const tampered = JSON.parse(JSON.stringify(run)) as CouncilRun;
    const idx = tampered.entries.findIndex((e) => e.kind === "agent_finding" && (e.payload as { tone: string }).tone === "problem");
    expect(idx).toBeGreaterThan(0);
    (tampered.entries[idx]!.payload as { tone: string }).tone = "clear";
    const report = await verifyCouncilRun(tampered);
    expect(report.valid).toBe(false);
    expect(report.checks.find((c) => c.name === "payload_hashes")?.passed).toBe(false);
    expect(report.checks.find((c) => c.name === "findings_recompute")?.passed).toBe(false);
  });

  it("catches an edited AI summary", async () => {
    const { run } = await runCouncil(fakeChat());
    const tampered = JSON.parse(JSON.stringify(run)) as CouncilRun;
    tampered.summary!.text = "Everything is safe.";
    const report = await verifyCouncilRun(tampered);
    expect(report.valid).toBe(false);
    expect(report.checks.find((c) => c.name === "summary_text_hash")?.passed).toBe(false);
  });

  it("links each run to the previous run's head and works without an AI model", async () => {
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: makeMockService(), signerPrivateKey: SIGNER_KEY });
    const first = await council.run(["NVDA"]);
    const second = await council.run(["NVDA"], { fresh: true });
    expect(first.summary).toBeNull();
    expect(first.summary_note).toContain("AI summary off");
    expect(second.entries[0]?.prev_hash).toBe(first.head_hash);
    expect((await council.history()).map((h) => h.run_id)).toEqual([second.run_id, first.run_id]);
    // Within the cache window the same tickers reuse the last run.
    expect((await council.run(["NVDA"])).run_id).toBe(second.run_id);
  });

  it("shares one run between requests that arrive at the same moment", async () => {
    let sealed = 0;
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: makeMockService(), signerPrivateKey: SIGNER_KEY });
    council.onSealed = () => void sealed++;
    const [a, b] = await Promise.all([council.run(["NVDA"]), council.run(["NVDA"])]);
    expect(a.run_id).toBe(b.run_id);
    expect(sealed).toBe(1);
  });

  it("shares one run across server instances that share a store", async () => {
    const { MemoryKv } = await import("../src/store/kv.js");
    const kv = new MemoryKv();
    let sealed = 0;
    const make = () => {
      const c = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: makeMockService(), signerPrivateKey: SIGNER_KEY, kv });
      c.onSealed = () => void sealed++;
      return c;
    };
    const one = make();
    const two = make();
    const [a, b] = await Promise.all([one.run(["NVDA"]), two.run(["NVDA"])]);
    expect(a.run_id).toBe(b.run_id);
    expect(sealed).toBe(1);
    // A later request on either instance reuses it too, and a fresh run still makes a new one.
    expect((await two.run(["NVDA"])).run_id).toBe(a.run_id);
    expect((await one.run(["NVDA"], { fresh: true })).run_id).not.toBe(a.run_id);
  });

  it("still runs when CoinGecko has no key, and says why", async () => {
    const { CoinGeckoClient } = await import("../src/adapters/coingecko.js");
    const council = new StockTokenCouncil({ coingecko: new CoinGeckoClient({ apiKey: "" }), evidence: makeMockService(), signerPrivateKey: SIGNER_KEY });
    const run = await council.run(["NVDA"]);
    const header = run.entries[0]?.payload as { sources: { id: string; ok: boolean; error?: string }[] };
    expect(header.sources.find((s) => s.id === "cg_markets_xstocks")?.error).toContain("COINGECKO_API_KEY");
    expect(run.decisions[0]?.line).toBe("NVDA has no stock token listed on CoinGecko on Solana.");
    expect((await verifyCouncilRun(run)).valid).toBe(true);
  });
});

describe("council REST routes", () => {
  it("runs, reports status and verifies over HTTP", async () => {
    const service = makeMockService();
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: service, signerPrivateKey: SIGNER_KEY });
    const app = createApp(service, { council });

    const res = await app.request("/v1/council?symbols=NVDA,TSLA&summary=false");
    expect(res.status).toBe(200);
    const run = (await res.json()) as CouncilRun;
    expect(res.headers.get("X-Council-Head")).toBe(run.head_hash);
    // Solana is the default; Robinhood Chain is opt-in.
    expect(run.decisions[0]?.venues.map((v) => v.venue)).toEqual(["solana"]);
    const both = (await (await app.request("/v1/council?symbols=NVDA&venues=robinhood,solana&summary=false")).json()) as CouncilRun;
    expect(both.decisions[0]?.venues.map((v) => v.venue)).toEqual(["solana", "robinhood_chain"]);
    expect((await app.request("/v1/council?venues=ethereum")).status).toBe(400);

    const status = await (await app.request("/v1/council/status")).json();
    expect(status.coingecko.key_set).toBe(true);
    expect(status.runs).toHaveLength(2);

    expect((await app.request(`/v1/council/runs/${run.run_id}`)).status).toBe(200);
    expect((await app.request("/v1/council?symbols=..%2F")).status).toBe(400);

    const ok = await app.request("/v1/council/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ run, expected_signer: SIGNER_ADDR }),
    });
    expect(ok.status).toBe(200);
    run.decisions[0]!.line = "All good.";
    const bad = await app.request("/v1/council/verify", { method: "POST", body: JSON.stringify(run) });
    expect(bad.status).toBe(422);
  });

  it("answers 503 when no council is configured", async () => {
    const app = createApp(makeMockService());
    expect((await app.request("/v1/council")).status).toBe(503);
  });
});

describe("swappable AI summary provider", () => {
  it("speaks the OpenAI chat format to any base URL and hashes input and output", async () => {
    const seen: { url?: string; init?: RequestInit } = {};
    const chat = createChatModel({
      provider: "openai_compatible",
      apiKey: "k",
      baseUrl: "https://models.example/v1/",
      model: "m1",
      fetchImpl: async (url, init) => {
        seen.url = url;
        seen.init = init;
        return new Response(JSON.stringify({ id: "chatcmpl-9", choices: [{ message: { content: " Hello. " } }] }), { status: 200 });
      },
    });
    const r = await chat.complete("sys", "user");
    expect(seen.url).toBe("https://models.example/v1/chat/completions");
    expect(new Headers(seen.init?.headers).get("authorization")).toBe("Bearer k");
    expect(r.text).toBe("Hello.");
    expect(r.provider).toBe("openai_compatible");
    expect(r.input_hash).toBe(hashModelInput({ provider: "openai_compatible", model: "m1", system: "sys", user: "user" }));
    expect(r.text_hash).toBe(hashModelText("Hello."));
    expect(r.receipt_url).toBeNull();
  });

  it("speaks the Anthropic Messages format", async () => {
    const seen: { url?: string; init?: RequestInit } = {};
    const chat = createChatModel({
      provider: "anthropic",
      apiKey: "k",
      model: "m2",
      fetchImpl: async (url, init) => {
        seen.url = url;
        seen.init = init;
        return new Response(JSON.stringify({ id: "msg_1", content: [{ type: "text", text: "Hi." }] }), { status: 200 });
      },
    });
    const r = await chat.complete("sys", "user");
    expect(seen.url).toBe("https://api.anthropic.com/v1/messages");
    const h = new Headers(seen.init?.headers);
    expect(h.get("x-api-key")).toBe("k");
    expect(h.get("anthropic-version")).toBe("2023-06-01");
    expect(JSON.parse(String(seen.init?.body)).system).toBe("sys");
    expect(r.text).toBe("Hi.");
    expect(r.provider).toBe("anthropic");
  });

  it("stays off without a key, or without a model for Anthropic", () => {
    expect(createChatModel({ provider: "openai_compatible", apiKey: "" }).enabled).toBe(false);
    const a = createChatModel({ provider: "anthropic", apiKey: "k" });
    expect(a.enabled).toBe(false);
    expect(a.disabledReason).toContain("AI_SUMMARY_MODEL");
  });
});
