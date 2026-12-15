// Film 2 · Product demo (~112 s). Scene lengths follow video/scripts/voiceover.md.
// The screens are faithful recreations of the site's UI, using real CoinGecko numbers from 15 Dec 2026.
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { TransitionSeries, linearTiming, springTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import {
  AGENTS,
  BotFace,
  C,
  Card,
  ChapterRail,
  Check,
  CornerBrand,
  EASE_IN_OUT,
  Eyebrow,
  Mark,
  Mascot,
  MONO,
  Pill,
  ramp,
  rise,
  Stage,
  TONE,
  Tone,
  typed,
  useBrandFonts,
  useIn,
  VoiceTrack,
  Wordmark,
} from "./kit";
import { SolanaGlyph } from "./BrandFilm";

const T = 12;
export const DEMO_SCENES = [
  { id: "open", label: "Open", dur: 244 },
  { id: "pick", label: "Pick tokens", dur: 362 },
  { id: "verdicts", label: "Verdicts", dur: 562 },
  { id: "agents", label: "The agents", dur: 270 },
  { id: "allow", label: "Guardrail", dur: 480 },
  { id: "block", label: "The block", dur: 360 },
  { id: "verify", label: "Verify", dur: 450 },
  { id: "anchor", label: "On Solana", dur: 300 },
  { id: "api", label: "For agents", dur: 270 },
  { id: "close", label: "Close", dur: 240 },
] as const;
export const DEMO_TOTAL = DEMO_SCENES.reduce((s, x) => s + x.dur, 0) - T * (DEMO_SCENES.length - 1);
export const DEMO_STARTS = DEMO_SCENES.map((_, i) => DEMO_SCENES.slice(0, i).reduce((s, x) => s + x.dur, 0) - T * i);

/** [start, end] in seconds of each scene's line in public/voiceover/demo.mp3 (ElevenLabs, voice "Valerius"). */
const VO_LINES: [number, number][] = [[0, 7.08], [7.22, 18.24], [18.41, 36.1], [36.36, 42.3], [42.43, 55.84], [55.99, 65.2], [65.37, 77.7], [77.85, 83.87], [84.0, 89.71], [89.93, 95.25]];

/* ---------- Screen pieces ---------- */
const BW = 1560;
const BH = 760;

/** A browser window holding a recreation of the site. */
const Browser: React.FC<{ path: string; children: React.ReactNode; enter?: boolean }> = ({ path, children, enter = true }) => {
  const s = useIn(0, 20);
  const p = enter ? s : 1;
  return (
    <div
      style={{
        position: "absolute",
        left: (1920 - BW) / 2,
        top: 150,
        width: BW,
        height: BH,
        borderRadius: 22,
        background: C.canvas,
        border: `1px solid ${C.border}`,
        boxShadow: "0 60px 120px -50px rgba(15,42,38,0.45), 0 2px 4px rgba(15,42,38,0.06)",
        overflow: "hidden",
        opacity: p,
        transform: `translateY(${(1 - p) * 60}px) scale(${0.97 + p * 0.03})`,
      }}
    >
      <div style={{ height: 52, background: "#fff", borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", padding: "0 22px", gap: 10 }}>
        {["#f87171", "#fbbf24", "#34d399"].map((c) => (
          <span key={c} style={{ width: 13, height: 13, borderRadius: 99, background: c, opacity: 0.8 }} />
        ))}
        <div style={{ marginLeft: 22, flex: 1, maxWidth: 640, height: 32, borderRadius: 10, background: C.canvas, display: "flex", alignItems: "center", padding: "0 16px", fontFamily: MONO, fontSize: 16, color: C.muted }}>
          nortai · {path}
        </div>
      </div>
      <div style={{ position: "relative", height: BH - 52, padding: "34px 44px" }}>{children}</div>
    </div>
  );
};

/** Mouse cursor that moves between keyframes and shows a ripple on clicks. */
const Cursor: React.FC<{ keys: { f: number; x: number; y: number }[]; clicks?: number[] }> = ({ keys, clicks = [] }) => {
  const f = useCurrentFrame();
  const fs = keys.map((k) => k.f);
  const x = interpolate(f, fs, keys.map((k) => k.x), { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE_IN_OUT });
  const y = interpolate(f, fs, keys.map((k) => k.y), { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE_IN_OUT });
  const click = clicks.find((c) => f >= c && f < c + 18);
  const cp = click === undefined ? 0 : (f - click) / 18;
  const press = click !== undefined && f - click < 5 ? 0.86 : 1;
  return (
    <div style={{ position: "absolute", left: x, top: y, pointerEvents: "none", opacity: ramp(f, keys[0]!.f, keys[0]!.f + 8) }}>
      {click !== undefined && (
        <span style={{ position: "absolute", left: -30 * cp, top: -30 * cp, width: 60 * cp, height: 60 * cp, borderRadius: 99, border: `3px solid ${C.emeraldBright}`, opacity: 1 - cp }} />
      )}
      <svg width={30} height={36} viewBox="0 0 30 36" style={{ transform: `scale(${press})`, transformOrigin: "0 0", filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.25))" }}>
        <path d="M2 2 L2 28 L9 21 L14 33 L19 31 L14 19 L24 19 Z" fill={C.ink} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </div>
  );
};

const Caption: React.FC<{ eyebrow: string; title: React.ReactNode }> = ({ eyebrow, title }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", right: 96, top: 52, textAlign: "right", ...rise(f, 4) }}>
      <Eyebrow style={{ fontSize: 17 }}>{eyebrow}</Eyebrow>
      <div style={{ marginTop: 6, fontSize: 34, fontWeight: 600, letterSpacing: "-0.03em" }}>{title}</div>
    </div>
  );
};

const Btn: React.FC<{ children: React.ReactNode; pressed?: boolean; style?: React.CSSProperties }> = ({ children, pressed, style }) => (
  <div
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 10,
      padding: "14px 26px",
      borderRadius: 14,
      background: C.ink,
      color: "#fff",
      fontSize: 22,
      fontWeight: 600,
      transform: `scale(${pressed ? 0.95 : 1})`,
      ...style,
    }}
  >
    {children}
  </div>
);

