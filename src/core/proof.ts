// Proof Service: RFC 8785 canonicalisation, keccak256 content hashing, EIP-712 signing,
// deterministic recomputation verification, and optional on-chain block-pinned re-verification.
import canonicalizeImport from "canonicalize";
import { keccak256, recoverTypedDataAddress, stringToBytes, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ROBINHOOD_CHAIN_ID, RobinhoodChainReader } from "../adapters/chain-rpc.js";
import type { MatchedStockFeed } from "../adapters/chainlink-rdd.js";
import type { AssetStateEvidence, ProofSignature } from "../schema/types.js";
import type { UnsignedAssetStateEvidence } from "./engine.js";
import { runNormalisation } from "./normalize.js";
import { evaluateSignals } from "./signals.js";

// Handle ESM/CJS default interop for `canonicalize`.
const canonicalize: (input: unknown) => string | undefined =
  typeof canonicalizeImport === "function"
    ? canonicalizeImport
    : (canonicalizeImport as unknown as { default: (input: unknown) => string | undefined }).default;

export const SIGNED_FIELDS = [
  "schema",
  "engine_version",
  "query",
  "asset_identity",
  "session",
  "observations",
  "derivations",
  "signals",
  "interpretation",
  "agent_session",
  "proof_boundaries",
  "sources",
] as const;

export const EIP712_DOMAIN = {
  name: "EvidenceLayer",
  version: "1",
  chainId: ROBINHOOD_CHAIN_ID,
} as const;

export const EIP712_TYPES = {
  EvidenceAttestation: [
    { name: "schema", type: "string" },
    { name: "asset", type: "string" },
    { name: "checkedAt", type: "string" },
    { name: "contentHash", type: "bytes32" },
  ],
} as const;

/** Extracts the exact canonical object hashed under `evidence.content_hash`. */
export function extractHashablePayload(pkg: UnsignedAssetStateEvidence | AssetStateEvidence): Record<string, unknown> {
  const sources = "evidence" in pkg ? pkg.evidence.sources : pkg.sources;
  return {
    schema: pkg.schema,
    engine_version: pkg.engine_version,
    query: pkg.query,
    asset_identity: pkg.asset_identity,
    session: pkg.session,
    observations: pkg.observations,
    derivations: pkg.derivations,
    signals: pkg.signals,
    interpretation: pkg.interpretation,
    agent_session: pkg.agent_session,
    proof_boundaries: pkg.proof_boundaries,
    sources,
  };
}

export function computeContentHash(pkg: UnsignedAssetStateEvidence | AssetStateEvidence): Hex {
  const payload = extractHashablePayload(pkg);
  const canon = canonicalize(payload);
  if (!canon) throw new Error("RFC 8785 canonicalization returned empty output");
  return keccak256(stringToBytes(canon));
}

export function attestationMessage(pkg: UnsignedAssetStateEvidence | AssetStateEvidence, contentHash: Hex) {
  return {
    schema: pkg.schema,
    asset: `${pkg.asset_identity.symbol ?? "UNKNOWN"}@${pkg.asset_identity.contract ?? "NONE"}`,
    checkedAt: pkg.session.checked_at,
    contentHash,
  };
}

/** Seals an unsigned evidence package with its canonical content_hash and optional EIP-712 signature. */
export async function sealEvidence(
  unsigned: UnsignedAssetStateEvidence,
  signerPrivateKey?: Hex,
): Promise<AssetStateEvidence> {
  const contentHash = computeContentHash(unsigned);
  let signature: ProofSignature | null = null;

  if (signerPrivateKey) {
    const account = privateKeyToAccount(signerPrivateKey);
    const sig = await account.signTypedData({
      domain: EIP712_DOMAIN,
      types: EIP712_TYPES,
      primaryType: "EvidenceAttestation",
      message: attestationMessage(unsigned, contentHash),
    });
    signature = {
      scheme: "eip712",
      domain: { ...EIP712_DOMAIN },
      signer: account.address,
      signature: sig,
    };
  }

  const { sources, ...rest } = unsigned;
  return {
    ...rest,
    evidence: {
      canonicalization: "rfc8785",
      hash_algorithm: "keccak256",
      content_hash: contentHash,
      signed_fields: [...SIGNED_FIELDS],
      sources,
      signature,
    },
  };
}

