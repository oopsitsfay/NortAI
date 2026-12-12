import React from "react";
import { useCurrentFrame } from "remotion";
import snapshot from "../live-snapshot.json";
import { GlassStage, VideoMacWindow, VideoPillBar } from "../GlassStage";
import { COLORS, fadeUp, FONTS } from "../theme";

export const Scene4ProofTamper: React.FC = () => {
  const frame = useCurrentFrame();
  const g = snapshot.googl;

  // 3-beat choreography:
  //   0..56   : 6/6 Verified emerald proof
  //   56..112 : Single quote digit mutated -> crimson TAMPER DETECTED
  //   112..145: Original payload restored -> emerald 6/6 VERIFIED
  const isTampered = frame >= 56 && frame < 112;
  const restored = frame >= 112;

  const checks = [
    {
      name: "content_hash",
      pass: !isTampered,
      okText: `RFC 8785 keccak256 matches (${g.content_hash.slice(0, 18)}…)`,
      failText: `Hash mismatch: expected ${g.content_hash.slice(0, 12)}…, computed 0x4a9c8cad…`,
    },
    {
      name: "eip712_signature",
      pass: true,
      okText: `Valid EIP-712 signature from ${snapshot.signer.slice(0, 14)}…${snapshot.signer.slice(-6)}`,
      failText: `Valid EIP-712 signature from ${snapshot.signer.slice(0, 14)}…`,
    },
    {
      name: "deterministic_derivations",
      pass: !isTampered,
      okText: `All ${g.derivations_count} derivations reproduced bit-for-bit from recorded observations.`,
      failText: "Recorded derivations differ from deterministic 18-decimal recomputation.",
    },
    {
      name: "deterministic_signals",
      pass: !isTampered,
      okText: `All ${g.signals_count} signals reproduced bit-for-bit from recorded observations.`,
      failText: "Recorded signals differ from deterministic rule recomputation.",
    },
    {
      name: "onchain_block_hash",
      pass: true,
      okText: `Block #${g.block_number} hash matches canonical Robinhood Chain.`,
      failText: `Block #${g.block_number} hash matches canonical Robinhood Chain.`,
    },
    {
      name: "onchain_state_reread",
      pass: true,
      okText: `Re-read uiMultiplier() & 2 Chainlink feeds at #${g.block_number}: exact match.`,
      failText: `Re-read uiMultiplier() & 2 Chainlink feeds at #${g.block_number}: exact match.`,
    },
  ];

  return (
    <GlassStage index="04 / 05" label="ZERO-TRUST VERIFICATION" phaseOffset={360}>
      {/* Headline + Live Payload Mutation Chip */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 24,
          ...fadeUp(frame, 2, 16, 18),
        }}
      >
        <div>
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 58,
              fontWeight: 600,
              lineHeight: 1.05,
              letterSpacing: "-0.035em",
              color: COLORS.ink,
            }}
          >
            Don’t trust a paragraph.{" "}
            <span
              style={{
                fontFamily: FONTS.serif,
                fontStyle: "italic",
                fontWeight: 400,
                color: isTampered ? COLORS.crimson : COLORS.emerald,
              }}
            >
              {isTampered ? "Catch every tamper." : "Verify the proof."}
            </span>
          </div>
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 20,
              color: COLORS.inkSecondary,
              marginTop: 10,
            }}
          >
            Every NortAI package is RFC 8785 hashed, EIP-712 signed, and independently verifiable offline or on-chain.
          </div>
        </div>

        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 15,
            fontWeight: 600,
            padding: "10px 18px",
            borderRadius: 9999,
            backgroundColor: isTampered ? COLORS.crimsonSoft : COLORS.glassStrong,
            border: `1.5px solid ${isTampered ? COLORS.crimson : COLORS.glassBorderStrong}`,
            color: isTampered ? COLORS.crimson : COLORS.inkSecondary,
            whiteSpace: "nowrap",
          }}
        >
          {isTampered
            ? 'MUTATED bid → "999999.00"'
            : restored
              ? "SIGNED PAYLOAD RESTORED"
              : `obs_rhj_price.bid: "${g.raw_mid}"`}
        </div>
      </div>

      {/* Live Verifier MacWindow */}
      <VideoMacWindow
        url="nortai.vercel.app/verify"
        accentColor={isTampered ? COLORS.crimson : COLORS.emeraldBright}
        style={{ ...fadeUp(frame, 8, 18, 22) }}
      >
        {/* Status Banner */}
        <div
          style={{
            padding: "20px 28px",
            backgroundColor: isTampered ? COLORS.crimsonSoft : COLORS.emeraldSoft,
            borderBottom: `1px solid ${isTampered ? COLORS.crimsonBorder : COLORS.emeraldBorder}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 25,
              fontWeight: 700,
              color: isTampered ? COLORS.crimson : COLORS.emerald,
              letterSpacing: "-0.02em",
            }}
          >
            {isTampered
              ? "TAMPER DETECTED — 3 / 6 CHECKS FAILED"
              : "PROOF VERIFIED — 6 / 6 CHECKS PASSED"}
          </div>
          <div
            style={{
              fontFamily: FONTS.mono,
              fontSize: 14,
              color: COLORS.inkSecondary,
            }}
          >
            signer: {snapshot.signer.slice(0, 12)}…{snapshot.signer.slice(-6)}
          </div>
        </div>

        {/* 6 Check Rows */}
        <div style={{ padding: "18px 28px 22px", display: "flex", flexDirection: "column", gap: 13 }}>
          {checks.map((c, idx) => (
            <div
              key={c.name}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                fontFamily: FONTS.mono,
                fontSize: 17,
                ...fadeUp(frame, 12 + idx * 4, 12, 10),
              }}
            >
              <span
                style={{
                  fontWeight: 700,
                  fontSize: 13,
                  padding: "4px 12px",
                  borderRadius: 9999,
                  minWidth: 82,
                  textAlign: "center",
                  backgroundColor: c.pass ? COLORS.emeraldSoft : COLORS.crimson,
                  color: c.pass ? COLORS.emerald : "#ffffff",
                  border: `1px solid ${c.pass ? COLORS.emeraldBorder : COLORS.crimson}`,
                }}
              >
                {c.pass ? "PASS" : "FAIL"}
              </span>
              <span style={{ fontWeight: 600, color: COLORS.ink, minWidth: 285 }}>
                {c.name}
              </span>
              <span style={{ color: c.pass ? COLORS.inkSecondary : COLORS.crimson }}>
                {c.pass ? c.okText : c.failText}
              </span>
            </div>
          ))}
        </div>
      </VideoMacWindow>

      <VideoPillBar
        left="even a forged quote re-signed by a rogue server fails deterministic recomputation"
        right="POST /v1/verify"
      />
    </GlassStage>
  );
};
