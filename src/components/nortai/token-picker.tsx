"use client";

// Search across every stock token live on Solana (CoinGecko's xStocks category), busiest first.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { StockTokenListing } from "@/council/council";
import { nortaiApi } from "@/lib/nortai-client";
import { cn } from "@/lib/utils";

let cached: Promise<StockTokenListing[]> | null = null;

/** Loads the token list once per page. */
export function useStockTokens(): StockTokenListing[] {
  const [tokens, setTokens] = useState<StockTokenListing[]>([]);
  useEffect(() => {
    cached ??= nortaiApi.getStockTokens().then(
      (r) => r.tokens,
      () => {
        cached = null;
        return [];
      },
    );
    let live = true;
    void cached.then((t) => live && setTokens(t));
    return () => {
      live = false;
    };
  }, []);
  return tokens;
}

function fmtVol(v: number | null): string {
  if (v === null) return "–";
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${Math.round(v / 1e3)}k`;
  return `$${Math.round(v)}`;
}

export function TokenSearch({
  tokens,
  onPick,
  exclude = [],
  placeholder = "Search 100+ stock tokens…",
  autoFocus = false,
  onClose,
  className,
}: {
  tokens: StockTokenListing[];
  onPick: (ticker: string) => void;
  exclude?: string[];
  placeholder?: string;
  autoFocus?: boolean;
  onClose?: () => void;
  className?: string;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(autoFocus);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/^\$/, "");
    const pool = tokens.filter((t) => !exclude.includes(t.ticker));
    if (!needle) return pool.slice(0, 8);
    const starts = pool.filter((t) => t.ticker.toLowerCase().startsWith(needle) || t.token.toLowerCase().startsWith(needle));
    const rest = pool.filter((t) => !starts.includes(t) && (t.name.toLowerCase().includes(needle) || t.ticker.toLowerCase().includes(needle)));
    return [...starts, ...rest].slice(0, 8);
  }, [q, tokens, exclude]);

  // Close when focus or a click leaves the box.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        onClose?.();
      }
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open, onClose]);

  const pick = (t: StockTokenListing) => {
    onPick(t.ticker);
    setQ("");
    setOpen(false);
    onClose?.();
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <div className="flex h-9 items-center gap-2 rounded-lg border border-border-strong bg-card px-2.5 focus-within:ring-2 focus-within:ring-ring">
        <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${listId}-${results[active]!.ticker}` : undefined}
          aria-label="Search stock tokens"
          autoFocus={autoFocus}
          value={q}
          placeholder={tokens.length ? placeholder : "Loading tokens…"}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") (e.preventDefault(), setOpen(true), setActive((i) => Math.min(i + 1, results.length - 1)));
            if (e.key === "ArrowUp") (e.preventDefault(), setActive((i) => Math.max(i - 1, 0)));
            if (e.key === "Enter" && results[active]) (e.preventDefault(), pick(results[active]!));
            if (e.key === "Escape") (setOpen(false), onClose?.());
          }}
          className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>
      {open && results.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Stock tokens"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-[320px] min-w-[260px] overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-xl"
        >
          {results.map((t, i) => (
            <li
              key={t.ticker}
              id={`${listId}-${t.ticker}`}
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => pick(t)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px]",
                i === active ? "bg-muted" : "bg-transparent",
              )}
            >
              <span className="w-[64px] shrink-0 font-mono font-semibold text-foreground">{t.token}</span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{t.name}</span>
              <span className="shrink-0 font-mono text-[11.5px] text-muted-foreground">{fmtVol(t.volume_24h_usd)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
