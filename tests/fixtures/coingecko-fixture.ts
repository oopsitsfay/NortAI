// Deterministic CoinGecko responses for council tests. Shapes follow CoinGecko's documented
// /coins/markets, /coins/list?include_platform=true and /onchain/simple/networks/{network}/token_price.
import { CoinGeckoClient } from "../../src/adapters/coingecko.js";

export const NVDAX_SOLANA_MINT = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
export const TSLAX_SOLANA_MINT = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB";

export interface CoinGeckoFixtureOptions {
  /** ISO time used for last_updated / last trade (defaults to now). */
  updatedAt?: string;
  nvdaxPrice?: number;
  nvdaRobinhoodPrice?: number;
  nvdaxReserveUsd?: number;
  /** Records every URL and API key header the client sent. */
  calls?: { url: string; key: string | null }[];
}

export function makeCoinGeckoFetch(opts: CoinGeckoFixtureOptions = {}) {
  const updated = opts.updatedAt ?? new Date().toISOString();
  return async (url: string, init?: RequestInit): Promise<Response> => {
    const headers = new Headers(init?.headers);
    opts.calls?.push({ url, key: headers.get("x-cg-pro-api-key") ?? headers.get("x-cg-demo-api-key") });
    const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    if (url.includes("/coins/markets") && url.includes("category=xstocks-ecosystem")) {
      return ok([
        { id: "nvidia-xstock", symbol: "nvdax", name: "NVIDIA xStock", current_price: opts.nvdaxPrice ?? 150.1, market_cap: 50_000_000, total_volume: 2_400_000, price_change_percentage_24h: 1.2, last_updated: updated },
        { id: "tesla-xstock", symbol: "tslax", name: "Tesla xStock", current_price: 412.5, market_cap: 80_000_000, total_volume: 3_100_000, price_change_percentage_24h: -0.4, last_updated: updated },
      ]);
    }
    if (url.includes("/coins/markets") && url.includes("category=robinhood-chain-stocks-ecosystem")) {
      return ok([
        { id: "nvidia-robinhood-token", symbol: "nvda", name: "NVIDIA Robinhood Token", current_price: opts.nvdaRobinhoodPrice ?? 150.06, market_cap: 9_000_000, total_volume: 640_000, price_change_percentage_24h: 1.1, last_updated: updated },
      ]);
    }
    if (url.includes("/coins/list")) {
      return ok([
        { id: "nvidia-xstock", symbol: "nvdax", name: "NVIDIA xStock", platforms: { solana: NVDAX_SOLANA_MINT, ethereum: "0x00" } },
        { id: "tesla-xstock", symbol: "tslax", name: "Tesla xStock", platforms: { solana: TSLAX_SOLANA_MINT } },
        { id: "bitcoin", symbol: "btc", name: "Bitcoin", platforms: {} },
      ]);
    }
    if (url.includes("/onchain/simple/networks/solana/token_price/")) {
      const ts = String(Math.floor(Date.parse(updated) / 1000));
      return ok({
        data: {
          id: "x",
          type: "simple_token_price",
          attributes: {
            token_prices: { [NVDAX_SOLANA_MINT]: String(opts.nvdaxPrice ?? 150.1), [TSLAX_SOLANA_MINT]: "412.40" },
            h24_volume_usd: { [NVDAX_SOLANA_MINT]: "2100000", [TSLAX_SOLANA_MINT]: "35000" },
            total_reserve_in_usd: { [NVDAX_SOLANA_MINT]: String(opts.nvdaxReserveUsd ?? 1_800_000), [TSLAX_SOLANA_MINT]: "42000" },
            last_trade_timestamp: { [NVDAX_SOLANA_MINT]: ts, [TSLAX_SOLANA_MINT]: ts },
          },
        },
      });
    }
    return new Response("not found", { status: 404 });
  };
}

export function makeCoinGeckoClient(opts: CoinGeckoFixtureOptions = {}) {
  return new CoinGeckoClient({ apiKey: "cg_test_key", plan: "pro", fetchImpl: makeCoinGeckoFetch(opts) });
}
