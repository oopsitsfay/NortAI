// Hosted MCP over Streamable HTTP, served at /mcp. Stateless: each POST gets a fresh server and transport,
// answered as plain JSON, so it runs on serverless functions with no sticky sessions. The tools are the
// same ones the local stdio server (src/mcp/server.ts) offers.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { StockTokenCouncil } from "../council/council";
import type { EvidenceService } from "../service";
import { usageContext, type UsageTracker } from "../store/usage";
import { createMcpServer } from "./server";

export interface McpHttpDeps {
  service: EvidenceService;
  council?: StockTokenCouncil;
  usage?: UsageTracker;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
};

function withCors(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/** The JSON-RPC methods in a request body, as "tools/call <name>" for tool calls. Notifications are left out. */
export function mcpCallLabels(body: unknown): string[] {
  const msgs = Array.isArray(body) ? body : [body];
  const out: string[] = [];
  for (const m of msgs) {
    if (!m || typeof m !== "object") continue;
    const method = (m as { method?: unknown }).method;
    if (typeof method !== "string" || method.startsWith("notifications/")) continue;
    if (method === "tools/call") {
      const name = (m as { params?: { name?: unknown } }).params?.name;
      out.push(`tools/call ${typeof name === "string" ? name.slice(0, 64) : "?"}`);
    } else {
      out.push(method.slice(0, 64));
    }
  }
  return out;
}

/** The app names sent with initialize requests (clientInfo.name), the only part of clientInfo that is kept. */
export function mcpClientNames(body: unknown): unknown[] {
  const msgs = Array.isArray(body) ? body : [body];
  return msgs
    .filter((m) => m && typeof m === "object" && (m as { method?: unknown }).method === "initialize")
    .map((m) => (m as { params?: { clientInfo?: { name?: unknown } } }).params?.clientInfo?.name);
}

const INFO = {
  name: "nortai",
  transport: "streamable-http",
  url: "https://nortai.vercel.app/mcp",
  how_to_connect:
    "Point any MCP client at this URL. No key needed. Claude Code: `claude mcp add --transport http nortai https://nortai.vercel.app/mcp`.",
  try_first: ["check_trade (side, symbol, amount_usd) before a swap", "run_stock_token_council (symbols)", "ask_nortai (question)"],
  docs: "https://nortai.vercel.app/llms.txt",
};

export async function handleMcpRequest(req: Request, deps: McpHttpDeps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });

  // A plain GET (a person in a browser, or a client probing for SSE on a stateless server) gets a short guide.
  if (req.method === "GET") {
    const wantsSse = (req.headers.get("accept") ?? "").includes("text/event-stream");
    if (wantsSse) return withCors(Response.json({ jsonrpc: "2.0", error: { code: -32000, message: "This server is stateless: send requests with POST." }, id: null }, { status: 405, headers: { Allow: "POST" } }));
    return withCors(Response.json(INFO));
  }
  if (req.method !== "POST") {
    return withCors(Response.json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null }, { status: 405, headers: { Allow: "GET, POST" } }));
  }

  // Same allowance as the free REST tier, per caller.
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip") ?? null;
  const rl = deps.service.tokenGate.checkRateLimit(`mcp:${ip ?? "local"}`, "free", Date.now());
  if (!rl.allowed) {
    return withCors(
      Response.json(
        { jsonrpc: "2.0", error: { code: -32029, message: `Rate limit: ${rl.limit} requests a minute. Try again after ${new Date(rl.resetAtSec * 1000).toISOString()}.` }, id: null },
        { status: 429, headers: { "Retry-After": String(Math.max(1, rl.resetAtSec - Math.floor(Date.now() / 1000))) } },
      ),
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return withCors(Response.json({ jsonrpc: "2.0", error: { code: -32700, message: "Parse error: the body is not JSON." }, id: null }, { status: 400 }));
  }

  const server = createMcpServer(deps.service, deps.council);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    const res = await usageContext.run({ source: "mcp" }, () => transport.handleRequest(req, { parsedBody: body }));
    if (deps.usage) {
      const ids = mcpClientNames(body);
      await Promise.all(ids.map((n) => deps.usage!.recordClient(n, ip))).catch(() => undefined);
      await Promise.all(mcpCallLabels(body).map((route) => deps.usage!.recordCall({ method: "MCP", route, source: "mcp", ip }))).catch(() => undefined);
    }
    return withCors(res);
  } finally {
    await transport.close().catch(() => undefined);
    await server.close().catch(() => undefined);
  }
}
