import { describe, expect, it } from "vitest";
import { normSymbol, rankSearchResults, type TokenSearchResult } from "../src/markets/token-check";

const r = (over: Partial<TokenSearchResult>): TokenSearchResult =>
  ({
    network: "solana",
    address: "x",
    symbol: "X",
    name: "X",
    liquidity_usd: null,
    volume_24h_usd: null,
    pool: "p",
    listed: false,
    ...over,
  }) as TokenSearchResult;

describe("search ranking", () => {
  it("strips a leading $ from symbols", () => {
    expect(normSymbol("$WIF")).toBe("wif");
    expect(normSymbol(" wif ")).toBe("wif");
  });

  it("puts the listed exact match above a copycat with faked liquidity", () => {
    const fake = r({ network: "base", address: "0xfake", symbol: "WIF", name: "dogwifhat", liquidity_usd: 357e6, volume_24h_usd: 9e3 });
    const santa = r({ address: "santa", symbol: "WIF", name: "Santa Hat Wif", liquidity_usd: 5e6, volume_24h_usd: 1e5 });
    const real = r({ address: "EKpQ", symbol: "$WIF", name: "dogwifhat", liquidity_usd: 3.1e6, volume_24h_usd: 2e6, listed: true });
    expect(rankSearchResults([fake, santa, real], "wif").map((x) => x.address)).toEqual(["EKpQ", "santa", "0xfake"]);
  });

  it("prefers an exact match over a listed partial match", () => {
    const partial = r({ address: "a", symbol: "WIFE", name: "Wife coin", listed: true, volume_24h_usd: 1e9 });
    const exact = r({ address: "b", symbol: "WIF", name: "w" });
    expect(rankSearchResults([partial, exact], "wif")[0]!.address).toBe("b");
  });
});
