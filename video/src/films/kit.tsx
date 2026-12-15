// Shared motion kit for the NortAI films: the site's white-silver brand, its mascots and type, and a few
// motion helpers. Everything is driven by the frame number, so renders are exact and repeatable.
import React from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Easing, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

/* ---------- Brand tokens (match src/app/globals.css on the site) ---------- */
export const C = {
  canvas: "#f3f4f6",
  card: "#ffffff",
  ink: "#0a1412",
  primary: "#0a1915",
  muted: "#4b5361",
  faint: "#8a93a0",
  border: "rgba(20,26,36,0.09)",
  borderStrong: "rgba(20,26,36,0.18)",
  emerald: "#047857",
  emeraldBright: "#10b981",
  emeraldSoft: "rgba(16,185,129,0.12)",
  emeraldBorder: "rgba(16,185,129,0.36)",
  amber: "#b45309",
  amberSoft: "rgba(245,158,11,0.13)",
  amberBorder: "rgba(245,158,11,0.38)",
  crimson: "#dc2626",
  crimsonSoft: "rgba(239,68,68,0.11)",
  crimsonBorder: "rgba(239,68,68,0.34)",
  tint: { price: "#e8eefc", peg: "#efe9fb", liquidity: "#fdf0e3", market: "#fcebea", nortai: "rgba(16,185,129,0.12)" },
};

export const SANS = "GeistV, Inter, system-ui, sans-serif";
export const MONO = "GeistMonoV, ui-monospace, monospace";

/* ---------- Fonts: loaded from public/fonts before the first frame ---------- */
const FONT_FILES: [string, string, string][] = [
  ["GeistV", "fonts/Geist-Regular.woff2", "400"],
  ["GeistV", "fonts/Geist-Medium.woff2", "500"],
  ["GeistV", "fonts/Geist-SemiBold.woff2", "600"],
  ["GeistV", "fonts/Geist-Bold.woff2", "700"],
  ["GeistMonoV", "fonts/GeistMono-Regular.woff2", "400"],
  ["GeistMonoV", "fonts/GeistMono-Medium.woff2", "500"],
  ["GeistMonoV", "fonts/GeistMono-SemiBold.woff2", "600"],
];
let fontsLoaded = false;
export function useBrandFonts(): void {
  const [handle] = React.useState(() => (fontsLoaded ? null : delayRender("brand fonts")));
  React.useEffect(() => {
    if (handle === null) return;
    Promise.all(
      FONT_FILES.map(([family, file, weight]) => {
        const face = new FontFace(family, `url(${staticFile(file)})`, { weight });
        document.fonts.add(face);
        return face.load();
      }),
    )
      .then(() => {
        fontsLoaded = true;
        continueRender(handle);
      })
      .catch(() => continueRender(handle));
  }, [handle]);
}

/* ---------- Motion helpers ---------- */
export const EASE = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);

/** 0 → 1 with a soft spring, starting at `delay` frames. */
export function useIn(delay = 0, damping = 18, mass = 0.9): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, mass, stiffness: 120 } });
}

