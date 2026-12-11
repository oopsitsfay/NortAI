import React from "react";
import Link from "next/link";
import { NortAIMark } from "./brand-mark";

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface/60">
      <div className="mx-auto max-w-[1280px] px-5 py-12 sm:px-8">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <NortAIMark size="sm" />
              <span className="text-[15.5px] font-semibold tracking-[-0.025em]">
                NortAI
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                · Chain ID 4663
              </span>
            </div>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
              Session-aware market intelligence and cryptographic proof
              infrastructure for Stock Tokens on Robinhood Chain. Every package
              is canonicalised (RFC 8785), EIP-712 signed, and re-verifiable
              on-chain.
            </p>
            <p className="font-mono text-[11px] text-muted-foreground">
              Non-custodial &amp; read-only · Not financial advice
            </p>
          </div>

          <div className="md:col-span-2 space-y-2.5">
            <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Platform
            </div>
            <ul className="space-y-2 text-[13.5px] text-muted-foreground">
              <li>
                <Link href="/explorer" className="hover:text-foreground transition-colors">
                  Proof Explorer
                </Link>
              </li>
              <li>
                <Link href="/alerts" className="hover:text-foreground transition-colors">
                  Live Alerts
                </Link>
              </li>
              <li>
                <Link href="/verify" className="hover:text-foreground transition-colors">
                  Verify Any Proof
                </Link>
              </li>
              <li>
                <Link href="/developers" className="hover:text-foreground transition-colors">
                  Developers &amp; $NORT
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2.5">
            <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              API &amp; Agent Docs
            </div>
            <ul className="space-y-2 text-[13px] text-muted-foreground">
              <li>
                <a href="/openapi.json" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">
                  OpenAPI 3.1 Spec
                </a>
              </li>
              <li>
                <a href="/llms.txt" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">
                  AI Agent Manifest
                </a>
              </li>
              <li>
                <a href="/v1/health" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">
                  Live System Status
                </a>
              </li>
              <li>
                <a href="/v1/session" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">
                  Session Clock JSON
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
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

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between font-mono text-[11.5px] text-muted-foreground">
          <span>© {new Date().getFullYear()} NortAI · Verifiable Financial Infrastructure</span>
          <span>Schema: agent-evidence/asset-state@0.1</span>
        </div>
      </div>
    </footer>
  );
}