const Chip: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "10px 18px", borderRadius: 999, background: "#fff", border: `1px solid ${C.border}`, fontSize: 22, fontWeight: 500, ...style }}>
    {children}
  </span>
);

const Stat: React.FC<{ label: string; value: string; color?: string }> = ({ label, value, color = C.ink }) => (
  <div style={{ flex: 1, background: C.canvas, border: `1px solid ${C.border}`, borderRadius: 16, padding: "16px 20px" }}>
    <div style={{ fontSize: 17, color: C.muted }}>{label}</div>
    <div style={{ fontFamily: MONO, fontSize: 32, fontWeight: 600, color, marginTop: 4 }}>{value}</div>
  </div>
);

/* ---------- 1 · Open ---------- */
const SceneOpen: React.FC = () => {
  const f = useCurrentFrame();
  const s = useIn(4, 16);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 30, opacity: s, transform: `scale(${0.85 + s * 0.15})` }}>
        <Mark size={130} starSpin={(1 - s) * -180} />
        <Wordmark size={130} />
      </div>
      <div style={{ ...rise(f, 30), marginTop: 36, fontSize: 46, fontWeight: 500, letterSpacing: "-0.025em", textAlign: "center" }}>
        A council of agents for <span style={{ color: C.emerald }}>stock tokens on Solana</span>
      </div>
      <div style={{ ...rise(f, 60), marginTop: 34, display: "flex", gap: 14 }}>
        <Chip>
          <span style={{ width: 10, height: 10, borderRadius: 99, background: C.emeraldBright, opacity: 0.5 + 0.5 * Math.sin(f / 6) }} /> Live CoinGecko data
        </Chip>
        <Chip>107 tokens</Chip>
        <Chip>Signed records</Chip>
      </div>
      <div style={{ position: "absolute", bottom: 150, display: "flex", gap: 22, alignItems: "flex-end", ...rise(f, 90, 40) }}>
        {(["price", "peg", "nortai", "liquidity", "market"] as const).map((m) => (
          <Mascot key={m} name={m} size={m === "nortai" ? 150 : 110} />
        ))}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 2 · Pick tokens ---------- */
