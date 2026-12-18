// nort motion film: one trade check followed through the real product, cut to a 120 BPM track (beat = 15 frames).
// A request is typed, split to the four agents, weighed into one verdict, checked for size, signed, chained,
// anchored on Solana, then the same flow runs on any token and any agent plugs in over MCP.
import React from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Easing, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

export const MOTION_TOTAL = 1200;

const K = {
  ink: "#050D0A", ink2: "#0A1712", line: "rgba(182,245,216,.10)", line2: "rgba(182,245,216,.18)",
  fg: "#EAF5EF", mute: "#8FA89C", faint: "#5C7369",
  em: "#19D38F", mint: "#B6F5D8", amber: "#F5B23C", rose: "#FF5D73", paper: "#F2F1EC",
  price: "#4C8DFF", peg: "#A46BFF", liq: "#FF9A3D", mkt: "#FF5A5A",
};
const SANS = "NInter, Inter, system-ui, sans-serif";
const SERIF = "NSerif, Georgia, serif";
const MONO = "NMono, ui-monospace, monospace";

/* ---------- fonts ---------- */
const FONTS: [string, string, FontFaceDescriptors][] = [
  ["NInter", "fonts/inter-tight-latin-wght-normal.woff2", { weight: "100 900" }],
  ["NSerif", "fonts/instrument-serif-latin-400-italic.woff2", { style: "italic", weight: "400" }],
  ["NMono", "fonts/JetBrainsMono-Regular.ttf", { weight: "400" }],
  ["NMono", "fonts/JetBrainsMono-Medium.ttf", { weight: "500" }],
  ["NMono", "fonts/JetBrainsMono-Bold.ttf", { weight: "700" }],
];
let fontsReady = false;
const useFonts = () => {
  const [h] = React.useState(() => (fontsReady ? null : delayRender("fonts")));
  React.useEffect(() => {
    if (h === null) return;
    Promise.all(FONTS.map(([fam, f, d]) => { const ff = new FontFace(fam, `url(${staticFile(f)})`, d); document.fonts.add(ff); return ff.load(); }))
      .then(() => { fontsReady = true; continueRender(h); }).catch(() => continueRender(h));
  }, [h]);
};

/* ---------- motion helpers ---------- */
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const INOUT = Easing.bezier(0.65, 0, 0.35, 1);
const IN = Easing.bezier(0.7, 0, 0.84, 0);
const cl = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const p = (f: number, a: number, d = 12, e = OUT) => interpolate(f, [a, a + d], [0, 1], { ...cl, easing: e });
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** blur-in from below, the film's main entrance */
const bin = (f: number, a: number, d = 10, dist = 40): React.CSSProperties => {
  const t = p(f, a, d);
  return { opacity: t, filter: `blur(${(1 - t) * 18}px)`, transform: `translateY(${(1 - t) * dist}px) scale(${0.94 + 0.06 * t})` };
};
/** blur-out, upward */
const bout = (f: number, a: number, d = 8): React.CSSProperties => {
  const t = p(f, a, d, IN);
  return t <= 0 ? {} : { opacity: 1 - t, filter: `blur(${t * 18}px)`, transform: `translateY(${-t * 30}px) scale(${1 + t * 0.04})` };
};
const merge = (...s: React.CSSProperties[]): React.CSSProperties => {
  const out: React.CSSProperties = {};
  const tf: string[] = []; const fl: string[] = []; let op = 1;
  for (const x of s) { if (x.transform) tf.push(String(x.transform)); if (x.filter) fl.push(String(x.filter)); if (x.opacity !== undefined) op *= Number(x.opacity); Object.assign(out, x); }
  out.transform = tf.join(" ") || undefined; out.filter = fl.join(" ") || undefined; out.opacity = op; return out;
};
const typed = (s: string, f: number, a: number, perChar = 1.6) => s.slice(0, Math.max(0, Math.floor((f - a) / perChar)));
const pop = (f: number, a: number, fps = 30) => spring({ frame: f - a, fps, config: { damping: 12, mass: 0.6, stiffness: 180 } });
const shake = (f: number, a: number, amp = 14) => { const t = f - a; if (t < 0 || t > 10) return 0; return Math.sin(t * 2.6) * amp * (1 - t / 10); };

