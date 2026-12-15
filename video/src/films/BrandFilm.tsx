// Film 1 · Brand film, "Don't trade blind" (~70 s). Scene lengths follow video/scripts/voiceover.md.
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
  typed,
  useBrandFonts,
  useIn,
  VoiceTrack,
  Wordmark,
} from "./kit";

const T = 18; // transition length
export const BRAND_SCENES = [
  { id: "gap", label: "The gap", dur: 212 },
  { id: "why", label: "Why it drifts", dur: 344 },
  { id: "meet", label: "Meet NortAI", dur: 221 },
  { id: "council", label: "The council", dur: 428 },
  { id: "verdict", label: "The verdict", dur: 165 },
  { id: "guard", label: "The guardrail", dur: 375 },
  { id: "proof", label: "The proof", dur: 315 },
  { id: "close", label: "Close", dur: 270 },
] as const;
export const BRAND_TOTAL = BRAND_SCENES.reduce((s, x) => s + x.dur, 0) - T * (BRAND_SCENES.length - 1);
/** [start, end] in seconds of each scene's line in public/voiceover/brand.mp3 (ElevenLabs, voice "Valerius"). */
const VO_LINES: [number, number][] = [[0, 5.86], [5.92, 16.25], [16.56, 22.66], [22.72, 35.62], [35.68, 38.73], [38.96, 49.22], [49.28, 57.3], [57.36, 61.29]];
const starts = BRAND_SCENES.map((_, i) => BRAND_SCENES.slice(0, i).reduce((s, x) => s + x.dur, 0) - T * i);

const Title: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ fontSize: 76, fontWeight: 600, letterSpacing: "-0.035em", lineHeight: 1.04, ...style }}>{children}</div>
);

