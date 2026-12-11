import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import snapshot from "../live-snapshot.json";
import { COLORS, fadeUp, FONTS } from "../theme";
import { TopChrome } from "./Scene1Clocks";

export const Scene4ProofTamper: React.FC = () => {
  const frame = useCurrentFrame();
  const g = snapshot.googl;

  // Dramatic 3-beat choreography:
  //   0..58   : Verified 6/6 green proof
  //   58..112 : Single digit mutated -> TAMPER DETECTED crimson rejection
  //   112..145: Restored verified emerald
  const isTampered = frame >= 58 && frame < 112;
  const restored = frame >= 112;

  const checks = [
    { name: "content_hash", pass: !isTampered, okText: `RFC 8785 keccak256 matches (${g.content_hash.slice(0, 18)}…)`, failText: `Hash mismatch: expected ${g.content_hash.slice(0, 12)}…, computed 0x4a9c8cad…` },
    { name: "eip712_signature", pass: true, okText: `Valid EIP-712 signature from ${snapshot.signer.slice(0, 14)}…${snapshot.signer.slice(-6)}`, failText: `Valid EIP-712 signature from ${snapshot.signer.slice(0, 14)}…` },
    { name: "deterministic_derivations", pass: !isTampered, okText: `All ${g.derivations_count} derivation(s) reproduced bit-for-bit from recorded observations.`, failText: "Recorded derivations differ from deterministic recomputation." },
    { name: "deterministic_signals", pass: !isTampered, okText: `All ${g.signals_count} signal(s) reproduced bit-for-bit from recorded observations.`, failText: "Recorded signals differ from deterministic recomputation." },
    { name: "onchain_block_hash", pass: true, okText: `Block #${g.block_number} hash matches canonical Robinhood Chain.`, failText: `Block #${g.block_number} hash matches canonical Robinhood Chain.` },
    { name: "onchain_state_reread", pass: true, okText: `Re-read uiMultiplier() & 2 Chainlink feeds at #${g.block_number}: exact match.`, failText: `Re-read uiMultiplier() & 2 Chainlink feeds at #${g.block_number}: exact match.` },
  ];

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bg, padding: "56px 88px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <TopChrome stepLabel="04 / CRYPTOGRAPHIC PROOF & TAMPER RESISTANCE" />

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 22, ...fadeUp(frame, 4, 18, 22) }}>
        <div>
          <div style={{ fontFamily: FONTS.serif, fontSize: 64, fontWeight: 600, letterSpacing: "-0.025em", color: COLORS.ink, lineHeight: 1.08 }}>
            Don’t trust a paragraph.{" "}
            <span style={{ color: isTampered ? COLORS.crit : COLORS.ok }}>
              {isTampered ? "Catch every tamper." : "Verify the proof."}
            </span>
          </div>
          <div style={{ fontFamily: FONTS.sans, fontSize: 22, color: COLORS.inkSecondary, marginTop: 10 }}>
            Every response is canonicalised (RFC 8785), signed via EIP-712, and independently re-verifiable offline or on-chain.
          </div>
        </div>

        {/* Live Payload Mutation Indicator */}
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 16,
            padding: "12px 18px",
            borderRadius: 10,
            backgroundColor: isTampered ? COLORS.critBg : COLORS.surface,
            border: `1.5px solid ${isTampered ? COLORS.crit : COLORS.lineStrong}`,
            color: isTampered ? COLORS.crit : COLORS.inkSecondary,
            fontWeight: 600,
          }}
        >
          {isTampered
            ? 'MUTATED obs_rhj_price.bid → "999999.00"'
            : restored
              ? "ORIGINAL SIGNED PAYLOAD RESTORED"
              : `obs_rhj_price.bid: "${g.raw_mid}"`}
        </div>
      </div>

      {/* Verification Panel */}
      <div
        style={{
          backgroundColor: isTampered ? COLORS.critBg : COLORS.okBg,
          border: `2px solid ${isTampered ? COLORS.crit : COLORS.ok}`,
          borderRadius: 16,
          padding: "30px 36px",
          boxShadow: "0 16px 40px rgba(17,19,22,0.08)",
          ...fadeUp(frame, 10, 18, 24),
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 20, borderBottom: `1px solid ${isTampered ? COLORS.critLine : COLORS.okLine}` }}>
          <div style={{ fontFamily: FONTS.sans, fontSize: 30, fontWeight: 700, color: isTampered ? COLORS.crit : COLORS.ok }}>
            {isTampered ? "TAMPER DETECTED — VERIFICATION REJECTED PACKAGE" : "PROOF VERIFIED — 6 / 6 CHECKS PASSED"}
          </div>
          <div style={{ fontFamily: FONTS.mono, fontSize: 16, color: COLORS.inkSecondary }}>
            signer: {snapshot.signer}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 22 }}>
          {checks.map((c, idx) => (
            <div
              key={c.name}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                fontFamily: FONTS.mono,
                fontSize: 19,
                ...fadeUp(frame, 14 + idx * 5, 12, 12),
              }}
            >
              <span
                style={{
                  fontWeight: 700,
                  padding: "3px 10px",
                  borderRadius: 5,
                  minWidth: 88,
                  textAlign: "center",
                  backgroundColor: c.pass ? "#fff" : COLORS.crit,
                  color: c.pass ? COLORS.ok : "#fff",
                  border: `1px solid ${c.pass ? COLORS.okLine : COLORS.crit}`,
                }}
              >
                {c.pass ? "PASS" : "FAIL"}
              </span>
              <span style={{ fontWeight: 700, color: COLORS.ink, minWidth: 310 }}>{c.name}</span>
              <span style={{ color: c.pass ? COLORS.inkSecondary : COLORS.crit }}>{c.pass ? c.okText : c.failText}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: FONTS.mono, fontSize: 15, color: COLORS.inkMuted }}>
        <span>Even a forged signal re-signed by a rogue server fails deterministic recomputation.</span>
        <span>npm run verify -- package.json --onchain</span>
      </div>
    </AbsoluteFill>
  );
};
