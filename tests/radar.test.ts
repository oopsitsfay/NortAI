import { describe, expect, it } from "vitest";
import { buildBrief, RADAR_THRESHOLDS, type HotPool, type MemeCoin, type Mover } from "../src/markets/radar";

const NOW = Date.parse("2026-12-14T12:00:00Z");

function mover(id: string, change: number, vol: number): Mover {
  return { id, symbol: id.toUpperCase(), name: id, image: null, price_usd: 1, change_24h_pct: change, volume_24h_usd: vol, rank: 100 };
}

function meme(id: string, d24: number, h1: number): MemeCoin {
  return { ...mover(id, d24, 5e6), change_1h_pct: h1, market_cap_usd: 1e8, sparkline: [1, 2] };
}

function pool(address: string, reserve: number, vol24: number, buys: number, sells: number, ageHours = 200): HotPool {
  return {
    address,
    name: `${address} / SOL`,
    dex: "raydium",
    base_symbol: address,
    base_image: null,
    price_usd: 0.01,
    change_pct: { m5: 0, h1: 0, h24: 0 },
    reserve_usd: reserve,
    volume_usd: { m5: 0, h1: 0, h24: vol24 },
    txns: { m5: { buys, sells }, h1: { buys: 0, sells: 0 }, h24: { buys: 0, sells: 0 } },
    fdv_usd: null,
    created_at: new Date(NOW - ageHours * 3600_000).toISOString(),
  };
}

describe("market radar brief", () => {
  it("flags a pool that trades far beyond its liquidity, and thin pools", () => {
    const b = buildBrief(
      { gainers: [], losers: [], memes: [], pools: [pool("HOT", 40_000, 40_000 * 70, 10, 10), pool("TINY", 10_000, 50_000, 1, 1), pool("DEEP", 2_000_000, 500_000, 1, 1)] },
      NOW,
    );
    const turn = b.items.find((i) => i.agent === "liquidity" && i.title.includes("turned over"));
    expect(turn?.tone).toBe("problem");
    expect(turn?.ref).toEqual({ kind: "pool", id: "HOT" });
    expect(b.items.some((i) => i.title.includes(`under $${RADAR_THRESHOLDS.reserveProblemUsd / 1000}k`))).toBe(true);
    expect(b.items.find((i) => i.title.startsWith("Deepest"))?.ref?.id).toBe("DEEP");
  });

  it("calls the mood from meme breadth and buy share, and is deterministic", () => {
    const input = {
      gainers: [mover("up", 80, 50_000)],
      losers: [mover("down", -40, 2e6)],
      memes: [meme("a", 5, 1), meme("b", 3, 2), meme("c", 1, 0.5), meme("d", -1, -1)],
      pools: [pool("P1", 500_000, 1e6, 30, 10), pool("P2", 500_000, 1e6, 20, 10, 10)],
    };
    const b = buildBrief(input, NOW);
    expect(b.mood).toBe("risk_on");
    expect(b.items[0]?.agent).toBe("super");
    expect(b.items.find((i) => i.title.startsWith("UP"))?.tone).toBe("caution"); // gainer on thin volume
    expect(b.items.find((i) => i.title.startsWith("DOWN"))?.tone).toBe("problem"); // fell more than 30%
    expect(b.items.some((i) => i.title.includes("under 48 hours old"))).toBe(true);
    expect(buildBrief(input, NOW)).toEqual(b);
  });

  it("says it's quiet when no data came back", () => {
    const b = buildBrief({ gainers: [], losers: [], memes: [], pools: [] }, NOW);
    expect(b.mood).toBe("quiet");
  });
});