/* 1 · The gap: the token line drifts away from the real share while the market is closed. */
const SceneGap: React.FC = () => {
  const f = useCurrentFrame();
  const W = 1000;
  const H = 420;
  const pts = 120;
  const real: [number, number][] = [];
  const token: [number, number][] = [];
  for (let i = 0; i <= pts; i++) {
    const x = (i / pts) * W;
    const closed = i > 52;
    const base = 230 + Math.sin(i / 7) * 26 + Math.sin(i / 3.1) * 8;
    const realY = closed ? 230 + Math.sin(52 / 7) * 26 + Math.sin(52 / 3.1) * 8 : base;
    real.push([x, realY]);
    const drift = closed ? Math.pow((i - 52) / 68, 1.6) * -150 : 0;
    token.push([x, base + drift + Math.sin(i / 1.7) * (closed ? 10 : 3)]);
  }
  const path = (p: [number, number][]) => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const draw = ramp(f, 20, 150, EASE_IN_OUT);
  const len = 2600;
  const gapShow = ramp(f, 125, 150);
  const end = token[pts]!;
  const realEnd = real[pts]!;
  return (
    <AbsoluteFill style={{ padding: "150px 96px 0" }}>
      <div style={rise(f, 6)}>
        <Title>
          A tokenized stock should
          <br />
          track the real share.
        </Title>
      </div>
      <div style={{ ...rise(f, 70), marginTop: 18, fontSize: 44, color: C.crimson, fontWeight: 500, letterSpacing: "-0.02em" }}>
        On Solana, it doesn&apos;t always.
      </div>
      <div style={{ position: "absolute", right: 300, top: 300, width: W, height: H }}>
        <svg width={W} height={H} style={{ overflow: "visible" }}>
          <rect x={(52 / pts) * W} y={-20} width={W - (52 / pts) * W} height={H + 20} fill="rgba(20,26,36,0.04)" opacity={ramp(f, 60, 80)} />
          <text x={(52 / pts) * W + 18} y={8} fontFamily={MONO} fontSize={18} fill={C.muted} opacity={ramp(f, 60, 80)} letterSpacing="2">
            REAL MARKET CLOSED
          </text>
          <path d={path(real)} stroke={C.ink} strokeWidth={4} fill="none" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
          <path d={path(token)} stroke={C.emeraldBright} strokeWidth={4} fill="none" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
          <g opacity={gapShow}>
            <line x1={end[0] + 26} x2={end[0] + 26} y1={end[1]} y2={realEnd[1]} stroke={C.crimson} strokeWidth={3} strokeDasharray="6 6" />
            <rect x={end[0] + 42} y={(end[1] + realEnd[1]) / 2 - 24} width={150} height={48} rx={12} fill={C.crimson} />
            <text x={end[0] + 117} y={(end[1] + realEnd[1]) / 2 + 9} textAnchor="middle" fontSize={26} fontWeight={700} fill="#fff" fontFamily={MONO}>
              +2.4%
            </text>
          </g>
        </svg>
        <div style={{ position: "absolute", left: 0, top: H + 30, display: "flex", gap: 36, fontSize: 24, color: C.muted, opacity: ramp(f, 30, 50) }}>
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 28, height: 4, background: C.ink, borderRadius: 2 }} /> NVDA · the real share
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 28, height: 4, background: C.emeraldBright, borderRadius: 2 }} /> NVDAx · the token on Solana
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* 2 · Why it drifts: 24/7 trading, a market that closes, thin pools, and an agent that can't tell. */
const SceneWhy: React.FC = () => {
  const f = useCurrentFrame();
  const cards = [
    { at: 10, title: "Trades 24/7", sub: "on Solana, all weekend", icon: <Clock spin={f * 3} on /> },
    { at: 60, title: "The real market closes", sub: "9:30–16:00 ET, weekdays", icon: <Clock spin={0} on={false} /> },
    { at: 110, title: "Pools can be thin", sub: "MRVLx: $3k in pools", icon: <PoolBar f={f - 110} /> },
  ];
  return (
    <AbsoluteFill style={{ padding: "180px 96px 0" }}>
      <div style={rise(f, 0)}>
        <Eyebrow>Why prices drift</Eyebrow>
      </div>
      <div style={{ display: "flex", gap: 32, marginTop: 40, alignItems: "stretch" }}>
        {cards.map((c, i) => (
          <React.Fragment key={c.title}>
            <Card style={{ ...rise(f, c.at, 40), flex: 1, padding: 44, height: 360, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div style={{ height: 150, display: "flex", alignItems: "center" }}>{c.icon}</div>
              <div>
                <div style={{ fontSize: 44, fontWeight: 600, letterSpacing: "-0.03em" }}>{c.title}</div>
                <div style={{ fontSize: 26, color: C.muted, marginTop: 8 }}>{c.sub}</div>
              </div>
            </Card>
            {i < cards.length - 1 && <Link f={f} at={c.at + 30} />}
          </React.Fragment>
        ))}
      </div>
      <div style={{ ...rise(f, 185), marginTop: 54, display: "flex", alignItems: "center", gap: 26 }}>
        <BotFace size={70} />
        <div style={{ fontSize: 50, fontWeight: 600, letterSpacing: "-0.03em" }}>
          And an agent trading blind <span style={{ color: C.crimson }}>can&apos;t tell.</span>
        </div>
        <div style={{ fontSize: 64, color: C.crimson, fontWeight: 700, opacity: ramp(f, 215, 225) * (0.6 + 0.4 * Math.sin(f / 4)) }}>?</div>
      </div>
    </AbsoluteFill>
  );
};

const Link: React.FC<{ f: number; at: number }> = ({ f, at }) => {
  const p = ramp(f, at, at + 26);
  return (
    <div style={{ width: 48, display: "flex", alignItems: "center" }}>
      <div style={{ height: 3, width: `${p * 100}%`, background: C.emeraldBright, borderRadius: 2 }} />
    </div>
  );
};

const Clock: React.FC<{ spin: number; on: boolean }> = ({ spin, on }) => (
  <svg width={140} height={140} viewBox="0 0 140 140">
    <circle cx="70" cy="70" r="60" fill={on ? C.emeraldSoft : "rgba(20,26,36,0.05)"} stroke={on ? C.emeraldBright : C.faint} strokeWidth="4" />
    <line x1="70" y1="70" x2="70" y2="30" stroke={on ? C.emerald : C.faint} strokeWidth="5" strokeLinecap="round" style={{ transformOrigin: "70px 70px", transform: `rotate(${spin}deg)` }} />
    <line x1="70" y1="70" x2="98" y2="70" stroke={on ? C.emerald : C.faint} strokeWidth="5" strokeLinecap="round" style={{ transformOrigin: "70px 70px", transform: `rotate(${spin / 12}deg)` }} />
  </svg>
);

const PoolBar: React.FC<{ f: number }> = ({ f }) => {
  const shrink = interpolate(f, [10, 70], [1, 0.08], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE_IN_OUT });
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 14, height: 140 }}>
      {[0.6, 0.85, 1, 0.7].map((h, i) => (
        <div key={i} style={{ width: 46, height: 140 * h * (i === 2 ? shrink : 1), borderRadius: 10, background: i === 2 ? (shrink < 0.3 ? C.crimson : C.amber) : "rgba(20,26,36,0.12)" }} />
      ))}
    </div>
  );
};

