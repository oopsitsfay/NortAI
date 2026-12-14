import { describe, expect, it } from "vitest";
import { StockTokenCouncil } from "../src/council/council.js";
import { verifyCouncilRun } from "../src/council/record.js";
import { createKvFromEnv, MemoryKv, RedisRestKv } from "../src/store/kv.js";
import { makeCoinGeckoClient } from "./fixtures/coingecko-fixture.js";
import { makeMockService, SIGNER_KEY } from "./fixtures/mock-service.js";

describe("KV store", () => {
  it("uses Redis only when both the URL and token are set", () => {
    expect(createKvFromEnv({}).kind).toBe("memory");
    expect(createKvFromEnv({ KV_REST_API_URL: "https://x.upstash.io" }).kind).toBe("memory");
    expect(createKvFromEnv({ KV_REST_API_URL: "https://x.upstash.io", KV_REST_API_TOKEN: "t" }).kind).toBe("redis");
    expect(createKvFromEnv({ UPSTASH_REDIS_REST_URL: "https://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" }).kind).toBe("redis");
  });

  it("memory store keeps capped lists newest first and expires values", async () => {
    const kv = new MemoryKv();
    for (const v of ["a", "b", "c"]) await kv.pushCapped("l", v, 2);
    expect(await kv.list("l", 10)).toEqual(["c", "b"]);
    await kv.set("k", { x: 1 }, { ttlSec: -1 });
    expect(await kv.get("k")).toBeNull();
  });

  it("speaks Upstash's REST format", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const store: Record<string, string> = {};
    const fake = async (url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      calls.push({ url, body });
      if (url.endsWith("/pipeline")) return new Response(JSON.stringify([{ result: 1 }, { result: "OK" }]));
      const [cmd, key, val] = body as string[];
      if (cmd === "SET") store[key!] = val!;
      return new Response(JSON.stringify({ result: cmd === "GET" ? store[key!] ?? null : "OK" }));
    };
    const kv = new RedisRestKv("https://x.upstash.io/", "tok", fake);
    await kv.set("k", { a: 1 }, { ttlSec: 60 });
    expect(calls[0]).toEqual({ url: "https://x.upstash.io", body: ["SET", "k", '{"a":1}', "EX", "60"] });
    expect(await kv.get("k")).toEqual({ a: 1 });
    await kv.pushCapped("l", "v", 5);
    expect(calls.at(-1)).toEqual({ url: "https://x.upstash.io/pipeline", body: [["LPUSH", "l", "v"], ["LTRIM", "l", "0", "4"]] });
  });
});

describe("council runs survive a restart", () => {
  it("a new council on the same store finds old runs and links to the saved head", async () => {
    const kv = new MemoryKv();
    const make = () => new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: makeMockService(), signerPrivateKey: SIGNER_KEY, kv });
    const before = make();
    const first = await before.run(["NVDA"]);

    const after = make(); // a fresh server instance: nothing in its memory
    expect((await after.get(first.run_id))?.head_hash).toBe(first.head_hash);
    expect((await after.latest())?.run_id).toBe(first.run_id);
    expect((await after.history()).map((h) => h.run_id)).toEqual([first.run_id]);

    const second = await after.run(["NVDA"], { fresh: true });
    expect(second.entries[0]?.prev_hash).toBe(first.head_hash);
    expect((await verifyCouncilRun(second)).valid).toBe(true);
    expect(await after.get("cr_not-a-real-id")).toBeNull();
  });

  it("a broken store never fails a run", async () => {
    const broken = new MemoryKv();
    broken.set = async () => {
      throw new Error("down");
    };
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: makeMockService(), signerPrivateKey: SIGNER_KEY, kv: broken });
    const run = await council.run(["NVDA"]);
    expect((await council.get(run.run_id))?.run_id).toBe(run.run_id);
  });
});