/** Eased 0 → 1 between two frames. */
export function ramp(frame: number, from: number, to: number, ease = EASE): number {
  return interpolate(frame, [from, to], [0, 1], { easing: ease, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
}

/** Fade and rise in; pass `out` to fade away at the end of a scene. */
export function rise(frame: number, start: number, dist = 26, dur = 22, out?: { at: number; dur?: number }): React.CSSProperties {
  const p = ramp(frame, start, start + dur);
  const o = out ? 1 - ramp(frame, out.at, out.at + (out.dur ?? 14)) : 1;
  return { opacity: p * o, transform: `translateY(${(1 - p) * dist - (1 - o) * 10}px)` };
}

export function typed(text: string, frame: number, start: number, cps = 32, fps = 30): string {
  const n = Math.max(0, Math.floor(((frame - start) / fps) * cps));
  return text.slice(0, n);
}

export function count(frame: number, start: number, dur: number, to: number, dp = 0): string {
  const v = to * ramp(frame, start, start + dur);
  return v.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
}

/* ---------- Stage: the site's silver canvas, slowly breathing ---------- */
export const Stage: React.FC<{ children: React.ReactNode; dark?: boolean }> = ({ children, dark }) => {
  const frame = useCurrentFrame();
  const drift = Math.sin(frame / 90) * 40;
  return (
    <AbsoluteFill style={{ background: dark ? "#0b1012" : C.canvas, fontFamily: SANS, color: dark ? "#fff" : C.ink, overflow: "hidden" }}>
      {!dark && (
        <>
          <AbsoluteFill
            style={{
              background: `radial-gradient(1100px 620px at ${16 + drift / 20}% -12%, rgba(255,255,255,0.95), rgba(255,255,255,0) 70%),
                radial-gradient(900px 560px at ${90 - drift / 30}% -6%, rgba(186,194,206,0.55), rgba(186,194,206,0) 70%),
                linear-gradient(180deg, #e8ebef 0%, rgba(243,244,246,0) 60%)`,
            }}
          />
          <AbsoluteFill
            style={{
              backgroundImage:
                "linear-gradient(rgba(20,26,36,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(20,26,36,0.035) 1px, transparent 1px)",
              backgroundSize: "64px 64px",
              maskImage: "radial-gradient(ellipse at 50% 40%, black 30%, transparent 75%)",
              transform: `translateY(${(frame * 0.15) % 64}px)`,
            }}
          />
        </>
      )}
      {children}
    </AbsoluteFill>
  );
};

/* ---------- Brand ---------- */
export const Mark: React.FC<{ size?: number; starSpin?: number; inverted?: boolean }> = ({ size = 64, starSpin = 0, inverted }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: size * 0.24,
      background: inverted ? "#fff" : C.ink,
      color: inverted ? C.ink : "#fff",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      boxShadow: "0 18px 40px -18px rgba(10,20,18,0.55)",
    }}
  >
    <svg viewBox="0 0 32 32" width={size * 0.74} height={size * 0.74} fill="none">
      <path d="M7.5 24.5V8.25L21.5 23.75V14.25" stroke="currentColor" strokeWidth="3.1" strokeLinecap="square" />
      <path
        d="M21.5 5.5L23.15 9.35L27 11L23.15 12.65L21.5 16.5L19.85 12.65L16 11L19.85 9.35L21.5 5.5Z"
        fill="#10B981"
        style={{ transformOrigin: "21.5px 11px", transform: `rotate(${starSpin}deg)` }}
      />
    </svg>
  </div>
);

export const Wordmark: React.FC<{ size?: number; color?: string }> = ({ size = 40, color = C.ink }) => (
  <span style={{ fontSize: size, fontWeight: 600, letterSpacing: "-0.03em", color }}>
    NortAI<span style={{ color: C.emeraldBright }}>.</span>
  </span>
);

export type MascotName = "nortai" | "price" | "peg" | "liquidity" | "market";
export const Mascot: React.FC<{ name: MascotName; size: number; style?: React.CSSProperties }> = ({ name, size, style }) => (
  <Img src={staticFile(`mascots/${name}.webp`)} style={{ width: size, height: "auto", display: "block", ...style }} />
);

export const AGENTS: { key: Exclude<MascotName, "nortai">; name: string; q: string; reads: string }[] = [
  { key: "price", name: "Price agent", q: "Is the price fresh?", reads: "On-chain trades and price age" },
  { key: "peg", name: "Peg agent", q: "Is it near one real share?", reads: "Gap to the real stock" },
  { key: "liquidity", name: "Liquidity agent", q: "Can the pools take the trade?", reads: "Pool depth and 24h volume" },
  { key: "market", name: "Market agent", q: "Is the real market open?", reads: "Sessions, halts, splits" },
];

/* ---------- Building blocks ---------- */
export const Card: React.FC<{ children: React.ReactNode; style?: React.CSSProperties; dark?: boolean }> = ({ children, style, dark }) => (
  <div
    style={{
      background: dark ? "#0f1719" : C.card,
      border: `1px solid ${dark ? "rgba(255,255,255,0.12)" : C.border}`,
      borderRadius: 28,
      boxShadow: dark ? "0 40px 80px -40px rgba(0,0,0,0.6)" : "0 30px 70px -40px rgba(15,42,38,0.35), 0 1px 2px rgba(15,42,38,0.05)",
      ...style,
    }}
  >
    {children}
  </div>
);

export const Eyebrow: React.FC<{ children: React.ReactNode; style?: React.CSSProperties; color?: string }> = ({ children, style, color = C.muted }) => (
  <div style={{ fontFamily: MONO, fontSize: 20, letterSpacing: "0.16em", textTransform: "uppercase", color, ...style }}>{children}</div>
);

export type Tone = "clear" | "caution" | "problem" | "no_data";
export const TONE: Record<Tone, { dot: string; soft: string; border: string; text: string; label: string }> = {
  clear: { dot: C.emeraldBright, soft: C.emeraldSoft, border: C.emeraldBorder, text: C.emerald, label: "Checks out" },
  caution: { dot: "#f59e0b", soft: C.amberSoft, border: C.amberBorder, text: C.amber, label: "Needs care" },
  problem: { dot: "#ef4444", soft: C.crimsonSoft, border: C.crimsonBorder, text: C.crimson, label: "Fails checks" },
  no_data: { dot: "#9ca3af", soft: "rgba(10,32,26,0.05)", border: C.border, text: C.muted, label: "No data" },
};

