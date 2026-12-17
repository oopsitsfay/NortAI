import { describe, expect, it } from "vitest";
import { StockTokenCouncil } from "../src/council/council.js";
import { verifyCouncilRun } from "../src/council/record.js";
import { createKvFromEnv, MemoryKv, RedisRestKv, RedisUrlKv } from "../src/store/kv.js";
import { makeCoinGeckoClient } from "./fixtures/coingecko-fixture.js";
import { makeMockService, SIGNER_KEY } from "./fixtures/mock-service.js";

describe("KV store", () => {
  it("uses REDIS_URL when no REST store is set", () => {
    expect(createKvFromEnv({ REDIS_URL: "redis://default:p@x.redis.cloud:6379" })).toBeInstanceOf(RedisUrlKv);
    expect(createKvFromEnv({ REDIS_URL: "https://not-redis" }).kind).toBe("memory");
    expect(createKvFromEnv({ REDIS_URL: "redis://x", KV_REST_API_URL: "https://x.upstash.io", KV_REST_API_TOKEN: "t" })).toBeInstanceOf(RedisRestKv);
  });

  it("stores JSON, TTLs and capped lists over a REDIS_URL connection, connecting once", async () => {
    const values = new Map<string, string>();
    const lists = new Map<string, string[]>();
    const setOpts: unknown[] = [];
    const hashes = new Map<string, Record<string, string>>();
    const sets = new Map<string, Set<string>>();
    let connects = 0;
    const kv = new RedisUrlKv("redis://x", async () => {
      connects++;
      return {
        get: async (k: string) => values.get(k) ?? null,
        set: async (k: string, v: string, o?: { EX: number }) => {
          values.set(k, v);
          setOpts.push(o);
        },
        lRange: async (k: string, a: number, b: number) => (lists.get(k) ?? []).slice(a, b + 1),
        multi() {
          const ops: (() => void)[] = [];
          return {
            lPush: (k: string, v: string) => ops.push(() => lists.set(k, [v, ...(lists.get(k) ?? [])])),
            lTrim: (k: string, a: number, b: number) => ops.push(() => lists.set(k, (lists.get(k) ?? []).slice(a, b + 1))),
            exec: async () => ops.forEach((o) => o()),
          };
        },
        hIncrBy: async (k: string, f: string, by: number) => {
          const h = hashes.get(k) ?? {};
          h[f] = String(Number(h[f] ?? 0) + by);
          hashes.set(k, h);
        },
        hGetAll: async (k: string) => hashes.get(k) ?? {},
        pfAdd: async (k: string, m: string) => {
          const s = sets.get(k) ?? new Set<string>();
          s.add(m);
          sets.set(k, s);
        },
        pfCount: async (k: string) => sets.get(k)?.size ?? 0,
        expire: async () => 1,
      };
    });
    await kv.set("a", { n: 1 }, { ttlSec: 60 });
    expect(await kv.get("a")).toEqual({ n: 1 });
    expect(await kv.get("missing")).toBeNull();
    expect(setOpts).toEqual([{ EX: 60 }]);
    for (const v of ["1", "2", "3"]) await kv.pushCapped("l", v, 2);
    expect(await kv.list("l", 10)).toEqual(["3", "2"]);
    await kv.hincr("h", "a");
    await kv.hincr("h", "a", 2);
    expect(await kv.hgetall("h")).toEqual({ a: 3 });
    await kv.addUnique("u", "x");
    await kv.addUnique("u", "x", { ttlSec: 10 });
    await kv.addUnique("u", "y");
    expect(await kv.countUnique("u")).toBe(2);
    expect(connects).toBe(1);
  });

  it("retries the REDIS_URL connection after a failure", async () => {
    let tries = 0;
    const kv = new RedisUrlKv("redis://x", async () => {
      tries++;
      if (tries === 1) throw new Error("down");
      return { get: async () => JSON.stringify(7), set: async () => {}, lRange: async () => [], multi: () => ({ lPush() {}, lTrim() {}, exec: async () => {} }),
        hIncrBy: async () => 0,
        hGetAll: async () => ({}),
        pfAdd: async () => 0,
        pfCount: async () => 0,
        expire: async () => 0,
      };
    });
    await expect(kv.get("k")).rejects.toThrow("down");
    expect(await kv.get("k")).toBe(7);
  });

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

describe("council chain across instances", () => {
  it("links concurrent runs from two instances into one chain, never forking", async () => {
    const kv = new MemoryKv();
    const make = () => new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: makeMockService(), signerPrivateKey: SIGNER_KEY, kv });
    const a = make();
    const b = make();
    const runs = await Promise.all([
      a.run(["NVDA"], { fresh: true }),
      b.run(["NVDA"], { fresh: true }),
      a.run(["TSLA"], { fresh: true }),
      b.run(["TSLA"], { fresh: true }),
    ]);
    const prevs = runs.map((r) => (r.entries[0]?.payload as { prev_run_head: string | null }).prev_run_head);
    // Every parent is used once: no two runs share a parent.
    expect(new Set(prevs).size).toBe(runs.length);
    // Exactly one run starts the chain, and every other run links to another run in the set.
    const heads = new Set(runs.map((r) => r.head_hash));
    expect(prevs.filter((p) => p === null)).toHaveLength(1);
    expect(prevs.filter((p) => p !== null).every((p) => heads.has(p!))).toBe(true);
    for (const r of runs) expect((await verifyCouncilRun(r)).valid).toBe(true);
    // The saved head is the end of the chain: no run links to it.
    const head = await kv.get<{ head_hash: string }>("nortai:council:head");
    expect(prevs).not.toContain(head?.head_hash);
  });

  it("still seals when the store can't claim the link", async () => {
    const kv = new MemoryKv();
    kv.setIfAbsent = async () => {
      throw new Error("down");
    };
    const council = new StockTokenCouncil({ coingecko: makeCoinGeckoClient(), evidence: makeMockService(), signerPrivateKey: SIGNER_KEY, kv });
    const run = await council.run(["NVDA"], { fresh: true });
    expect((await verifyCouncilRun(run)).valid).toBe(true);
  });
});
