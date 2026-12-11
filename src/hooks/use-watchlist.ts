"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "nortai-watchlist-v1";
const DEFAULT_WATCHLIST = ["GOOGL", "NVDA", "TSLA", "ANT"];

export function useWatchlist() {
  const [symbols, setSymbols] = useState<string[]>(DEFAULT_WATCHLIST);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const clean = parsed
            .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
            .map((x) => x.trim().toUpperCase());
          if (clean.length > 0) setSymbols(Array.from(new Set(clean)));
        }
      }
    } catch {
      // keep defaults
    } finally {
      setHydrated(true);
    }
  }, []);

  const persist = useCallback((next: string[]) => {
    setSymbols(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const toggle = useCallback(
    (symbol: string) => {
      const norm = symbol.trim().toUpperCase();
      if (!norm) return;
      const exists = symbols.includes(norm);
      const next = exists
        ? symbols.filter((s) => s !== norm)
        : [norm, ...symbols];
      persist(next);
    },
    [symbols, persist],
  );

  const isPinned = useCallback(
    (symbol: string | null | undefined) =>
      Boolean(symbol && symbols.includes(symbol.trim().toUpperCase())),
    [symbols],
  );

  return { symbols, hydrated, toggle, isPinned };
}