const PICKED = ["NVDAx", "TSLAx", "AAPLx", "MRVLx"];
const RESULTS = [
  { sym: "COINx", name: "Coinbase" },
  { sym: "COSTx", name: "Costco" },
  { sym: "CORZx", name: "Core Scientific" },
];
const ScenePick: React.FC = () => {
  const f = useCurrentFrame();
  const q = typed("coin", f, 60, 6);
  const listIn = ramp(f, 80, 96);
  const added = f >= 150;
  const addP = ramp(f, 150, 168);
  const runPressed = f >= 238 && f < 246;
  return (
    <AbsoluteFill>
      <Caption eyebrow="Step 1" title="Pick any stock token" />
      <Browser path="/council">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div>
            <Eyebrow style={{ fontSize: 16 }}>Stock council</Eyebrow>
            <div style={{ fontSize: 44, fontWeight: 600, letterSpacing: "-0.03em", marginTop: 6 }}>Which tokens should the council check?</div>
          </div>
          <Pill tone="clear" size={18}>
            107 stock tokens live
          </Pill>
        </div>
        <div style={{ marginTop: 30, display: "flex", gap: 12, flexWrap: "wrap" }}>
          {PICKED.map((p) => (
            <Chip key={p} style={{ fontFamily: MONO }}>
              {p} <span style={{ color: C.faint }}>×</span>
            </Chip>
          ))}
          {added && (
            <Chip style={{ fontFamily: MONO, borderColor: C.emeraldBorder, background: C.emeraldSoft, opacity: addP, transform: `scale(${0.7 + addP * 0.3})` }}>
              COINx <span style={{ color: C.faint }}>×</span>
            </Chip>
          )}
        </div>
        <div style={{ marginTop: 26, width: 760, position: "relative" }}>
          <div style={{ height: 66, borderRadius: 16, background: "#fff", border: `2px solid ${f > 40 && !added ? C.emeraldBright : C.border}`, display: "flex", alignItems: "center", padding: "0 22px", fontSize: 26, gap: 14 }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={C.muted} strokeWidth="2.2">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </svg>
            {added ? <span style={{ color: C.faint }}>Search 107 stock tokens…</span> : q ? <span>{q}</span> : <span style={{ color: C.faint }}>Search 107 stock tokens…</span>}
            {!added && f > 56 && <span style={{ width: 2, height: 30, background: C.ink, opacity: Math.floor(f / 8) % 2 }} />}
          </div>
          {!added && (
            <div style={{ position: "absolute", top: 76, left: 0, right: 0, background: "#fff", border: `1px solid ${C.border}`, borderRadius: 16, boxShadow: "0 30px 60px -30px rgba(15,42,38,0.35)", opacity: listIn, transform: `translateY(${(1 - listIn) * -10}px)`, overflow: "hidden" }}>
              {RESULTS.map((r, i) => (
                <div key={r.sym} style={{ display: "flex", alignItems: "center", gap: 18, padding: "18px 22px", background: i === 0 && f > 120 ? C.emeraldSoft : "transparent", borderTop: i ? `1px solid ${C.border}` : "none" }}>
                  <span style={{ fontFamily: MONO, fontSize: 24, fontWeight: 600, width: 120 }}>{r.sym}</span>
                  <span style={{ fontSize: 22, color: C.muted }}>{r.name}</span>
                  <span style={{ marginLeft: "auto", fontSize: 18, color: C.emerald, fontWeight: 600 }}>+ Add</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div style={{ position: "absolute", left: 44, bottom: 44, display: "flex", alignItems: "center", gap: 22, ...rise(f, 170) }}>
          <Btn pressed={runPressed}>Run the council →</Btn>
          <span style={{ fontSize: 22, color: C.muted }}>5 tokens · 4 agents each</span>
        </div>
      </Browser>
      <Cursor
        keys={[
          { f: 20, x: 1300, y: 700 },
          { f: 50, x: 520, y: 470 },
          { f: 110, x: 520, y: 470 },
          { f: 140, x: 1090, y: 580 },
          { f: 200, x: 1090, y: 580 },
          { f: 236, x: 330, y: 840 },
          { f: 330, x: 330, y: 840 },
        ]}
        clicks={[52, 146, 238]}
      />
    </AbsoluteFill>
  );
};

/* ---------- 3 · Verdicts ---------- */
const VERDICTS: { sym: string; tone: Tone; line: string; stats: string[]; agents: Tone[] }[] = [
  { sym: "NVDAx", tone: "clear", line: "Near one share, deep pools, market open.", stats: ["$3.3M in pools", "$5.6M traded 24h"], agents: ["clear", "clear", "clear", "clear"] },
  { sym: "TSLAx", tone: "clear", line: "Fresh price and deep pools.", stats: ["$2.0M in pools"], agents: ["clear", "clear", "clear", "clear"] },
  { sym: "AAPLx", tone: "caution", line: "Lighter volume for its pools.", stats: ["$497k in pools", "$286k traded 24h"], agents: ["clear", "clear", "caution", "clear"] },
  { sym: "COINx", tone: "caution", line: "Smaller pools: size trades with care.", stats: ["$282k in pools", "$166k traded 24h"], agents: ["clear", "clear", "caution", "clear"] },
  { sym: "MRVLx", tone: "problem", line: "Thin pools: $3k can't take a real trade.", stats: ["$3k in pools", "$169 traded 24h"], agents: ["clear", "clear", "problem", "clear"] },
];
const VerdictCard: React.FC<{ v: (typeof VERDICTS)[number]; appear: number; focus: number; dim: number }> = ({ v, appear, focus, dim }) => {
  const t = TONE[v.tone];
  return (
    <div
      style={{
        background: "#fff",
        border: `1px solid ${focus > 0.01 ? t.border : C.border}`,
        borderTop: `5px solid ${t.dot}`,
        borderRadius: 20,
        padding: "22px 24px",
        opacity: appear * (1 - dim * 0.6),
        transform: `translateY(${(1 - appear) * 30}px) scale(${1 + focus * 0.06})`,
        boxShadow: focus > 0.01 ? `0 30px 60px -30px ${t.dot}` : "0 16px 40px -30px rgba(15,42,38,0.3)",
        zIndex: focus > 0.01 ? 2 : 1,
        position: "relative",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontFamily: MONO, fontSize: 30, fontWeight: 600 }}>{v.sym}</span>
        <Pill tone={v.tone} size={16} />
      </div>
      <div style={{ marginTop: 14, fontSize: 19, lineHeight: 1.35, minHeight: 52 }}>{v.line}</div>
      <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 6 }}>
        {v.stats.map((s) => (
          <span key={s} style={{ fontSize: 16, color: C.muted, fontFamily: MONO }}>
            {s}
          </span>
        ))}
      </div>
      <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
        {AGENTS.map((a, i) => (
          <span key={a.key} title={a.name} style={{ flex: 1, height: 8, borderRadius: 4, background: TONE[v.agents[i]!].dot, opacity: 0.85 }} />
        ))}
      </div>
    </div>
  );
};
const SceneVerdicts: React.FC = () => {
  const f = useCurrentFrame();
  const nv = ramp(f, 300, 330) * (1 - ramp(f, 400, 420));
  const mr = ramp(f, 420, 445);
  return (
    <AbsoluteFill>
      <Caption eyebrow="Step 2" title="Four agents, one verdict" />
      <Browser path="/council · run">
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <Mascot name="nortai" size={70} />
          <div>
            <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: "-0.03em" }}>nortAI&apos;s verdicts</div>
            <div style={{ fontSize: 19, color: C.muted, marginTop: 2 }}>Price · Peg · Liquidity · Market, for each token</div>
          </div>
        </div>
        <div style={{ marginTop: 22, display: "flex", gap: 22, ...rise(f, 40) }}>
          {AGENTS.map((a, i) => (
            <div key={a.key} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 18, color: C.muted, opacity: ramp(f, 40 + i * 12, 56 + i * 12) }}>
              <Mascot name={a.key} size={40} /> {a.name}
            </div>
          ))}
        </div>
        <div style={{ marginTop: 30, display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 20 }}>
          {VERDICTS.map((v, i) => (
            <VerdictCard
              key={v.sym}
              v={v}
              appear={ramp(f, 110 + i * 26, 140 + i * 26)}
              focus={i === 0 ? nv : i === 4 ? mr : 0}
              dim={(i !== 0 ? nv : 0) + (i !== 4 ? mr : 0)}
            />
          ))}
        </div>
        <div style={{ position: "absolute", left: 44, right: 44, bottom: 36, display: "flex", justifyContent: "space-between", fontSize: 22 }}>
          <span style={{ ...rise(f, 310), opacity: nv, color: C.emerald, fontWeight: 600 }}>NVDAx checks out: $3.3M in pools.</span>
          <span style={{ ...rise(f, 430), color: C.crimson, fontWeight: 600 }}>MRVLx fails: just $3k in its pools.</span>
        </div>
      </Browser>
    </AbsoluteFill>
  );
};

