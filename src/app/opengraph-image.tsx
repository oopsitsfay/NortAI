import { ImageResponse } from "next/og";

export const alt = "NortAI — Verifiable Market State for Stock Tokens on Robinhood Chain";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#090B0E",
          color: "#F4F6F9",
          padding: "58px 72px",
          fontFamily: "system-ui, -apple-system, sans-serif",
          backgroundImage:
            "radial-gradient(ellipse 80% 55% at 80% 10%, rgba(16, 185, 129, 0.16), transparent 68%)",
        }}
      >
        {/* Top Row: Bespoke Brand Mark + Chain Pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div
              style={{
                width: 54,
                height: 54,
                borderRadius: 13,
                backgroundColor: "#F4F6F9",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="38"
                height="38"
                viewBox="0 0 32 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M7.5 24.5V8.25L21.5 23.75V14.25"
                  stroke="#090B0E"
                  strokeWidth="3.2"
                  strokeLinecap="square"
                />
                <path
                  d="M21.5 5.5L23.15 9.35L27 11L23.15 12.65L21.5 16.5L19.85 12.65L16 11L19.85 9.35L21.5 5.5Z"
                  fill="#10B981"
                />
              </svg>
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: 30,
                  fontWeight: 700,
                  letterSpacing: "-0.03em",
                  color: "#FFFFFF",
                }}
              >
                NortAI
              </span>
              <span
                style={{
                  fontSize: 15,
                  color: "#98A2B3",
                  letterSpacing: "0.08em",
                }}
              >
                ROBINHOOD CHAIN · CHAIN ID 4663
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "10px 18px",
              borderRadius: 10,
              border: "1px solid rgba(16, 185, 129, 0.35)",
              backgroundColor: "rgba(16, 185, 129, 0.12)",
              fontSize: 16,
              fontWeight: 600,
              color: "#34D399",
            }}
          >
            LIVE ON MAINNET
          </div>
        </div>

        {/* Center Headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 20,
            maxWidth: 960,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 68,
              fontWeight: 700,
              lineHeight: 1.06,
              letterSpacing: "-0.035em",
              color: "#FFFFFF",
            }}
          >
            <span>Verifiable market state</span>
            <span style={{ color: "#10B981" }}>for Stock Tokens.</span>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 25,
              lineHeight: 1.45,
              color: "#98A2B3",
              maxWidth: 880,
            }}
          >
            Three independent trading clocks, exact 18-decimal corporate-action
            normalisation, and block-pinned EIP-712 proofs.
          </div>
        </div>

        {/* Bottom Telemetry Strip */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #1E242E",
            paddingTop: 24,
            fontSize: 18,
            color: "#98A2B3",
          }}
        >
          <div style={{ display: "flex", gap: 36 }}>
            <div style={{ display: "flex", gap: 8 }}>
              <span style={{ color: "#FFFFFF", fontWeight: 700 }}>36</span>
              <span>Chainlink-Fed</span>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <span style={{ color: "#FFFFFF", fontWeight: 700 }}>212</span>
              <span>Official Tokens</span>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <span style={{ color: "#FFFFFF", fontWeight: 700 }}>RFC 8785</span>
              <span>+ EIP-712</span>
            </div>
          </div>
          <span style={{ color: "#34D399", fontWeight: 600 }}>
            nortai.vercel.app
          </span>
        </div>
      </div>
    ),
    size,
  );
}
