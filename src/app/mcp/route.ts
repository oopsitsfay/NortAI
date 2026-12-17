import { handleMcpRequest } from "@/mcp/http";
import { nortaiCouncil, nortaiService, nortaiUsage } from "@/lib/nortai-server";

export const dynamic = "force-dynamic";
// A council run or trade check reads several sources; same budget as the REST API.
export const maxDuration = 60;

const handle = (req: Request) => handleMcpRequest(req, { service: nortaiService, council: nortaiCouncil, usage: nortaiUsage });

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
export const OPTIONS = handle;
