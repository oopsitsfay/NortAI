import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadNewsreader } from "@remotion/google-fonts/Newsreader";
import { Easing, interpolate } from "remotion";

const newsreader = loadNewsreader("normal", {
  weights: ["500", "600"],
  subsets: ["latin"],
});
const inter = loadInter("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});
const mono = loadJetBrainsMono("normal", {
  weights: ["400", "500", "600"],
  subsets: ["latin"],
});

export const FONTS = {
  serif: newsreader.fontFamily,
  sans: inter.fontFamily,
  mono: mono.fontFamily,
};

export const COLORS = {
  bg: "#f4f2ec",
  surface: "#ffffff",
  subtle: "#faf9f5",
  inset: "#efede6",
  ink: "#111316",
  inkSecondary: "#434b56",
  inkMuted: "#6e7784",
  line: "#e1ded4",
  lineStrong: "#c9c4b5",
  navy: "#162235",
  navySoft: "#223450",
  ok: "#0d7a59",
  okBright: "#34d399",
  okBg: "#e8f5ef",
  okLine: "#b2dfd0",
  warn: "#9e5a00",
  warnBg: "#fdf3e1",
  warnLine: "#edd09b",
  crit: "#b42318",
  critBg: "#fcebe9",
  critLine: "#efb7b1",
};

export const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

export function fadeUp(frame: number, start: number, duration = 18, distance = 22) {
  const p = interpolate(frame, [start, start + duration], [0, 1], {
    easing: EASE_OUT,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return {
    opacity: p,
    translate: `0px ${(1 - p) * distance}px`,
  };
}
