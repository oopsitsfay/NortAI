"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Candle } from "@/markets/radar";
import { cn } from "@/lib/utils";

// Candlestick chart in a calm, phone-app style: rounded bodies with thin wicks, faded grey volume bars,
// a dotted grid, grey price labels on the right, and a soft line and pill for the latest price.

const UP = "#5cc95a";
const UP_WICK = "#7fd87d";
const UP_LINE = "#b6ecc0";
const UP_PILL_BG = "#c9f2d3";
const UP_PILL_TEXT = "#35b552";
const DOWN = "#e9503f";
const DOWN_WICK = "#ee7b6e";
const DOWN_LINE = "#f6c1bb";
const DOWN_PILL_BG = "#fbd9d5";
const DOWN_PILL_TEXT = "#d8412f";
const GRID = "#e4e4e8";
const LABEL = "#c4c4c9";
const VOLUME = "#e3e3e7";

function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const nice = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10;
  return nice * mag;
}

export function fmtAxisPrice(v: number): string {
  const a = Math.abs(v);
  if (a >= 1000) return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (a >= 1) return `$${v.toFixed(2)}`;
  if (a >= 0.01) return `$${v.toFixed(4)}`;
  if (a === 0) return "$0";
  // Small prices: keep four significant digits.
  return `$${v.toPrecision(4)}`;
}

/** Axis labels: just enough decimals to tell the grid lines apart. */
function fmtTick(v: number, step: number): string {
  if (Math.abs(v) >= 1000 || step >= 1) return fmtAxisPrice(v);
  const decimals = Math.min(10, Math.max(2, -Math.floor(Math.log10(step))));
  return `$${v.toFixed(decimals)}`;
}

