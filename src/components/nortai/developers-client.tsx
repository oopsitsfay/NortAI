"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  Wallet,
} from "lucide-react";
import {
  getAuthBearer,
  nortaiApi,
  setAuthBearer,
  type TiersResponse,
} from "@/lib/nortai-client";
import { cn } from "@/lib/utils";
import { NortAIFeeLoopDiagram } from "./diagrams";
import { StatusBadge } from "./status-badge";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    };
  }
}

export function DevelopersClient({ signer }: { signer: string }) {
  const [origin, setOrigin] = useState("https://nortai.vercel.app");
  const [tiers, setTiers] = useState<TiersResponse | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const [walletBusy, setWalletBusy] = useState(false);
  const [walletStatus, setWalletStatus] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [hasBearer, setHasBearer] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
      setHasBearer(Boolean(getAuthBearer()));
    }
    nortaiApi.getTiers().then(setTiers).catch(() => {});
  }, []);

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      // ignore
    }
  };

  const connectWalletAndVerify = async () => {
    setWalletError(null);
    setWalletStatus(null);
    if (typeof window === "undefined" || !window.ethereum) {
      setWalletError(
        "No injected EVM wallet detected (MetaMask / Rabby). You can still call POST /v1/auth/nonce and POST /v1/auth/verify directly from any agent or script.",
      );
      return;
    }

    setWalletBusy(true);
    try {
      const accounts = (await window.ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];
      const address = accounts[0];
      if (!address) throw new Error("No wallet account selected.");

      const challenge = await nortaiApi.requestNonce(address);
      const signature = (await window.ethereum.request({
        method: "personal_sign",
        params: [challenge.message, address],
      })) as string;

      const verified = await nortaiApi.verifyWallet(address, signature);
      setAuthBearer(verified.token);
      setHasBearer(true);
      setWalletStatus(
        `Verified ${address.slice(0, 8)}…${address.slice(-4)} · Resolved tier: ${verified.tier.toUpperCase()}`,
      );
      const refreshed = await nortaiApi.getTiers();
      setTiers(refreshed);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : String(err));
    } finally {
      setWalletBusy(false);
    }
  };

  const clearSession = async () => {
    setAuthBearer(null);
    setHasBearer(false);
    setWalletStatus(null);
    const refreshed = await nortaiApi.getTiers().catch(() => null);
    if (refreshed) setTiers(refreshed);
  };

  const snippets = [
    {
      id: "curl",
      title: "REST API (curl)",
      code: `curl -s ${origin}/v1/assets/GOOGL/state | jq '{identity: .asset_identity.status, session: .session.end_user_clock.name, signals: [.signals[] | {id, status}], hash: .evidence.content_hash}'`,
    },
    {
      id: "cli",
      title: "Zero-Trust On-Chain CLI Verify",
      code: `curl -sf ${origin}/v1/assets/GOOGL/state | npm run verify -- - --onchain --expected-signer ${signer || "0xef798856DD386654Ad74181d981FDB644Dc4FE29"}`,
    },
    {
      id: "ts",
      title: "TypeScript / Agent Fetch + Verify",
      code: `const res = await fetch("${origin}/v1/assets/GOOGL/state");
const pkg = await res.json();
const check = await fetch("${origin}/v1/verify", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ evidence: pkg, onchain: true })
}).then((r) => r.json());
console.log(check.valid, pkg.signals);`,
    },
    {
      id: "mcp",
      title: "MCP Server Config (Claude / Cursor)",
      code: JSON.stringify(
        {
          mcpServers: {
            nortai: { command: "npx", args: ["tsx", "src/mcp/server.ts"] },
          },
        },
        null,
        2,
      ),
    },
  ];

  return (
    <main className="mx-auto max-w-[1220px] px-4 pt-5 pb-12 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-[28px] p-5 sm:p-7 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            API, MCP &amp; Non-Custodial Utility
          </div>
          <h1 className="mt-1.5 text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px]">
            Developers &amp; $NORT Utility<span className="text-emerald-accent">.</span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14.5px] text-muted-foreground">
            CORS-enabled read-only REST API, Model Context Protocol stdio
            server, standalone CLI verifier, and hold-to-access tier auth via
            live <span className="font-mono text-foreground">ERC20.balanceOf()</span> on
            Robinhood Chain (4663).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={walletBusy}
            onClick={connectWalletAndVerify}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-[13.5px] font-medium text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
          >
            {walletBusy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Wallet className="size-4" />
            )}
            Verify Wallet (EIP-191)
          </button>
          {hasBearer && (
            <button
              type="button"
              onClick={clearSession}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card/85 px-4 text-[13px] text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <LogOut className="size-3.5" />
              Sign Out
            </button>
          )}
        </div>
      </div>

      {walletStatus && (
        <div className="rounded-xl border border-emerald-border bg-emerald-soft px-4 py-3 font-mono text-[12.5px] text-emerald-accent">
          {walletStatus}
        </div>
      )}
      {walletError && (
        <div className="rounded-xl border border-amber-border bg-amber-soft px-4 py-3 text-[13px] text-amber-accent">
          {walletError}
        </div>
      )}

      {/* Agent & Protocol Endpoints */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[16px] font-semibold tracking-tight text-foreground">
            Agent &amp; Protocol Endpoints
          </h2>
          <span className="text-[12.5px] text-muted-foreground">
            Structured endpoints read automatically by AI agents, SDKs, and trading bots.
          </span>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              path: "/openapi.json",
              title: "OpenAPI 3.1 Schema",
              sub: "Typed REST contract for SDKs & agents",
            },
            {
              path: "/llms.txt",
              title: "AI Agent Manifest",
              sub: "Auto-discovery guide for Claude / GPT",
            },
            {
              path: "/v1/health",
              title: "Live Signer & Status",
              sub: `EIP-712: ${signer ? `${signer.slice(0, 10)}…${signer.slice(-4)}` : "live"}`,
            },
            {
              path: "/v1/session",
              title: "Live Session Clocks",
              sub: "Robinhood + Chainlink + CET/CEST",
            },
          ].map((item) => (
            <a
              key={item.path}
              href={item.path}
              target="_blank"
              rel="noopener noreferrer"
              className="card-elevated rounded-xl p-4 hover:border-border-strong transition-colors group"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[12.5px] font-semibold text-emerald-accent">
                  {item.path}
                </span>
                <ArrowUpRight className="size-3.5 text-muted-foreground group-hover:text-foreground transition-colors" />
              </div>
              <div className="mt-2 text-[14px] font-semibold text-foreground">
                {item.title}
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">
                {item.sub}
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* Code Quickstarts */}
      <section className="space-y-4">
        <h2 className="text-[20px] font-semibold tracking-tight text-foreground">
          Quickstart Snippets
        </h2>
        <div className="grid gap-5 lg:grid-cols-2">
          {snippets.map((s) => (
            <div
              key={s.id}
              className="card-elevated rounded-xl overflow-hidden flex flex-col min-w-0 max-w-full"
            >
              <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5 gap-2">
                <span className="text-[13px] font-semibold text-foreground truncate">
                  {s.title}
                </span>
                <button
                  type="button"
                  onClick={() => copy(s.id, s.code)}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-border bg-card px-2.5 font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {copied === s.id ? (
                    <>
                      <Check className="size-3 text-emerald-accent" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="size-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <div className="w-full max-w-full overflow-x-auto flex-1">
                <pre className="p-4 font-mono text-[12px] leading-relaxed text-foreground whitespace-pre">
                  <code>{s.code}</code>
                </pre>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Non-Custodial Hold-to-Access Utility Tiers */}
      <section className="card-elevated rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-foreground">
              Non-Custodial Hold-to-Access Tiers (${tiers?.token_symbol ?? "NORT"})
            </h2>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              {tiers
                ? tiers.mode === "active"
                  ? `Active caller tier: ${(tiers.caller?.tier ?? "free").toUpperCase()} · Verified via live ERC-20 balanceOf()`
                  : `Public access open today · Active caller tier: ${(tiers.caller?.tier ?? "free").toUpperCase()} · $NORT contract activation ready`
                : "Loading live tier policy…"}
            </p>
          </div>
          <StatusBadge tone="emerald" dot>
            {tiers?.mode === "active"
              ? "LIVE ON-CHAIN GATING"
              : "OPEN ACCESS · $NORT READY"}
          </StatusBadge>
        </div>

        <div className="grid divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
          {(tiers?.tiers ?? []).map((t) => {
            const isActive = (tiers?.caller?.tier ?? "free") === t.id;
            return (
              <div
                key={t.id}
                className={cn(
                  "p-5 space-y-3",
                  isActive && "bg-emerald-soft/35",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-semibold text-foreground">
                    {t.label}
                  </span>
                  {isActive && (
                    <StatusBadge tone="emerald">ACTIVE</StatusBadge>
                  )}
                </div>
                <div className="font-mono text-[20px] font-semibold text-foreground tabular-nums">
                  {Number(t.min_tokens).toLocaleString()}{" "}
                  <span className="text-[13px] font-medium text-emerald-accent">
                    ${tiers?.token_symbol ?? "NORT"}
                  </span>
                </div>
                <ul className="space-y-1.5 font-mono text-[12px] text-muted-foreground">
                  <li>Rate limit: {t.rate_limit_per_min} req/min</li>
                  <li>Bulk query cap: {t.max_bulk_assets} tokens</li>
                  <li>Alerts: {t.alerts_access}</li>
                  <li>OffRouter quota: {t.weekly_explain_quota}/week</li>
                  <li>x402 USDG discount: {t.x402_discount_pct}%</li>
                </ul>
                <p className="text-[12.5px] leading-relaxed text-muted-foreground pt-1">
                  {t.description}
                </p>
              </div>
            );
          })}
        </div>

        <div className="border-t border-border bg-surface/60 px-5 py-4 text-[13px] leading-relaxed text-muted-foreground flex items-start gap-2.5">
          <KeyRound className="size-4 shrink-0 text-emerald-accent mt-0.5" />
          <div>
            <strong className="text-foreground">Fee-to-Infrastructure Loop:</strong>{" "}
            Holding <span className="font-mono text-foreground">$NORT</span> grants
            higher throughput via signed EIP-191 messages and live{" "}
            <span className="font-mono text-foreground">balanceOf()</span> reads
            (zero staking lockup, zero custody). Protocol fees transparently
            fund dedicated archive RPCs, OffRouter confidential GPU enclave
            allowances (<span className="font-mono text-foreground">locksley-27b</span>),
            hardware-attested TEE signing, and new RWA adapters — never promised
            as yield or dividends.
          </div>
        </div>
      </section>

      {/* Non-Custodial Fee-to-Infrastructure Schematic */}
      <section className="space-y-3">
        <div>
          <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Economic &amp; Compute Flywheel
          </div>
          <h2 className="mt-1 text-[20px] font-semibold tracking-tight text-foreground">
            How $NORT Utility Funds Verifiable Compute
          </h2>
        </div>
        <NortAIFeeLoopDiagram />
      </section>
    </main>
  );
}
