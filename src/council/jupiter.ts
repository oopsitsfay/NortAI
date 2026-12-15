// A real quote for the exact trade from Jupiter, Solana's swap router: the route it would take and its price
// impact. The guardrail prefers this over its own pool-depth estimate. The quote is logged in the run header,
// so a verifier recomputes the answer from the same numbers.
//
// JUPITER_QUOTE_URL overrides the endpoint (default: the free lite API); JUPITER_API_KEY, when set, is sent
// as x-api-key and switches the default to the keyed API.
import { keccak256, toBytes } from "viem";
import type { TradeSide } from "./trade-gate";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const FREE_URL = "https://lite-api.jup.ag/swap/v1/quote";
const KEYED_URL = "https://api.jup.ag/swap/v1/quote";

export type TradeQuote =
  | {
      source: "jupiter";
      ok: true;
      endpoint: string;
      observed_at: string;
      swap_mode: "ExactIn" | "ExactOut";
      in_amount: string;
      out_amount: string;
      /** Price impact in percent (Jupiter reports a fraction). */
      price_impact_pct: number;
      /** The pools the route goes through, e.g. ["Raydium CLMM", "Meteora DLMM"]. */
      route: string[];
      raw_hash: string;
    }
  | { source: "jupiter"; ok: false; endpoint: string; observed_at: string; error: string };

interface JupiterResponse {
  inAmount?: string;
  outAmount?: string;
  priceImpactPct?: string | number;
  routePlan?: { swapInfo?: { label?: string } }[];
  error?: string;
}

/**
 * Quotes a USDC trade for a token: a buy spends exactly amount_usd of USDC, a sell receives exactly amount_usd.
 * Never throws: a failure comes back as { ok: false } so the guardrail can fall back to its estimate.
 */
export async function fetchJupiterQuote(
  opts: { mint: string; side: TradeSide; amountUsd: number; nowMs?: number; fetch?: typeof fetch; env?: Record<string, string | undefined> },
): Promise<TradeQuote> {
  const env = opts.env ?? process.env;
  const base = env.JUPITER_QUOTE_URL || (env.JUPITER_API_KEY ? KEYED_URL : FREE_URL);
  const usdc = String(Math.round(opts.amountUsd * 1e6));
  const buy = opts.side === "buy";
  const q = new URLSearchParams({
    inputMint: buy ? USDC_MINT : opts.mint,
    outputMint: buy ? opts.mint : USDC_MINT,
    amount: usdc,
    swapMode: buy ? "ExactIn" : "ExactOut",
    slippageBps: "50",
  });
  const endpoint = `${base}?${q.toString()}`;
  const observed_at = new Date(opts.nowMs ?? Date.now()).toISOString();
  try {
    const res = await (opts.fetch ?? fetch)(endpoint, {
      headers: env.JUPITER_API_KEY ? { "x-api-key": env.JUPITER_API_KEY } : undefined,
      signal: AbortSignal.timeout(5000),
    });
    const text = await res.text();
    if (!res.ok) return { source: "jupiter", ok: false, endpoint, observed_at, error: `HTTP ${res.status}` };
    const body = JSON.parse(text) as JupiterResponse;
    const impact = Number(body.priceImpactPct);
    if (body.error || !body.inAmount || !body.outAmount || !Number.isFinite(impact)) {
      return { source: "jupiter", ok: false, endpoint, observed_at, error: body.error ?? "no route" };
    }
    return {
      source: "jupiter",
      ok: true,
      endpoint,
      observed_at,
      swap_mode: buy ? "ExactIn" : "ExactOut",
      in_amount: body.inAmount,
      out_amount: body.outAmount,
      price_impact_pct: Math.round(Math.abs(impact) * 100 * 100) / 100,
      route: [...new Set((body.routePlan ?? []).map((r) => r.swapInfo?.label).filter((l): l is string => Boolean(l)))],
      raw_hash: keccak256(toBytes(text)),
    };
  } catch (err) {
    return { source: "jupiter", ok: false, endpoint, observed_at, error: err instanceof Error ? err.message : String(err) };
  }
}
