// Read-only MCP stdio server exposing NortAI tools directly to coding and financial agents.
// Tools:
//   - get_market_session
//   - list_stock_tokens
//   - get_asset_state
//   - verify_evidence
//   - get_alerts
//   - create_agent_session / update_agent_watchlist / get_agent_session_states /
//     get_agent_session_transcript / export_agent_session / import_agent_session / verify_agent_session
//   - run_stock_token_council / verify_council_run (when a council is passed in)
//   - check_token / search_tokens / get_market_radar (rug check and market radar, same CoinGecko key)
//   - ask_nortai (chat mode: ask the agents in plain words)
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { createNortaiRuntime } from "../bootstrap";
import { normaliseCouncilSymbols, normaliseCouncilVenues, type StockTokenCouncil } from "../council/council";
import { normaliseTradeIntent } from "../council/trade-gate";
import type { CouncilRun } from "../council/types";
import { normaliseWatchlist, verifyAgentSessionExport, type AgentSessionExport } from "../core/agent-session";
import { ChatService } from "../chat/service";
import { MarketRadarService } from "../markets/radar";
import { guessNetwork, isTokenNetwork, TOKEN_NETWORKS, TokenCheckService, validTokenAddress } from "../markets/token-check";
import { ENGINE_VERSION, type AssetStateEvidence } from "../schema/types";
import { EvidenceService } from "../service";

