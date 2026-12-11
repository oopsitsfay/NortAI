import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { COLORS, fadeUp, FONTS } from "../theme";

export const TopChrome: React.FC<{ stepLabel: string; dark?: boolean }> = ({ stepLabel, dark }) => (
  <div
    style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      paddingBottom: 24,
      borderBottom: `1px solid ${dark ? "rgba(255,255,255,0.14)" : COLORS.line}`,
    }}
  >
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div
        style={{
          width: 36,
          height: 36,
          borderRadius: 9,
          backgroundColor: dark ? COLORS.okBright : COLORS.navy,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg width="24" height="24" viewBox="0 0 32 32" fill="none">
          <path d="M7.5 24.5V8.25L21.5 23.75V14.25" stroke={dark ? COLORS.navy : "#FFFFFF"} strokeWidth="3.2" strokeLinecap="square" />
          <path d="M21.5 5.5L23.15 9.35L27 11L23.15 12.65L21.5 16.5L19.85 12.65L16 11L19.85 9.35L21.5 5.5Z" fill={COLORS.okBright} />
        </svg>
      </div>
      <div>
        <div style={{ fontFamily: FONTS.sans, fontWeight: 700, fontSize: 21, color: dark ? "#fff" : COLORS.ink, letterSpacing: "-0.02em" }}>
          NortAI
        </div>
        <div style={{ fontFamily: FONTS.mono, fontSize: 13, color: dark ? "#9fb0c7" : COLORS.inkMuted }}>
          ROBINHOOD CHAIN · CHAIN ID 4663
        </div>
      </div>
    </div>
    <div
      style={{
        fontFamily: FONTS.mono,
        fontSize: 14,
        color: dark ? "#cbd5e1" : COLORS.inkSecondary,
        padding: "7px 14px",
        borderRadius: 7,
        border: `1px solid ${dark ? "rgba(255,255,255,0.16)" : COLORS.lineStrong}`,
        backgroundColor: dark ? "rgba(255,255,255,0.06)" : COLORS.surface,
      }}
    >
      {stepLabel}
    </div>
  </div>
);

export const Scene1Clocks: React.FC = () => {
  const frame = useCurrentFrame();

  // Sweep live ET clock linearly from 03:30 ET (210 min) -> 10:00 ET (600 min) across frames 14..110
  // so the 04:00-07:00 ET Robinhood vs Chainlink clock divergence window is clearly visible.
  const minsET = interpolate(frame, [14, 110], [210, 600], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const hh = Math.floor(minsET / 60);
  const mm = Math.floor(minsET % 60);
  const timeStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} ET`;
  const markerPct = (minsET / 1440) * 100;

  const euSession = minsET < 420 ? "OVERNIGHT" : minsET < 570 ? "PRE_MARKET" : "REGULAR";
  const orSession = minsET < 240 ? "OVERNIGHT" : minsET < 570 ? "PRE_MARKET" : "REGULAR";
  const diverges = euSession !== orSession;

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bg, padding: "56px 88px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <TopChrome stepLabel="01 / SESSION-AWARE MARKET CLOCKS" />

      <div style={{ marginTop: 36, ...fadeUp(frame, 4, 20, 26) }}>
        <div
          style={{
            fontFamily: FONTS.serif,
            fontSize: 72,
            fontWeight: 600,
            lineHeight: 1.08,
            letterSpacing: "-0.025em",
            color: COLORS.ink,
            maxWidth: 1460,
          }}
        >
          Stock Tokens trade 24/7.
          <br />
          <span style={{ color: COLORS.ok }}>Traditional market clocks don’t.</span>
        </div>
        <div style={{ fontFamily: FONTS.sans, fontSize: 25, color: COLORS.inkSecondary, marginTop: 18, maxWidth: 1220, lineHeight: 1.45 }}>
          Agents need three separate clocks — Robinhood end-user sessions, Chainlink 24/5 oracle hours, and the CET/CEST mint/burn window — never guessed, never conflated.
        </div>
      </div>

      {/* Live Clocks Card */}
      <div
        style={{
          backgroundColor: COLORS.surface,
          border: `1.5px solid ${COLORS.lineStrong}`,
          borderRadius: 16,
          boxShadow: "0 14px 36px rgba(17,19,22,0.06)",
          overflow: "hidden",
          ...fadeUp(frame, 14, 22, 30),
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr" }}>
          {[
            { label: "ROBINHOOD END-USER CLOCK (ET)", value: euSession, tag: euSession === "OVERNIGHT" ? "bucket: overnight" : euSession === "PRE_MARKET" ? "bucket: extended" : "bucket: market", sub: "Pre-market opens 07:00 ET · Regular 09:30 ET", accent: COLORS.ink },
            { label: "CHAINLINK 24/5 ORACLE CLOCK (ET)", value: orSession, tag: diverges ? "clock divergence" : "aligned", sub: "Pre-market opens 04:00 ET · No weekend heartbeats", accent: diverges ? COLORS.warn : COLORS.ok },
            { label: "TOKENIZATION WINDOW (CET/CEST)", value: "OPEN", tag: "AP mint/burn only", sub: "Mon 02:00 – Sat 02:00 Europe/Paris", accent: COLORS.ok },
          ].map((c, idx) => (
            <div
              key={c.label}
              style={{
                padding: "26px 30px",
                borderRight: idx < 2 ? `1px solid ${COLORS.line}` : "none",
              }}
            >
              <div style={{ fontFamily: FONTS.sans, fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", color: COLORS.inkMuted }}>{c.label}</div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
                <span style={{ fontFamily: FONTS.mono, fontSize: 30, fontWeight: 600, color: c.accent }}>{c.value}</span>
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 14,
                    padding: "4px 10px",
                    borderRadius: 6,
                    backgroundColor: c.tag === "clock divergence" ? COLORS.warnBg : COLORS.inset,
                    color: c.tag === "clock divergence" ? COLORS.warn : COLORS.inkSecondary,
                    border: `1px solid ${c.tag === "clock divergence" ? COLORS.warnLine : COLORS.line}`,
                  }}
                >
                  {c.tag}
                </span>
              </div>
              <div style={{ fontFamily: FONTS.mono, fontSize: 15, color: COLORS.inkSecondary, marginTop: 10 }}>{c.sub}</div>
            </div>
          ))}
        </div>

        {/* 24-Hour US Eastern Session Bar */}
        <div style={{ borderTop: `1px solid ${COLORS.line}`, backgroundColor: COLORS.subtle, padding: "22px 30px 26px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: FONTS.mono, fontSize: 15, color: COLORS.inkSecondary, marginBottom: 12 }}>
            <span>24-HOUR US EASTERN SESSION MAP</span>
            <span style={{ fontWeight: 600, color: diverges ? COLORS.warn : COLORS.crit }}>
              SIMULATED TIME: {timeStr}{diverges ? " · CLOCK DIVERGENCE WINDOW (04:00–07:00 ET)" : ""}
            </span>
          </div>
          <div
            style={{
              position: "relative",
              height: 46,
              display: "flex",
              borderRadius: 9,
              overflow: "hidden",
              border: `1.5px solid ${COLORS.lineStrong}`,
            }}
          >
            <div style={{ width: "16.67%", backgroundColor: "#eae7de", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.mono, fontSize: 15, color: "#4f5661", borderRight: `2px dashed ${COLORS.warn}` }}>
              Overnight
            </div>
            <div style={{ width: "12.50%", backgroundColor: diverges ? "#f6ead6" : "#eee9df", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.mono, fontSize: 14, fontWeight: diverges ? 600 : 500, color: diverges ? COLORS.warn : "#6b5a3c", borderRight: "2px solid #fff" }}>
              04–07 Diverge
            </div>
            <div style={{ width: "10.42%", backgroundColor: "#dfece7", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.mono, fontSize: 15, color: "#145943", borderRight: "2px solid #fff" }}>
              Pre
            </div>
            <div style={{ width: "27.08%", backgroundColor: "#c8e7d9", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.mono, fontSize: 15, fontWeight: 600, color: "#0a573f", borderRight: "2px solid #fff" }}>
              Regular (09:30–16:00)
            </div>
            <div style={{ width: "16.67%", backgroundColor: "#f3e8d3", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.mono, fontSize: 15, color: "#7d4a04", borderRight: "2px solid #fff" }}>
              After-Hours
            </div>
            <div style={{ width: "16.66%", backgroundColor: "#eae7de", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTS.mono, fontSize: 15, color: "#4f5661" }}>
              Overnight
            </div>
            <div
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${markerPct}%`,
                width: 4,
                backgroundColor: COLORS.crit,
                boxShadow: "0 0 0 2px #fff",
              }}
            />
          </div>
          <div style={{ position: "relative", height: 22, fontFamily: FONTS.mono, fontSize: 14, color: COLORS.inkMuted, marginTop: 10 }}>
            <span style={{ position: "absolute", left: "0%" }}>00:00 ET</span>
            <span style={{ position: "absolute", left: "16.67%", transform: "translateX(-50%)", color: diverges ? COLORS.warn : COLORS.inkMuted, fontWeight: diverges ? 600 : 400 }}>
              04:00 (CL)
            </span>
            <span style={{ position: "absolute", left: "29.17%", transform: "translateX(-50%)" }}>07:00 (RH)</span>
            <span style={{ position: "absolute", left: "39.58%", transform: "translateX(-50%)" }}>09:30 Open</span>
            <span style={{ position: "absolute", left: "66.67%", transform: "translateX(-50%)" }}>16:00 Close</span>
            <span style={{ position: "absolute", left: "83.33%", transform: "translateX(-50%)" }}>20:00</span>
            <span style={{ position: "absolute", right: "0%" }}>24:00</span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
