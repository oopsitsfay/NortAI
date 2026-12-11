import { describe, expect, it } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { buildUnsignedEvidence } from "../src/core/engine.js";
import { sealEvidence, verifyEvidenceOffline } from "../src/core/proof.js";
import { zonedToEpoch } from "../src/core/time.js";

const TEST_KEY = generatePrivateKey();
const TEST_ADDR = privateKeyToAccount(TEST_KEY).address;
const OTHER_ADDR = privateKeyToAccount(generatePrivateKey()).address;

function sampleUnsigned() {
  const nowMs = zonedToEpoch(2026, 12, 11, 11, 0, "America/New_York");
  const iso = new Date(nowMs).toISOString();
  return buildUnsignedEvidence({
    query: "NVDA",
    nowMs,
    assetsOutcome: {
      ok: true,
      data: [
        {
          id: "0x" + "12".repeat(32),
          tokenSymbol: "NVDA",
          tokenName: "NVIDIA • Robinhood Token",
          deployments: [{ contractAddress: "0x1111111111111111111111111111111111111111", chainId: 4663 }],
          currentMultiplier: "1.000000000000000000",
          pendingMultiplier: "",
          status: "ASSET_STATUS_ACTIVE",
          tradingCapabilities: {
            market: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
            extended: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
            overnight: { whole: "TRADING_STATUS_TRADABLE", fractional: "TRADING_STATUS_TRADABLE" },
          },
          tokenDecimals: 18,
        },
      ],
      endpoint: "https://api.robinhood.com/rhj/assets",
      observedAt: iso,
      rawHash: "0xaa",
      cacheWindowSec: 300,
      fromCache: false,
    },
    priceOutcome: {
      ok: true,
      data: {
        tokenSymbol: "NVDA",
        bid: "140.00",
        ask: "140.10",
        tokenBid: "140.00",
        tokenAsk: "140.10",
        currency: "USD",
        isTradingHalt: false,
        generatedAt: new Date(nowMs - 5000).toISOString(),
      },
      endpoint: "https://api.robinhood.com/rhj/prices/NVDA",
      observedAt: iso,
      rawHash: "0xbb",
      cacheWindowSec: 15,
      fromCache: false,
    },
    corpActionsOutcome: {
      ok: true,
      data: [],
      endpoint: "https://api.robinhood.com/rhj/corporate-actions",
      observedAt: iso,
      rawHash: "0xcc",
      cacheWindowSec: 3600,
      fromCache: false,
    },
    feedsOutcome: null,
    onchainOutcome: null,
  });
}

describe("Proof Service & Offline Verification", () => {
  it("seals and verifies a signed package including deterministic rule recomputation", async () => {
    const sealed = await sealEvidence(sampleUnsigned(), TEST_KEY);
    const report = await verifyEvidenceOffline(sealed, { expectedSigner: TEST_ADDR });
    expect(report.valid).toBe(true);
    expect(report.recovered_signer?.toLowerCase()).toBe(TEST_ADDR.toLowerCase());
    expect(report.checks.every((c) => c.passed)).toBe(true);
  });

  it("detects any single-field tamper in observations or signals", async () => {
    const sealed = await sealEvidence(sampleUnsigned(), TEST_KEY);

    // Tamper 1: change a price observation
    const tamperedObs = structuredClone(sealed);
    const priceObs = tamperedObs.observations.find((o) => o.id === "obs_rhj_price")!;
    (priceObs.value as Record<string, unknown>).bid = "999.00";
    const r1 = await verifyEvidenceOffline(tamperedObs);
    expect(r1.valid).toBe(false);
    expect(r1.checks.find((c) => c.name === "content_hash")?.passed).toBe(false);
    expect(r1.checks.find((c) => c.name === "deterministic_derivations")?.passed).toBe(false);

    // Tamper 2: even if a malicious server re-signs a forged signal without changing observations,
    // deterministic recomputation still catches it!
    const forged = sampleUnsigned();
    forged.signals[0]!.status = "forged_status";
    const reSigned = await sealEvidence(forged, TEST_KEY);
    const r2 = await verifyEvidenceOffline(reSigned);
    expect(r2.valid).toBe(false);
    expect(r2.checks.find((c) => c.name === "content_hash")?.passed).toBe(true);
    expect(r2.checks.find((c) => c.name === "eip712_signature")?.passed).toBe(true);
    expect(r2.checks.find((c) => c.name === "deterministic_signals")?.passed).toBe(false);

    // Tamper 3: wrong expected signer fails
    const r3 = await verifyEvidenceOffline(sealed, { expectedSigner: OTHER_ADDR });
    expect(r3.valid).toBe(false);
    expect(r3.checks.find((c) => c.name === "expected_signer")?.passed).toBe(false);
  });
});