/* ---------- shared pieces ---------- */
const Bg: React.FC<{ glow?: string; light?: boolean; children?: React.ReactNode }> = ({ glow = K.em, light, children }) => (
  <AbsoluteFill style={{ background: light ? K.paper : K.ink, overflow: "hidden" }}>
    {!light && <AbsoluteFill style={{ background: `radial-gradient(60% 55% at 50% 55%, ${glow}22, transparent 70%)` }} />}
    {!light && <AbsoluteFill style={{ backgroundImage: `linear-gradient(${K.line} 1px, transparent 1px), linear-gradient(90deg, ${K.line} 1px, transparent 1px)`, backgroundSize: "96px 96px", maskImage: "radial-gradient(70% 60% at 50% 50%, black, transparent)", opacity: 0.5 }} />}
    {children}
  </AbsoluteFill>
);
const Center: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", ...style }}>{children}</AbsoluteFill>
);
const Mas: React.FC<{ n: "price" | "peg" | "liquidity" | "market" | "nortai"; s: number; style?: React.CSSProperties }> = ({ n, s, style }) => (
  <Img src={staticFile(`mascots/${n}.webp`)} style={{ width: s, height: s, objectFit: "contain", filter: "drop-shadow(0 24px 30px rgba(0,0,0,.5))", ...style }} />
);
const Mark: React.FC<{ s: number; spin?: number; light?: boolean }> = ({ s, spin = 0, light }) => (
  <svg viewBox="0 0 32 32" width={s} height={s} fill="none">
    <path d="M7.5 24.5V8.25L21.5 23.75V14.25" stroke={light ? K.ink : K.fg} strokeWidth="3.1" strokeLinecap="square" />
    <g style={{ transformOrigin: "21.5px 11px", transform: `rotate(${spin}deg)` }}>
      <path d="M21.5 5.5L23.15 9.35L27 11L23.15 12.65L21.5 16.5L19.85 12.65L16 11L19.85 9.35L21.5 5.5Z" fill={K.em} />
    </g>
  </svg>
);
const Eyebrow: React.FC<{ c: string; children: React.ReactNode; style?: React.CSSProperties }> = ({ c, children, style }) => (
  <div style={{ font: `500 22px ${MONO}`, letterSpacing: ".18em", textTransform: "uppercase", color: c, ...style }}>{children}</div>
);
const Badge: React.FC<{ tone: "clear" | "caution" | "block"; size?: number; style?: React.CSSProperties }> = ({ tone, size = 26, style }) => {
  const c = tone === "clear" ? K.em : tone === "caution" ? K.amber : K.rose;
  return <span style={{ font: `700 ${size}px ${MONO}`, letterSpacing: ".1em", color: K.ink, background: c, padding: `${size * 0.35}px ${size * 0.6}px`, borderRadius: size * 0.35, boxShadow: `0 0 ${size * 1.6}px ${c}88`, ...style }}>{tone.toUpperCase()}</span>;
};
const Big: React.FC<{ children: React.ReactNode; size?: number; style?: React.CSSProperties; color?: string }> = ({ children, size = 150, style, color = K.fg }) => (
  <div style={{ font: `680 ${size}px/0.95 ${SANS}`, letterSpacing: "-0.055em", color, textAlign: "center", ...style }}>{children}</div>
);
const Ser: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color = K.mint }) => (
  <span style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 400, letterSpacing: "-0.02em", color }}>{children}</span>
);
/** whole-scene entrance/exit: a short zoom-blur so every cut feels like a push */
const Scene: React.FC<{ dur: number; children: React.ReactNode; inZoom?: number }> = ({ dur, children, inZoom = 1.08 }) => {
  const f = useCurrentFrame();
  const a = p(f, 0, 8); const z = p(f, dur - 6, 6, IN);
  return (
    <AbsoluteFill style={{ opacity: a * (1 - z), transform: `scale(${lerp(inZoom, 1, a) * (1 + z * 0.06)})`, filter: `blur(${(1 - a) * 14 + z * 16}px)` }}>{children}</AbsoluteFill>
  );
};

/* =========================================================
   A · 0–180 · the agent types a trade, nort catches it
   ========================================================= */
