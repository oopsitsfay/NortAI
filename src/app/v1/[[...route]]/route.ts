import { nortaiApp } from "@/lib/nortai-server";

export const dynamic = "force-dynamic";
// Wallet scans check up to 15 tokens; scheduled scans run a few agents per call.
export const maxDuration = 60;

export const GET = (req: Request) => nortaiApp.fetch(req);
export const POST = (req: Request) => nortaiApp.fetch(req);
export const PUT = (req: Request) => nortaiApp.fetch(req);
export const PATCH = (req: Request) => nortaiApp.fetch(req);
export const DELETE = (req: Request) => nortaiApp.fetch(req);
export const OPTIONS = (req: Request) => nortaiApp.fetch(req);
