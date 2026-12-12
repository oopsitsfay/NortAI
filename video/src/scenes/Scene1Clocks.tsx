import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { GlassStage, VideoMacWindow, VideoPillBar } from "../GlassStage";
import { COLORS, fadeUp, FONTS } from "../theme";

export const Scene1Clocks: React.FC = () => {
  const frame = useCurrentFrame();

  // Sweep live ET clock from 03:30 ET (210m) -> 10:00 ET (600m) across frames 14..110
  // highlighting the real 04:00-07:00 ET Robinhood vs Chainlink clock divergence.
  const minsET = interpolate(frame, [14, 110], [210, 600], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const hh = Math.floor(minsET / 60);
  const mm = Math.floor(minsET % 60);
  const timeStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} ET`;
  const markerPct = (minsET / 1440) * 100;

  const euSession =
    minsET < 420 ? "OVERNIGHT" : minsET < 570 ? "PRE_MARKET" : "REGULAR";
  const orSession =
    minsET < 240 ? "OVERNIGHT" : minsET < 570 ? "PRE_MARKET" : "REGULAR";
  const diverges = euSession !== orSession;

  return (
    <GlassStage index="01 / 05" label="WHAT NORTAI BUILDS" phaseOffset={0}>
      {/* Hero Headline */}
      <div style={{ ...fadeUp(frame, 2, 18, 20) }}>
        <div
          style={{
            fontFamily: FONTS.sans,
            fontSize: 64,
            fontWeight: 600,
            lineHeight: 1.04,
            letterSpacing: "-0.036em",
            color: COLORS.ink,
          }}
        >
          The{" "}
          <span
            style={{
              fontFamily: FONTS.serif,
              fontStyle: "italic",
              fontWeight: 400,
              color: COLORS.emerald,
              letterSpacing: "-0.015em",
            }}
          >
            verifiable
          </span>{" "}
          truth layer for AI agents
          <span style={{ color: COLORS.emerald }}>.</span>
        </div>
        <div
          style={{
            fontFamily: FONTS.sans,
            fontSize: 22,
            color: COLORS.inkSecondary,
            marginTop: 14,
            maxWidth: 1320,
            lineHeight: 1.45,
          }}
        >
          Stock Tokens trade 24/7 on Robinhood Chain while traditional clocks conflict. NortAI tracks all three schedules independently — never guessed, never conflated.
        </div>
      </div>

      {/* Live 3-Clock macOS Showcase Window */}
      <VideoMacWindow
        url="nortai.vercel.app/v1/session"
        accentColor={diverges ? COLORS.amber : COLORS.emeraldBright}
        style={{ ...fadeUp(frame, 10, 20, 24) }}
      >
        {/* Three Clocks Row */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            borderBottom: `1px solid ${COLORS.glassBorder}`,
          }}
        >
          {[
            {
              title: "ROBINHOOD END-USER CLOCK",
              value: euSession,
              pill:
                euSession === "OVERNIGHT"
                  ? "bucket: overnight"
                  : euSession === "PRE_MARKET"
                    ? "bucket: extended"
                    : "bucket: regular",
              sub: "Pre-market opens 07:00 ET · Regular 09:30 ET",
              accent: COLORS.ink,
              pillBg: "rgba(10,35,28,0.06)",
              pillBorder: COLORS.glassBorder,
              pillColor: COLORS.inkSecondary,
            },
            {
              title: "CHAINLINK 24/5 ORACLE CLOCK",
              value: orSession,
              pill: diverges ? "CLOCK DIVERGENCE" : "IN SYNC",
              sub: "Pre-market opens 04:00 ET · Pauses weekends",
              accent: diverges ? COLORS.amber : COLORS.emerald,
              pillBg: diverges ? COLORS.amberSoft : COLORS.emeraldSoft,
              pillBorder: diverges ? COLORS.amberBorder : COLORS.emeraldBorder,
              pillColor: diverges ? COLORS.amber : COLORS.emerald,
            },
            {
              title: "TOKENIZATION MINT / BURN",
              value: "OPEN",
              pill: "AP WINDOW ONLY",
              sub: "Mon 02:00 – Sat 02:00 Europe/Paris (CET/CEST)",
              accent: COLORS.emerald,
              pillBg: COLORS.emeraldSoft,
              pillBorder: COLORS.emeraldBorder,
              pillColor: COLORS.emerald,
            },
          ].map((c, idx) => (
            <div
              key={c.title}
              style={{
                padding: "26px 28px",
                borderLeft: idx > 0 ? `1px solid ${COLORS.glassBorder}` : "none",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 12.5,
                    letterSpacing: "0.1em",
                    color: COLORS.inkMuted,
                  }}
                >
                  {c.title}
                </span>
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 11.5,
                    fontWeight: 600,
                    padding: "4px 10px",
                    borderRadius: 9999,
                    backgroundColor: c.pillBg,
                    border: `1px solid ${c.pillBorder}`,
                    color: c.pillColor,
                    whiteSpace: "nowrap",
                  }}
                >
                  {c.pill}
                </span>
              </div>
              <div
                style={{
                  fontFamily: FONTS.mono,
                  fontSize: 38,
                  fontWeight: 600,
                  letterSpacing: "-0.02em",
                  color: c.accent,
                  marginTop: 14,
                }}
              >
                {c.value}
              </div>
              <div
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 15.5,
                  color: COLORS.inkSecondary,
                  marginTop: 8,
                }}
              >
                {c.sub}
              </div>
            </div>
          ))}
        </div>

        {/* Live 24-Hour ET Sweep Bar */}
        <div style={{ padding: "24px 30px 28px", backgroundColor: "#f8fbfa" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 14,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                fontFamily: FONTS.mono,
                fontSize: 17,
              }}
            >
              <span style={{ fontWeight: 700, color: COLORS.ink }}>
                US EASTERN TIME: {timeStr}
              </span>
              {diverges ? (
                <span
                  style={{
                    backgroundColor: COLORS.amberSoft,
                    border: `1px solid ${COLORS.amberBorder}`,
                    color: COLORS.amber,
                    padding: "4px 12px",
                    borderRadius: 9999,
                    fontSize: 13.5,
                    fontWeight: 600,
                  }}
                >
                  04:00–07:00 ET GAP · CHAINLINK PRE-MARKET / ROBINHOOD OVERNIGHT
                </span>
              ) : (
                <span
                  style={{
                    backgroundColor: COLORS.emeraldSoft,
                    border: `1px solid ${COLORS.emeraldBorder}`,
                    color: COLORS.emerald,
                    padding: "4px 12px",
                    borderRadius: 9999,
                    fontSize: 13.5,
                    fontWeight: 600,
                  }}
                >
                  SESSION CLOCKS ALIGNED
                </span>
              )}
            </div>
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 13,
                color: COLORS.inkMuted,
              }}
            >
              NYSE 2026–2027 CALENDAR
            </span>
          </div>

          <div
            style={{
              position: "relative",
              height: 44,
              borderRadius: 12,
              backgroundColor: "#e6efec",
              border: `1px solid ${COLORS.glassBorder}`,
              overflow: "hidden",
              display: "flex",
            }}
          >
            {/* 00:00–04:00 Overnight */}
            <div style={{ width: "16.67%", backgroundColor: "rgba(10,35,28,0.06)" }} />
            {/* 04:00–07:00 Divergence Band */}
            <div
              style={{
                width: "12.5%",
                backgroundColor: diverges
                  ? "rgba(245,158,11,0.30)"
                  : "rgba(245,158,11,0.16)",
                borderLeft: `1px dashed ${COLORS.amber}`,
                borderRight: `1px dashed ${COLORS.amber}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: FONTS.mono,
                fontSize: 11.5,
                fontWeight: 600,
                color: COLORS.amber,
              }}
            >
              04–07 GAP
            </div>
            {/* 07:00–09:30 Pre-Market */}
            <div
              style={{
                width: "10.42%",
                backgroundColor: "rgba(139,198,255,0.28)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: FONTS.mono,
                fontSize: 11.5,
                color: COLORS.inkSecondary,
              }}
            >
              PRE
            </div>
            {/* 09:30–16:00 Regular */}
            <div
              style={{
                width: "27.08%",
                backgroundColor: "rgba(16,185,129,0.24)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: FONTS.mono,
                fontSize: 12.5,
                fontWeight: 600,
                color: COLORS.emerald,
              }}
            >
              REGULAR · 09:30–16:00 ET
            </div>
            {/* 16:00–20:00 After Hours */}
            <div
              style={{
                width: "16.67%",
                backgroundColor: "rgba(139,198,255,0.22)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: FONTS.mono,
                fontSize: 11.5,
                color: COLORS.inkSecondary,
              }}
            >
              EXTENDED
            </div>
            {/* 20:00–24:00 Overnight */}
            <div style={{ flex: 1, backgroundColor: "rgba(10,35,28,0.06)" }} />

            {/* Moving Playhead Marker */}
            <div
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${markerPct}%`,
                width: 4,
                backgroundColor: COLORS.primary,
                boxShadow: "0 0 12px rgba(10,25,21,0.45)",
              }}
            />
          </div>
        </div>
      </VideoMacWindow>

      <VideoPillBar
        left="3 independent clocks · robinhood end-user · chainlink 24/5 · cet/cest mint/burn"
        right="GET /v1/session"
      />
    </GlassStage>
  );
};
