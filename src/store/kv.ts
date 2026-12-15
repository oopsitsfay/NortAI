// Small key-value store for what must outlive one server instance: council runs and the record's chain head.
// On Vercel, add a Redis database from the Marketplace (Upstash) and it sets KV_REST_API_URL and
// KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN). A Redis database that sets REDIS_URL
// (redis:// or rediss://) works too. Without either, everything is kept in memory and is lost when the server
// restarts. Values are JSON.

export interface KvStore {
  /** "redis" when runs survive restarts, "memory" when they don't. */
  readonly kind: "redis" | "memory";
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: { ttlSec?: number }): Promise<void>;
  /** Adds to the front of a list and keeps only the first `max` items. */
  pushCapped(key: string, value: string, max: number): Promise<void>;
  /** The first `count` items of a list, newest first. */
  list(key: string, count: number): Promise<string[]>;
}

export class MemoryKv implements KvStore {
  readonly kind = "memory" as const;
  private readonly values = new Map<string, { json: string; expiresAt: number | null }>();
  private readonly lists = new Map<string, string[]>();

  async get<T>(key: string): Promise<T | null> {
    const v = this.values.get(key);
    if (!v) return null;
    if (v.expiresAt !== null && Date.now() > v.expiresAt) {
      this.values.delete(key);
      return null;
    }
    return JSON.parse(v.json) as T;
  }

  async set(key: string, value: unknown, opts: { ttlSec?: number } = {}): Promise<void> {
    this.values.set(key, { json: JSON.stringify(value), expiresAt: opts.ttlSec ? Date.now() + opts.ttlSec * 1000 : null });
  }

  async pushCapped(key: string, value: string, max: number): Promise<void> {
    const l = [value, ...(this.lists.get(key) ?? [])].slice(0, max);
    this.lists.set(key, l);
  }

  async list(key: string, count: number): Promise<string[]> {
    return (this.lists.get(key) ?? []).slice(0, count);
  }
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Redis over Upstash's REST API: plain HTTPS, no extra dependency, works on serverless. */
export class RedisRestKv implements KvStore {
  readonly kind = "redis" as const;
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  private async cmd<T>(args: (string | number)[]): Promise<T> {
    const res = await this.fetchImpl(this.url.replace(/\/+$/, ""), {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args.map(String)),
      signal: AbortSignal.timeout(5000),
    });
    const json = (await res.json().catch(() => ({}))) as { result?: T; error?: string };
    if (!res.ok || json.error) throw new Error(`Redis ${String(args[0])} failed: ${json.error ?? `HTTP ${res.status}`}`);
    return json.result as T;
  }

  private async pipeline(cmds: (string | number)[][]): Promise<void> {
    const res = await this.fetchImpl(`${this.url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(cmds.map((c) => c.map(String))),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Redis pipeline failed: HTTP ${res.status}`);
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.cmd<string | null>(["GET", key]);
    return raw === null || raw === undefined ? null : (JSON.parse(raw) as T);
  }

  async set(key: string, value: unknown, opts: { ttlSec?: number } = {}): Promise<void> {
    const args: (string | number)[] = ["SET", key, JSON.stringify(value)];
    if (opts.ttlSec) args.push("EX", Math.ceil(opts.ttlSec));
    await this.cmd(args);
  }

  async pushCapped(key: string, value: string, max: number): Promise<void> {
    await this.pipeline([
      ["LPUSH", key, value],
      ["LTRIM", key, 0, max - 1],
    ]);
  }

  async list(key: string, count: number): Promise<string[]> {
    return (await this.cmd<string[]>(["LRANGE", key, 0, count - 1])) ?? [];
  }
}

type RedisClient = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, opts?: { EX: number }): Promise<unknown>;
  lRange(key: string, start: number, stop: number): Promise<string[]>;
  multi(): { lPush(key: string, value: string): unknown; lTrim(key: string, start: number, stop: number): unknown; exec(): Promise<unknown> };
};

/** Redis over its own protocol, from a redis:// or rediss:// URL. One connection per server instance, opened on first use. */
export class RedisUrlKv implements KvStore {
  readonly kind = "redis" as const;
  private client: Promise<RedisClient> | null = null;
  constructor(
    private readonly url: string,
    private readonly connect: (url: string) => Promise<RedisClient> = connectRedis,
  ) {}

  private conn(): Promise<RedisClient> {
    this.client ??= this.connect(this.url).catch((err) => {
      this.client = null; // try again on the next call
      throw err;
    });
    return this.client;
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await (await this.conn()).get(key);
    return raw === null || raw === undefined ? null : (JSON.parse(raw) as T);
  }

  async set(key: string, value: unknown, opts: { ttlSec?: number } = {}): Promise<void> {
    const c = await this.conn();
    await c.set(key, JSON.stringify(value), opts.ttlSec ? { EX: Math.ceil(opts.ttlSec) } : undefined);
  }

  async pushCapped(key: string, value: string, max: number): Promise<void> {
    const m = (await this.conn()).multi();
    m.lPush(key, value);
    m.lTrim(key, 0, max - 1);
    await m.exec();
  }

  async list(key: string, count: number): Promise<string[]> {
    return (await (await this.conn()).lRange(key, 0, count - 1)) ?? [];
  }
}

async function connectRedis(url: string): Promise<RedisClient> {
  const { createClient } = await import("redis");
  const client = createClient({ url, socket: { connectTimeout: 5000 } });
  client.on("error", (err: unknown) => console.warn(`[nortai] Redis: ${err instanceof Error ? err.message : String(err)}`));
  await client.connect();
  return client as unknown as RedisClient;
}

/** Picks Redis when its REST URL and token, or a REDIS_URL, are set; otherwise memory. */
export function createKvFromEnv(env: Record<string, string | undefined> = process.env): KvStore {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return new RedisRestKv(url, token);
  const redisUrl = env.REDIS_URL?.trim();
  if (redisUrl && /^rediss?:\/\//.test(redisUrl)) return new RedisUrlKv(redisUrl);
  return new MemoryKv();
}
