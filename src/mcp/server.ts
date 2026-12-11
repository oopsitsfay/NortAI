// Read-only MCP stdio server exposing Evidence Layer tools directly to coding and financial agents.
// Tools:
//   - get_market_session
//   - list_stock_tokens
//   - get_asset_state
//   - verify_evidence
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { z } from "zod";
import { OffRouterInterpreter } from "../adapters/offrouter.js";
import { ENGINE_VERSION, type AssetStateEvidence } from "../schema/types.js";
import { EvidenceService } from "../service.js";

export function createMcpServer(service: EvidenceService): McpServer {
  const server = new McpServer({
    name: "evidence-layer",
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
        "Returns a signed, evidence-backed state package for one Robinhood Chain Stock Token (by ticker symbol or 0x contract address), separating raw observations, deterministic derivations, deterministic signals, and optional OffRouter model interpretation.",
      inputSchema: {
        symbol_or_address: z.string().describe("Ticker symbol (e.g. NVDA, AAPL, GOOGL) or 0x contract address on Robinhood Chain (4663)."),
        include_interpretation: z
          .boolean()
          .optional()
          .default(false)
          .describe("Optional: request an OffRouter Locksley natural-language summary with signed inference receipt (requires OFFROUTER_API_KEY)."),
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

  return server;
}

// Launch stdio transport when invoked directly as a CLI entrypoint.
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const signerKey = (process.env.EVIDENCE_SIGNER_KEY as Hex | undefined) ?? generatePrivateKey();
  const service = new EvidenceService({
    signerPrivateKey: signerKey,
    interpreter: new OffRouterInterpreter(),
  });
  const server = createMcpServer(service);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
