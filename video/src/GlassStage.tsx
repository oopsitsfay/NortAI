import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COLORS, FONTS } from "./theme";

/** Bespoke NortAI geometric North-Star N mark */
export const NortAIMarkSvg: React.FC<{ size?: number }> = ({ size = 40 }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: Math.round(size * 0.26),
      backgroundColor: COLORS.primary,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    }}
  >
    <svg width={Math.round(size * 0.72)} height={Math.round(size * 0.72)} viewBox="0 0 32 32" fill="none">
      <path
        d="M7.5 24.5V8.25L21.5 23.75V14.25"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M21.5 5.5L23.15 9.35L27 11L23.15 12.65L21.5 16.5L19.85 12.65L16 11L19.85 9.35L21.5 5.5Z"
        fill={COLORS.emeraldBright}
      />
    </svg>
  </div>
);

/** Continuous Mint & Prism Light fluid canvas with gently drifting blurred orbs + floating glass shell */
export const GlassStage: React.FC<{
  index: string;
  label: string;
  phaseOffset?: number;
  children: React.ReactNode;
}> = ({ index, label, phaseOffset = 0, children }) => {
  const frame = useCurrentFrame();
  const t = (frame + phaseOffset) / 60;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.canvas,
        overflow: "hidden",
        padding: "36px 56px 40px",
        display: "flex",
        flexDirection: "column",
        gap: 22,
        fontFamily: FONTS.sans,
      }}
    >
      {/* Drifting Mint & Prism soft radial colour orbs */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 980,
            height: 980,
            borderRadius: "50%",
            backgroundColor: COLORS.orbMint,
            filter: "blur(135px)",
            opacity: 0.76,
            left: -240 + Math.sin(t * 0.65) * 46,
            top: -280 + Math.cos(t * 0.5) * 38,
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 880,
            height: 880,
            borderRadius: "50%",
            backgroundColor: COLORS.orbSky,
            filter: "blur(135px)",
            opacity: 0.72,
            right: -220 + Math.cos(t * 0.55) * 44,
            top: -60 + Math.sin(t * 0.6) * 42,
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 780,
            height: 780,
            borderRadius: "50%",
            backgroundColor: COLORS.orbApricot,
            filter: "blur(130px)",
            opacity: 0.68,
            left: 340 + Math.sin(t * 0.45) * 52,
            bottom: -320 + Math.cos(t * 0.5) * 32,
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 660,
            height: 660,
            borderRadius: "50%",
            backgroundColor: COLORS.orbSeafoam,
            filter: "blur(120px)",
            opacity: 0.66,
            right: 120 + Math.cos(t * 0.48) * 38,
            bottom: -140 + Math.sin(t * 0.52) * 30,
          }}
        />
      </div>

      {/* Floating Glass Pill Navbar (toggle-free, matching nortai.vercel.app) */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          height: 72,
          padding: "0 26px",
          borderRadius: 9999,
          backgroundColor: COLORS.glassBg,
          border: `1.5px solid ${COLORS.glassEdge}`,
          boxShadow:
            "0 0 0 1px rgba(10,35,28,0.08), 0 18px 42px -24px rgba(15,42,38,0.28)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <NortAIMarkSvg size={38} />
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 23,
              fontWeight: 600,
              letterSpacing: "-0.025em",
              color: COLORS.ink,
            }}
          >
            NortAI<span style={{ color: COLORS.emerald }}>.</span>
          </div>
          <div
            style={{
              fontFamily: FONTS.mono,
              fontSize: 13,
              letterSpacing: "0.12em",
              color: COLORS.inkMuted,
              backgroundColor: "rgba(255,255,255,0.75)",
              border: `1px solid ${COLORS.glassBorder}`,
              borderRadius: 9999,
              padding: "5px 12px",
            }}
          >
            CHAIN 4663
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontFamily: FONTS.mono,
            fontSize: 14,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              backgroundColor: COLORS.emeraldBright,
            }}
          />
          <span style={{ color: COLORS.ink, fontWeight: 600 }}>{label}</span>
          <span style={{ color: COLORS.inkMuted }}>· {index}</span>
        </div>

        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 14,
            fontWeight: 500,
            color: "#ffffff",
            backgroundColor: COLORS.primary,
            padding: "9px 18px",
            borderRadius: 9999,
          }}
        >
          nortai.vercel.app ↗
        </div>
      </div>

      {/* Main Floating Rounded Frosted Glass Panel */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          borderRadius: 34,
          padding: "40px 48px 34px",
          backgroundColor: COLORS.glassBg,
          border: `1.5px solid ${COLORS.glassEdge}`,
          boxShadow:
            "0 0 0 1px rgba(10,35,28,0.075), 0 32px 72px -30px rgba(15,42,38,0.28)",
          overflow: "hidden",
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

/** Box-shaped macOS window showcase matching the website's MacWindow */
export const VideoMacWindow: React.FC<{
  url: string;
  dark?: boolean;
  accentColor?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ url, dark = false, accentColor, style, children }) => (
  <div
    style={{
      borderRadius: 20,
      overflow: "hidden",
      backgroundColor: dark ? COLORS.windowDarkBg : COLORS.windowBg,
      border: `1.5px solid ${dark ? COLORS.windowDarkBorder : COLORS.glassBorder}`,
      boxShadow: dark
        ? "0 28px 64px -26px rgba(5,16,14,0.65)"
        : "0 26px 56px -26px rgba(15,42,38,0.28), 0 4px 14px -6px rgba(15,42,38,0.08)",
      display: "flex",
      flexDirection: "column",
      ...style,
    }}
  >
    {/* Title bar */}
    <div
      style={{
        height: 46,
        padding: "0 18px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: dark ? COLORS.windowDarkBar : COLORS.windowBar,
        borderBottom: `1px solid ${dark ? COLORS.windowDarkBorder : COLORS.glassBorder}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 9, width: 64 }}>
        <span style={{ width: 13, height: 13, borderRadius: "50%", backgroundColor: "#ff5f57" }} />
        <span style={{ width: 13, height: 13, borderRadius: "50%", backgroundColor: "#febc2e" }} />
        <span style={{ width: 13, height: 13, borderRadius: "50%", backgroundColor: "#28c840" }} />
      </div>

      <div
        style={{
          fontFamily: FONTS.mono,
          fontSize: 13.5,
          color: dark ? "#9bb0ad" : COLORS.inkMuted,
          backgroundColor: dark ? "#090d0f" : "#ffffff",
          border: `1px solid ${dark ? COLORS.windowDarkBorder : COLORS.glassBorder}`,
          borderRadius: 9,
          padding: "4px 18px",
          maxWidth: 580,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {url}
      </div>

      <div style={{ width: 64, display: "flex", justifyContent: "flex-end" }}>
        {accentColor ? (
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              backgroundColor: accentColor,
            }}
          />
        ) : null}
      </div>
    </div>

    {accentColor ? (
      <div style={{ height: 4, width: "100%", backgroundColor: accentColor }} />
    ) : null}

    <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      {children}
    </div>
  </div>
);

/** Compact pill footer bar inside GlassPanel */
export const VideoPillBar: React.FC<{ left: string; right: string }> = ({
  left,
  right,
}) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      borderRadius: 9999,
      padding: "11px 22px",
      backgroundColor: COLORS.glassStrong,
      border: `1px solid ${COLORS.glassBorder}`,
      fontFamily: FONTS.mono,
      fontSize: 14,
    }}
  >
    <span style={{ color: COLORS.inkMuted }}>{left}</span>
    <span style={{ color: COLORS.emerald, fontWeight: 600 }}>{right}</span>
  </div>
);