export interface VerificationCheck {
  name: string;
  passed: boolean;
  skipped?: boolean;
  details: string;
}

export interface VerificationReport {
  valid: boolean;
  content_hash_expected: string;
  content_hash_computed: string;
  recovered_signer: string | null;
  checks: VerificationCheck[];
}

/**
 * Offline verification of an AssetStateEvidence package:
 *   1. Recomputes RFC 8785 canonical keccak256 hash.
 *   2. Verifies EIP-712 signature (if present) and optional expectedSigner.
 *   3. Re-runs deterministic normalisation & signal rules over the recorded observations to confirm
 *      derivations and signals match the recorded facts.
 */
export async function verifyEvidenceOffline(
  pkg: AssetStateEvidence,
  opts: { expectedSigner?: string; recomputeRules?: boolean } = {},
): Promise<VerificationReport> {
  const checks: VerificationCheck[] = [];
  const computedHash = computeContentHash(pkg);
  const hashMatch = computedHash.toLowerCase() === pkg.evidence.content_hash.toLowerCase();
  checks.push({
    name: "content_hash",
    passed: hashMatch,
    details: hashMatch
      ? `RFC 8785 keccak256 matches (${computedHash}).`
      : `Hash mismatch: expected ${pkg.evidence.content_hash}, computed ${computedHash}.`,
  });

  let recoveredSigner: string | null = null;
  if (pkg.evidence.signature) {
    const sig = pkg.evidence.signature;
    try {
      recoveredSigner = await recoverTypedDataAddress({
        domain: sig.domain,
        types: EIP712_TYPES,
        primaryType: "EvidenceAttestation",
        message: attestationMessage(pkg, pkg.evidence.content_hash as Hex),
        signature: sig.signature as Hex,
      });
      const signerMatchesClaim = recoveredSigner.toLowerCase() === sig.signer.toLowerCase();
      checks.push({
        name: "eip712_signature",
        passed: signerMatchesClaim,
        details: signerMatchesClaim
          ? `Valid EIP-712 signature from ${recoveredSigner}.`
          : `Recovered signer ${recoveredSigner} does not match claimed signer ${sig.signer}.`,
      });
      if (opts.expectedSigner) {
        const expectedMatch = recoveredSigner.toLowerCase() === opts.expectedSigner.toLowerCase();
        checks.push({
          name: "expected_signer",
          passed: expectedMatch,
          details: expectedMatch
            ? `Signer matches expected address ${opts.expectedSigner}.`
            : `Signer ${recoveredSigner} does not match expected ${opts.expectedSigner}.`,
        });
      }
    } catch (err) {
      checks.push({
        name: "eip712_signature",
        passed: false,
        details: `Signature recovery failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  } else {
    checks.push({
      name: "eip712_signature",
      passed: !opts.expectedSigner,
      skipped: !opts.expectedSigner,
      details: opts.expectedSigner
        ? `Expected signature from ${opts.expectedSigner}, but package is unsigned.`
        : "Package carries content_hash only (no EIP-712 signature attached).",
    });
  }

  // Deterministic recomputation check: re-run normalisation and signal rules on recorded observations.
  if (opts.recomputeRules !== false) {
    const nowMs = Date.parse(pkg.session.checked_at);
    const recomputedNorm = runNormalisation(pkg.observations);
    const recomputedSignals = evaluateSignals({
      nowMs,
      identity: pkg.asset_identity,
      session: pkg.session,
      observations: pkg.observations,
      normalisation: recomputedNorm,
    });
    const drvMatch = canonicalize(recomputedNorm.derivations) === canonicalize(pkg.derivations);
    checks.push({
      name: "deterministic_derivations",
      passed: drvMatch,
      details: drvMatch
        ? `All ${pkg.derivations.length} derivation(s) reproduced bit-for-bit from recorded observations.`
        : "Recorded derivations differ from deterministic recomputation over recorded observations.",
    });
    const sigMatch = canonicalize(recomputedSignals) === canonicalize(pkg.signals);
    checks.push({
      name: "deterministic_signals",
      passed: sigMatch,
      details: sigMatch
        ? `All ${pkg.signals.length} signal(s) reproduced bit-for-bit from recorded observations and session context.`
        : "Recorded signals differ from deterministic recomputation over recorded observations and session context.",
    });
  }

  const valid = checks.every((c) => c.passed);
  return {
    valid,
    content_hash_expected: pkg.evidence.content_hash,
    content_hash_computed: computedHash,
    recovered_signer: recoveredSigner,
    checks,
  };
}

/**
 * Optional on-chain reproducibility check: verifies the pinned block hash on Robinhood Chain
 * (detecting reorgs or fabricated block headers) and attempts to re-read token + feed state at
 * that exact block number.
 */
export async function verifyOnchainAnchor(
  pkg: AssetStateEvidence,
  reader: RobinhoodChainReader = new RobinhoodChainReader(),
): Promise<VerificationCheck[]> {
  const checks: VerificationCheck[] = [];
  const blockObs = pkg.observations.find((o) => o.block);
  if (!blockObs?.block) {
    checks.push({ name: "onchain_block_hash", passed: true, skipped: true, details: "No on-chain observations recorded in package." });
    return checks;
  }
  const pinned = blockObs.block;
  const liveHeader = await reader.getBlockHeader(BigInt(pinned.number));
  if (!liveHeader) {
    checks.push({ name: "onchain_block_hash", passed: false, details: `Could not fetch block ${pinned.number} from RPC ${reader.rpcUrl}.` });
    return checks;
  }
  const hashEq = liveHeader.hash.toLowerCase() === pinned.hash.toLowerCase();
  checks.push({
    name: "onchain_block_hash",
    passed: hashEq,
    details: hashEq
      ? `Block ${pinned.number} hash matches canonical chain (${liveHeader.hash}).`
      : `Reorg or block hash mismatch at block ${pinned.number}: recorded ${pinned.hash}, canonical ${liveHeader.hash}.`,
  });
  if (!hashEq || !pkg.asset_identity.contract) return checks;

  // Attempt historical state re-read at pinned block (succeeds on archive nodes or recent blocks).
  const recordedFeeds: MatchedStockFeed[] = pkg.observations
    .filter((o) => o.type === "chainlink_price_feed" && o.metadata?.proxy_address)
    .map((o) => ({
      symbol: pkg.asset_identity.symbol ?? "",
      name: String(o.metadata?.feed_name ?? ""),
      path: String(o.metadata?.feed_path ?? ""),
      proxyAddress: String(o.metadata?.proxy_address) as `0x${string}`,
      decimals: null,
      heartbeatSec: typeof o.metadata?.heartbeat_sec === "number" ? o.metadata.heartbeat_sec : null,
      deviationThresholdPct: null,
      schedule: (o.metadata?.schedule as MatchedStockFeed["schedule"]) ?? "tokenized_equity_24_5",
      multiplierAdjusted: o.metadata?.multiplier_adjusted === true ? true : "unverified",
      svrLabel: null,
      marketHoursTag: null,
      matchReason: "recorded",
    }));

  const reread = await reader.readAssetState(pkg.asset_identity.contract as `0x${string}`, recordedFeeds, BigInt(pinned.number));
  if (!reread.ok) {
    checks.push({
      name: "onchain_state_reread",
      passed: true,
      skipped: true,
      details: `Historical state re-read at block ${pinned.number} unavailable on this RPC (may require archive node): ${reread.error}`,
    });
    return checks;
  }

  const recordedMult = pkg.observations.find((o) => o.id === "obs_onchain_ui_multiplier")?.value;
  const multMatch = recordedMult === undefined || recordedMult === reread.token.uiMultiplier;
  let feedsMatch = true;
  for (const rf of reread.feeds) {
    const rec = pkg.observations.find(
      (o) => o.type === "chainlink_price_feed" && String(o.metadata?.proxy_address).toLowerCase() === rf.feed.proxyAddress.toLowerCase(),
    );
    if (rec?.status === "ok" && rec.value && typeof rec.value === "object") {
      const rv = rec.value as Record<string, unknown>;
      if (rv.answer !== rf.answer || rv.round_id !== rf.roundId) feedsMatch = false;
    }
  }
  checks.push({
    name: "onchain_state_reread",
    passed: multMatch && feedsMatch,
    details:
      multMatch && feedsMatch
        ? `Re-read uiMultiplier() and ${reread.feeds.length} Chainlink feed(s) at block ${pinned.number}: exact match.`
        : `On-chain state mismatch at block ${pinned.number} (multiplierMatch=${multMatch}, feedsMatch=${feedsMatch}).`,
  });
  return checks;
}
