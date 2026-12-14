"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUp, Bot, MessageCircle, ShieldCheck } from "lucide-react";
import type { MarketRadar } from "@/markets/radar";
import { cn } from "@/lib/utils";
import { Mascot, type MascotName } from "./mascot";
import { CountUp, Reveal } from "./motion";

/** The three things nortAI does for you, in the order a new visitor needs them. */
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

export function HomeHero({ radar }: { radar: MarketRadar | null }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const ask = (e: React.FormEvent) => {
    e.preventDefault();
    const text = q.trim();
    router.push(text ? `/chat?q=${encodeURIComponent(text)}` : "/check");
  };

  return (
    <section aria-labelledby="hero-title" className="mx-auto w-full max-w-[1180px] px-4 pt-10 sm:px-6 sm:pt-16 lg:px-8">
      <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 space-y-6 lg:col-span-6">
          <Reveal>
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-3 text-[12.5px] text-muted-foreground">
              <span className="rounded-full bg-foreground px-2 py-0.5 font-mono text-[10.5px] font-semibold tracking-[0.08em] text-background">LIVE</span>
              <span>
                Meme coin safety<span className="hidden sm:inline"> · Solana, Base, Ethereum, BNB Chain</span>
              </span>
            </div>
          </Reveal>
          <Reveal delay={80}>
            <h1 id="hero-title" className="type-display text-foreground">
              Don&apos;t get rugged. <span className="text-muted-foreground">Ask the agents first.</span>
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="type-lede max-w-[540px]">
              Paste any token. nortAI&apos;s agents check the contract, the creator&apos;s wallet, the holders and the liquidity, and tell you in plain
              words how risky it is. Set up your own agent and it keeps watching your bag.
            </p>
          </Reveal>
          <Reveal delay={240}>
            <form onSubmit={ask} className="flex max-w-[540px] items-center gap-2 rounded-2xl border border-border-strong bg-card p-1.5 shadow-sm">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Paste a contract or a token name"
                aria-label="Paste a contract or ask about a token"
                className="h-11 min-w-0 flex-1 bg-transparent px-3 text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
              />
              <button
                type="submit"
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-[14px] font-medium text-primary-foreground transition-transform hover:-translate-y-0.5"
              >
                Check <ArrowUp className="size-4 rotate-45" aria-hidden="true" />
              </button>
            </form>
          </Reveal>
          <Reveal delay={320}>
            <dl className="grid max-w-[520px] grid-cols-3 divide-x divide-border border-t border-border pt-5">
              {[
                ["Coins on the radar", radar ? radar.gainers.length + radar.losers.length + radar.memes.length : 0],
                ["Hot pools", radar?.pools.length ?? 0],
                ["Networks checked", 4],
              ].map(([k, v]) => (
                <div key={k as string} className="px-4 first:pl-0">
                  <dd className="text-[28px] font-semibold tracking-tight text-foreground">
                    <CountUp value={v as number} />
                  </dd>
                  <dt className="text-[12.5px] text-muted-foreground">{k}</dt>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>

        <div className="min-w-0 space-y-3 lg:col-span-6">
          {PATHS.map((p, i) => (
            <Reveal key={p.href} delay={150 + i * 90}>
              <Link
                href={p.href}
                className="group flex items-center gap-4 rounded-[22px] border border-border bg-card p-4 transition-transform hover:-translate-y-0.5 sm:p-5"
              >
                <span className={cn("flex size-16 shrink-0 items-center justify-center rounded-2xl sm:size-[72px]", p.tint)}>
                  <Mascot name={p.mascot} size={64} decorative className="h-auto w-[52px] sm:w-[60px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[16.5px] font-semibold text-foreground">
                    <p.icon className="size-4 text-muted-foreground" aria-hidden="true" />
                    {p.title}
                  </span>
                  <span className="mt-1 block text-[13.5px] leading-snug text-muted-foreground">{p.text}</span>
                </span>
                <ArrowRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden="true" />
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/** One quiet card on the home page that points to the stock token council. */
export function StocksTeaser() {
  return (
    <Reveal as="section" className="flex flex-col gap-4 rounded-[22px] border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex items-center gap-4">
        <Mascot name="price" size={64} decorative className="hidden h-auto w-[56px] sm:block" />
        <div>
          <div className="type-eyebrow">Also on nortAI</div>
          <p className="mt-1 text-[17px] font-semibold text-foreground">Stock tokens, checked against the real stock</p>
          <p className="mt-1 text-[13.5px] text-muted-foreground">Tokenized stocks on Solana, checked for price, peg and liquidity. Every check is signed so anyone can re-check it.</p>
        </div>
      </div>
      <Link
        href="/stocks"
        className="inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-xl border border-border-strong bg-card px-4 text-[14px] font-medium text-foreground hover:bg-muted sm:self-auto"
      >
        Open the stock council <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </Reveal>
  );
}
