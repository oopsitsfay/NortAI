import React from "react";
import { useCurrentFrame } from "remotion";
import snapshot from "../live-snapshot.json";
import { GlassStage, NortAIMarkSvg, VideoPillBar } from "../GlassStage";
import { COLORS, fadeUp, FONTS } from "../theme";

export const Scene5Outro: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <GlassStage index="05 / 05" label="LIVE ON MAINNET" phaseOffset={480}>
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          gap: 28,
        }}
      >
        {/* Centered Brand Emblem */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 20,
            ...fadeUp(frame, 4, 18, 18),
          }}
        >
          <NortAIMarkSvg size={76} />
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 62,
              fontWeight: 700,
              letterSpacing: "-0.04em",
              color: COLORS.ink,
            }}
          >
            NortAI<span style={{ color: COLORS.emerald }}>.</span>
          </div>
        </div>

        {/* Tagline */}
        <div
          style={{
            fontFamily: FONTS.sans,
            fontSize: 54,
            fontWeight: 600,
            letterSpacing: "-0.035em",
            lineHeight: 1.08,
            color: COLORS.ink,
            maxWidth: 1180,
            ...fadeUp(frame, 14, 18, 18),
          }}
        >
          <span
            style={{
              fontFamily: FONTS.serif,
              fontStyle: "italic",
              fontWeight: 400,
              color: COLORS.emerald,
            }}
          >
            Verifiable
          </span>{" "}
          financial truth for AI agents — live on Robinhood Chain
          <span style={{ color: COLORS.emerald }}>.</span>
        </div>

        {/* 4 Compact Frosted Spec Pills */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 14,
            ...fadeUp(frame, 26, 18, 14),
          }}
        >
          {[
            `${snapshot.chainlink_fed_tokens} Chainlink Feeds`,
            `${snapshot.total_official_tokens} Official Stock Tokens`,
            "MCP · /llms.txt · EIP-712",
            "Open Access · $NORT Ready",
          ].map((item) => (
            <div
              key={item}
              style={{
                fontFamily: FONTS.mono,
                fontSize: 16,
                fontWeight: 500,
                color: COLORS.ink,
                padding: "11px 22px",
                borderRadius: 9999,
                backgroundColor: COLORS.glassStrong,
                border: `1px solid ${COLORS.glassBorderStrong}`,
              }}
            >
              {item}
            </div>
          ))}
        </div>

        {/* Primary CTA Pill */}
        <div
          style={{
            marginTop: 8,
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            padding: "16px 36px",
            borderRadius: 9999,
            backgroundColor: COLORS.primary,
            color: "#ffffff",
            fontFamily: FONTS.mono,
            fontSize: 22,
            fontWeight: 600,
            boxShadow: "0 20px 44px -18px rgba(10,25,21,0.5)",
            ...fadeUp(frame, 36, 18, 14),
          }}
        >
          <span>nortai.vercel.app</span>
          <span style={{ color: COLORS.emeraldBright }}>↗</span>
        </div>
      </div>

      <VideoPillBar
        left="non-custodial · read-only · robinhood chain (4663) · rfc 8785 + eip-712"
        right="Explore · Verify · Connect Agent"
      />
    </GlassStage>
  );
};