const REQ = "check_trade buy NVDAx $10,000";
const SceneRequest: React.FC = () => {
  const f = useCurrentFrame();
  const t = typed(REQ, f, 18, 1.5);
  const squash = p(f, 96, 10, IN);
  const fly = p(f, 106, 20, INOUT);
  const markIn = pop(f, 128);
  const streams = p(f, 158, 16, INOUT);
  return (
    <Bg>
      <Center style={merge(bin(f, 0, 12), { transform: `translateY(-150px)` })}>
        <Eyebrow c={K.faint} style={{ opacity: 1 - squash }}>your agent · about to trade</Eyebrow>
      </Center>
      {fly < 1 && (
        <Center>
          <div style={{ transform: `translateX(${fly * 1400}px) scaleX(${lerp(1, 0.05, squash)}) scaleY(${lerp(1, 0.6, squash)})`, filter: `blur(${fly * 6}px)` }}>
            <div style={{ font: `500 78px ${MONO}`, color: K.fg, padding: "26px 40px", borderRadius: 26, background: lerp(0, 1, squash) > 0.5 ? K.em : "rgba(10,23,18,.8)", border: `1px solid ${K.line2}`, boxShadow: squash > 0 ? `0 0 ${120 * squash}px ${K.em}` : "none", whiteSpace: "pre" }}>
              <span style={{ color: K.em }}>› </span>
              {t.length > 24 ? <>{t.slice(0, 24)}<span style={{ color: K.em }}>{t.slice(24)}</span></> : t}
              <span style={{ opacity: Math.floor(f / 8) % 2 ? 0 : 1, color: K.em }}>▌</span>
            </div>
          </div>
          {fly > 0 && <div style={{ position: "absolute", left: "50%", top: "50%", height: 6, width: 1400 * fly, transform: `translate(${-200 + fly * 200}px,-3px)`, background: `linear-gradient(90deg, transparent, ${K.em})`, filter: "blur(2px)", opacity: 1 - fly }} />}
        </Center>
      )}
      {f >= 84 && f < 100 && (
        <Center style={{ transform: "translateY(130px)" }}>
          <div style={merge(bin(f, 84, 6), { font: `600 28px ${MONO}`, color: K.mute, border: `1px solid ${K.line2}`, borderRadius: 12, padding: "10px 18px" })}>enter ⏎</div>
        </Center>
      )}
      {f >= 126 && (
        <Center>
          <div style={{ position: "relative", transform: `scale(${markIn})` }}>
            <div style={{ position: "absolute", inset: -260, borderRadius: "50%", border: `2px solid ${K.em}`, opacity: 1 - p(f, 132, 22), transform: `scale(${0.2 + p(f, 132, 22) * 1.2})` }} />
            <div style={{ width: 260, height: 260, borderRadius: 64, background: "#0F1F18", border: `1px solid ${K.line2}`, display: "grid", placeItems: "center", boxShadow: `0 0 140px ${K.em}55` }}>
              <Mark s={190} spin={p(f, 126, 40) * 180} />
            </div>
          </div>
          <div style={merge(bin(f, 140, 10), { position: "absolute", top: "70%", font: `600 46px ${SANS}`, color: K.fg, letterSpacing: "-0.03em" })}>
            but first, it asks <span style={{ color: K.em }}>nort.</span>
          </div>
        </Center>
      )}
      {streams > 0 && [K.price, K.peg, K.liq, K.mkt].map((c, i) => {
        const ang = [-150, -30, 150, 30][i] * (Math.PI / 180);
        return <div key={i} style={{ position: "absolute", left: 960, top: 540, height: 8, width: 1300 * streams, background: `linear-gradient(90deg, ${c}, transparent)`, transformOrigin: "0 50%", transform: `rotate(${(ang * 180) / Math.PI}deg)`, borderRadius: 4, boxShadow: `0 0 30px ${c}` }} />;
      })}
    </Bg>
  );
};

/* =========================================================
   C · 180–420 · four agents, each reads one thing
   ========================================================= */