function fmtVol(v: number | null): string {
  if (v === null) return "—";
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}k`;
  return `$${v.toFixed(0)}`;
}

function fmtWhen(t: number): string {
  const d = new Date(t * 1000);
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  const day = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return `${time} ${day}`;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => setW(Math.round(entries[0]?.contentRect.width ?? 0)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function CandleChart({
  candles,
  height = 340,
  className,
  label,
}: {
  candles: Candle[];
  height?: number;
  className?: string;
  /** Read out to screen readers, e.g. "DOGE, hourly, last 36 hours". */
  label: string;
}) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const uid = useId().replace(/:/g, "");
  const hasVolume = candles.some((c) => c.v !== null && c.v > 0);

  const geo = useMemo(() => {
    if (!width || candles.length < 2) return null;
    const W = width;
    const H = height;
    const axisW = Math.max(72, Math.min(132, W * 0.17));
    const dateH = 34;
    const plotR = W - axisW;
    const volH = hasVolume ? Math.round((H - dateH) * 0.2) : 0;
    const priceTop = 18;
    const priceBottom = H - dateH - volH - (hasVolume ? 14 : 8);
    const lows = candles.map((c) => c.l);
    const highs = candles.map((c) => c.h);
    let lo = Math.min(...lows);
    let hi = Math.max(...highs);
    if (hi === lo) {
      hi += hi * 0.01 || 1;
      lo -= lo * 0.01 || 1;
    }
    const pad = (hi - lo) * 0.06;
    lo -= pad;
    hi += pad;
    const y = (p: number) => priceTop + ((hi - p) / (hi - lo)) * (priceBottom - priceTop);
    // Leave room on the right of the last candle, as trading apps do.
    const slots = candles.length + 1.5;
    const slot = plotR / slots;
    const body = Math.max(2, Math.min(26, slot * 0.68));
    const x = (i: number) => slot * (i + 0.5);
    const step = niceStep(hi - lo, 4);
    const ticks: number[] = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
    const vmax = Math.max(1, ...candles.map((c) => c.v ?? 0));
    const volBase = H - dateH;
    const vy = (v: number) => volBase - (v / vmax) * volH;
    const vEvery = Math.max(1, Math.round(candles.length / 6));
    return { W, H, axisW, plotR, y, x, body, slot, ticks, step, vy, volBase, volH, priceTop, priceBottom, dateH, vEvery };
  }, [width, height, candles, hasVolume]);

  const last = candles[candles.length - 1];
  const up = last ? last.c >= last.o : true;
  const shown = hover !== null ? candles[hover] : null;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!geo) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    if (px > geo.plotR) return setHover(null);
    const i = Math.max(0, Math.min(candles.length - 1, Math.floor(px / geo.slot)));
    setHover(i);
  };

  return (
    <div ref={wrapRef} className={cn("relative w-full select-none", className)} style={{ height }}>
      {geo && last && (
        <svg
          width={geo.W}
          height={geo.H}
          viewBox={`0 0 ${geo.W} ${geo.H}`}
          role="img"
          aria-label={`${label}. Last price ${fmtAxisPrice(last.c)}.`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          className="block touch-pan-y font-sans"
        >
          <defs>
            <linearGradient id={`vol-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={VOLUME} stopOpacity="1" />
              <stop offset="1" stopColor={VOLUME} stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`fade-${uid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="white" stopOpacity="0" />
              <stop offset="0.06" stopColor="white" stopOpacity="1" />
            </linearGradient>
            <mask id={`mask-${uid}`}>
              <rect x="0" y="0" width={geo.plotR} height={geo.H} fill={`url(#fade-${uid})`} />
            </mask>
          </defs>

          {/* Dotted grid */}
          {geo.ticks.map((t) => (
            <line key={`h${t}`} x1={0} x2={geo.W} y1={geo.y(t)} y2={geo.y(t)} stroke={GRID} strokeWidth="1.5" strokeDasharray="3 7" strokeLinecap="round" />
          ))}
          {candles.map((c, i) =>
            i % geo.vEvery === 0 && i > 0 ? (
              <line key={`v${c.t}`} x1={geo.x(i)} x2={geo.x(i)} y1={0} y2={geo.H - geo.dateH} stroke={GRID} strokeWidth="1.5" strokeDasharray="3 7" strokeLinecap="round" />
            ) : null,
          )}
          <line x1={0} x2={geo.W} y1={geo.H - geo.dateH + 0.5} y2={geo.H - geo.dateH + 0.5} stroke="#efeff2" />

          <g mask={`url(#mask-${uid})`}>
            {/* Volume */}
            {hasVolume &&
              candles.map((c, i) => {
                const top = geo.vy(c.v ?? 0);
                return (
                  <rect
                    key={`vol${c.t}`}
                    x={geo.x(i) - geo.body / 2}
                    y={top}
                    width={geo.body}
                    height={Math.max(0, geo.volBase - top)}
                    rx={Math.min(3, geo.body / 3)}
                    fill={hover === i ? "#d2d2d8" : `url(#vol-${uid})`}
                    className="candle-rise"
                    style={{ animationDelay: `${i * 18}ms`, transformOrigin: `0 ${geo.volBase}px` }}
                  />
                );
              })}

            {/* Candles */}
            {candles.map((c, i) => {
              const isUp = c.c >= c.o;
              const top = geo.y(Math.max(c.o, c.c));
              const bot = geo.y(Math.min(c.o, c.c));
              const h = Math.max(3, bot - top);
              const cx = geo.x(i);
              return (
                <g
                  key={c.t}
                  className="candle-grow"
                  style={{ animationDelay: `${120 + i * 22}ms`, transformOrigin: `${cx}px ${(top + bot) / 2}px` }}
                  opacity={hover !== null && hover !== i ? 0.55 : 1}
                >
                  <line x1={cx} x2={cx} y1={geo.y(c.h)} y2={geo.y(c.l)} stroke={isUp ? UP_WICK : DOWN_WICK} strokeWidth={Math.max(1, Math.min(2, geo.body / 7))} strokeLinecap="round" />
                  <rect x={cx - geo.body / 2} y={h === 3 ? (top + bot) / 2 - 1.5 : top} width={geo.body} height={h} rx={Math.min(4, geo.body / 3.2)} fill={isUp ? UP : DOWN} />
                </g>
              );
            })}
          </g>

          {/* Price labels on the right */}
          {geo.ticks.map((t) => {
            const yy = geo.y(t);
            const nearLast = Math.abs(yy - geo.y(last.c)) < 16;
            return nearLast ? null : (
              <text key={`l${t}`} x={geo.W - 6} y={yy + 6} textAnchor="end" fill={LABEL} fontSize={Math.max(13, Math.min(17, geo.W / 46))} fontWeight={600} className="tabular-nums">
                {fmtTick(t, geo.step)}
              </text>
            );
          })}

          {/* Latest price line and pill */}
          <line x1={0} x2={geo.W - geo.axisW + 4} y1={geo.y(last.c)} y2={geo.y(last.c)} stroke={up ? UP_LINE : DOWN_LINE} strokeWidth="2" />
          <g className="pill-pop" style={{ transformOrigin: `${geo.W - geo.axisW / 2}px ${geo.y(last.c)}px` }}>
            <rect x={geo.plotR + 2} y={geo.y(last.c) - 15} width={geo.axisW - 4} height={30} rx={15} fill={up ? UP_PILL_BG : DOWN_PILL_BG} />
            <text x={geo.plotR + geo.axisW / 2} y={geo.y(last.c) + 5.5} textAnchor="middle" fill={up ? UP_PILL_TEXT : DOWN_PILL_TEXT} fontSize={Math.max(12.5, Math.min(16, geo.W / 48))} fontWeight={700} className="tabular-nums">
              {fmtAxisPrice(last.c)}
            </text>
          </g>

          {/* Crosshair */}
          {shown && hover !== null && (
            <g pointerEvents="none">
              <line x1={geo.x(hover)} x2={geo.x(hover)} y1={0} y2={geo.H - geo.dateH} stroke="#9a9aa2" strokeDasharray="2 4" />
              <line x1={0} x2={geo.plotR} y1={geo.y(shown.c)} y2={geo.y(shown.c)} stroke="#9a9aa2" strokeDasharray="2 4" />
              <rect x={geo.plotR + 2} y={geo.y(shown.c) - 13} width={geo.axisW - 4} height={26} rx={13} fill="#1c1c1e" />
              <text x={geo.plotR + geo.axisW / 2} y={geo.y(shown.c) + 4.5} textAnchor="middle" fill="white" fontSize={12.5} fontWeight={600} className="tabular-nums">
                {fmtAxisPrice(shown.c)}
              </text>
            </g>
          )}

          {/* Dates */}
          <text x={4} y={geo.H - 10} fill={LABEL} fontSize={Math.max(12, Math.min(16, geo.W / 50))} fontWeight={600}>
            {fmtWhen(candles[0]!.t)}
          </text>
          <text x={geo.W - 6} y={geo.H - 10} textAnchor="end" fill={LABEL} fontSize={Math.max(12, Math.min(16, geo.W / 50))} fontWeight={600}>
            {fmtWhen(last.t)}
          </text>
        </svg>
      )}

      {/* Hover read-out */}
      {shown && geo && (
        <div
          className="pointer-events-none absolute top-2 rounded-xl border border-border bg-card/95 px-3 py-2 text-[12px] shadow-lg backdrop-blur"
          style={{ left: Math.min(Math.max(8, geo.x(hover!) - 90), geo.plotR - 190) }}
        >
          <div className="font-medium text-muted-foreground">{fmtWhen(shown.t)}</div>
          <div className="mt-1 grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 font-mono tabular-nums">
            <span className="text-muted-foreground">Open</span>
            <span className="text-right text-foreground">{fmtAxisPrice(shown.o)}</span>
            <span className="text-muted-foreground">High</span>
            <span className="text-right text-foreground">{fmtAxisPrice(shown.h)}</span>
            <span className="text-muted-foreground">Low</span>
            <span className="text-right text-foreground">{fmtAxisPrice(shown.l)}</span>
            <span className="text-muted-foreground">Close</span>
            <span className={cn("text-right font-semibold", shown.c >= shown.o ? "text-[#35b552]" : "text-[#d8412f]")}>{fmtAxisPrice(shown.c)}</span>
            {shown.v !== null && (
              <>
                <span className="text-muted-foreground">Volume</span>
                <span className="text-right text-foreground">{fmtVol(shown.v)}</span>
              </>
            )}
          </div>
        </div>
      )}

      {!geo && <div className="h-full w-full animate-pulse rounded-xl bg-muted/60" />}
    </div>
  );
}

