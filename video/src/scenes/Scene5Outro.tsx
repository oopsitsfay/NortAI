import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import snapshot from "../live-snapshot.json";
import { COLORS, fadeUp, FONTS } from "../theme";
import { TopChrome } from "./Scene1Clocks";

export const Scene5Outro: React.FC = () => {
  const frame = useCurrentFrame();

  const pillars = [
    { title: "Live Proof Explorer", sub: "36 Chainlink-fed + 212 official tokens" },
    { title: "REST API & MCP Server", sub: "OpenAPI 3.1, /llms.txt & agent tools" },
    { title: "Proof-Linked Alerts", sub: "X & Telegram ready with block anchors" },
    { title: "OffRouter-Ready", sub: "Confidential Locksley enclave receipts" },
  ];

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.navy, padding: "56px 88px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <TopChrome stepLabel="LIVE ON ROBINHOOD CHAIN MAINNET" dark />

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 22, ...fadeUp(frame, 6, 22, 26) }}>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 16,
            fontWeight: 600,
            letterSpacing: "0.18em",
            color: COLORS.okBright,
            textTransform: "uppercase",
          }}
        >
          NORTAI · ROBINHOOD CHAIN STOCK TOKENS
        </div>
        <div
          style={{
            fontFamily: FONTS.serif,
            fontSize: 80,
            fontWeight: 600,
            lineHeight: 1.08,
            letterSpacing: "-0.025em",
            color: "#ffffff",
            maxWidth: 1400,
          }}
        >
          Verify every signal first.
          <br />
          <span style={{ color: COLORS.okBright }}>Let agents build on top.</span>
        </div>

        <div
          style={{
            marginTop: 10,
            padding: "16px 38px",
            borderRadius: 12,
            backgroundColor: COLORS.ok,
            color: "#ffffff",
            fontFamily: FONTS.mono,
            fontSize: 32,
            fontWeight: 600,
            letterSpacing: "-0.01em",
            boxShadow: "0 14px 36px rgba(13, 122, 89, 0.35)",
            ...fadeUp(frame, 20, 18, 18),
          }}
        >
          {snapshot.api_url.replace(/^https?:\/\//, "")}
        </div>
      </div>

      {/* Four Architecture Pillars */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 18 }}>
        {pillars.map((p, i) => (
          <div
            key={p.title}
            style={{
              backgroundColor: COLORS.navySoft,
              border: "1px solid rgba(255,255,255,0.14)",
              borderRadius: 12,
              padding: "22px 24px",
              ...fadeUp(frame, 28 + i * 7, 16, 18),
            }}
          >
            <div style={{ fontFamily: FONTS.sans, fontSize: 20, fontWeight: 700, color: "#ffffff" }}>{p.title}</div>
            <div style={{ fontFamily: FONTS.mono, fontSize: 14, color: "#a7b8ce", marginTop: 6, lineHeight: 1.4 }}>{p.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: FONTS.mono, fontSize: 14, color: "#8fa2bc" }}>
        <span>NORTAI · READ-ONLY PROOF &amp; SIGNAL INFRASTRUCTURE · NOT FINANCIAL ADVICE</span>
        <span>EIP-712 SIGNER: {snapshot.signer}</span>
      </div>
    </AbsoluteFill>
  );
};