type AgentKey = "price" | "peg" | "liquidity" | "market";
const AG: { k: AgentKey; c: string; label: string; q: string; tone: "clear" | "caution" }[] = [
  { k: "price", c: K.price, label: "price agent", q: "Is the price real?", tone: "clear" },
  { k: "peg", c: K.peg, label: "peg agent", q: "Does it track the stock?", tone: "clear" },
  { k: "liquidity", c: K.liq, label: "liquidity agent", q: "Can you get out?", tone: "clear" },
  { k: "market", c: K.mkt, label: "market agent", q: "What else is going on?", tone: "caution" },
];
const Reading: React.FC<{ k: AgentKey; f: number; c: string }> = ({ k, f, c }) => {
  const card: React.CSSProperties = { width: 760, height: 420, borderRadius: 32, background: "rgba(12,26,20,.92)", border: `1px solid ${c}55`, boxShadow: `0 40px 120px -30px ${c}55`, padding: 44, position: "relative", overflow: "hidden" };
  if (k === "price") {
    const rows = [["NVDAx", "token"], ["NVDA", "share"]];
    return (
      <div style={card}>
        <Eyebrow c={K.mute}>CoinGecko · live</Eyebrow>
        {rows.map(([s, w], i) => (
          <div key={s} style={merge(bin(f, 10 + i * 5, 8), { display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: i ? 22 : 40, font: `600 64px ${SANS}`, letterSpacing: "-0.04em", color: K.fg })}>
            <span>{s} <span style={{ font: `400 24px ${MONO}`, color: K.faint, letterSpacing: 0 }}>{w}</span></span>
            <span style={{ width: 220, height: 14, borderRadius: 7, background: `${c}`, transform: `scaleX(${p(f, 14 + i * 5, 16)})`, transformOrigin: "left", opacity: 0.85 }} />
          </div>
        ))}
        <div style={merge(bin(f, 24, 8), { marginTop: 40, font: `500 28px ${MONO}`, color: K.mint })}>fresh · in line with the share</div>
      </div>
    );
  }
  if (k === "peg") {
    const prog = p(f, 6, 34, INOUT);
    const pts = Array.from({ length: 60 }, (_, i) => { const x = (i / 59) * 670; const y = 150 + Math.sin(i * 0.45) * 26 * (1 - i / 80) + Math.sin(i * 1.7) * 6; return `${x},${y}`; });
    return (
      <div style={card}>
        <Eyebrow c={K.mute}>token vs underlying</Eyebrow>
        <svg width={670} height={300} style={{ marginTop: 20 }}>
          <rect x={0} y={110} width={670} height={80} fill={`${c}18`} rx={10} />
          <line x1={0} x2={670} y1={150} y2={150} stroke={K.line2} strokeDasharray="6 8" />
          <polyline points={pts.slice(0, Math.max(2, Math.floor(prog * 60))).join(" ")} fill="none" stroke={c} strokeWidth={5} strokeLinecap="round" />
          <text x={8} y={100} fill={K.faint} style={{ font: `400 20px ${MONO}` }}>peg band</text>
        </svg>
        <div style={merge(bin(f, 26, 8), { font: `500 28px ${MONO}`, color: K.mint })}>drift inside the band</div>
      </div>
    );
  }
  if (k === "liquidity") {
    return (
      <div style={card}>
        <Eyebrow c={K.mute}>Jupiter quote</Eyebrow>
        <div style={merge(bin(f, 8, 8), { marginTop: 30, font: `600 60px ${SANS}`, letterSpacing: "-0.04em", color: K.fg })}>$10,000 <span style={{ color: K.faint }}>→</span> <span style={{ color: c }}>{(p(f, 12, 18) * 0.06).toFixed(2)}%</span></div>
        <div style={{ font: `400 24px ${MONO}`, color: K.faint, marginTop: 8 }}>price impact at your size</div>
        <div style={{ display: "flex", gap: 10, alignItems: "flex-end", height: 120, marginTop: 30 }}>
          {Array.from({ length: 18 }, (_, i) => <div key={i} style={{ flex: 1, borderRadius: 6, background: i < 3 ? c : `${c}44`, height: `${(30 + ((i * 37) % 70)) * p(f, 8 + i, 12)}%` }} />)}
        </div>
      </div>
    );
  }
  return (
    <div style={card}>
      <Eyebrow c={K.mute}>market state · events</Eyebrow>
      <div style={merge(bin(f, 8, 8), { marginTop: 36, display: "flex", gap: 26, alignItems: "center" })}>
        <div style={{ width: 120, height: 130, borderRadius: 20, border: `2px solid ${c}`, overflow: "hidden", textAlign: "center" }}>
          <div style={{ background: c, color: K.ink, font: `700 22px ${MONO}`, padding: 6 }}>NVDA</div>
          <div style={{ font: `700 58px ${SANS}`, color: K.fg, marginTop: 10 }}>!</div>
        </div>
        <div style={{ font: `600 46px/1.1 ${SANS}`, letterSpacing: "-0.03em", color: K.fg }}>Corporate action<br /><span style={{ color: K.amber }}>in progress</span></div>
      </div>
      <div style={merge(bin(f, 20, 8), { marginTop: 40, font: `500 26px ${MONO}`, color: K.mute })}>session open · no halt</div>
    </div>
  );
};
const SceneAgent: React.FC<{ i: number }> = ({ i }) => {
  const f = useCurrentFrame();
  const a = AG[i];
  const stamp = 36;
  const st = pop(f, stamp);
  const wipe = p(f, 0, 12, INOUT);
  return (
    <Bg glow={a.c}>
      <AbsoluteFill style={{ background: a.c, clipPath: `circle(${(1 - wipe) * 150}% at 100% 50%)`, opacity: 0.9 }} />
      <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", padding: "0 130px", gap: 80 }}>
        <div style={{ width: 760 }}>
          <div style={merge(bin(f, 4, 10), { transform: `translateY(${Math.sin(f / 9) * 8}px)` })}><Mas n={a.k} s={300} /></div>
          <Eyebrow c={a.c} style={merge(bin(f, 8, 8), { marginTop: 18 })}>{`0${i + 1} · ${a.label}`}</Eyebrow>
          <Big size={84} style={merge(bin(f, 10, 10), { textAlign: "left", marginTop: 16, whiteSpace: "nowrap" })}>{a.q}</Big>
        </div>
        <div style={merge(bin(f, 6, 12, 80), { position: "relative" })}>
          <Reading k={a.k} f={f} c={a.c} />
          {f >= stamp && (
            <div style={{ position: "absolute", right: -30, top: -34, transform: `rotate(${lerp(-24, -7, st)}deg) scale(${lerp(2.4, 1, Math.min(1, st))})`, opacity: Math.min(1, st * 2) }}>
              <Badge tone={a.tone} size={40} />
            </div>
          )}
        </div>
      </AbsoluteFill>
    </Bg>
  );
};

/* =========================================================
   D · 420–510 · nort weighs the four, says one word
   ========================================================= */