export const Pill: React.FC<{ tone: Tone; children?: React.ReactNode; size?: number }> = ({ tone, children, size = 20 }) => {
  const t = TONE[tone];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: size * 0.45,
        padding: `${size * 0.3}px ${size * 0.7}px`,
        borderRadius: 999,
        background: t.soft,
        border: `1px solid ${t.border}`,
        color: t.text,
        fontSize: size,
        fontWeight: 600,
      }}
    >
      <span style={{ width: size * 0.45, height: size * 0.45, borderRadius: 99, background: t.dot }} />
      {children ?? t.label}
    </span>
  );
};

export const Check: React.FC<{ size?: number; color?: string }> = ({ size = 22, color = C.emeraldBright }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="10" stroke={color} strokeWidth="2" />
    <path d="M7.5 12.5l3 3 6-6.5" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The chapter rail along the bottom: where we are in the story, so each scene reads as part of one flow. */
export const ChapterRail: React.FC<{ chapters: { label: string; from: number }[]; total: number; dark?: boolean }> = ({ chapters, total, dark }) => {
  const frame = useCurrentFrame();
  const fadeIn = ramp(frame, 20, 50);
  const fadeOut = 1 - ramp(frame, total - 70, total - 40);
  return (
    <div style={{ position: "absolute", left: 96, right: 96, bottom: 46, display: "flex", gap: 14, opacity: fadeIn * fadeOut }}>
      {chapters.map((c, i) => {
        const end = chapters[i + 1]?.from ?? total;
        const p = interpolate(frame, [c.from, end], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const active = frame >= c.from && frame < end;
        return (
          <div key={c.label} style={{ flex: 1 }}>
            <div style={{ height: 3, borderRadius: 3, background: dark ? "rgba(255,255,255,0.14)" : "rgba(20,26,36,0.1)", overflow: "hidden" }}>
              <div style={{ width: `${p * 100}%`, height: "100%", background: C.emeraldBright }} />
            </div>
            <div
              style={{
                marginTop: 10,
                fontFamily: MONO,
                fontSize: 15,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: active ? (dark ? "#fff" : C.ink) : dark ? "rgba(255,255,255,0.4)" : C.faint,
              }}
            >
              {String(i + 1).padStart(2, "0")} · {c.label}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** The small brand lock-up that stays in the corner through a film. */
export const CornerBrand: React.FC<{ from?: number; total: number }> = ({ from = 0, total }) => {
  const frame = useCurrentFrame();
  const o = ramp(frame, from, from + 20) * (1 - ramp(frame, total - 70, total - 40));
  return (
    <div style={{ position: "absolute", left: 96, top: 56, display: "flex", alignItems: "center", gap: 14, opacity: o }}>
      <Mark size={40} />
      <Wordmark size={26} />
    </div>
  );
};

/** A tiny robot face for "a trading agent". */
export const BotFace: React.FC<{ size?: number; color?: string }> = ({ size = 56, color = C.ink }) => (
  <div style={{ width: size, height: size, borderRadius: size * 0.3, background: color, display: "flex", alignItems: "center", justifyContent: "center", gap: size * 0.14, position: "relative" }}>
    <span style={{ width: size * 0.13, height: size * 0.22, borderRadius: 99, background: C.emeraldBright }} />
    <span style={{ width: size * 0.13, height: size * 0.22, borderRadius: 99, background: C.emeraldBright }} />
    <span style={{ position: "absolute", top: -size * 0.16, left: "50%", width: 2, height: size * 0.16, background: color }} />
    <span style={{ position: "absolute", top: -size * 0.24, left: `calc(50% - ${size * 0.05}px)`, width: size * 0.12, height: size * 0.12, borderRadius: 99, background: C.emeraldBright }} />
  </div>
);

/**
 * The voiceover, laid in line by line: each line of the one-take narration starts 0.3 s into its scene.
 * `lines[i]` is [startSec, endSec] of scene i's line in the take; `starts[i]` is the scene's first frame.
 */
export const VoiceTrack: React.FC<{ src: string; lines: [number, number][]; starts: number[]; fps?: number }> = ({ src, lines, starts, fps = 30 }) => (
  <>
    {lines.map(([a, b], i) => (
      <Sequence key={i} from={starts[i]! + Math.round(0.3 * fps)} durationInFrames={Math.ceil((b - a + 0.2) * fps)} layout="none">
        <Audio src={staticFile(src)} trimBefore={Math.max(0, Math.round((a - 0.08) * fps))} trimAfter={Math.round(b * fps)} />
      </Sequence>
    ))}
  </>
);
