import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import snapshot from "../live-snapshot.json";
import { COLORS, fadeUp, FONTS } from "../theme";
import { TopChrome } from "./Scene1Clocks";

export const Scene3Signals: React.FC = () => {
  const frame = useCurrentFrame();

  const rows = [
    {
      sym: "GOOGL",
      tag: "OFFICIAL · DUAL 24/5 + 24/7",
      status: "in_progress_corporate_action",
      tone: "warn" as const,
      detail: `Reconciles $${snapshot.googl.raw_mid} raw × ${Number(snapshot.googl.multiplier).toFixed(6)}× against 2 Chainlink feeds & surfaces $0.22 cash dividend.`,
      delay: 18,
    },
    {
      sym: "NVDA",
      tag: "OFFICIAL · DUAL 24/5 + 24/7",
      status: "in_progress_corporate_action",
      tone: "warn" as const,
      detail: `Normalised $${snapshot.nvda.normalised_mid} (multiplier ${Number(snapshot.nvda.multiplier).toFixed(6)}×) · $0.25 dividend tracked with ex-date & process date.`,
      delay: 32,
    },
    {
      sym: "ANT",
      tag: "ANTHROPIC STOCK TOKEN",
      status: "unverified_basis",
      tone: "warn" as const,
      detail: `Chainlink ANT / USD is not explicitly labelled multiplier-adjusted — cross-basis comparison refused instead of fabricating a discrepancy.`,
      delay: 46,
    },
    {
      sym: "GLD",
      tag: "SPDR GOLD TRUST TOKEN",
      status: "crypto_feed_excluded",
      tone: "ok" as const,
      detail: `Unrelated Crypto-class GLD / USD feed excluded from Stock Token GLD — zero silent symbol collisions.`,
      delay: 60,
    },
  ];

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bg, padding: "56px 88px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <TopChrome stepLabel="03 / DETERMINISTIC SIGNALS & HONEST UNCERTAINTY" />

      <div style={{ display: "grid", gridTemplateColumns: "0.85fr 1.35fr", gap: 44, alignItems: "center", flex: 1, marginTop: 28 }}>
        {/* Left: Coverage Headline & Tallies */}
        <div style={{ display: "flex", flexDirection: "column", gap: 26, ...fadeUp(frame, 4, 20, 24) }}>
          <div style={{ fontFamily: FONTS.serif, fontSize: 64, fontWeight: 600, lineHeight: 1.08, letterSpacing: "-0.025em", color: COLORS.ink }}>
            Deterministic signals.
            <br />
            <span style={{ color: COLORS.ok }}>Honest uncertainty.</span>
          </div>
          <div style={{ fontFamily: FONTS.sans, fontSize: 22, color: COLORS.inkSecondary, lineHeight: 1.48 }}>
            Every missing field, schema drift, paused oracle, and unverified basis is preserved explicitly — never patched over with an LLM guess.
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 8 }}>
            {[
              { num: String(snapshot.total_official_tokens), label: "OFFICIAL STOCK TOKENS", sub: "Live /rhj/assets registry" },
              { num: String(snapshot.chainlink_fed_tokens), label: "CHAINLINK-FED TOKENS", sub: "40 feeds (24/5 & 24/7)" },
              { num: "38/38", label: "FAULT & UNIT TESTS", sub: "Stale, 429, zero-price, reorg" },
              { num: "0", label: "GUESSED STATES", sub: "Null & unknown preserved" },
            ].map((m, i) => (
              <div
                key={m.label}
                style={{
                  backgroundColor: COLORS.surface,
                  border: `1.5px solid ${COLORS.line}`,
                  borderRadius: 12,
                  padding: "18px 20px",
                  ...fadeUp(frame, 14 + i * 8, 16, 18),
                }}
              >
                <div style={{ fontFamily: FONTS.mono, fontSize: 38, fontWeight: 600, color: COLORS.navy }}>{m.num}</div>
                <div style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 600, color: COLORS.ok, letterSpacing: "0.06em", marginTop: 4 }}>{m.label}</div>
                <div style={{ fontFamily: FONTS.sans, fontSize: 14, color: COLORS.inkMuted, marginTop: 2 }}>{m.sub}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Staggered Signal Ledger */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {rows.map((r) => (
            <div
              key={r.sym}
              style={{
                backgroundColor: COLORS.surface,
                border: `1.5px solid ${r.sym === "ANT" ? COLORS.warnLine : COLORS.lineStrong}`,
                borderRadius: 14,
                padding: "22px 26px",
                boxShadow: "0 8px 22px rgba(17,19,22,0.045)",
                ...fadeUp(frame, r.delay, 18, 22),
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                  <span style={{ fontFamily: FONTS.mono, fontSize: 26, fontWeight: 700, color: COLORS.ink }}>{r.sym}</span>
                  <span style={{ fontFamily: FONTS.mono, fontSize: 13, color: COLORS.inkMuted }}>{r.tag}</span>
                </div>
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 14,
                    fontWeight: 600,
                    padding: "5px 12px",
                    borderRadius: 6,
                    backgroundColor: r.tone === "warn" ? COLORS.warnBg : COLORS.okBg,
                    color: r.tone === "warn" ? COLORS.warn : COLORS.ok,
                    border: `1px solid ${r.tone === "warn" ? COLORS.warnLine : COLORS.okLine}`,
                  }}
                >
                  {r.status}
                </span>
              </div>
              <div style={{ fontFamily: FONTS.sans, fontSize: 18, color: COLORS.inkSecondary, lineHeight: 1.42 }}>{r.detail}</div>
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
