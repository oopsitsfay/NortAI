"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Bot, MessageCircle, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Mascot, type MascotName } from "./mascot";
import { Reveal } from "./motion";

/** Tools built on the same agents and CoinGecko data, for any token. */
const PATHS: { href: string; title: string; text: string; mascot: MascotName; icon: typeof ShieldCheck; tint: string }[] = [
  {
    href: "/check",
    title: "Check a token",
    text: "Paste a contract or a name. Mint and freeze rights, honeypot, creator sells, holders and liquidity, scored out of 100.",
    mascot: "peg",
    icon: ShieldCheck,
    tint: "bg-[#f1ebfb]",
  },
  {
    href: "/chat",
    title: "Ask the agents",
    text: "Who holds it? Did the dev sell? BONK or WIF? Ask in plain words and the agents answer.",
    mascot: "market",
    icon: MessageCircle,
    tint: "bg-[#fcebea]",
  },
  {
    href: "/agent",
    title: "Get your own agent",
    text: "Give it your wallets. It watches every token you hold and warns you when the risk goes up.",
    mascot: "nortai",
    icon: Bot,
    tint: "bg-emerald-soft",
  },
];

export function ToolsSection() {
  return (
    <section id="tools" aria-labelledby="tools-title" className="scroll-mt-24 pt-4">
      <Reveal className="max-w-[640px]">
        <div className="type-eyebrow">More from the agents</div>
        <h2 id="tools-title" className="type-title mt-2 text-foreground">
          The same agents, for any token
        </h2>
        <p className="type-body mt-3">
          The agents that check stock tokens also read CoinGecko&apos;s on-chain data for any token on Solana, Base, Ethereum and BNB Chain.
        </p>
      </Reveal>
      <div className="mt-6 grid gap-3 lg:grid-cols-3">
        {PATHS.map((p, i) => (
          <Reveal key={p.href} delay={i * 90}>
            <Link
              href={p.href}
              className="group flex h-full items-start gap-4 rounded-[22px] border border-border bg-card p-5 transition-transform hover:-translate-y-0.5"
            >
              <span className={cn("flex size-16 shrink-0 items-center justify-center rounded-2xl", p.tint)}>
                <Mascot name={p.mascot} size={64} decorative className="h-auto w-[52px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[16px] font-semibold text-foreground">
                  <p.icon className="size-4 text-muted-foreground" aria-hidden="true" />
                  {p.title}
                  <ArrowRight className="ml-auto size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden="true" />
                </span>
                <span className="mt-1 block text-[13.5px] leading-snug text-muted-foreground">{p.text}</span>
              </span>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
