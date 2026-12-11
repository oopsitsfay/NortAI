import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import snapshot from "../live-snapshot.json";
import { COLORS, fadeUp, FONTS } from "../theme";
import { TopChrome } from "./Scene1Clocks";

export const Scene2Normalisation: React.FC = () => {
  const frame = useCurrentFrame();
  const g = snapshot.googl;
  const feed245 = g.feeds[0];
  const feed247 = g.feeds[1];

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bg, padding: "56px 88px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <TopChrome stepLabel="02 / EXACT 1E18 BASIS RECONCILIATION" />

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 22, ...fadeUp(frame, 4, 18, 22) }}>
        <div>
          <div style={{ fontFamily: FONTS.serif, fontSize: 64, fontWeight: 600, letterSpacing: "-0.025em", color: COLORS.ink, lineHeight: 1.08 }}>
            Never mix share prices with token prices.
          </div>
          <div style={{ fontFamily: FONTS.sans, fontSize: 22, color: COLORS.inkSecondary, marginTop: 10 }}>
            Live Robinhood Chain mainnet snapshot · <span style={{ fontFamily: FONTS.mono, color: COLORS.ink }}>{g.symbol}</span> ({g.name.replace(" • Robinhood Token", "")})
          </div>
        </div>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 15,
            color: COLORS.inkSecondary,
            backgroundColor: COLORS.surface,
            border: `1px solid ${COLORS.lineStrong}`,
            padding: "10px 16px",
            borderRadius: 8,
            textAlign: "right",
          }}
        >
          <div style={{ color: COLORS.ok, fontWeight: 600 }}>PINNED BLOCK #{g.block_number}</div>
          <div style={{ fontSize: 13, color: COLORS.inkMuted, marginTop: 2 }}>{g.contract.slice(0, 14)}…{g.contract.slice(-8)}</div>
        </div>
      </div>

      {/* Two-row Price Basis Reconciliation Card */}
      <div
        style={{
          backgroundColor: COLORS.surface,
          border: `1.5px solid ${COLORS.lineStrong}`,
          borderRadius: 16,
          padding: "28px 32px",
          boxShadow: "0 14px 36px rgba(17,19,22,0.06)",
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: FONTS.mono, fontSize: 14, color: COLORS.inkMuted, letterSpacing: "0.06em" }}>
          <span>PRICE BASIS RECONCILIATION · SINGLE-BLOCK MULTICALL3</span>
          <span>EXACT 1E18 FIXED-POINT BIGINT MATH</span>
        </div>

        {/* Row 1: 3-step RHJ Normalisation */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 18 }}>
          {[
            { step: "1. RAW UNDERLYING MID (RHJ)", val: `$${g.raw_mid}`, sub: `Unadjusted equity basis · spread ${g.spread_bps} bps`, delay: 14, hi: false },
            { step: "2. × ERC-8056 UIMULTIPLIER()", val: `${Number(g.multiplier).toFixed(6)}×`, sub: "On-chain shares-per-token (dividends & splits)", delay: 26, hi: false },
            { step: "3. NORMALISED TOKEN MID", val: `$${g.normalised_mid}`, sub: "Comparable token basis (USD per token)", delay: 38, hi: true },
          ].map((c) => (
            <div
              key={c.step}
              style={{
                backgroundColor: c.hi ? COLORS.okBg : COLORS.subtle,
                border: `1.5px solid ${c.hi ? COLORS.okLine : COLORS.line}`,
                borderRadius: 12,
                padding: "22px 24px",
                ...fadeUp(frame, c.delay, 18, 22),
              }}
            >
              <div style={{ fontFamily: FONTS.mono, fontSize: 13, color: c.hi ? COLORS.ok : COLORS.inkMuted, fontWeight: 600 }}>{c.step}</div>
              <div style={{ fontFamily: FONTS.mono, fontSize: 40, fontWeight: 600, color: COLORS.ink, marginTop: 10 }}>{c.val}</div>
              <div style={{ fontFamily: FONTS.mono, fontSize: 14, color: COLORS.inkSecondary, marginTop: 8 }}>{c.sub}</div>
            </div>
          ))}
        </div>

        {/* Row 2: Dual Chainlink Oracle Feeds */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
          {[
            { tag: "CHAINLINK 24/5 TRV FEED", feed: feed245, delay: 54 },
            { tag: "CHAINLINK 24/7 SMOOTHED FEED", feed: feed247, delay: 66 },
          ].map(({ tag, feed, delay }) => (
            <div
              key={tag}
              style={{
                backgroundColor: COLORS.surface,
                border: `1.5px solid ${COLORS.lineStrong}`,
                borderRadius: 12,
                padding: "20px 24px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                ...fadeUp(frame, delay, 18, 20),
              }}
            >
              <div>
                <div style={{ fontFamily: FONTS.mono, fontSize: 13, color: COLORS.inkMuted, fontWeight: 600 }}>{tag}</div>
                <div style={{ fontFamily: FONTS.mono, fontSize: 34, fontWeight: 600, color: COLORS.ink, marginTop: 6 }}>
                  ${feed?.price ?? "—"}
                </div>
                <div style={{ fontFamily: FONTS.mono, fontSize: 14, color: COLORS.inkSecondary, marginTop: 4 }}>
                  {feed?.name} · Δ {feed?.diff_bps ?? "0"} bps vs RHJ
                </div>
              </div>
              <span
                style={{
                  fontFamily: FONTS.mono,
                  fontSize: 14,
                  fontWeight: 600,
                  padding: "6px 14px",
                  borderRadius: 6,
                  backgroundColor: COLORS.okBg,
                  color: COLORS.ok,
                  border: `1px solid ${COLORS.okLine}`,
                }}
              >
                AGREE · CURRENT
              </span>
            </div>
          ))}
        </div>

        {/* Live Corporate Action Banner */}
        <div
          style={{
            backgroundColor: COLORS.warnBg,
            border: `1.5px solid ${COLORS.warnLine}`,
            borderRadius: 10,
            padding: "16px 22px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            ...fadeUp(frame, 82, 18, 16),
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ fontFamily: FONTS.mono, fontSize: 13, fontWeight: 700, padding: "4px 10px", borderRadius: 5, backgroundColor: "#fff", color: COLORS.warn, border: `1px solid ${COLORS.warnLine}` }}>
              IN PROGRESS
            </span>
            <span style={{ fontFamily: FONTS.mono, fontSize: 17, fontWeight: 600, color: COLORS.ink }}>
              GOOGL CASH DIVIDEND · $0.22 / SHARE
            </span>
          </div>
          <span style={{ fontFamily: FONTS.mono, fontSize: 15, color: COLORS.warn }}>
            Ex-date: 2026-12-07 · Process: 2026-12-14
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
