import { ImageResponse } from "next/og";

export const alt =
  "NortAI — Five agents read the market before you trade it";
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
          alignItems: "center",
          justifyContent: "center",
          padding: 36,
          backgroundColor: "#EEF4F3",
          color: "#0A1412",
          fontFamily: "system-ui, -apple-system, sans-serif",
          backgroundImage:
            "radial-gradient(circle at 12% 14%, rgba(114, 231, 190, 0.72), transparent 46%), radial-gradient(circle at 88% 18%, rgba(139, 198, 255, 0.68), transparent 46%), radial-gradient(circle at 52% 94%, rgba(255, 202, 168, 0.62), transparent 48%)",
        }}
      >
        {/* Frosted Mint & Prism Glass Panel */}
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            borderRadius: 28,
            padding: "46px 56px",
            backgroundColor: "rgba(255, 255, 255, 0.80)",
            border: "1.5px solid rgba(10, 35, 28, 0.11)",
            boxShadow: "0 28px 60px -24px rgba(15, 42, 38, 0.25)",
          }}
        >
          {/* Top Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 13,
                  backgroundColor: "#0A1915",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg
                  width="36"
                  height="36"
                  viewBox="0 0 32 32"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M7.5 24.5V8.25L21.5 23.75V14.25"
                    stroke="#FFFFFF"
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
                <div
                  style={{
                    display: "flex",
                    fontSize: 30,
                    fontWeight: 700,
                    letterSpacing: "-0.03em",
                    color: "#0A1412",
                  }}
                >
                  <span>NortAI</span>
                  <span style={{ color: "#047857" }}>.</span>
                </div>
                <span
                  style={{
                    fontSize: 13.5,
                    color: "#445A54",
                    letterSpacing: "0.1em",
                  }}
                >
                  SOLANA · AGENT COUNCIL
                </span>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "9px 18px",
                borderRadius: 9999,
                border: "1px solid rgba(16, 185, 129, 0.36)",
                backgroundColor: "rgba(16, 185, 129, 0.13)",
                fontSize: 14.5,
                fontWeight: 600,
                color: "#047857",
              }}
            >
              LIVE MARKET RADAR
            </div>
          </div>

          {/* Center Editorial Headline */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 18,
              maxWidth: 960,
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                fontSize: 64,
                fontWeight: 700,
                lineHeight: 1.05,
                letterSpacing: "-0.036em",
                color: "#0A1412",
              }}
            >
              <span>Five agents read the market</span>
              <span style={{ color: "#047857" }}>
                before you trade it.
              </span>
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 23,
                lineHeight: 1.45,
                color: "#445A54",
                maxWidth: 880,
              }}
            >
              Top gainers and losers, meme coins, hot Solana pools and stock tokens,
              checked by an agent council and signed into a verifiable record.
            </div>
          </div>

          {/* Bottom Pill Strip */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderRadius: 9999,
              padding: "14px 24px",
              backgroundColor: "rgba(255, 255, 255, 0.9)",
              border: "1px solid rgba(10, 35, 28, 0.1)",
              fontSize: 16.5,
              color: "#445A54",
            }}
          >
            <div style={{ display: "flex", gap: 30 }}>
              <div style={{ display: "flex", gap: 7 }}>
                <span style={{ color: "#0A1412", fontWeight: 700 }}>5</span>
                <span>Agents</span>
              </div>
              <div style={{ display: "flex", gap: 7 }}>
                <span style={{ color: "#0A1412", fontWeight: 700 }}>CoinGecko</span>
                <span>Market data</span>
              </div>
              <div style={{ display: "flex", gap: 7 }}>
                <span style={{ color: "#0A1412", fontWeight: 700 }}>
                  MCP + EIP-712
                </span>
              </div>
            </div>
            <span style={{ color: "#047857", fontWeight: 700 }}>
              nortai.vercel.app
            </span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