/** Fetches candles, keeps them fresh, and shows the chart with a loading and an error state. */
export function LiveCandles({
  load,
  deps,
  refreshMs = 60_000,
  height,
  label,
}: {
  load: () => Promise<{ candles: Candle[] }>;
  deps: unknown[];
  refreshMs?: number;
  height?: number;
  label: string;
}) {
  const [candles, setCandles] = useState<Candle[] | null>(null);
  const [error, setError] = useState(false);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let stop = false;
    setCandles(null);
    setError(false);
    const pull = () =>
      loadRef
        .current()
        .then((r) => !stop && (setCandles(r.candles), setError(false)))
        .catch(() => !stop && setError(true));
    void pull();
    const id = window.setInterval(() => document.visibilityState === "visible" && void pull(), refreshMs);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  if (error && !candles) {
    return (
      <div className="flex items-center justify-center rounded-xl bg-muted/50 text-[13px] text-muted-foreground" style={{ height }}>
        No candles for this one right now.
      </div>
    );
  }
  if (!candles) return <div className="animate-pulse rounded-xl bg-muted/50" style={{ height }} />;
  if (candles.length < 2) {
    return (
      <div className="flex items-center justify-center rounded-xl bg-muted/50 text-[13px] text-muted-foreground" style={{ height }}>
        Not enough trading yet to draw candles.
      </div>
    );
  }
  return <CandleChart key={candles[0]!.t} candles={candles} height={height} label={label} />;
}
