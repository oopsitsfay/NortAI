"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * The home page runs dark, edge to edge. Every other page (rug check, chat, your agent, stats) sits on a
 * light paper sheet under the dark navigation, so the tools keep their readable light layout.
 */
export function ContentShell({ children }: { children: React.ReactNode }) {
  const home = usePathname() === "/";
  return (
    <div
      id="main-content"
      className={cn(
        "flex-1 w-full max-w-full overflow-x-clip",
        !home && "paper mx-auto mt-6 flex max-w-[1260px] flex-col rounded-[28px] sm:mt-8 sm:w-[calc(100%-2rem)]",
      )}
    >
      {children}
    </div>
  );
}
