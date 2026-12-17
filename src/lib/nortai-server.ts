// Shared singleton Hono app + EvidenceService for Next.js App Router API routes
// and server-side live data hydration.
import { createNortaiRuntime, type NortaiRuntime } from "../bootstrap";

type GlobalNortAI = typeof globalThis & { __nortaiRuntime?: NortaiRuntime };

const g = globalThis as GlobalNortAI;
if (!g.__nortaiRuntime) g.__nortaiRuntime = createNortaiRuntime();

export const nortaiService = g.__nortaiRuntime.service;
export const nortaiApp = g.__nortaiRuntime.app;
export const nortaiCouncil = g.__nortaiRuntime.council;
export const nortaiUsage = g.__nortaiRuntime.usage;