const SceneWeigh: React.FC = () => {
  const f = useCurrentFrame();
  const gather = p(f, 30, 14, IN);
  const word = 46;
  const sx = shake(f, word, 18);
  const chips: [string, string, string, number, number][] = [
    ["price", "fresh, in line", "clear", -560, -250], ["peg", "inside the band", "clear", 560, -250],
    ["liquidity", "0.06% impact", "clear", -560, 250], ["market", "corporate action", "caution", 560, 250],
  ];
  const masS = pop(f, 2);
  return (
    <Bg glow={f >= word ? K.amber : K.em}>
      <Center style={{ transform: `translateX(${sx}px)` }}>
        <div style={{ transform: `scale(${masS * lerp(1, 0.55, p(f, word, 10))}) translateY(${p(f, word, 10) * -330}px)` }}><Mas n="nortai" s={320} /></div>
        {chips.map(([n, txt, tone, x, y], i) => {
          const s = p(f, 6 + i * 4, 12);
          const c = tone === "clear" ? K.em : K.amber;
          return (
            <div key={n} style={{ position: "absolute", transform: `translate(${lerp(x * 1.6, x, s) * (1 - gather)}px, ${lerp(y * 1.6, y, s) * (1 - gather)}px) scale(${1 - gather * 0.8})`, opacity: s * (1 - gather), display: "flex", alignItems: "center", gap: 16, padding: "18px 26px", borderRadius: 20, background: "rgba(12,26,20,.92)", border: `1px solid ${c}66`, font: `500 30px ${SANS}`, color: K.fg }}>
              <span style={{ font: `500 22px ${MONO}`, color: K.faint }}>{n}</span>{txt}<Badge tone={tone as "clear"} size={20} />
            </div>
          );
        })}
        {f < word && <div style={merge(bin(f, 18, 8), { position: "absolute", top: "78%", font: `500 32px ${MONO}`, color: K.mute, opacity: 1 - gather })}>the strictest finding wins</div>}
        {f >= word && (
          <>
            <div style={{ position: "absolute", font: `760 300px/1 ${SANS}`, letterSpacing: "-0.06em", color: K.amber, transform: `scale(${lerp(1.6, 1, Math.min(1, pop(f, word)))})`, opacity: p(f, word, 3), textShadow: `0 0 120px ${K.amber}88`, marginTop: 120 }}>CAUTION</div>
            <div style={merge(bin(f, word + 14, 10), { position: "absolute", top: "80%", font: `500 40px ${SANS}`, color: K.fg, letterSpacing: "-0.02em" })}>The size is fine. A corporate action is in progress.</div>
          </>
        )}
      </Center>
    </Bg>
  );
};

/* =========================================================
   E · 510–600 · the guardrail checks the size
   ========================================================= */
const SceneGuard: React.FC = () => {
  const f = useCurrentFrame();
  const W = 1500;
  // pin travels: 0 → 0.06% (your trade) → 3.4% (a bigger order) on a 0–4% scale
  const v = f < 50 ? lerp(0, 0.06, p(f, 22, 14)) : lerp(0.06, 3.4, p(f, 52, 16, INOUT));
  const x = (v / 4) * W;
  const blocked = v > 3;
  return (
    <Bg glow={blocked ? K.rose : K.em}>
      <Center style={{ flexDirection: "column", gap: 70 }}>
        <Big size={104} style={bin(f, 0, 10)}>Then it checks <Ser>the size.</Ser></Big>
        <div style={merge(bin(f, 8, 12, 60), { position: "relative", width: W, height: 200 })}>
          <div style={{ position: "absolute", top: 110, left: 0, right: 0, height: 22, borderRadius: 11, overflow: "hidden", display: "flex" }}>
            <div style={{ width: "25%", background: K.em }} /><div style={{ width: "50%", background: K.amber }} /><div style={{ width: "25%", background: K.rose }} />
          </div>
          {[["0%", 0], ["1% · caution", 0.25], ["3% · block", 0.75], ["4%", 1]].map(([l, at]) => (
            <div key={String(l)} style={{ position: "absolute", top: 148, left: Number(at) * W, transform: "translateX(-50%)", font: `500 24px ${MONO}`, color: K.mute, whiteSpace: "nowrap" }}>{l}</div>
          ))}
          <div style={{ position: "absolute", left: x, top: 40, height: 104, width: 4, background: K.fg, transform: "translateX(-2px)" }}>
            <div style={{ position: "absolute", bottom: -10, left: -10, width: 24, height: 24, borderRadius: 12, background: K.fg, boxShadow: `0 0 30px ${blocked ? K.rose : K.em}` }} />
            <div style={{ position: "absolute", top: -54, left: -14, whiteSpace: "nowrap", font: `700 32px ${MONO}`, color: K.ink, background: blocked ? K.rose : K.em, padding: "8px 14px", borderRadius: 10 }}>{v.toFixed(2)}% {v < 0.1 ? "· your $10k" : "· a bigger order"}</div>
          </div>
        </div>
        <div style={{ height: 70 }}>{blocked && <div style={{ transform: `scale(${Math.min(1.2, pop(f, 66))}) translateX(${shake(f, 66, 10)}px)` }}><Badge tone="block" size={44} /></div>}</div>
      </Center>
    </Bg>
  );
};

/* =========================================================
   F · 600–780 · signed, chained, anchored
   ========================================================= */
