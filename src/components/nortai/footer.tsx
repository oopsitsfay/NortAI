import React from "react";
import Link from "next/link";
import { NortAIMark } from "./brand-mark";

const COUNCIL_LINKS = [
  { href: "/#council", label: "Stock token council" },
  { href: "/#record", label: "Verify a run" },
  { href: "/#brief", label: "nortAI's brief" },
  { href: "/#markets", label: "Gainers, losers & memes" },
  { href: "/#pools", label: "Hot Solana pools" },
  { href: "/check", label: "Rug check any token" },
  { href: "/chat", label: "Chat with the agents" },
  { href: "/agent", label: "Your watch agent" },
  { href: "/stats", label: "Live usage" },
];

export function Footer() {
  const links = COUNCIL_LINKS;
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
                · Agent council
              </span>
            </div>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
              Five agents check tokenized stocks against the real stock, aware of the market session, and sign
              every answer into a record anyone can re-check. Built on CoinGecko&apos;s market and on-chain data.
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
                  href="/v1/markets"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-foreground transition-colors"
                >
                  Market Radar JSON
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <div className="type-eyebrow">
              Record Guarantees
            </div>
            <ul className="space-y-2 text-[13px] text-muted-foreground">
              <li>Hash-chained council record</li>
              <li>
                EIP-712 signed:{" "}
                <span className="font-mono text-foreground">NortAI</span>
              </li>
              <li>Re-run and checked on verify</li>
              <li>Rule-based verdicts, AI only rewords</li>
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
