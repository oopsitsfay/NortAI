import React from "react";
import Link from "next/link";
import { Check } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface/60">
      <div className="mx-auto max-w-[1280px] px-5 py-12 sm:px-8">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex size-7 items-center justify-center rounded-md bg-foreground text-background">
                <Check className="size-3.5 stroke-[2.8] text-emerald-accent" />
              </span>
              <span className="text-[15px] font-semibold tracking-[-0.02em]">
                NortAI
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                · Chain ID 4663
              </span>
            </div>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
              Read-only, session-aware proof and signal infrastructure for Stock
              Tokens on Robinhood Chain. Every package is canonicalised (RFC
              8785), EIP-712 signed, and re-verifiable on-chain.
            </p>
            <p className="font-mono text-[11px] text-muted-foreground">
              Strictly read-only · Zero custody · Not financial advice
            </p>
          </div>

          <div className="md:col-span-2 space-y-2.5">
            <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Application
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
              Machine Discovery
            </div>
            <ul className="space-y-2 font-mono text-[12.5px] text-muted-foreground">
              <li>
                <a href="/openapi.json" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">
                  /openapi.json
                </a>
              </li>
              <li>
                <a href="/llms.txt" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">
                  /llms.txt
                </a>
              </li>
              <li>
                <a href="/v1/health" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">
                  /v1/health
                </a>
              </li>
              <li>
                <a href="/v1/session" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">
                  /v1/session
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
              <li>EIP-712 typed signature domain: <span className="font-mono text-foreground">NortAI</span></li>
              <li>Block-pinned Multicall3 state anchor</li>
              <li>Exact 18-decimal BigInt normalisation</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between font-mono text-[11.5px] text-muted-foreground">
          <span>NortAI · Agent-Readable Financial Infrastructure</span>
          <span>Schema: agent-evidence/asset-state@0.1</span>
        </div>
      </div>
    </footer>
  );
}