const RUNS = [["cr_bd9342d1", "3zEpnp…pLh"], ["cr_0856d8d5", "2jRYhM…tyQ"]];
const SceneProof: React.FC = () => {
  const f = useCurrentFrame();
  const fold = p(f, 52, 18, INOUT); // record shrinks into a block
  const pan = p(f, 66, 30, INOUT); // chain slides in
  const memo = p(f, 116, 18, INOUT);
  const words: [string, number][] = [["Signed.", 4], ["Chained.", 64], ["Anchored.", 112]];
  const sig = "0x9f3c1e07b2…a41d";
  return (
    <Bg glow={f > 110 ? "#9945FF" : K.em}>
      <div style={{ position: "absolute", left: 120, top: 110, display: "flex", gap: 34 }}>
        {words.map(([w, a]) => <Big key={w} size={88} style={merge(bin(f, a, 10), { color: f >= a + 40 ? K.faint : K.fg })}>{w}</Big>)}
      </div>
      {/* the record */}
      <div style={{ position: "absolute", left: "50%", top: "56%", width: 720, transform: `translate(-50%,-50%) translateX(${pan * 420}px) scale(${lerp(1, 0.52, fold)})`, opacity: p(f, 6, 10) }}>
        <div style={{ borderRadius: 28, background: "rgba(12,26,20,.95)", border: `1px solid ${fold > 0.5 ? K.em : K.line2}`, padding: 40, boxShadow: `0 40px 120px -40px ${K.em}88` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><Eyebrow c={K.mute}>council record</Eyebrow><Badge tone="caution" size={22} /></div>
          {[["run", "cr_c78dfaa5"], ["tokens", "NVDAx TSLAx AAPLx +2"], ["rules", "council-rules@1.0.0"], ["prev", "cr_0856d8d5"]].map(([k, v], i) => (
            <div key={k} style={merge(bin(f, 10 + i * 4, 8), { display: "flex", justifyContent: "space-between", font: `500 30px ${MONO}`, color: K.fg, marginTop: 22 })}><span style={{ color: K.faint }}>{k}</span>{v}</div>
          ))}
          <div style={{ marginTop: 26, paddingTop: 22, borderTop: `1px solid ${K.line2}`, font: `500 28px ${MONO}`, color: K.em }}>✓ eip-712 {typed(sig, f, 26, 1)}</div>
        </div>
      </div>
      {/* the chain it joins */}
      {RUNS.map(([id, tx], i) => {
        const x = lerp(-1700, 0, pan) + (i - 1) * 420;
        return (
          <div key={id} style={{ position: "absolute", left: "50%", top: "56%", transform: `translate(-50%,-50%) translateX(${x}px)`, opacity: pan }}>
            <div style={{ width: 360, borderRadius: 20, background: "rgba(12,26,20,.95)", border: `1px solid ${K.line2}`, padding: 26, font: `500 22px/1.8 ${MONO}`, color: K.fg }}>
              <div>run {id}…</div><div style={{ color: K.amber }}>verdict caution</div>
              <div style={{ marginTop: 8, display: "inline-block", padding: "2px 14px", borderRadius: 99, border: "2px solid transparent", background: `linear-gradient(#0c1a14,#0c1a14) padding-box, linear-gradient(90deg,#9945FF,#14F195) border-box` }}>◎ {tx}</div>
            </div>
            <div style={{ position: "absolute", right: -60, top: "50%", width: 60, borderTop: `3px dashed ${K.em}` }} />
          </div>
        );
      })}
      {/* memo flies to Solana */}
      {memo > 0 && (
        <div style={{ position: "absolute", left: "50%", bottom: 90, transform: `translate(-50%, ${(1 - memo) * 80}px)`, opacity: memo, padding: "22px 34px", borderRadius: 20, border: "2px solid transparent", background: `linear-gradient(#0c1a14,#0c1a14) padding-box, linear-gradient(90deg,#9945FF,#14F195) border-box`, font: `500 30px ${MONO}`, color: K.fg, whiteSpace: "nowrap" }}>
          <span style={{ color: "#14F195" }}>◎ solana memo</span>&nbsp;&nbsp;{typed("nortai:council:v1 run=cr_c78dfaa5 head=…", f, 120, 0.9)}
        </div>
      )}
    </Bg>
  );
};

/* =========================================================
   G · 780–960 · any token (music breaks 780–900, returns at 900)
   ========================================================= */
const CA = "0x532f27101965dd16442e59d40670faf5ebb142e4";
const Ring: React.FC<{ v: number; c: string; s?: number }> = ({ v, c, s = 360 }) => {
  const r = s / 2 - 22; const C = 2 * Math.PI * r;
  return (
    <svg width={s} height={s}>
      <circle cx={s / 2} cy={s / 2} r={r} stroke="rgba(255,255,255,.08)" strokeWidth={26} fill="none" />
      <circle cx={s / 2} cy={s / 2} r={r} stroke={c} strokeWidth={26} fill="none" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - v / 100)} transform={`rotate(-90 ${s / 2} ${s / 2})`} style={{ filter: `drop-shadow(0 0 18px ${c})` }} />
      <text x="50%" y="54%" textAnchor="middle" fill={K.fg} style={{ font: `700 ${s * 0.3}px ${SANS}`, letterSpacing: "-0.05em" }}>{v < 0.5 ? "?" : Math.round(v)}</text>
    </svg>
  );
};
const SceneTokens: React.FC = () => {
  const f = useCurrentFrame();
  const DROP = 120; // music returns
  const checks = ["Not a honeypot", "No mint or freeze", "Creator holds 0%", "Verified on CoinGecko"];
  const swap = p(f, 154, 12, INOUT);
  const ring = f < DROP ? 0 : 100 * p(f, DROP, 14);
  return (
    <Bg glow={f >= DROP ? K.em : "#203a30"}>
      {f < 60 && (
        <Center style={{ flexDirection: "column", gap: 10 }}>
          <Big size={132} style={merge(bin(f, 2, 14), bout(f, 50))}>Not just stocks.</Big>
          <Big size={132} style={merge(bin(f, 24, 14), bout(f, 50))}><Ser>Any token. Any chain.</Ser></Big>
        </Center>
      )}
      {f >= 56 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `translateX(${-swap * 1920}px)` }}>
          <div style={merge(bin(f, 56, 12), { display: "flex", gap: 90, alignItems: "center" })}>
            <div style={{ transform: `scale(${f >= DROP ? lerp(1.25, 1, p(f, DROP, 12)) : 1})` }}><Ring v={ring} c={K.em} s={400} /></div>
            <div style={{ width: 900 }}>
              <div style={{ display: "flex", gap: 18, alignItems: "center" }}><Big size={84} style={{ textAlign: "left" }}>$BRETT</Big><span style={{ font: `500 24px ${MONO}`, color: K.mute, border: `1px solid ${K.line2}`, borderRadius: 99, padding: "6px 16px" }}>base</span></div>
              <div style={{ font: `500 26px ${MONO}`, color: K.mint, marginTop: 14, height: 34 }}>check_token {typed(CA, f, 64, 1.15)}<span style={{ opacity: Math.floor(f / 8) % 2 && f < DROP ? 0 : 1 }}>▌</span></div>
              <div style={{ marginTop: 34, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
                {checks.map((c, i) => (
                  <div key={c} style={merge(bin(f, DROP + 4 + i * 4, 8), { display: "flex", gap: 14, alignItems: "center", font: `500 34px ${SANS}`, color: K.fg })}>
                    <span style={{ width: 34, height: 34, borderRadius: 17, background: K.em, color: K.ink, display: "grid", placeItems: "center", font: `800 22px ${SANS}` }}>✓</span>{c}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </AbsoluteFill>
      )}
      {swap > 0 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `translateX(${(1 - swap) * 1920}px)` }}>
          <div style={{ display: "flex", gap: 90, alignItems: "center" }}>
            <Ring v={64 * p(f, 160, 12)} c={K.amber} s={400} />
            <div style={{ width: 900 }}>
              <div style={{ display: "flex", gap: 18, alignItems: "center" }}><Big size={84} style={{ textAlign: "left" }}>$CELEBRATE</Big><span style={{ font: `500 24px ${MONO}`, color: K.mute, border: `1px solid ${K.line2}`, borderRadius: 99, padding: "6px 16px" }}>base · 2h old</span></div>
              <div style={{ font: `500 26px ${MONO}`, color: K.mute, marginTop: 14 }}>0x6A9b3f2c2B88b0417aedAa8C6A7F0363879CcCcC</div>
              <div style={{ marginTop: 34, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
                {["Top 10 hold 71%", "~$20k liquidity", "+495% in 24h", "No socials"].map((c, i) => (
                  <div key={c} style={merge(bin(f, 164 + i * 3, 8), { display: "flex", gap: 14, alignItems: "center", font: `500 34px ${SANS}`, color: K.fg })}>
                    <span style={{ width: 34, height: 34, borderRadius: 17, background: K.amber, color: K.ink, display: "grid", placeItems: "center", font: `800 22px ${SANS}` }}>!</span>{c}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </AbsoluteFill>
      )}
    </Bg>
  );
};

/* =========================================================
   H · 960–1050 · any agent plugs in over MCP
   ========================================================= */
const TOOLS = ["check_trade", "check_token", "run_stock_token_council", "search_tokens", "get_market_radar", "verify_council_run", "ask_nortai", "list_solana_stock_tokens"];
const ScenePlug: React.FC = () => {
  const f = useCurrentFrame();
  const burst = p(f, 30, 16);
  return (
    <Bg>
      <Center>
        <Eyebrow c={K.em} style={merge(bin(f, 0, 8), { position: "absolute", top: 110 })}>one url · any mcp agent</Eyebrow>
        <div style={merge(bin(f, 2, 10), { font: `500 70px ${MONO}`, color: K.fg, padding: "30px 48px", borderRadius: 30, border: `2px solid ${K.em}`, background: "rgba(12,26,20,.95)", boxShadow: `0 0 120px ${K.em}55`, zIndex: 2 })}>
          {typed("nortai.vercel.app/mcp", f, 6, 0.9)}
        </div>
        {TOOLS.map((t, i) => {
          const a = (i / TOOLS.length) * Math.PI * 2 + 0.3;
          const r = 520 * burst;
          return <div key={t} style={{ position: "absolute", transform: `translate(${Math.cos(a) * r * 1.25}px, ${Math.sin(a) * r * 0.62}px) scale(${0.6 + 0.4 * burst})`, opacity: burst, font: `500 28px ${MONO}`, color: K.mint, padding: "12px 22px", borderRadius: 99, border: `1px solid ${K.line2}`, background: "rgba(12,26,20,.9)" }}>{t}</div>;
        })}
        <div style={merge(bin(f, 52, 10), { position: "absolute", bottom: 140, font: `600 46px ${SANS}`, color: K.fg, letterSpacing: "-0.03em" })}>No key. No sign-up. <span style={{ color: K.em }}>90 calls since launch.</span></div>
      </Center>
    </Bg>
  );
};

/* =========================================================
   I · 1050–1200 · line + end card
   ========================================================= */
const SceneEnd: React.FC = () => {
  const f = useCurrentFrame();
  const card = 66;
  const names = ["price", "peg", "nortai", "liquidity", "market"] as const;
  return (
    <Bg light={f >= card}>
      {f < card && (
        <Center style={{ flexDirection: "column" }}>
          <div style={{ display: "flex", gap: 10, marginBottom: 30 }}>
            {names.map((n, i) => <div key={n} style={{ transform: `scale(${pop(f, 4 + i * 3)}) translateY(${Math.sin((f + i * 9) / 8) * 8}px)` }}><Mas n={n} s={n === "nortai" ? 200 : 160} /></div>)}
          </div>
          <Big size={150} style={bin(f, 10, 12)}>Your agent's</Big>
          <Big size={170} style={bin(f, 20, 12)}><Ser>second opinion.</Ser></Big>
        </Center>
      )}
      {f >= card && (
        <Center style={{ flexDirection: "column", gap: 30 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 30, transform: `scale(${Math.min(1.05, pop(f, card))})` }}>
            <div style={{ width: 180, height: 180, borderRadius: 46, background: K.ink, display: "grid", placeItems: "center" }}><Mark s={130} spin={p(f, card, 30) * 180} /></div>
            <div style={{ font: `700 170px/1 ${SANS}`, letterSpacing: "-0.06em", color: K.ink }}>nort<span style={{ color: K.em }}>.</span></div>
          </div>
          <div style={merge(bin(f, card + 12, 10), { font: `500 34px ${MONO}`, color: "#3c4a44" })}>nortai.vercel.app</div>
          <div style={merge(bin(f, card + 22, 10), { position: "absolute", bottom: 60, font: `400 20px ${SANS}`, color: "#7c8a84" })}>Built on the CoinGecko API · anchored on Solana · not financial advice</div>
        </Center>
      )}
    </Bg>
  );
};

/* =========================================================
   timeline + sound
   ========================================================= */
const CUTS: [number, number, React.FC][] = [
  [0, 180, SceneRequest],
  [180, 60, () => <SceneAgent i={0} />], [240, 60, () => <SceneAgent i={1} />], [300, 60, () => <SceneAgent i={2} />], [360, 60, () => <SceneAgent i={3} />],
  [420, 90, SceneWeigh], [510, 90, SceneGuard], [600, 180, SceneProof], [780, 180, SceneTokens], [960, 90, ScenePlug], [1050, 150, SceneEnd],
];
const SFX: [number, string, number][] = [
  ...Array.from({ length: 20 }, (_, i) => [18 + i * 3, "click1", 0.16] as [number, string, number]),
  [96, "click2", 0.8], [106, "whoosh1", 0.7], [130, "impact1", 0.6], [160, "whoosh2", 0.6],
  [180, "whoosh1", 0.55], [216, "pop1", 0.7], [240, "whoosh2", 0.55], [276, "pop1", 0.7], [300, "whoosh1", 0.55], [336, "pop1", 0.7], [360, "whoosh2", 0.55], [396, "pop2", 0.8],
  [420, "whoosh1", 0.5], [466, "impact2", 0.8], [510, "whoosh2", 0.55], [576, "impact1", 0.55], [600, "whoosh1", 0.5], [626, "pop2", 0.5], [652, "whoosh2", 0.5], [716, "pop1", 0.6],
  [780, "whoosh1", 0.5], [900, "impact2", 0.9], [904, "pop1", 0.4], [908, "pop1", 0.4], [912, "pop1", 0.4], [916, "pop1", 0.4], [934, "whoosh2", 0.6],
  [960, "whoosh1", 0.55], [990, "pop2", 0.6], [1050, "whoosh2", 0.5], [1116, "impact1", 0.9],
];
export const MotionFilm: React.FC = () => {
  useFonts();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: K.ink }}>
      <Audio src={staticFile("sfx/music.mp3")} volume={(fr) => interpolate(fr, [0, 6, 1140, 1199], [0, 0.85, 0.85, 0], cl)} />
      {SFX.map(([at, n, v], i) => <Sequence key={i} from={at} durationInFrames={fps * 2}><Audio src={staticFile(`sfx/${n}.mp3`)} volume={v} /></Sequence>)}
      {CUTS.map(([from, dur, C], i) => (
        <Sequence key={i} from={from} durationInFrames={dur}><Scene dur={dur}><C /></Scene></Sequence>
      ))}
    </AbsoluteFill>
  );
};
