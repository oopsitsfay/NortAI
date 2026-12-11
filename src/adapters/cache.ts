// Simple in-memory TTL cache with request deduplication.
// Preserves the exact observedAt timestamp so cached reads always declare their real age.

export interface CacheEntry<T> {
  value: T;
  fetchedAtMs: number;
  expiresAtMs: number;
}

export class TtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly inflight = new Map<string, Promise<CacheEntry<T>>>();

  constructor(private readonly ttlMs: number) {}

  get(key: string, nowMs = Date.now()): CacheEntry<T> | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (nowMs < entry.expiresAtMs) return entry;
    return undefined;
  }

  getStale(key: string): CacheEntry<T> | undefined {
    return this.store.get(key);
  }

  set(key: string, value: T, nowMs = Date.now()): CacheEntry<T> {
    const entry: CacheEntry<T> = { value, fetchedAtMs: nowMs, expiresAtMs: nowMs + this.ttlMs };
    this.store.set(key, entry);
    return entry;
  }

  async getOrLoad(key: string, loader: () => Promise<T>, nowMs = Date.now()): Promise<{ entry: CacheEntry<T>; fromCache: boolean }> {
    const fresh = this.get(key, nowMs);
    if (fresh) return { entry: fresh, fromCache: true };
    let pending = this.inflight.get(key);
    if (!pending) {
      pending = loader()
        .then((value) => this.set(key, value, Date.now()))
        .finally(() => {
          this.inflight.delete(key);
        });
      this.inflight.set(key, pending);
    }
    const entry = await pending;
    return { entry, fromCache: false };
  }

  clear(): void {
    this.store.clear();
  }
}
