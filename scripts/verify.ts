#!/usr/bin/env tsx
// Standalone CLI verifier: checks an AssetStateEvidence JSON package with zero trust in the API server.
// Usage:
//   npm run verify -- <file.json> [--expected-signer 0x...] [--onchain] [--rpc https://...]
//   curl -s http://localhost:3000/v1/assets/NVDA/state | npm run verify -- - --onchain
import { readFileSync } from "node:fs";
import { RobinhoodChainReader } from "../src/adapters/chain-rpc.js";
import { verifyEvidenceOffline, verifyOnchainAnchor } from "../src/core/proof.js";
import type { AssetStateEvidence } from "../src/schema/types.js";

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    console.error("Usage: verify <file.json | -> [--expected-signer 0x...] [--onchain] [--rpc https://...]");
    process.exit(2);
  }

  const target = args[0]!;
  const onchain = args.includes("--onchain");
  const signerIdx = args.indexOf("--expected-signer");
  const expectedSigner = signerIdx !== -1 ? args[signerIdx + 1] : undefined;
  const rpcIdx = args.indexOf("--rpc");
  const rpcUrl = rpcIdx !== -1 ? args[rpcIdx + 1] : undefined;

  const raw = target === "-" ? readFileSync(0, "utf8") : readFileSync(target, "utf8");
  const pkg = JSON.parse(raw) as AssetStateEvidence;

  const report = await verifyEvidenceOffline(pkg, { expectedSigner });
  if (onchain) {
    const reader = new RobinhoodChainReader({ rpcUrl });
    const chainChecks = await verifyOnchainAnchor(pkg, reader);
    report.checks.push(...chainChecks);
    report.valid = report.checks.every((c) => c.passed);
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.valid ? 0 : 1);
}

main().catch((err) => {
  console.error("Verifier error:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