/* ---------- 4 · The agents ---------- */
const FINDINGS = ["Price is fresh", "Near one real share", "$3.3M pools · $5.6M 24h", "Real market open"];
const SceneAgents: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ padding: "150px 96px 0" }}>
      <div style={rise(f, 4)}>
        <Eyebrow>NVDAx · inside the run</Eyebrow>
        <div style={{ fontSize: 66, fontWeight: 600, letterSpacing: "-0.035em", marginTop: 10 }}>
          Small, fixed rules. <span style={{ color: C.emerald }}>No black box.</span>
        </div>
      </div>
      <div style={{ marginTop: 56, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 26 }}>
        {AGENTS.map((a, i) => (
          <Card key={a.key} style={{ padding: 28, ...rise(f, 30 + i * 12, 40) }}>
            <Mascot name={a.key} size={110} />
            <div style={{ fontSize: 28, fontWeight: 600, marginTop: 16 }}>{a.name}</div>
            <div style={{ fontSize: 20, color: C.muted, marginTop: 6 }}>{a.q}</div>
            <div style={{ marginTop: 22, display: "flex", alignItems: "center", gap: 10, fontSize: 20, fontWeight: 600, color: C.emerald, opacity: ramp(f, 100 + i * 14, 116 + i * 14) }}>
              <Check size={24} /> {FINDINGS[i]}
            </div>
          </Card>
        ))}
      </div>
      <div style={{ ...rise(f, 170), marginTop: 46, display: "flex", alignItems: "center", gap: 18, fontFamily: MONO, fontSize: 26 }}>
        <span style={{ padding: "10px 18px", borderRadius: 12, background: "#fff", border: `1px solid ${C.border}` }}>same inputs</span>
        <span style={{ color: C.emeraldBright }}>→</span>
        <span style={{ padding: "10px 18px", borderRadius: 12, background: "#fff", border: `1px solid ${C.border}` }}>same finding</span>
        <span style={{ color: C.emeraldBright }}>→</span>
        <span style={{ padding: "10px 18px", borderRadius: 12, background: C.ink, color: "#fff" }}>every time</span>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 5 & 6 · The guardrail ---------- */
