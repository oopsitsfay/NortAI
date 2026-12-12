"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { VerificationReport } from "@/core/proof";
import type { AssetStateEvidence } from "@/schema/types";
import { nortaiApi, shortHash } from "@/lib/nortai-client";
import { cn } from "@/lib/utils";
import { NortAIProofPipelineDiagram } from "./diagrams";

export function VerifyClient({ defaultSigner }: { defaultSigner: string }) {
  const [jsonInput, setJsonInput] = useState("");
  const [expectedSigner, setExpectedSigner] = useState(defaultSigner);
  const [onchain, setOnchain] = useState(true);
  const [loadingSample, setLoadingSample] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!defaultSigner) {
      nortaiApi
        .getHealth()
        .then((h) => {
          if (h.signer) setExpectedSigner(h.signer);
        })
        .catch(() => {});
    }
  }, [defaultSigner]);

  const loadSample = async (mutate: boolean) => {
    setLoadingSample(true);
    setError(null);
    setReport(null);
    try {
      const pkg = await nortaiApi.getAssetState("GOOGL");
      if (mutate) {
        const obs = pkg.observations.find((o) => o.id === "obs_rhj_price");
        if (obs && obs.value && typeof obs.value === "object") {
          (obs.value as Record<string, unknown>).bid = "999999.00";
        }
      }
      setJsonInput(JSON.stringify(pkg, null, 2));
      const res = await nortaiApi.verifyEvidence(pkg, {
        onchain,
        expectedSigner: expectedSigner.trim() || undefined,
      });
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingSample(false);
    }
  };

  const runVerify = async () => {
    setError(null);
    setReport(null);
    let parsed: AssetStateEvidence;
    try {
      parsed = JSON.parse(jsonInput) as AssetStateEvidence;
    } catch (err) {
      setError(
        `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
      );
      return;
    }
    setVerifying(true);
    try {
      const res = await nortaiApi.verifyEvidence(parsed, {
        onchain,
        expectedSigner: expectedSigner.trim() || undefined,
      });
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <main className="mx-auto max-w-[1220px] px-4 pt-5 pb-12 sm:px-6 lg:px-8 space-y-6">
      <div className="glass-panel rounded-[28px] p-5 sm:p-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Zero-Trust Proof Workbench
          </div>
          <h1 className="mt-1.5 text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px]">
            Verify Any Proof Package<span className="text-emerald-accent">.</span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14.5px] text-muted-foreground">
            Paste any <span className="font-mono text-foreground">AssetStateEvidence</span>{" "}
            JSON package to check its RFC 8785 hash, EIP-712 signature,
            deterministic recomputation, and live Robinhood Chain block anchor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingSample}
            onClick={() => loadSample(false)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card/85 px-4 text-[13px] font-medium text-foreground hover:border-border-strong hover:bg-card transition-colors cursor-pointer"
          >
            {loadingSample ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            Load Live GOOGL Proof
          </button>
          <button
            type="button"
            disabled={loadingSample}
            onClick={() => loadSample(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-crimson-border bg-crimson-soft px-4 text-[13px] font-medium text-crimson-accent hover:bg-crimson-accent/15 transition-colors cursor-pointer"
          >
            <ShieldAlert className="size-3.5" />
            Load &amp; Mutate (Tamper Demo)
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left JSON Input Column */}
        <div className="lg:col-span-6 min-w-0 space-y-4">
          <div className="card-elevated rounded-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5 font-mono text-[11.5px] text-muted-foreground">
              <span>SIGNED JSON PAYLOAD</span>
              <span>schema: agent-evidence/asset-state@0.1</span>
            </div>
            <textarea
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder='Paste an AssetStateEvidence JSON package here, or click "Load Live GOOGL Proof" above…'
              rows={16}
              className="w-full resize-y bg-card p-4 font-mono text-[12px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
          </div>

          <div className="card-elevated rounded-xl p-4 space-y-3.5">
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
                Expected EIP-712 Signer (Optional)
              </label>
              <input
                type="text"
                value={expectedSigner}
                onChange={(e) => setExpectedSigner(e.target.value)}
                placeholder="0x…"
                className="h-9 w-full rounded-lg border border-border bg-surface px-3 font-mono text-[12.5px] text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-[13px] text-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onchain}
                  onChange={(e) => setOnchain(e.target.checked)}
                  className="size-4 accent-emerald-600"
                />
                Verify On-Chain Block Hash &amp; Multicall3 Re-Read
              </label>

              <button
                type="button"
                onClick={runVerify}
                disabled={verifying || !jsonInput.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13.5px] font-medium text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {verifying ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ShieldCheck className="size-4" />
                )}
                Verify Package
              </button>
            </div>
          </div>
        </div>

        {/* Right Verification Result Column */}
        <div className="lg:col-span-6 min-w-0 space-y-4">
          {error && (
            <div className="rounded-xl border border-crimson-border bg-crimson-soft p-4 font-mono text-[12.5px] text-crimson-accent">
              {error}
            </div>
          )}

          {report ? (
            <div
              className={cn(
                "rounded-xl border p-5 sm:p-6 space-y-4",
                report.valid
                  ? "border-emerald-border bg-emerald-soft/60"
                  : "border-crimson-border bg-crimson-soft/70",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3.5">
                <div className="flex items-center gap-2 font-mono text-[14px] font-semibold">
                  {report.valid ? (
                    <CheckCircle2 className="size-5 text-emerald-accent" />
                  ) : (
                    <XCircle className="size-5 text-crimson-accent" />
                  )}
                  <span
                    className={
                      report.valid ? "text-emerald-accent" : "text-crimson-accent"
                    }
                  >
                    {report.valid
                      ? `VERIFIED — ${report.checks.filter((c) => c.passed).length}/${report.checks.length} CHECKS PASSED`
                      : "REJECTED — PROOF INTEGRITY FAILED"}
                  </span>
                </div>
                <span className="font-mono text-[11.5px] text-muted-foreground">
                  {shortHash(report.recovered_signer, 10, 6)}
                </span>
              </div>

              <div className="space-y-2.5 font-mono text-[12px]">
                {report.checks.map((c) => (
                  <div
                    key={c.name}
                    className="rounded-lg border border-border/70 bg-card p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {c.name}
                      </span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10.5px] font-semibold",
                          c.passed
                            ? "bg-emerald-soft text-emerald-accent border border-emerald-border"
                            : "bg-crimson-accent text-white",
                        )}
                      >
                        {c.passed ? "PASS" : "FAIL"}
                      </span>
                    </div>
                    <p
                      className={cn(
                        "mt-1.5 text-[11.5px] break-all leading-relaxed",
                        c.passed
                          ? "text-muted-foreground"
                          : "text-crimson-accent",
                      )}
                    >
                      {c.details}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="card-elevated rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
                <ShieldCheck className="size-5 text-emerald-accent" />
                What NortAI Verification Proves
              </div>
              <ol className="space-y-3 text-[13.5px] leading-relaxed text-muted-foreground list-decimal pl-5">
                <li>
                  <strong className="text-foreground">RFC 8785 Canonical Hash</strong>{" "}
                  — recomputes deterministic <span className="font-mono text-foreground">keccak256</span> over all 12 signed payload sections.
                </li>
                <li>
                  <strong className="text-foreground">EIP-712 Signature Recovery</strong>{" "}
                  — recovers the signer under domain <span className="font-mono text-foreground">NortAI</span> (chain ID 4663) and checks optional expected signer.
                </li>
                <li>
                  <strong className="text-foreground">Deterministic Rule Recomputation</strong>{" "}
                  — re-runs exact BigInt derivations &amp; signal rules over raw observations, catching forged signals even if re-signed by a rogue server.
                </li>
                <li>
                  <strong className="text-foreground">On-Chain Block Anchor</strong>{" "}
                  — verifies the canonical block hash on Robinhood Chain and re-reads{" "}
                  <span className="font-mono text-foreground">uiMultiplier()</span> + matched Chainlink feeds at the pinned block.
                </li>
              </ol>
            </div>
          )}
        </div>
      </div>

      <section className="pt-2 space-y-3">
        <div>
          <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Verification Topology
          </div>
          <h2 className="mt-1 text-[18px] font-semibold tracking-tight text-foreground">
            End-to-End Provenance &amp; Recomputation Flow
          </h2>
        </div>
        <NortAIProofPipelineDiagram />
      </section>
    </main>
  );
}
