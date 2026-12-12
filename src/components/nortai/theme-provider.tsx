"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Theme = "light" | "dark";
export type ColorPalette = "prism" | "terracotta" | "cobalt" | "emerald";

export const COLOR_PALETTES: Array<{
  id: ColorPalette;
  label: string;
  dots: [string, string, string];
}> = [
  { id: "prism", label: "Prism", dots: ["#38BDF8", "#10B981", "#FB923C"] },
  { id: "terracotta", label: "Coral", dots: ["#CC785C", "#F59E0B", "#FAF8F4"] },
  { id: "cobalt", label: "Cobalt", dots: ["#2563EB", "#5E6AD2", "#38BDF8"] },
  { id: "emerald", label: "Mint", dots: ["#059669", "#1ED760", "#14B8A6"] },
];

interface ThemeContextValue {
  theme: Theme;
  palette: ColorPalette;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  setPalette: (palette: ColorPalette) => void;
  cyclePalette: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  palette: "prism",
  setTheme: () => {},
  toggleTheme: () => {},
  setPalette: () => {},
  cyclePalette: () => {},
});

const THEME_STORAGE_KEY = "nortai-theme";
const PALETTE_STORAGE_KEY = "nortai-palette";
const VALID_PALETTES: ColorPalette[] = ["prism", "terracotta", "cobalt", "emerald"];

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");
  const [palette, setPaletteState] = useState<ColorPalette>("prism");

  useEffect(() => {
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme === "dark" || savedTheme === "light") {
      setThemeState(savedTheme);
      document.documentElement.classList.toggle("dark", savedTheme === "dark");
    } else {
      document.documentElement.classList.remove("dark");
    }

    const savedPalette = window.localStorage.getItem(PALETTE_STORAGE_KEY) as ColorPalette | null;
    if (savedPalette && VALID_PALETTES.includes(savedPalette)) {
      setPaletteState(savedPalette);
      document.documentElement.setAttribute("data-palette", savedPalette);
    } else {
      document.documentElement.setAttribute("data-palette", "prism");
    }
  }, []);

  const setTheme = (next: Theme) => {
    setThemeState(next);
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  const toggleTheme = () => setTheme(theme === "light" ? "dark" : "light");

  const setPalette = (next: ColorPalette) => {
    setPaletteState(next);
    window.localStorage.setItem(PALETTE_STORAGE_KEY, next);
    document.documentElement.setAttribute("data-palette", next);
  };

  const cyclePalette = () => {
    const idx = VALID_PALETTES.indexOf(palette);
    const next = VALID_PALETTES[(idx + 1) % VALID_PALETTES.length] ?? "prism";
    setPalette(next);
  };

  return (
    <ThemeContext.Provider
      value={{ theme, palette, setTheme, toggleTheme, setPalette, cyclePalette }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
