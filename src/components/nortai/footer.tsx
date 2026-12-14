"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NortAIMark } from "./brand-mark";

// On the home page (the agent council) the footer speaks about the council and links to its sections;
// the Robinhood Chain tools keep their own footer text and links.
const COUNCIL_LINKS = [
  { href: "/#brief", label: "nortAI's brief" },
  { href: "/#markets", label: "Gainers, losers & memes" },
  { href: "/#pools", label: "Hot Solana pools" },
  { href: "/#council", label: "Stock token council" },
];
const TOOL_LINKS = [
  { href: "/explorer", label: "Proof Explorer" },
  { href: "/alerts", label: "Live Alerts" },
  { href: "/verify", label: "Verify Any Proof" },
  { href: "/developers", label: "Developers & $NORT" },
];

export function Footer() {
  const home = usePathname() === "/";
  const links = home ? COUNCIL_LINKS : TOOL_LINKS;
  return (
    <footer className="mx-auto w-full max-w-[1220px] px-4 pb-8 pt-2 sm:px-6 lg:px-8">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 lg:p-10">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <NortAIMark size="sm" />
              <span className="text-[15.5px] font-semibold tracking-[-0.025em]">
                NortAI<span className="text-emerald-accent">.</span>
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                · {home ? "Agent council" : "Chain ID 4663"}
              </span>
            </div>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
              {home
                ? "Five agents read CoinGecko's market and on-chain data: top movers, meme coins, hot Solana pools and stock tokens. Every stock token check is hashed, chained and EIP-712 signed."
                : "Session-aware market intelligence and cryptographic proof infrastructure for Stock Tokens on Robinhood Chain. Every package is canonicalised (RFC 8785), EIP-712 signed, and re-verifiable on-chain."}
            </p>
            <p className="font-mono text-[11px] text-muted-foreground">
              Non-custodial &amp; read-only · Not financial advice
            </p>
          </div>

          <div className="md:col-span-2 space-y-2.5">
            <div className="type-eyebrow">
              Platform
            </div>
            <ul className="space-y-2 text-[13.5px] text-muted-foreground">
              {links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="hover:text-foreground transition-colors">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2.5">
            <div className="type-eyebrow">
              API &amp; Agent Docs
            </div>
            <ul className="space-y-2 text-[13px] text-muted-foreground">
              <li>
                <a
                  href="/openapi.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-foreground transition-colors"
                >
                  OpenAPI 3.1 Spec
                </a>
              </li>
              <li>
                <a
                  href="/llms.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-foreground transition-colors"
                >
                  AI Agent Manifest
                </a>
              </li>
              <li>
                <a
                  href="/v1/health"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-foreground transition-colors"
                >
                  Live System Status
                </a>
              </li>
              <li>
                <a
                  href="/v1/session"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-foreground transition-colors"
                >
                  Session Clock JSON
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <div className="type-eyebrow">
              Proof Guarantees
            </div>
            <ul className="space-y-2 text-[13px] text-muted-foreground">
              <li>RFC 8785 deterministic JSON hash</li>
              <li>
                EIP-712 domain:{" "}
                <span className="font-mono text-foreground">NortAI</span>
              </li>
              <li>Block-pinned Multicall3 state anchor</li>
              <li>Exact 18-decimal BigInt normalisation</li>
            </ul>
          </div>
        </div>

        <div className="pill-bar mt-8 flex-col items-start sm:flex-row sm:items-center">
          <span className="text-muted-foreground">
            © {new Date().getFullYear()} NortAI · Verifiable Financial Infrastructure
          </span>
          <span className="text-foreground">
            agent-evidence/asset-state@0.1
          </span>
        </div>
      </div>
    </footer>
  );
}
