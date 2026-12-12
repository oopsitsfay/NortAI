import React from "react";
import { useCurrentFrame } from "remotion";
import snapshot from "../live-snapshot.json";
import { GlassStage, VideoMacWindow, VideoPillBar } from "../GlassStage";
import { COLORS, fadeUp, FONTS } from "../theme";

export const Scene2Normalisation: React.FC = () => {
  const frame = useCurrentFrame();
  const g = snapshot.googl;
  const f245 = g.feeds[0];
  const f247 = g.feeds[1];

  return (
    <GlassStage index="02 / 05" label="18-DECIMAL BASIS MATH" phaseOffset={120}>
      {/* Headline */}
      <div style={{ ...fadeUp(frame, 2, 18, 20) }}>
        <div
          style={{
            fontFamily: FONTS.sans,
            fontSize: 60,
            fontWeight: 600,
            lineHeight: 1.05,
            letterSpacing: "-0.035em",
            color: COLORS.ink,
          }}
        >
          Exact{" "}
          <span
            style={{
              fontFamily: FONTS.serif,
              fontStyle: "italic",
              fontWeight: 400,
              color: COLORS.emerald,
            }}
          >
            18-decimal
          </span>{" "}
          multiplier normalisation
          <span style={{ color: COLORS.emerald }}>.</span>
        </div>
        <div
          style={{
            fontFamily: FONTS.sans,
            fontSize: 21,
            color: COLORS.inkSecondary,
            marginTop: 12,
            maxWidth: 1320,
          }}
        >
          Chainlink feeds report total-return adjusted values while equity quotes are raw. NortAI multiplies raw quotes by on-chain{" "}
          <span style={{ fontFamily: FONTS.mono, color: COLORS.ink }}>uiMultiplier()</span> before measuring basis.
        </div>
      </div>

      {/* Live GOOGL MacWindow Showcase */}
      <VideoMacWindow
        url="nortai.vercel.app/explorer?symbol=GOOGL"
        accentColor={COLORS.googleBlue}
        style={{ ...fadeUp(frame, 10, 20, 24) }}
      >
        {/* Top Token Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "22px 30px",
            borderBottom: `1px solid ${COLORS.glassBorder}`,
            background:
              "linear-gradient(120deg, rgba(66,133,244,0.09) 0%, rgba(255,255,255,0) 60%)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            {/* Official Google Blue Brand Tile */}
            <div
              style={{
                width: 54,
                height: 54,
                borderRadius: 14,
                backgroundColor: COLORS.googleBlue,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg width="32" height="32" viewBox="0 0 24 24">
                <path
                  fill="#FFFFFF"
                  d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.44-1.69 4.22-5.27 4.22-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.08 14.69 3.1 12.17 3.1 7.05 3.1 2.9 7.25 2.9 12.45s4.15 9.35 9.27 9.35c5.35 0 8.9-3.76 8.9-9.05 0-.61-.07-1.08-.15-1.65z"
                />
              </svg>
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span
                  style={{
                    fontFamily: FONTS.sans,
                    fontSize: 28,
                    fontWeight: 700,
                    color: COLORS.ink,
                    letterSpacing: "-0.02em",
                  }}
                >
                  GOOGL
                </span>
                <span
                  style={{
                    fontFamily: FONTS.sans,
                    fontSize: 18,
                    color: COLORS.inkSecondary,
                  }}
                >
                  {g.name}
                </span>
              </div>
              <div
                style={{
                  fontFamily: FONTS.mono,
                  fontSize: 13.5,
                  color: COLORS.inkMuted,
                  marginTop: 4,
                }}
              >
                {g.contract} · Anchor Block #{g.block_number}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 13,
                fontWeight: 600,
                padding: "6px 14px",
                borderRadius: 9999,
                backgroundColor: COLORS.amberSoft,
                border: `1px solid ${COLORS.amberBorder}`,
                color: COLORS.amber,
              }}
            >
              CASH DIVIDEND $0.22 · IN PROGRESS
            </span>
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 13,
                fontWeight: 600,
                padding: "6px 14px",
                borderRadius: 9999,
                backgroundColor: COLORS.emeraldSoft,
                border: `1px solid ${COLORS.emeraldBorder}`,
                color: COLORS.emerald,
              }}
            >
              ● OFFICIAL
            </span>
          </div>
        </div>

        {/* Animated 3-Step Normalisation Equation */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr auto 1.15fr",
            alignItems: "center",
            gap: 18,
            padding: "30px 30px 26px",
            borderBottom: `1px solid ${COLORS.glassBorder}`,
          }}
        >
          <div
            style={{
              padding: "20px 24px",
              borderRadius: 16,
              backgroundColor: "#f7faf9",
              border: `1px solid ${COLORS.glassBorder}`,
              ...fadeUp(frame, 18, 18, 16),
            }}
          >
            <div style={{ fontFamily: FONTS.mono, fontSize: 12, color: COLORS.inkMuted, letterSpacing: "0.1em" }}>
              RAW EQUITY MID
            </div>
            <div style={{ fontFamily: FONTS.mono, fontSize: 40, fontWeight: 600, color: COLORS.ink, marginTop: 8 }}>
              ${g.raw_mid}
            </div>
            <div style={{ fontFamily: FONTS.mono, fontSize: 12.5, color: COLORS.inkMuted, marginTop: 6 }}>
              Robinhood /rhj quote
            </div>
          </div>

          <div
            style={{
              fontFamily: FONTS.mono,
              fontSize: 34,
              fontWeight: 600,
              color: COLORS.inkMuted,
              ...fadeUp(frame, 28, 14, 10),
            }}
          >
            ×
          </div>

          <div
            style={{
              padding: "20px 24px",
              borderRadius: 16,
              backgroundColor: "#f7faf9",
              border: `1px solid ${COLORS.glassBorder}`,
              ...fadeUp(frame, 32, 18, 16),
            }}
          >
            <div style={{ fontFamily: FONTS.mono, fontSize: 12, color: COLORS.inkMuted, letterSpacing: "0.1em" }}>
              ON-CHAIN uiMultiplier()
            </div>
            <div style={{ fontFamily: FONTS.mono, fontSize: 34, fontWeight: 600, color: COLORS.googleBlue, marginTop: 10 }}>
              {g.multiplier}
            </div>
            <div style={{ fontFamily: FONTS.mono, fontSize: 12.5, color: COLORS.inkMuted, marginTop: 8 }}>
              Single-block Multicall3
            </div>
          </div>

          <div
            style={{
              fontFamily: FONTS.mono,
              fontSize: 34,
              fontWeight: 600,
              color: COLORS.emerald,
              ...fadeUp(frame, 44, 14, 10),
            }}
          >
            =
          </div>

          <div
            style={{
              padding: "20px 24px",
              borderRadius: 16,
              backgroundColor: COLORS.emeraldSoft,
              border: `1.5px solid ${COLORS.emeraldBorder}`,
              ...fadeUp(frame, 48, 20, 16),
            }}
          >
            <div style={{ fontFamily: FONTS.mono, fontSize: 12, color: COLORS.emerald, fontWeight: 600, letterSpacing: "0.1em" }}>
              NORMALISED TOKEN MID
            </div>
            <div style={{ fontFamily: FONTS.mono, fontSize: 40, fontWeight: 700, color: COLORS.ink, marginTop: 8 }}>
              ${Number(g.normalised_mid).toFixed(4)}
            </div>
            <div style={{ fontFamily: FONTS.mono, fontSize: 12.5, color: COLORS.emerald, marginTop: 6 }}>
              Exact BigInt (1e18 fixed-point)
            </div>
          </div>
        </div>

        {/* Chainlink Basis Comparison Footer */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            backgroundColor: "#f9fcfb",
            ...fadeUp(frame, 64, 18, 14),
          }}
        >
          {[f245, f247].map((feed, idx) => (
            <div
              key={feed.name}
              style={{
                padding: "20px 30px",
                borderLeft: idx > 0 ? `1px solid ${COLORS.glassBorder}` : "none",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <div style={{ fontFamily: FONTS.sans, fontSize: 17, fontWeight: 600, color: COLORS.ink }}>
                  {feed.name}
                </div>
                <div style={{ fontFamily: FONTS.mono, fontSize: 13, color: COLORS.inkMuted, marginTop: 4 }}>
                  Chainlink TRV · ${Number(feed.price).toFixed(4)} USD
                </div>
              </div>
              <div
                style={{
                  fontFamily: FONTS.mono,
                  fontSize: 24,
                  fontWeight: 700,
                  color: COLORS.emerald,
                }}
              >
                +{feed.diff_bps.toFixed(1)} bps
              </div>
            </div>
          ))}
        </div>
      </VideoMacWindow>

      <VideoPillBar
        left="exact 18-decimal bigint · zero javascript float drift · single-block pinned"
        right={`Block #${g.block_number}`}
      />
    </GlassStage>
  );
};
