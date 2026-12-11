import { nortaiApp } from "@/lib/nortai-server";

export const dynamic = "force-dynamic";

export const GET = (req: Request) => nortaiApp.fetch(req);
export const POST = (req: Request) => nortaiApp.fetch(req);
export const OPTIONS = (req: Request) => nortaiApp.fetch(req);
