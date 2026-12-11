#!/usr/bin/env tsx
// Live mainnet smoke test across ALL Stock Tokens that have a Chainlink feed on Robinhood Chain (4663).
// For each token:
//   1. Generates a signed AssetStateEvidence package against live Robinhood APIs + Robinhood Chain RPC.
//   2. Verifies the package offline (RFC 8785 hash + EIP-712 signature + deterministic rule recomputation).
//   3. Runs an on-chain block-pinned re-verification on GOOGL (which has 24/5 + 24/7 feeds + an active corporate action).
//   4. Prints a concise summary table and writes one full sample package to stdout/artifact if requested.
import { writeFileSync } from "node:fs";
import { generatePrivateKey } from "viem/accounts";
import { verifyEvidenceOffline, verifyOnchainAnchor } from "../src/core/proof.js";
import { EvidenceService } from "../src/service.js";

async function main() {
  const sampleOut = process.argv.includes("--write-sample")
    ? process.argv[process.argv.indexOf("--write-sample") + 1]
    : undefined;

  const signerKey = generatePrivateKey();
  const service = new EvidenceService({ signerPrivateKey: signerKey });

  const session = service.getMarketSession();
  console.log(`=== Live Mainnet Smoke Test @ ${session.checked_at} ===`);
  console.log(
    `Clocks: end_user=${session.end_user_clock.name} | oracle_24_5=${session.oracle_24_5_clock.name} | tokenization_window=${session.tokenization_window.open ? "OPEN" : "CLOSED"}`,
  );
  console.log(`EIP-712 dev signer: ${service.signerAddress}\n`);

  const dir = await service.listAssets({ onlyWithFeeds: true });
  if (!dir.ok) {
    console.error("Failed to list assets:", dir.error);
    process.exit(1);
  }
  console.log(`Official Stock Tokens: ${dir.total} | With matched Chainlink feeds: ${dir.with_chainlink_feeds}\n`);

  let passed = 0;
  let failed = 0;
  let googlPkg = null;

  // Query in gentle batches of 4 to stay well below Robinhood's 60 req/s limit and public RPC limits.
  const symbols = dir.assets.map((a) => a.symbol);
  for (let i = 0; i < symbols.length; i += 4) {
    const batch = symbols.slice(i, i + 4);
    const results = await Promise.all(
      batch.map(async (sym) => {
        const pkg = await service.getAssetState(sym);
        const report = await verifyEvidenceOffline(pkg, { expectedSigner: service.signerAddress ?? undefined });
        return { sym, pkg, report };
      }),
    );

    for (const { sym, pkg, report } of results) {
      if (sym === "GOOGL") googlPkg = pkg;
      if (report.valid) passed++;
      else failed++;

      const idSig = pkg.signals.find((s) => s.id === "sig_identity")?.status ?? "-";
      const availSig = pkg.signals.find((s) => s.id === "sig_session_availability")?.status ?? "-";
      const caSig = pkg.signals.find((s) => s.id === "sig_corporate_action")?.status ?? "-";
      const feedSigs = pkg.signals
        .filter((s) => s.id.startsWith("sig_freshness_chainlink"))
        .map((s) => `${s.subject.replace("obs_", "")}:${s.status}`);
      const agreeSigs = pkg.signals
        .filter((s) => s.id.startsWith("sig_agreement_chainlink"))
        .map((s) => `${s.status}(${s.details?.diff_bps ?? "n/a"}bps)`);

      console.log(
        `${report.valid ? "OK  " : "FAIL"} ${sym.padEnd(6)} id=${idSig.padEnd(8)} avail=${availSig.padEnd(13)} ca=${caSig.padEnd(28)} feeds=[${feedSigs.join(", ")}] agree=[${agreeSigs.join(", ")}]`,
      );
      if (!report.valid) {
        console.error("  Failed checks:", report.checks.filter((c) => !c.passed));
      }
    }
  }

  console.log(`\nOffline verification summary: ${passed}/${symbols.length} passed, ${failed} failed.`);

  if (googlPkg) {
    console.log("\n=== On-chain pinned-block anchor verification (GOOGL) ===");
    const chainChecks = await verifyOnchainAnchor(googlPkg, service.rpc);
    for (const c of chainChecks) {
      console.log(`  ${c.passed ? "OK  " : "FAIL"} ${c.name}: ${c.details}`);
      if (!c.passed) failed++;
    }
    if (sampleOut) {
      writeFileSync(sampleOut, JSON.stringify(googlPkg, null, 2));
      console.log(`\nWrote full GOOGL sample package to ${sampleOut}`);
    }
  }

  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
