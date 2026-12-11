import { nortaiApp } from "@/lib/nortai-server";

export const dynamic = "force-dynamic";

export const GET = (req: Request) => nortaiApp.fetch(req);