type GuardProps = {
  sym: string;
  amount: string;
  action: "allow" | "block";
  impact: string;
  pool: string;
  vol: string;
  reasons: string[];
  t: { type: number; press: number; result: number };
};
const GuardPanel: React.FC<GuardProps> = ({ sym, amount, action, impact, pool, vol, reasons, t }) => {
  const f = useCurrentFrame();
  const amt = typed(amount, f, t.type, 10);
  const res = ramp(f, t.result, t.result + 20);
  const tone: Tone = action === "allow" ? "clear" : "problem";
  const tt = TONE[tone];
  const stamp = ramp(f, t.result + 10, t.result + 24);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "520px 1fr", gap: 40, height: "100%" }}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <BotFace size={48} />
          <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-0.02em" }}>Check a trade</div>
        </div>
        <div style={{ marginTop: 28, display: "flex", gap: 10, background: "#fff", border: `1px solid ${C.border}`, borderRadius: 14, padding: 6, width: 260 }}>
          <span style={{ flex: 1, textAlign: "center", padding: "10px 0", borderRadius: 10, background: C.ink, color: "#fff", fontSize: 20, fontWeight: 600 }}>Buy</span>
          <span style={{ flex: 1, textAlign: "center", padding: "10px 0", fontSize: 20, color: C.muted }}>Sell</span>
        </div>
        <div style={{ marginTop: 22, fontSize: 18, color: C.muted }}>Token</div>
        <div style={{ marginTop: 8, height: 62, borderRadius: 14, background: "#fff", border: `1px solid ${C.border}`, display: "flex", alignItems: "center", padding: "0 20px", fontFamily: MONO, fontSize: 26, fontWeight: 600 }}>{sym}</div>
        <div style={{ marginTop: 18, fontSize: 18, color: C.muted }}>Amount (USD)</div>
        <div style={{ marginTop: 8, height: 62, borderRadius: 14, background: "#fff", border: `2px solid ${f >= t.type && f < t.press ? C.emeraldBright : C.border}`, display: "flex", alignItems: "center", padding: "0 20px", fontFamily: MONO, fontSize: 26 }}>
          ${amt}
        </div>
        <Btn pressed={f >= t.press && f < t.press + 8} style={{ marginTop: 30 }}>
          Check trade
        </Btn>
        {f >= t.press && f < t.result && <div style={{ marginTop: 18, fontSize: 19, color: C.muted }}>Running the council fresh for {sym}…</div>}
      </div>
      <div style={{ position: "relative" }}>
        <div style={{ background: "#fff", border: `1px solid ${res > 0 ? tt.border : C.border}`, borderRadius: 24, padding: 32, height: 560, position: "relative", opacity: 0.35 + res * 0.65, boxShadow: res > 0.5 ? `0 40px 80px -50px ${tt.dot}` : "none" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontFamily: MONO, fontSize: 24, color: C.muted }}>
              buy ${amount} of {sym}
            </span>
            <span
              style={{
                fontSize: 30,
                fontWeight: 700,
                letterSpacing: "0.08em",
                color: "#fff",
                background: tt.dot,
                padding: "10px 24px",
                borderRadius: 12,
                opacity: stamp,
                transform: `scale(${1.6 - stamp * 0.6}) rotate(${action === "block" ? -4 * stamp : 0}deg)`,
              }}
            >
              {action.toUpperCase()}
            </span>
          </div>
          <div style={{ marginTop: 28, display: "flex", gap: 16, opacity: res }}>
            <Stat label="Price impact" value={res > 0 ? impact : "…"} color={tt.text} />
            <Stat label="Pool depth" value={pool} />
            <Stat label="24h volume" value={vol} />
          </div>
          <div style={{ marginTop: 28, display: "flex", flexDirection: "column", gap: 14 }}>
            {reasons.map((r, i) => (
              <div key={r} style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 22, ...rise(f, t.result + 24 + i * 12, 14) }}>
                <span style={{ width: 12, height: 12, borderRadius: 99, background: tt.dot, flexShrink: 0 }} />
                {r}
              </div>
            ))}
          </div>
          <div style={{ position: "absolute", left: 32, right: 32, bottom: 28, fontSize: 17, color: C.faint, fontFamily: MONO, opacity: res }}>
            trade-gate rules · impact caution 1% · block 3%
          </div>
        </div>
      </div>
    </div>
  );
};