export function createMcpServer(service: EvidenceService, council?: StockTokenCouncil): McpServer {
  const server = new McpServer({
    name: "nortai",
    version: ENGINE_VERSION,
  });

  server.registerTool(
    "get_market_session",
    {
      description:
        "Returns the current documented trading session clocks for Robinhood Stock Tokens (Robinhood end-user clock, Chainlink 24/5 oracle clock, and CET/CEST tokenization window).",
      inputSchema: {
        at: z.string().optional().describe("Optional ISO-8601 UTC timestamp to evaluate (defaults to now)."),
      },
    },
    async ({ at }) => {
      const nowMs = at ? Date.parse(at) : Date.now();
      if (!Number.isFinite(nowMs)) {
        return { isError: true, content: [{ type: "text", text: `Invalid ISO-8601 timestamp: ${at}` }] };
      }
      const result = service.getMarketSession(nowMs);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.registerTool(
    "list_stock_tokens",
    {
      description:
        "Lists official Robinhood Chain Stock Tokens from /rhj/assets along with their matched Chainlink price feeds (24/5 and 24/7).",
      inputSchema: {
        only_with_feeds: z.boolean().optional().default(true).describe("If true, returns only Stock Tokens that have at least one matched Chainlink price feed."),
      },
    },
    async ({ only_with_feeds }) => {
      const result = await service.listAssets({ onlyWithFeeds: only_with_feeds });
      return {
        isError: !result.ok,
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    },
  );

  server.registerTool(
    "get_asset_state",
    {
      description:
        "Returns a signed, evidence-backed state package for one Robinhood Chain Stock Token (by ticker symbol or 0x contract address), separating raw observations, deterministic derivations, deterministic signals, and an optional verifiable AI summary.",
      inputSchema: {
        symbol_or_address: z.string().describe("Ticker symbol (e.g. NVDA, AAPL, GOOGL) or 0x contract address on Robinhood Chain (4663)."),
        include_interpretation: z
          .boolean()
          .optional()
          .default(false)
          .describe("Optional: request a plain-English AI summary, run in a confidential GPU enclave, with a signed inference receipt (requires AI_SUMMARY_API_KEY)."),
      },
    },
    async ({ symbol_or_address, include_interpretation }) => {
      const pkg = await service.getAssetState(symbol_or_address, { includeInterpretation: include_interpretation });
      return { content: [{ type: "text", text: JSON.stringify(pkg, null, 2) }] };
    },
  );

  server.registerTool(
    "verify_evidence",
    {
      description:
        "Verifies an AssetStateEvidence JSON package: RFC 8785 keccak256 content hash, EIP-712 signature, deterministic recomputation of derivations & signals, and optional on-chain block anchor check.",
      inputSchema: {
        evidence_json: z.string().describe("JSON string of the AssetStateEvidence package to verify."),
        expected_signer: z.string().optional().describe("Optional expected EIP-712 signer 0x address."),
        onchain: z.boolean().optional().default(false).describe("If true, also checks the pinned block hash and re-reads contract state on Robinhood Chain."),
      },
    },
    async ({ evidence_json, expected_signer, onchain }) => {
      let pkg: AssetStateEvidence;
      try {
        pkg = JSON.parse(evidence_json) as AssetStateEvidence;
      } catch (err) {
        return { isError: true, content: [{ type: "text", text: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}` }] };
      }
      const report = await service.verify(pkg, { expectedSigner: expected_signer, onchain });
      return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }] };
    },
  );

  server.registerTool(
    "get_alerts",
    {
      description:
        "Returns proof-linked alerts detected across observed Stock Tokens (halts, oracle pauses, in-progress corporate actions, feed divergences, session transitions), each with content_hash and ready-to-share summaries.",
      inputSchema: {
        severity: z.enum(["info", "warning", "critical"]).optional().describe("Filter alerts by severity."),
        symbol: z.string().optional().describe("Filter alerts by ticker symbol."),
        limit: z.number().int().min(1).max(100).optional().default(25),
      },
    },
    async ({ severity, symbol, limit }) => {
      const alerts = service.alertMonitor.list({ severity, symbol, limit });
      return { content: [{ type: "text", text: JSON.stringify({ count: alerts.length, alerts }, null, 2) }] };
    },
  );

  registerAgentSessionTools(server, service);
  if (council) registerCouncilTools(server, council);

  return server;
}

const json = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] });
const fail = (text: string) => ({ isError: true, content: [{ type: "text" as const, text }] });

/** Phase 2 stateful agent session tools (saved watchlists, change cursors, hash-chained transcripts). */
function registerAgentSessionTools(server: McpServer, service: EvidenceService) {
  const store = service.agentSessions;
  const sessionArgs = {
    session_id: z.string().describe("Agent session id (as_...)."),
    session_key: z.string().describe("Session key returned by create_agent_session or import_agent_session."),
  };
  const notFound = (id: string) => fail(`No agent session ${id} for this key (it may have expired; restore it with import_agent_session).`);

  server.registerTool(
    "create_agent_session",
    {
      description:
        "Creates a saved agent session with a watchlist of Stock Tokens. Returns the session and a session key; keep the key, it is shown once and needed by every other agent session tool.",
      inputSchema: {
        watchlist: z.array(z.string()).optional().default([]).describe("Ticker symbols or 0x contract addresses (e.g. [\"NVDA\", \"GOOGL\"])."),
        label: z.string().optional().describe("Optional human-readable label."),
      },
    },
    async ({ watchlist, label }) => {
      const wl = normaliseWatchlist(watchlist);
      if (!wl.ok) return fail(wl.message);
      return json(store.create({ watchlist: wl.watchlist, label: label?.trim().slice(0, 120) || null }));
    },
  );

  server.registerTool(
    "update_agent_watchlist",
    {
      description: "Replaces an agent session's watchlist (symbols), or adds/removes entries (add, remove).",
      inputSchema: {
        ...sessionArgs,
        symbols: z.array(z.string()).optional().describe("Full replacement watchlist."),
        add: z.array(z.string()).optional(),
        remove: z.array(z.string()).optional(),
      },
    },
    async ({ session_id, session_key, symbols, add, remove }) => {
      const current = store.authorize(session_id, session_key);
      if (!current) return notFound(session_id);
      let next: string[];
      if (symbols) {
        next = symbols;
      } else {
        const rm = normaliseWatchlist(remove ?? []);
        if (!rm.ok) return fail(rm.message);
        next = [...current.watchlist.filter((s) => !rm.watchlist.includes(s)), ...(add ?? [])];
      }
      const wl = normaliseWatchlist(next);
      if (!wl.ok) return fail(wl.message);
      return json(store.setWatchlist(session_id, wl.watchlist));
    },
  );

  server.registerTool(
    "get_agent_session_states",
    {
      description:
        "Returns signed evidence packages for every asset on the session's watchlist. Each package's agent_session slot binds it to the session's hash-chained transcript, and each item says whether its signals changed since the asset's previous read.",
      inputSchema: {
        ...sessionArgs,
        only_changed: z.boolean().optional().default(false).describe("Return only assets whose signals changed (all reads are still recorded)."),
      },
    },
    async ({ session_id, session_key, only_changed }) => {
      if (!store.authorize(session_id, session_key)) return notFound(session_id);
      const res = await service.getAgentSessionStates(session_id);
      if (!res) return notFound(session_id);
      return json({ ...res, items: only_changed ? res.items.filter((i) => i.entry.changed) : res.items });
    },
  );

  server.registerTool(
    "get_agent_session_transcript",
    {
      description: "Returns the session's hash-chained transcript entries (optionally after a given seq).",
      inputSchema: {
        ...sessionArgs,
        after_seq: z.number().int().min(0).optional().default(0),
        limit: z.number().int().min(1).max(1000).optional().default(200),
      },
    },
    async ({ session_id, session_key, after_seq, limit }) => {
      const session = store.authorize(session_id, session_key);
      if (!session) return notFound(session_id);
      const entries = store.transcript(session_id, { afterSeq: after_seq, limit }) ?? [];
      return json({ session_id, seq: session.seq, head_hash: session.head_hash, count: entries.length, entries });
    },
  );

  server.registerTool(
    "export_agent_session",
    {
      description: "Exports the session (watchlist and transcript, never the key) so it can be saved and later restored with import_agent_session.",
      inputSchema: { ...sessionArgs },
    },
    async ({ session_id, session_key }) => {
      if (!store.authorize(session_id, session_key)) return notFound(session_id);
      return json(store.exportSession(session_id));
    },
  );

  server.registerTool(
    "import_agent_session",
    {
      description: "Restores a saved session export after verifying its hash chain. Issues a fresh session key.",
      inputSchema: { export_json: z.string().describe("JSON string of an agent session export.") },
    },
    async ({ export_json }) => {
      let exported: AgentSessionExport;
      try {
        exported = JSON.parse(export_json) as AgentSessionExport;
      } catch (err) {
        return fail(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
      }
      const res = store.importSession(exported);
      return res.ok ? json(res) : { isError: true, ...json(res) };
    },
  );

  server.registerTool(
    "verify_agent_session",
    {
      description:
        "Verifies an agent session export offline: entry hashes, chain links, change flags, session head, and optionally that supplied evidence packages match their transcript entries.",
      inputSchema: {
        export_json: z.string().describe("JSON string of an agent session export."),
        packages_json: z.string().optional().describe("Optional JSON array of evidence packages read in this session."),
      },
    },
    async ({ export_json, packages_json }) => {
      let exported: AgentSessionExport;
      let packages: AssetStateEvidence[] | undefined;
      try {
        exported = JSON.parse(export_json) as AgentSessionExport;
        packages = packages_json ? (JSON.parse(packages_json) as AssetStateEvidence[]) : undefined;
      } catch (err) {
        return fail(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
      }
      return json(verifyAgentSessionExport(exported, { packages: Array.isArray(packages) ? packages : undefined }));
    },
  );
}

function registerCouncilTools(server: McpServer, council: StockTokenCouncil) {
  server.registerTool(
    "run_stock_token_council",
    {
      description:
        "Runs the stock token council: a price agent, peg agent, liquidity agent and market agent check each stock token on Solana (xStocks, the default) and optionally Robinhood Chain using CoinGecko data and nortAI's signed proof of the real stock, then a super agent gives one plain verdict per ticker. Returns the signed, hash-linked record with every input, finding and decision. Not financial advice.",
      inputSchema: {
        symbols: z.array(z.string()).optional().describe("Stock tickers, e.g. [\"NVDA\", \"TSLA\"] (default: the 10 busiest stock tokens on Solana right now; max 10)."),
        venues: z.array(z.string()).optional().describe("Chains to check: \"solana\" (default) and/or \"robinhood_chain\"."),
        include_summary: z.boolean().optional().default(true).describe("Ask the configured AI model for a written summary of the decisions."),
      },
    },
    async ({ symbols, venues, include_summary }) => {
      const parsed = normaliseCouncilSymbols(symbols && symbols.length > 0 ? symbols : await council.defaultSymbols());
      if (!parsed.ok) return fail(parsed.message);
      const v = normaliseCouncilVenues(venues);
      if (!v.ok) return fail(v.message);
      return json(await council.run(parsed.symbols, { venues: v.venues, includeSummary: include_summary }));
    },
  );

  server.registerTool(
    "verify_council_run",
    {
      description:
        "Verifies a council record: payload and entry hashes, chain links, EIP-712 signature, a full re-run of every agent and the super agent from the logged inputs, and, when the run was anchored, that its Solana memo transaction holds the run's head hash.",
      inputSchema: {
        run_json: z.string().describe("JSON string of a council run."),
        expected_signer: z.string().optional().describe("Optional signer address to require."),
      },
    },
    async ({ run_json, expected_signer }) => {
      let run: CouncilRun;
      try {
        run = JSON.parse(run_json) as CouncilRun;
      } catch (err) {
        return fail(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
      }
      return json(await council.verify(run, { expectedSigner: expected_signer }));
    },
  );

  server.registerTool(
    "check_trade",
    {
      description:
        "Pre-trade guardrail for stock tokens on Solana. Call it before buying or selling an xStock: the council checks the token fresh (price age, gap to the real share, pool depth and volume, market session) gets Jupiter's quote for the price impact of this exact trade size (falling back to a pool-depth estimate), then answers allow, caution or block with the reasons. The answer is sealed in a signed, hash-linked record (and anchored on Solana when that is on) that verify_council_run re-checks. Not financial advice.",
      inputSchema: {
        symbol: z.string().describe("Stock ticker or token, e.g. \"NVDA\" or \"NVDAx\"."),
        side: z.enum(["buy", "sell"]).default("buy"),
        amount_usd: z.number().describe("Trade size in US dollars (1 to 10,000,000)."),
      },
    },
    async ({ symbol, side, amount_usd }) => {
      const parsed = normaliseTradeIntent({ symbol, side, amount_usd });
      if (!parsed.ok) return fail(parsed.message);
      const run = await council.checkTrade(parsed.intent);
      return json({ ...run.trade_check, run_id: run.run_id, head_hash: run.head_hash, anchor: run.anchor ?? null, run });
    },
  );

  server.registerTool(
    "list_solana_stock_tokens",
    {
      description: "Lists every stock token (xStock) live on Solana that the council and check_trade accept, busiest first, with price and 24h volume from CoinGecko.",
      inputSchema: { limit: z.number().int().min(1).max(200).optional().default(50) },
    },
    async ({ limit }) => json((await council.listTokens()).slice(0, limit)),
  );

  const tokens = new TokenCheckService(council.coingecko, council.chat);
  const radar = new MarketRadarService(council.coingecko, council.chat);
  const networks = Object.keys(TOKEN_NETWORKS).join(", ");

  server.registerTool(
    "check_token",
    {
      description:
        "Rug check for any token by contract address. The safety, liquidity, market and price agents read CoinGecko on-chain data (mint and freeze authority, honeypot flag, creator wallet holdings and recent sells, top holders, pool liquidity and age, buy/sell flow) and nortAI gives a 0-100 safety score with plain reasons. A high score means no checked warning sign showed up, never that a token is safe. Not financial advice.",
      inputSchema: {
        address: z.string().describe("The token's contract address (Solana base58 or 0x)."),
        network: z.string().optional().describe(`One of: ${networks}. Optional: base58 means solana, 0x defaults to base.`),
        include_ai: z.boolean().optional().default(false).describe("Also ask the configured AI model for a plain-English explanation."),
      },
    },
    async ({ address, network, include_ai }) => {
      const a = address.trim();
      const net = network ? network.trim().toLowerCase() : guessNetwork(a);
      if (!net || !isTokenNetwork(net)) return fail(`Unknown network. Use one of: ${networks}.`);
      if (!validTokenAddress(net, a)) return fail(`That isn't a ${TOKEN_NETWORKS[net].label} token address.`);
      if (!tokens.enabled) return fail("The token check needs COINGECKO_API_KEY on this server.");
      return json(await tokens.check(net, a, { ai: include_ai }));
    },
  );

  server.registerTool(
    "search_tokens",
    {
      description: "Finds tokens by name, symbol or address on CoinGecko's on-chain data, with network, contract address, price and liquidity. Use it to get a contract address for check_token.",
      inputSchema: {
        query: z.string().describe("Name, symbol or address, e.g. \"bonk\"."),
        network: z.string().optional().describe(`Limit to one network: ${networks}.`),
      },
    },
    async ({ query, network }) => {
      if (query.trim().length < 2) return fail("Search for at least 2 characters.");
      if (network && !isTokenNetwork(network)) return fail(`Unknown network. Use one of: ${networks}.`);
      const res = await tokens.search(query, network && isTokenNetwork(network) ? network : undefined);
      return res.ok ? json(res.data) : fail(`CoinGecko search failed: ${res.error}`);
    },
  );

  const chatService = new ChatService(tokens, radar, council, council.chat);
  server.registerTool(
    "ask_nortai",
    {
      description:
        "Ask nortAI's agents a question in plain words: a contract address or token name (rug check), 'who holds it?', 'did the dev sell?', 'show the chart', 'bonk vs wif', 'top gainers', 'hot pools', 'how's the market?'. Returns each agent's reply with data cards, and a context to send back for follow-up questions. Not financial advice.",
      inputSchema: {
        message: z.string().describe("The question, up to 500 characters."),
        context_json: z.string().optional().describe("The `context` object from the previous answer, as a JSON string, for follow-ups."),
      },
    },
    async ({ message, context_json }) => {
      if (!chatService.enabled) return fail("Chat needs COINGECKO_API_KEY on this server.");
      let context = {};
      if (context_json) {
        try {
          const parsed = JSON.parse(context_json) as { token?: { network?: string; address?: string; symbol?: string | null } | null };
          const t = parsed.token;
          if (t && typeof t.network === "string" && typeof t.address === "string" && isTokenNetwork(t.network) && validTokenAddress(t.network, t.address)) {
            context = { token: { network: t.network, address: t.address, symbol: t.symbol ?? null } };
          }
        } catch {
          return fail("context_json must be the JSON context from a previous answer.");
        }
      }
      return json(await chatService.reply({ message, context }));
    },
  );

  server.registerTool(
    "get_market_radar",
    {
      description:
        "The market radar: top gainers and losers, top meme coins, hot Solana pools, and nortAI's brief from the price, liquidity and market agents with an overall mood (risk_on, risk_off, mixed or quiet).",
      inputSchema: {},
    },
    async () => {
      if (!radar.enabled) return fail("The market radar needs COINGECKO_API_KEY on this server.");
      return json(await radar.run({ ai: false }));
    },
  );
}

// Launch stdio transport when invoked directly as a CLI entrypoint.
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  void (async () => {
    const { service, council } = createNortaiRuntime();
    const server = createMcpServer(service, council);
    await server.connect(new StdioServerTransport());
  })();
}