/* 3 · Meet NortAI: the mark builds, the star finds north, the line lands. */
const SceneMeet: React.FC = () => {
  const f = useCurrentFrame();
  const s = useIn(4, 14);
  const word = useIn(26, 16);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 36, transform: `scale(${0.8 + s * 0.2})`, opacity: s }}>
        <Mark size={170} starSpin={(1 - s) * -220} />
        <div style={{ opacity: word, transform: `translateX(${(1 - word) * -30}px)` }}>
          <Wordmark size={150} />
        </div>
      </div>
      <div style={{ ...rise(f, 60), marginTop: 56, fontSize: 46, color: C.muted, letterSpacing: "-0.02em", textAlign: "center", maxWidth: 1300 }}>
        A council of agents that checks every stock token
        <br />
        <span style={{ color: C.ink, fontWeight: 600 }}>against the real stock.</span>
      </div>
    </AbsoluteFill>
  );
};

/* 4 · The council: four specialists report in turn, then their findings flow into nortAI. */
const SceneCouncil: React.FC = () => {
  const f = useCurrentFrame();
  const slot = 66;
  const merge = ramp(f, 290, 330, EASE_IN_OUT);
  const active = Math.min(3, Math.floor((f - 20) / slot));
  return (
    <AbsoluteFill style={{ padding: "150px 96px 0" }}>
      <div style={rise(f, 0)}>
        <Eyebrow>The council</Eyebrow>
        <Title style={{ marginTop: 16, fontSize: 64 }}>Four specialists. One verdict.</Title>
      </div>
      <div style={{ position: "absolute", left: 96, right: 96, top: 380, display: "flex", gap: 28 }}>
        {AGENTS.map((a, i) => {
          const at = 20 + i * slot;
          const p = useIn(at, 16);
          const on = f >= at && (active === i || f > 20 + 4 * slot);
          const toCenter = merge * ((1.5 - i) * 300);
          return (
            <div key={a.key} style={{ flex: 1, opacity: p * (1 - merge * 0.35), transform: `translate(${toCenter}px, ${(1 - p) * 60 + merge * -20}px) scale(${1 - merge * 0.25})` }}>
              <Card style={{ overflow: "hidden", borderColor: on && active === i && f < 290 ? C.emeraldBorder : C.border }}>
                <div style={{ background: C.tint[a.key], height: 230, display: "flex", alignItems: "flex-end", justifyContent: "center", overflow: "hidden" }}>
                  <Mascot name={a.key} size={200} style={{ transform: `translateY(${18 - (active === i ? Math.sin(f / 6) * 6 : 0)}px)` }} />
                </div>
                <div style={{ padding: 28 }}>
                  <div style={{ fontSize: 32, fontWeight: 600 }}>{a.name}</div>
                  <div style={{ fontSize: 24, color: C.muted, marginTop: 6, minHeight: 64 }}>{f >= at + 8 ? typed(`“${a.q}”`, f, at + 8, 40) : ""}</div>
                </div>
              </Card>
            </div>
          );
        })}
      </div>
      {/* nortAI rises from the merge */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 340, display: "flex", flexDirection: "column", alignItems: "center", opacity: ramp(f, 315, 340), transform: `scale(${0.85 + 0.15 * ramp(f, 315, 350)})` }}>
        <div style={{ background: C.emeraldSoft, borderRadius: 999, width: 340, height: 340, display: "flex", alignItems: "flex-end", justifyContent: "center", overflow: "hidden", border: `2px solid ${C.emeraldBorder}` }}>
          <Mascot name="nortai" size={300} style={{ transform: "translateY(26px)" }} />
        </div>
        <div style={{ marginTop: 24, fontSize: 42, fontWeight: 600 }}>
          nortAI <span style={{ color: C.muted, fontWeight: 400 }}>· one plain verdict</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* 5 · The verdict: tokens glide past, each with one clear answer. */
const VERDICTS: { sym: string; tone: "clear" | "caution" | "problem"; line: string; chips: string[] }[] = [
  { sym: "NVDAx", tone: "clear", line: "Checks out: price fresh, near one share, deep pools.", chips: ["$3.3M in pools", "$5.6M traded 24h", "market open"] },
  { sym: "AAPLx", tone: "caution", line: "Needs care: $497k in pools, lighter volume.", chips: ["$497k in pools", "$286k traded 24h"] },
  { sym: "MRVLx", tone: "problem", line: "Fails checks: thin pools ($3k), low volume.", chips: ["$3k in pools", "$169 traded 24h"] },
];
const SceneVerdict: React.FC = () => {
  const f = useCurrentFrame();
  const pos = interpolate(f, [10, 60, 85, 135], [0, 0, 1, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE_IN_OUT }) + ramp(f, 140, 165, EASE_IN_OUT) * 0.5;
  return (
    <AbsoluteFill style={{ padding: "150px 0 0" }}>
      <div style={{ ...rise(f, 0), paddingLeft: 96 }}>
        <Eyebrow>One token at a time</Eyebrow>
        <Title style={{ marginTop: 16, fontSize: 64 }}>One clear answer.</Title>
      </div>
      <div style={{ position: "absolute", top: 400, left: 0, right: 0, height: 420 }}>
        {VERDICTS.map((v, i) => {
          const x = (i - pos) * 1000;
          const focus = 1 - Math.min(1, Math.abs(i - pos));
          const t = TONE[v.tone];
          return (
            <div key={v.sym} style={{ position: "absolute", left: 960 - 440 + x, width: 880, transform: `scale(${0.86 + focus * 0.14})`, opacity: 0.35 + focus * 0.65 }}>
              <Card style={{ padding: 44, borderColor: t.border, position: "relative", overflow: "hidden" }}>
                <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 8, background: t.dot }} />
                <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
                  <span style={{ fontFamily: MONO, fontSize: 64, fontWeight: 600, letterSpacing: "-0.02em" }}>{v.sym}</span>
                  <Pill tone={v.tone} size={26} />
                </div>
                <div style={{ fontSize: 34, marginTop: 22, lineHeight: 1.3 }}>{v.line}</div>
                <div style={{ display: "flex", gap: 14, marginTop: 30 }}>
                  {v.chips.map((c) => (
                    <span key={c} style={{ fontSize: 22, padding: "8px 16px", borderRadius: 12, border: `1px solid ${C.border}`, background: "#f7f8fa", color: C.ink }}>
                      {c}
                    </span>
                  ))}
                </div>
              </Card>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/* 6 · The guardrail: an agent asks before it trades; the council blocks it, with reasons. */
const SceneGuard: React.FC = () => {
  const f = useCurrentFrame();
  const req = 'check_trade({ symbol: "MRVLx", side: "buy", amount_usd: 10000 })';
  const pulse = ramp(f, 120, 165, EASE_IN_OUT);
  const answer = useIn(175, 12);
  const stamp = useIn(200, 9, 0.7);
  return (
    <AbsoluteFill style={{ padding: "150px 96px 0" }}>
      <div style={rise(f, 0)}>
        <Eyebrow>The guardrail</Eyebrow>
        <Title style={{ marginTop: 16, fontSize: 64 }}>Before an agent trades, it asks.</Title>
      </div>
      {/* the request */}
      <div style={{ position: "absolute", left: 96, top: 420, width: 700, ...rise(f, 24, 30) }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <BotFace size={64} />
          <div style={{ fontSize: 28, fontWeight: 600 }}>A trading agent</div>
        </div>
        <Card dark style={{ marginTop: 22, padding: "30px 34px" }}>
          <div style={{ fontFamily: MONO, fontSize: 26, color: "#e6fff5", lineHeight: 1.5, minHeight: 80 }}>
            {typed(req, f, 40, 36)}
            <span style={{ opacity: f % 30 < 15 ? 1 : 0 }}>▍</span>
          </div>
        </Card>
      </div>
      {/* the wire */}
      <div style={{ position: "absolute", left: 830, top: 560, width: 180, height: 4, background: "rgba(20,26,36,0.1)", borderRadius: 2 }}>
        <div style={{ position: "absolute", left: `${pulse * 100}%`, top: -8, width: 20, height: 20, borderRadius: 99, background: C.emeraldBright, opacity: pulse > 0 && pulse < 1 ? 1 : 0, boxShadow: `0 0 20px ${C.emeraldBright}` }} />
      </div>
      {/* the answer */}
      <div style={{ position: "absolute", right: 96, top: 380, width: 780, opacity: answer, transform: `translateY(${(1 - answer) * 40}px)` }}>
        <Card style={{ padding: 40, borderColor: C.crimsonBorder, background: "#fff" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <span style={{ fontSize: 36, fontWeight: 700, color: "#fff", background: C.crimson, padding: "10px 24px", borderRadius: 14, letterSpacing: "0.06em", transform: `scale(${1.6 - stamp * 0.6}) rotate(${(1 - stamp) * -8}deg)`, opacity: stamp, display: "inline-block" }}>
              BLOCK
            </span>
            <span style={{ fontFamily: MONO, fontSize: 26 }}>buy $10,000 of MRVLx</span>
          </div>
          <div style={{ display: "flex", gap: 24, marginTop: 30 }}>
            {[
              ["Price impact", `≈ ${(86.19 * ramp(f, 215, 265)).toFixed(1)}%`],
              ["Pool depth", "$3,205"],
              ["24h volume", "$169"],
            ].map(([k, v]) => (
              <div key={k} style={{ flex: 1, padding: "18px 22px", borderRadius: 16, background: "#f7f8fa", border: `1px solid ${C.border}` }}>
                <div style={{ fontSize: 20, color: C.muted }}>{k}</div>
                <div style={{ fontFamily: MONO, fontSize: 36, fontWeight: 600, marginTop: 4, color: k === "Price impact" ? C.crimson : C.ink }}>{v}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 26, display: "flex", flexDirection: "column", gap: 12 }}>
            {[
              ["liquidity", "Thin pools ($3k), low volume ($169 in 24h)"],
              ["nortai", "≈ 86% price impact for $10k"],
            ].map(([m, txt], i) => (
              <div key={txt} style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 24, ...rise(f, 250 + i * 14, 14) }}>
                <Mascot name={m as "liquidity"} size={40} />
                <span style={{ width: 12, height: 12, borderRadius: 99, background: "#ef4444" }} />
                {txt}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </AbsoluteFill>
  );
};

/* 7 · The proof: the chain lights up link by link, gets signed, then lands on Solana. */
const CHAIN = ["Run header", "Inputs", "Price", "Peg", "Liquidity", "Market", "Verdict", "Trade check"];
const SceneProof: React.FC = () => {
  const f = useCurrentFrame();
  const lit = Math.floor(ramp(f, 30, 140) * CHAIN.length);
  const seal = useIn(150, 12);
  const anchor = useIn(200, 14);
  return (
    <AbsoluteFill style={{ padding: "150px 96px 0" }}>
      <div style={rise(f, 0)}>
        <Eyebrow>The proof</Eyebrow>
        <Title style={{ marginTop: 16, fontSize: 64 }}>Hashed. Chained. Signed. On Solana.</Title>
      </div>
      <div style={{ position: "absolute", left: 96, right: 96, top: 400, display: "flex", alignItems: "center" }}>
        {CHAIN.map((c, i) => (
          <React.Fragment key={c}>
            <div
              style={{
                width: 178,
                padding: "18px 18px",
                borderRadius: 18,
                background: i < lit ? C.primary : "#fff",
                color: i < lit ? "#fff" : C.ink,
                border: `1px solid ${i < lit ? C.emeraldBright : C.border}`,
                boxShadow: i < lit ? `0 0 0 4px ${C.emeraldSoft}` : "none",
                ...rise(f, 8 + i * 4, 20, 16),
              }}
            >
              <div style={{ fontFamily: MONO, fontSize: 16, opacity: 0.6 }}>#{i}</div>
              <div style={{ fontSize: 22, fontWeight: 600, marginTop: 4 }}>{c}</div>
              <div style={{ fontFamily: MONO, fontSize: 15, marginTop: 6, color: i < lit ? "#6ee7b7" : C.faint }}>0x{(0x3a7f + i * 0x1d3b).toString(16)}…</div>
            </div>
            {i < CHAIN.length - 1 && <div style={{ flex: 1, height: 3, background: i < lit - 1 ? C.emeraldBright : "rgba(20,26,36,0.12)" }} />}
          </React.Fragment>
        ))}
      </div>
      <div style={{ position: "absolute", left: 96, top: 600, display: "flex", gap: 28 }}>
        <Card style={{ padding: "26px 32px", opacity: seal, transform: `scale(${0.9 + seal * 0.1})`, display: "flex", alignItems: "center", gap: 18 }}>
          <Check size={40} />
          <div>
            <div style={{ fontSize: 26, fontWeight: 600 }}>Signed</div>
            <div style={{ fontFamily: MONO, fontSize: 20, color: C.muted }}>EIP-712 · head 0xb4b5…a2d007</div>
          </div>
        </Card>
        <Card dark style={{ padding: "26px 32px", opacity: anchor, transform: `translateY(${(1 - anchor) * 40}px)`, display: "flex", alignItems: "center", gap: 20 }}>
          <SolanaGlyph />
          <div>
            <div style={{ fontSize: 26, fontWeight: 600, color: "#fff" }}>Anchored on Solana</div>
            <div style={{ fontFamily: MONO, fontSize: 20, color: "rgba(255,255,255,0.65)" }}>memo: nortai:council:v1 run=cr_163b… head=0xb4b5…</div>
          </div>
        </Card>
      </div>
      <div style={{ position: "absolute", left: 96, top: 780, fontSize: 34, color: C.muted, ...rise(f, 245) }}>
        Anyone can re-run the agents and get <span style={{ color: C.ink, fontWeight: 600 }}>the same result.</span>
      </div>
    </AbsoluteFill>
  );
};

export const SolanaGlyph: React.FC<{ size?: number }> = ({ size = 48 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48">
    <defs>
      <linearGradient id="sg" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stopColor="#9945FF" />
        <stop offset="1" stopColor="#14F195" />
      </linearGradient>
    </defs>
    {[10, 21, 32].map((y, i) => (
      <path key={y} d={i === 1 ? `M8 ${y}h28l4 4H12z` : `M12 ${y}h28l-4 4H8z`} fill="url(#sg)" />
    ))}
  </svg>
);

/* 8 · Close: the council together, the line, what it is. */
const SceneClose: React.FC = () => {
  const f = useCurrentFrame();
  const order: ("price" | "peg" | "nortai" | "liquidity" | "market")[] = ["price", "peg", "nortai", "liquidity", "market"];
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 18 }}>
        {order.map((m, i) => {
          const p = useIn(6 + i * 6, 13);
          return (
            <div key={m} style={{ opacity: p, transform: `translateY(${(1 - p) * 80 + Math.sin((f + i * 20) / 14) * 6}px)` }}>
              <Mascot name={m} size={m === "nortai" ? 230 : 150} />
            </div>
          );
        })}
      </div>
      <div style={{ ...rise(f, 50), marginTop: 30, display: "flex", alignItems: "center", gap: 22 }}>
        <Mark size={84} />
        <Wordmark size={84} />
      </div>
      <div style={{ ...rise(f, 75), marginTop: 22, fontSize: 60, fontWeight: 600, letterSpacing: "-0.035em" }}>
        Don&apos;t trade blind. <span style={{ color: C.emerald }}>Ask the council.</span>
      </div>
      <div style={{ ...rise(f, 105), marginTop: 34, display: "flex", gap: 14 }}>
        {["107 stock tokens on Solana", "API + MCP for agents", "Built on CoinGecko", "Anchored on Solana"].map((c) => (
          <span key={c} style={{ fontSize: 22, padding: "10px 18px", borderRadius: 999, background: "#fff", border: `1px solid ${C.border}`, color: C.ink }}>
            {c}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const SCENE_COMPONENTS: Record<(typeof BRAND_SCENES)[number]["id"], React.FC> = {
  gap: SceneGap,
  why: SceneWhy,
  meet: SceneMeet,
  council: SceneCouncil,
  verdict: SceneVerdict,
  guard: SceneGuard,
  proof: SceneProof,
  close: SceneClose,
};

export const BrandFilm: React.FC = () => {
  useBrandFonts();
  return (
    <Stage>
      <TransitionSeries>
        {BRAND_SCENES.flatMap((s, i) => {
          const Comp = SCENE_COMPONENTS[s.id];
          const seq = (
            <TransitionSeries.Sequence key={s.id} durationInFrames={s.dur}>
              <Comp />
            </TransitionSeries.Sequence>
          );
          if (i === 0) return [seq];
          const presentation = i % 2 === 0 ? fade() : slide({ direction: "from-right" });
          return [
            <TransitionSeries.Transition
              key={`t-${s.id}`}
              presentation={presentation}
              timing={i % 2 === 0 ? linearTiming({ durationInFrames: T }) : springTiming({ durationInFrames: T, config: { damping: 200 } })}
            />,
            seq,
          ];
        })}
      </TransitionSeries>
      <VoiceTrack src="voiceover/brand.mp3" lines={VO_LINES} starts={starts} />
      <CornerBrand from={10} total={BRAND_TOTAL} />
      <ChapterRail chapters={BRAND_SCENES.slice(0, -1).map((s, i) => ({ label: s.label, from: starts[i]! }))} total={BRAND_TOTAL} />
    </Stage>
  );
};

export const BRAND_STARTS = starts;