const SceneAllow: React.FC = () => (
  <AbsoluteFill>
    <Caption eyebrow="Step 3 · Built for agents" title="Check the trade first" />
    <Browser path="/council · guardrail">
      <GuardPanel
        sym="NVDAx"
        amount="1,000"
        action="allow"
        impact="0.06%"
        pool="$3.3M"
        vol="$5.6M"
        reasons={["All four agents clear for NVDAx", "Price impact under the 1% caution line", "Trade is a sliver of 24h volume"]}
        t={{ type: 90, press: 170, result: 215 }}
      />
    </Browser>
    <Cursor
      keys={[
        { f: 40, x: 1100, y: 800 },
        { f: 80, x: 450, y: 660 },
        { f: 150, x: 450, y: 660 },
        { f: 168, x: 360, y: 760 },
        { f: 480, x: 360, y: 760 },
      ]}
      clicks={[82, 170]}
    />
  </AbsoluteFill>
);

const SceneBlock: React.FC = () => (
  <AbsoluteFill>
    <Caption eyebrow="Same check, thin token" title="Blocked before money moves" />
    <Browser path="/council · guardrail" enter={false}>
      <GuardPanel
        sym="MRVLx"
        amount="10,000"
        action="block"
        impact="≈86.19%"
        pool="$3,205"
        vol="$169"
        reasons={["Price impact ≈86.19%: over the 3% block line", "Trade is about 59× the 24h volume", "Liquidity agent: only $3k in pools"]}
        t={{ type: 24, press: 80, result: 110 }}
      />
    </Browser>
    <Cursor
      keys={[
        { f: 0, x: 360, y: 760 },
        { f: 20, x: 450, y: 660 },
        { f: 60, x: 450, y: 660 },
        { f: 78, x: 360, y: 760 },
        { f: 360, x: 360, y: 760 },
      ]}
      clicks={[22, 80]}
    />
  </AbsoluteFill>
);

