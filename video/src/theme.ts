import { loadFont as loadGeist } from "@remotion/google-fonts/Geist";
import { loadFont as loadGeistMono } from "@remotion/google-fonts/GeistMono";
import { loadFont as loadInstrumentSerif } from "@remotion/google-fonts/InstrumentSerif";
import { Easing, interpolate } from "remotion";

const geist = loadGeist("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});
const geistMono = loadGeistMono("normal", {
  weights: ["400", "500", "600"],
  subsets: ["latin"],
});
const instrumentSerif = loadInstrumentSerif("italic", {
  weights: ["400"],
  subsets: ["latin"],
});

export const FONTS = {
  sans: geist.fontFamily,
  mono: geistMono.fontFamily,
  serif: instrumentSerif.fontFamily,
};

/** Exact Mint & Prism Light Fluid Glass tokens matching https://nortai.vercel.app */
export const COLORS = {
  canvas: "#eef4f3",
  orbMint: "#72e7be",
  orbSky: "#8bc6ff",
  orbApricot: "#ffcaa8",
  orbSeafoam: "#a8f0da",

  glassBg: "rgba(255, 255, 255, 0.72)",
  glassStrong: "rgba(255, 255, 255, 0.88)",
  glassBorder: "rgba(10, 35, 28, 0.10)",
  glassBorderStrong: "rgba(10, 35, 28, 0.18)",
  glassEdge: "rgba(255, 255, 255, 0.92)",

  windowBg: "#ffffff",
  windowBar: "#f2f5f4",
  windowDarkBg: "#0b1012",
  windowDarkBar: "#131a1d",
  windowDarkBorder: "rgba(255, 255, 255, 0.12)",

  ink: "#0a1412",
  inkSecondary: "#445a54",
  inkMuted: "#607771",
  primary: "#0a1915",

  emerald: "#047857",
  emeraldBright: "#10b981",
  emeraldSoft: "rgba(16, 185, 129, 0.13)",
  emeraldBorder: "rgba(16, 185, 129, 0.38)",

  amber: "#b45309",
  amberSoft: "rgba(245, 158, 11, 0.14)",
  amberBorder: "rgba(245, 158, 11, 0.40)",

  crimson: "#dc2626",
  crimsonSoft: "rgba(239, 68, 68, 0.12)",
  crimsonBorder: "rgba(239, 68, 68, 0.38)",

  googleBlue: "#4285f4",
  nvidiaGreen: "#76b900",
  teslaRed: "#e31937",
  anthropicCoral: "#d97757",
};

export const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

export function fadeUp(
  frame: number,
  start: number,
  duration = 16,
  distance = 20,
) {
  const p = interpolate(frame, [start, start + duration], [0, 1], {
    easing: EASE_OUT,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return {
    opacity: p,
    transform: `translate3d(0px, ${(1 - p) * distance}px, 0px)`,
  };
}
