import React from "react";
import Link from "next/link";

const COLUMNS: { title: string; links: { href: string; label: string; external?: boolean }[] }[] = [
  {
    title: "Check",
    links: [
      { href: "/#council", label: "Stock token council" },
      { href: "/#guardrail", label: "Pre-trade guardrail" },
      { href: "/check", label: "Rug check any token" },
      { href: "/#markets", label: "Market radar" },
    ],
  },
  {
    title: "Use",
    links: [
      { href: "/chat", label: "Chat with the agents" },
      { href: "/agent", label: "Your watch agent" },
      { href: "/#record", label: "Verify a run" },
      { href: "/stats", label: "Live usage" },
    ],
  },
  {
    title: "For agents",
    links: [
      { href: "/#for-agents", label: "Connect over MCP" },
      { href: "/openapi.json", label: "OpenAPI spec", external: true },
      { href: "/llms.txt", label: "llms.txt", external: true },
      { href: "/v1/health", label: "System status", external: true },
    ],
  },
];

export function Footer() {
  return (
    <footer className="mx-auto mt-16 w-full max-w-[1260px] px-4 pb-10 sm:px-6 lg:px-8">
      <div className="border-t border-border pt-10">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="space-y-4 md:col-span-5">
            <Link href="/" className="inline-flex items-center gap-2.5" aria-label="nort home">
              <span className="flex size-8 items-center justify-center rounded-[9px] border border-border-strong bg-card">
                <svg viewBox="0 0 32 32" className="size-[22px]" fill="none" aria-hidden="true">
                  <path d="M7.5 24.5V8.25L21.5 23.75V14.25" stroke="currentColor" strokeWidth="3.1" strokeLinecap="square" />
                  <path d="M21.5 5.5L23.15 9.35L27 11L23.15 12.65L21.5 16.5L19.85 12.65L16 11L19.85 9.35L21.5 5.5Z" fill="#19D38F" />
                </svg>
              </span>
              <span className="font-display text-[20px] font-semibold tracking-[-0.04em]">
                nort<span className="text-emerald-accent">.</span>
              </span>
            </Link>
            <p className="max-w-sm text-[14px] leading-relaxed text-muted-foreground">
              Your agent&apos;s second opinion. A council of agents checks a trade before it happens, gives one plain
              answer, signs it and anchors it on Solana.
            </p>
            <p className="font-mono text-[11.5px] text-muted-foreground">
              Built on the CoinGecko API · read-only, never holds funds · not financial advice
            </p>
          </div>
          {COLUMNS.map((col) => (
            <div key={col.title} className="space-y-3 md:col-span-2 md:last:col-span-3">
              <div className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-emerald-accent">{col.title}</div>
              <ul className="space-y-2 text-[13.5px] text-muted-foreground">
                {col.links.map((l) => (
                  <li key={l.href}>
                    {l.external ? (
                      <a href={l.href} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-foreground">
                        {l.label}
                      </a>
                    ) : (
                      <Link href={l.href} className="transition-colors hover:text-foreground">
                        {l.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 font-mono text-[11.5px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} nort</span>
          <span>signed EIP-712 · hash-chained · anchored on Solana</span>
        </div>
      </div>
    </footer>
  );
}
