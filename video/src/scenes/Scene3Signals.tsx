import React from "react";
import { useCurrentFrame } from "remotion";
import { GlassStage, VideoMacWindow, VideoPillBar } from "../GlassStage";
import { COLORS, fadeUp, FONTS } from "../theme";

export const Scene3Signals: React.FC = () => {
  const frame = useCurrentFrame();

  const models = [
    {
      name: "Deterministic Proof Engine",
      id: "nortai-engine@0.1 · BigInt + Rules",
      status: "LIVE NOW",
      bg: COLORS.emeraldSoft,
      border: COLORS.emeraldBorder,
      color: COLORS.emerald,
    },
    {
      name: "OffRouter Confidential Reasoning",
      id: "locksley-27b · ?explain=true",
      status: "READY",
      bg: COLORS.amberSoft,
      border: COLORS.amberBorder,
      color: COLORS.amber,
    },
    {
      name: "Multi-Model & TEE Enclaves",
      id: "anomaly & risk routers · $NORT funded",
      status: "NEXT",
      bg: "rgba(10,35,28,0.06)",
      border: COLORS.glassBorder,
      color: COLORS.inkSecondary,
    },
  ];

  return (
    <GlassStage index="03 / 05" label="AI AGENTS & MODELS" phaseOffset={240}>
      {/* Headline */}
      <div style={{ ...fadeUp(frame, 2, 18, 20) }}>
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
          Built for{" "}
          <span
            style={{
              fontFamily: FONTS.serif,
              fontStyle: "italic",
              fontWeight: 400,
              color: COLORS.emerald,
            }}
          >
            AI agents
          </span>
          . Deterministic math before models
          <span style={{ color: COLORS.emerald }}>.</span>
        </div>
        <div
          style={{
            fontFamily: FONTS.sans,
            fontSize: 21,
            color: COLORS.inkSecondary,
            marginTop: 12,
          }}
        >
          Native MCP tools, /llms.txt auto-discovery, and strict isolation between verifiable market math and AI model commentary.
        </div>
      </div>

      {/* Side-by-Side Mac Windows: Dark MCP Terminal + Light Model Stack */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1.1fr",
          gap: 28,
          alignItems: "stretch",
        }}
      >
        {/* Left: Dark macOS Terminal showing MCP & Agent Tools */}
        <VideoMacWindow
          url="claude_desktop_config.json — nortai mcp"
          dark
          style={{ ...fadeUp(frame, 12, 20, 22) }}
        >
          <div style={{ padding: "24px 28px", fontFamily: FONTS.mono, fontSize: 16.5, lineHeight: 1.65, color: "#e6f0ee" }}>
            <div style={{ color: "#72e7be", marginBottom: 10 }}>
              {"// Auto-discovered via /llms.txt & /openapi.json"}
            </div>
            <div>{"{"}</div>
            <div style={{ paddingLeft: 20 }}>
              <span style={{ color: "#8bc6ff" }}>&quot;mcpServers&quot;</span>: {"{"}
            </div>
            <div style={{ paddingLeft: 40 }}>
              <span style={{ color: "#8bc6ff" }}>&quot;nortai&quot;</span>: {"{"}
            </div>
            <div style={{ paddingLeft: 60 }}>
              <span style={{ color: "#ffcaa8" }}>&quot;command&quot;</span>: &quot;npx&quot;,
            </div>
            <div style={{ paddingLeft: 60 }}>
              <span style={{ color: "#ffcaa8" }}>&quot;args&quot;</span>: [&quot;tsx&quot;, &quot;src/mcp/server.ts&quot;]
            </div>
            <div style={{ paddingLeft: 40 }}>{"}"}</div>
            <div style={{ paddingLeft: 20 }}>{"}"}</div>
            <div>{"}"}</div>

            <div
              style={{
                marginTop: 22,
                paddingTop: 16,
                borderTop: "1px solid rgba(255,255,255,0.12)",
                display: "flex",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              {[
                "get_market_session",
                "get_asset_state",
                "verify_evidence",
                "get_alerts",
              ].map((tool) => (
                <span
                  key={tool}
                  style={{
                    fontSize: 12.5,
                    padding: "4px 10px",
                    borderRadius: 9999,
                    backgroundColor: "rgba(114,231,190,0.14)",
                    border: "1px solid rgba(114,231,190,0.34)",
                    color: "#72e7be",
                  }}
                >
                  {tool}()
                </span>
              ))}
            </div>
          </div>
        </VideoMacWindow>

        {/* Right: Light macOS Model Stack & Guardrail Window */}
        <VideoMacWindow
          url="nortai.vercel.app/architecture/models"
          accentColor={COLORS.emeraldBright}
          style={{ ...fadeUp(frame, 20, 20, 22) }}
        >
          <div style={{ display: "flex", flexDirection: "column", height: "100%", justifyContent: "space-between" }}>
            <div>
              {models.map((m, idx) => (
                <div
                  key={m.name}
                  style={{
                    padding: "20px 26px",
                    borderTop: idx > 0 ? `1px solid ${COLORS.glassBorder}` : "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 16,
                    ...fadeUp(frame, 28 + idx * 10, 16, 14),
                  }}
                >
                  <div>
                    <div style={{ fontFamily: FONTS.sans, fontSize: 19, fontWeight: 600, color: COLORS.ink }}>
                      {m.name}
                    </div>
                    <div style={{ fontFamily: FONTS.mono, fontSize: 13.5, color: COLORS.inkMuted, marginTop: 4 }}>
                      {m.id}
                    </div>
                  </div>
                  <span
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 12,
                      fontWeight: 600,
                      padding: "5px 12px",
                      borderRadius: 9999,
                      backgroundColor: m.bg,
                      border: `1px solid ${m.border}`,
                      color: m.color,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {m.status}
                  </span>
                </div>
              ))}
            </div>

            {/* Live Unverified Feed Guardrail Callout */}
            <div
              style={{
                margin: "0 22px 22px",
                padding: "16px 20px",
                borderRadius: 14,
                backgroundColor: COLORS.amberSoft,
                border: `1px solid ${COLORS.amberBorder}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                ...fadeUp(frame, 62, 16, 12),
              }}
            >
              <div>
                <div style={{ fontFamily: FONTS.mono, fontSize: 12.5, fontWeight: 700, color: COLORS.amber }}>
                  AGENT GUARDRAIL · ANT / USD
                </div>
                <div style={{ fontFamily: FONTS.sans, fontSize: 14.5, color: COLORS.ink, marginTop: 3 }}>
                  Unverified oracle basis flagged before execution — zero silent assumptions.
                </div>
              </div>
              <span
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 9,
                  backgroundColor: COLORS.anthropicCoral,
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: FONTS.mono,
                  fontWeight: 700,
                  fontSize: 15,
                  flexShrink: 0,
                }}
              >
                A
              </span>
            </div>
          </div>
        </VideoMacWindow>
      </div>

      <VideoPillBar
        left="the core rule · never let an llm invent a price — models read signed proofs only"
        right="MCP + /llms.txt + OffRouter"
      />
    </GlassStage>
  );
};