/* ---------- 7 · Verify ---------- */
const CHECKS = [
  "payload_hashes",
  "entry_hashes",
  "chain_links",
  "head_hash",
  "findings_match_record",
  "decisions_match_record",
  "summary_matches_record",
  "findings_recompute",
  "decisions_recompute",
  "header_matches_run",
  "trade_check_matches_record",
  "trade_check_recompute",
  "signature",
];
const SceneVerify: React.FC = () => {
  const f = useCurrentFrame();
  const start = 90;
  const done = start + CHECKS.length * 12 + 10;
  const banner = ramp(f, done, done + 18);
  return (
    <AbsoluteFill>
      <Caption eyebrow="Step 4 · Proof" title="Verify anything, anytime" />
      <Browser path="/council · record">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <Eyebrow style={{ fontSize: 16 }}>Signed record</Eyebrow>
            <div style={{ fontFamily: MONO, fontSize: 24, marginTop: 8 }}>run cr_163b… · head 0xb4b5…a2d007 · EIP-712</div>
          </div>
          <Btn pressed={f >= 60 && f < 68}>
            <Check size={22} color="#fff" /> Verify
          </Btn>
        </div>
        <div style={{ marginTop: 34, display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px 40px" }}>
          {CHECKS.map((c, i) => {
            const at = start + i * 12;
            const on = ramp(f, at, at + 8);
            return (
              <div key={c} style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 16px", borderRadius: 12, background: on > 0.5 ? C.emeraldSoft : "#fff", border: `1px solid ${on > 0.5 ? C.emeraldBorder : C.border}`, opacity: f >= 64 ? 0.4 + on * 0.6 : 0 }}>
                <span style={{ width: 26, height: 26, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${0.4 + on * 0.6})`, opacity: on }}>
                  <Check size={26} />
                </span>
                <span style={{ fontFamily: MONO, fontSize: 21 }}>{c}</span>
              </div>
            );
          })}
        </div>
        <div style={{ position: "absolute", right: 44, bottom: 40, display: "flex", alignItems: "center", gap: 16, padding: "18px 28px", borderRadius: 18, background: C.ink, color: "#fff", fontSize: 28, fontWeight: 600, opacity: banner, transform: `translateY(${(1 - banner) * 20}px)` }}>
          <Check size={30} /> 13 / 13 checks pass
        </div>
      </Browser>
      <Cursor
        keys={[
          { f: 20, x: 1000, y: 700 },
          { f: 56, x: 1640, y: 250 },
          { f: 450, x: 1640, y: 250 },
        ]}
        clicks={[60]}
      />
    </AbsoluteFill>
  );
};

/* ---------- 8 · Anchored on Solana ---------- */
const SceneAnchor: React.FC = () => {
  const f = useCurrentFrame();
  const head = "0xb4b5…a2d007";
  const beam = ramp(f, 60, 110, EASE_IN_OUT);
  const landed = ramp(f, 110, 130);
  return (
    <AbsoluteFill style={{ padding: "150px 96px 0" }}>
      <div style={rise(f, 4)}>
        <Eyebrow>Anchored on Solana</Eyebrow>
        <div style={{ fontSize: 66, fontWeight: 600, letterSpacing: "-0.035em", marginTop: 10 }}>
          History that can&apos;t be <span style={{ color: C.emerald }}>quietly rewritten.</span>
        </div>
      </div>
      <div style={{ marginTop: 120, display: "flex", alignItems: "center", gap: 0 }}>
        <Card style={{ padding: "30px 34px", width: 470, ...rise(f, 20) }}>
          <Eyebrow style={{ fontSize: 16 }}>Record head hash</Eyebrow>
          <div style={{ fontFamily: MONO, fontSize: 34, fontWeight: 600, marginTop: 12 }}>{head}</div>
          <div style={{ marginTop: 12, fontSize: 20, color: C.muted }}>Seals every entry before it</div>
        </Card>
        <div style={{ width: 200, height: 4, background: "rgba(20,26,36,0.1)", position: "relative", borderRadius: 2 }}>
          <div style={{ position: "absolute", left: 0, top: 0, height: 4, width: `${beam * 100}%`, background: C.emeraldBright, borderRadius: 2 }} />
          <div style={{ position: "absolute", left: `calc(${beam * 100}% - 9px)`, top: -7, width: 18, height: 18, borderRadius: 99, background: C.emeraldBright, opacity: beam > 0 && beam < 1 ? 1 : 0, boxShadow: `0 0 20px ${C.emeraldBright}` }} />
        </div>
        <Card dark style={{ padding: "30px 34px", flex: 1, transform: `scale(${0.96 + landed * 0.04})`, borderColor: landed > 0.5 ? "rgba(52,211,153,0.5)" : undefined, ...rise(f, 30) }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <SolanaGlyph size={44} />
            <span style={{ fontSize: 28, fontWeight: 600, color: "#fff" }}>Memo transaction</span>
            <span style={{ marginLeft: "auto", opacity: landed }}>
              <Pill tone="clear" size={17}>
                Anchored
              </Pill>
            </span>
          </div>
          <div style={{ marginTop: 22, fontFamily: MONO, fontSize: 22, color: "rgba(255,255,255,0.85)", lineHeight: 1.6 }}>
            <div>
              <span style={{ color: "rgba(255,255,255,0.45)" }}>memo </span>
              {typed(`nortai:council:v1 run=cr_163b… head=${head}`, f, 110, 40)}
            </div>
            <div style={{ opacity: ramp(f, 160, 176) }}>
              <span style={{ color: "rgba(255,255,255,0.45)" }}>payer </span>A33Ga3…DRo7
            </div>
          </div>
        </Card>
      </div>
      <div style={{ ...rise(f, 190), marginTop: 80, fontSize: 32, color: C.muted }}>
        Verify reads the memo back and checks it matches the record.
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 9 · For agents ---------- */
const CodeCard: React.FC<{ title: string; code: string; start: number; style?: React.CSSProperties }> = ({ title, code, start, style }) => {
  const f = useCurrentFrame();
  return (
    <Card dark style={{ padding: "26px 30px", flex: 1, ...rise(f, start - 20), ...style }}>
      <Eyebrow color="rgba(255,255,255,0.5)" style={{ fontSize: 16 }}>
        {title}
      </Eyebrow>
      <pre style={{ margin: "16px 0 0", fontFamily: MONO, fontSize: 22, lineHeight: 1.55, color: "#e6fff5", whiteSpace: "pre-wrap", minHeight: 250 }}>{typed(code, f, start, 70)}</pre>
    </Card>
  );
};
const SceneApi: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ padding: "150px 96px 0" }}>
      <div style={rise(f, 4)}>
        <Eyebrow>For agents</Eyebrow>
        <div style={{ fontSize: 66, fontWeight: 600, letterSpacing: "-0.035em", marginTop: 10 }}>
          One call before <span style={{ color: C.emerald }}>every trade.</span>
        </div>
      </div>
      <div style={{ marginTop: 56, display: "flex", gap: 28 }}>
        <CodeCard
          title="HTTP API"
          start={30}
          code={`POST /v1/council/check-trade
{ "symbol": "MRVLx",
  "side": "buy",
  "amount_usd": 10000 }`}
        />
        <CodeCard
          title="MCP tool"
          start={80}
          code={`check_trade({ symbol: "NVDAx",
  side: "buy", amount_usd: 1000 })`}
        />
        <CodeCard
          title="Answer"
          start={130}
          style={{ borderColor: "rgba(52,211,153,0.4)" }}
          code={`{ "action": "block",
  "line": "Block: …",
  "estimate": { … },
  "record": "signed" }`}
        />
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 10 · Close ---------- */
const SceneClose: React.FC = () => {
  const f = useCurrentFrame();
  const s = useIn(10, 16);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 18, ...rise(f, 0, 30) }}>
        {(["price", "peg", "nortai", "liquidity", "market"] as const).map((m) => (
          <Mascot key={m} name={m} size={m === "nortai" ? 170 : 120} />
        ))}
      </div>
      <div style={{ marginTop: 40, display: "flex", alignItems: "center", gap: 26, opacity: s, transform: `scale(${0.9 + s * 0.1})` }}>
        <Mark size={96} starSpin={(1 - s) * 120} />
        <Wordmark size={96} />
      </div>
      <div style={{ ...rise(f, 40), marginTop: 28, fontSize: 40, color: C.muted, fontWeight: 500 }}>Verifiable agents for the long tail.</div>
      <div style={{ ...rise(f, 70), marginTop: 14, fontSize: 56, fontWeight: 600, letterSpacing: "-0.03em" }}>
        Don&apos;t trade blind. <span style={{ color: C.emerald }}>Ask the council.</span>
      </div>
    </AbsoluteFill>
  );
};

const SCENE_COMPONENTS: Record<(typeof DEMO_SCENES)[number]["id"], React.FC> = {
  open: SceneOpen,
  pick: ScenePick,
  verdicts: SceneVerdicts,
  agents: SceneAgents,
  allow: SceneAllow,
  block: SceneBlock,
  verify: SceneVerify,
  anchor: SceneAnchor,
  api: SceneApi,
  close: SceneClose,
};

export const DemoFilm: React.FC = () => {
  useBrandFonts();
  return (
    <Stage>
      <TransitionSeries>
        {DEMO_SCENES.flatMap((s, i) => {
          const Comp = SCENE_COMPONENTS[s.id];
          const seq = (
            <TransitionSeries.Sequence key={s.id} durationInFrames={s.dur}>
              <Comp />
            </TransitionSeries.Sequence>
          );
          if (i === 0) return [seq];
          // allow → block stays on the same screen: a quick fade reads as the panel updating.
          const presentation = s.id === "block" || i % 2 === 0 ? fade() : slide({ direction: "from-right" });
          return [
            <TransitionSeries.Transition
              key={`t-${s.id}`}
              presentation={presentation}
              timing={s.id === "block" || i % 2 === 0 ? linearTiming({ durationInFrames: T }) : springTiming({ durationInFrames: T, config: { damping: 200 } })}
            />,
            seq,
          ];
        })}
      </TransitionSeries>
      <VoiceTrack src="voiceover/demo.mp3" lines={VO_LINES} starts={DEMO_STARTS} />
      <CornerBrand from={200} total={DEMO_TOTAL} />
      <ChapterRail chapters={DEMO_SCENES.slice(1, -1).map((s, i) => ({ label: s.label, from: DEMO_STARTS[i + 1]! }))} total={DEMO_TOTAL} />
    </Stage>
  );
};
