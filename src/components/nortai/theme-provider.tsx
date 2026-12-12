"use client";

import React, { useEffect } from "react";

/**
 * Ensures any stale dark-mode class or old palette key saved in a visitor's
 * browser is cleared so NortAI always renders in Mint & Prism Light mode.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    document.documentElement.removeAttribute("data-palette");
    try {
      window.localStorage.removeItem("nortai-theme");
      window.localStorage.removeItem("nortai-palette");
    } catch {
      // ignore storage errors
    }
  }, []);

  return <>{children}</>;
}
