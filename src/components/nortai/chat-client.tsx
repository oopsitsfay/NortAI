"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUp, Loader2, RotateCcw, Sparkles } from "lucide-react";
import type { ChatContext } from "@/chat/intent";
import type { ChatAgent, ChatCard, ChatReply, ChatResponse, ChatTurn, TokenCard } from "@/chat/service";
import { describeError, nortaiApi } from "@/lib/nortai-client";
import { agentWallets } from "@/lib/agent-local";
import { cn } from "@/lib/utils";
import { LiveCandles } from "./candle-chart";
import { CoinLogo, fmtPct, fmtPrice, fmtUsd } from "./market-radar";
import { Mascot } from "./mascot";
import { usePrefersReducedMotion } from "./motion";
import { AGENT, checkHref, LEVEL, ScoreRing } from "./token-check";

/* ------------------------------------------------------------------ state */

type Message =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "agent"; reply: ChatReply; shown: boolean };

const STORE_KEY = "nortai:chat:v1";
const MAX_SAVED = 40;
const DEFAULT_SUGGESTIONS = ["Is BONK safe?", "Top gainers today", "Hot Solana pools", "How's the market?", "BONK vs WIF"];
const NETWORK_LABEL: Record<string, string> = { solana: "Solana", base: "Base", eth: "Ethereum", bsc: "BNB Chain" };

/** What the agents are doing while the answer is on its way. */
const THINKING: { agent: ChatAgent; text: string }[] = [
  { agent: "super", text: "nortAI is reading your question…" },
  { agent: "safety", text: "Safety agent is reading the contract…" },
  { agent: "liquidity", text: "Liquidity agent is checking the pools…" },
  { agent: "market", text: "Market agent is reading the trades…" },
  { agent: "price", text: "Price agent is pulling the price…" },
];

let idSeq = 0;
const newId = () => `${Date.now().toString(36)}-${(idSeq++).toString(36)}`;

function load(): { messages: Message[]; context: ChatContext } {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return { messages: [], context: {} };
    const v = JSON.parse(raw) as { messages?: Message[]; context?: ChatContext };
    const messages = (v.messages ?? []).filter((m) => m && (m.role === "user" || m.role === "agent")).map((m) => (m.role === "agent" ? { ...m, shown: true } : m));
    return { messages, context: v.context ?? {} };
  } catch {
    return { messages: [], context: {} };
  }
}

function save(messages: Message[], context: ChatContext) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify({ messages: messages.filter((m) => m.role === "user" || m.shown).slice(-MAX_SAVED), context }));
  } catch {
    // storage full or blocked: the chat still works for this visit
  }
}

/* ------------------------------------------------------------------ cards */

function TokenCardView({ card, onAsk }: { card: TokenCard; onAsk: (q: string) => void }) {
  const L = LEVEL[card.level];
  const f = card.facts;
  const pills: { k: string; v: string; bad: boolean }[] = [
    { k: "Mint", v: f.mint_authority === null ? "?" : f.mint_authority ? "On" : "Off", bad: f.mint_authority === true },
    { k: "Freeze", v: f.freeze_authority === null ? "?" : f.freeze_authority ? "On" : "Off", bad: f.freeze_authority === true },
    { k: "Top 10", v: f.top10_pct === null ? "?" : `${f.top10_pct.toFixed(0)}%`, bad: (f.top10_pct ?? 0) >= 60 },
    { k: "Liquidity", v: fmtUsd(f.liquidity_usd), bad: f.liquidity_usd !== null && f.liquidity_usd < 10_000 },
  ];
  if (f.honeypot === true) pills.unshift({ k: "Honeypot", v: "Flagged", bad: true });
  return (
    <div className={cn("overflow-hidden rounded-2xl border bg-card", card.level === "high" ? "border-crimson-border" : "border-border")}>
      <div className={cn("flex gap-3 border-b p-3.5", L.soft)}>
        <ScoreRing score={card.score} level={card.level} size={76} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <CoinLogo src={card.image} symbol={card.symbol} size={20} />
            <span className="text-[15px] font-semibold text-foreground">{card.symbol}</span>
            <span className="rounded-full border border-border bg-card px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">{NETWORK_LABEL[card.network]}</span>
            <span className={cn("text-[12px] font-semibold", L.text)}>{L.label}</span>
          </div>
          <div className="mt-1 text-[12.5px] text-muted-foreground">
            {fmtPrice(card.price_usd)}
            {card.change_24h_pct !== null && (
              <span className={cn("ml-2", card.change_24h_pct >= 0 ? "text-emerald-accent" : "text-crimson-accent")}>{fmtPct(card.change_24h_pct)} 24h</span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {pills.map((p) => (
              <span key={p.k} className={cn("rounded-md px-1.5 py-0.5 text-[11.5px]", p.bad ? "bg-crimson-soft text-crimson-accent" : "bg-muted text-muted-foreground")}>
                {p.k} <span className="font-semibold">{p.v}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 p-2.5">
        <Link href={checkHref(card.network, card.address)} className="group inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12.5px] font-medium text-foreground hover:bg-muted">
          Full check <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
        {card.alternatives.length > 0 && (
          <span className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
            Not this one?
            {card.alternatives.map((a) => (
              <button
                key={`${a.network}:${a.address}`}
                type="button"
                onClick={() => onAsk(`check ${a.address} on ${a.network}`)}
                className="rounded-full border border-border px-2 py-0.5 text-foreground hover:bg-muted"
              >
                {a.symbol} · {NETWORK_LABEL[a.network]}
              </button>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}

function Card({ card, onAsk }: { card: ChatCard; onAsk: (q: string) => void }) {
  if (card.kind === "token") return <TokenCardView card={card} onAsk={onAsk} />;

  if (card.kind === "chart") {
    return (
      <div className="rounded-2xl border border-border bg-card p-3">
        <div className="mb-1 text-[12px] text-muted-foreground">{card.label}</div>
        <LiveCandles load={() => nortaiApi.getPoolCandles(card.pool, 30, card.network)} deps={[card.pool, card.network]} height={200} label={card.label} />
      </div>
    );
  }

  if (card.kind === "holders") {
    const creator = card.creator?.toLowerCase();
    const max = Math.max(...card.holders.map((h) => h.percentage ?? 0), 1);
    return (
      <div className="rounded-2xl border border-border bg-card p-3.5">
        <div className="mb-2 flex justify-between text-[12px] text-muted-foreground">
          <span>Top holders · {card.symbol}</span>
          {card.top10_pct !== null && <span>top 10: {card.top10_pct.toFixed(1)}%</span>}
        </div>
        <ol className="space-y-1.5">
          {card.holders.slice(0, 8).map((h, i) => (
            <li key={h.address} className="grid grid-cols-[1.25rem_6.5rem_1fr_3.5rem] items-center gap-2 text-[12px]">
              <span className="font-mono text-muted-foreground">{h.rank}</span>
              <span className="truncate font-mono text-foreground">
                {h.address.slice(0, 4)}…{h.address.slice(-4)}
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-muted">
                <span
                  className="bar-grow block h-full rounded-full"
                  style={{
                    width: `${((h.percentage ?? 0) / max) * 100}%`,
                    background: h.address.toLowerCase() === creator ? "var(--crimson-accent)" : "var(--emerald-accent)",
                    animationDelay: `${i * 50}ms`,
                  }}
                />
              </span>
              <span className="text-right font-mono tabular-nums text-foreground">{h.percentage?.toFixed(2) ?? "?"}%</span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  if (card.kind === "movers") {
    return (
      <div className="rounded-2xl border border-border bg-card p-1.5">
        <div className="px-2 pb-1 pt-1.5 text-[12px] text-muted-foreground">{card.title} · tap to check one</div>
        <ul>
          {card.items.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => onAsk(`Is ${m.symbol} safe?`)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-muted">
                <CoinLogo src={m.image} symbol={m.symbol} size={22} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
                  {m.symbol} <span className="font-normal text-muted-foreground">{m.name}</span>
                </span>
                <span className="text-[12.5px] text-muted-foreground">{fmtPrice(m.price_usd)}</span>
                <span className={cn("w-16 text-right font-mono text-[12.5px] tabular-nums", (m.change_24h_pct ?? 0) >= 0 ? "text-emerald-accent" : "text-crimson-accent")}>
                  {fmtPct(m.change_24h_pct)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (card.kind === "pools") {
    return (
      <div className="rounded-2xl border border-border bg-card p-1.5">
        <div className="px-2 pb-1 pt-1.5 text-[12px] text-muted-foreground">{card.title} · tap to check one</div>
        <ul>
          {card.items.map((p) => (
            <li key={p.address}>
              <button
                type="button"
                onClick={() => onAsk(p.base_address ? `check ${p.base_address} on ${card.network}` : `Is ${p.base_symbol} safe?`)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-muted"
              >
                <CoinLogo src={p.base_image} symbol={p.base_symbol} size={22} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
                  {p.name} {p.dex && <span className="font-normal text-muted-foreground">· {p.dex}</span>}
                </span>
                <span className="text-[12px] text-muted-foreground">liq {fmtUsd(p.reserve_usd)}</span>
                <span className={cn("w-16 text-right font-mono text-[12.5px] tabular-nums", (p.change_pct.h24 ?? 0) >= 0 ? "text-emerald-accent" : "text-crimson-accent")}>
                  {fmtPct(p.change_pct.h24)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const LEVEL_SHORT = { low: "Low", medium: "Medium", high: "High", unknown: "No data" } as const;
  if (card.kind === "portfolio") {
    return (
      <div className="rounded-2xl border border-border bg-card p-1.5">
        <div className="flex items-baseline justify-between px-2 pb-1 pt-1.5 text-[12px] text-muted-foreground">
          <span>{card.title} · tap to check one</span>
          <span className="font-mono tabular-nums text-foreground">{fmtUsd(card.total_value_usd)}</span>
        </div>
        <ul>
          {card.holdings.map((h) => {
            const L = LEVEL[h.level];
            return (
              <li key={`${h.network}:${h.address}`}>
                <button
                  type="button"
                  onClick={() => onAsk(`check ${h.address} on ${h.network}`)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-muted"
                >
                  <CoinLogo src={h.image} symbol={h.symbol ?? "?"} size={22} />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
                    {h.symbol ?? `${h.address.slice(0, 4)}…`} <span className="font-normal text-muted-foreground">{h.name}</span>
                  </span>
                  <span className="text-[12px] text-muted-foreground">{h.value_usd !== null ? fmtUsd(h.value_usd) : "—"}</span>
                  <span className={cn("w-[78px] rounded-full border px-2 py-0.5 text-center text-[11.5px] font-medium", L.soft, L.text)}>
                    {h.score !== null ? `${h.score} · ` : ""}
                    {LEVEL_SHORT[h.level]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {card.skipped > 0 && <p className="px-2 pb-1.5 pt-1 text-[11.5px] text-muted-foreground">{card.skipped} small or unpriced token{card.skipped > 1 ? "s" : ""} not checked.</p>}
      </div>
    );
  }

  if (card.kind === "compare") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        <TokenCardView card={card.a} onAsk={onAsk} />
        <TokenCardView card={card.b} onAsk={onAsk} />
      </div>
    );
  }

  // Stock tokens
  const dot: Record<string, string> = { clear: "bg-emerald-accent", caution: "bg-amber-accent", problem: "bg-crimson-accent", unavailable: "bg-border-strong" };
  return (
    <div className="rounded-2xl border border-border bg-card p-3.5">
      <ul className="space-y-1.5">
        {card.items.map((d) => (
          <li key={d.symbol} className="flex gap-2 text-[13px]">
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", dot[d.tone] ?? "bg-border-strong")} aria-hidden="true" />
            <span>
              <span className="font-semibold text-foreground">{d.symbol}</span> <span className="text-muted-foreground">{d.line}</span>
            </span>
          </li>
        ))}
      </ul>
      <Link href="/#council" className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-medium text-foreground hover:text-emerald-accent">
        Open the stock token council <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ messages */

function AgentAvatar({ agent, size = 36, bob = false }: { agent: ChatAgent; size?: number; bob?: boolean }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-full", AGENT[agent].tint, bob && "anim-bob")} style={{ width: size, height: size }}>
      <Mascot name={AGENT[agent].mascot} size={Math.round(size * 0.86)} decorative />
    </span>
  );
}

function AgentMessage({ reply, onAsk }: { reply: ChatReply; onAsk: (q: string) => void }) {
  const a = AGENT[reply.agent];
  return (
    <li className="anim-rise flex gap-2.5 sm:gap-3">
      <AgentAvatar agent={reply.agent} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[12px]">
          <span className="font-semibold text-foreground">{a.label}</span>
          {reply.ai && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-soft px-1.5 py-px text-[10.5px] font-medium text-emerald-accent">
              <Sparkles className="size-2.5" aria-hidden="true" /> AI
            </span>
          )}
        </div>
        <div
          className={cn(
            "mt-1 inline-block max-w-full whitespace-pre-line rounded-2xl rounded-tl-md border px-3.5 py-2.5 text-[14px] leading-relaxed text-foreground",
            reply.agent === "super" ? "border-emerald-border bg-emerald-soft/60" : "border-border bg-card",
          )}
        >
          {reply.text}
        </div>
        {reply.cards?.map((c, i) => (
          <div key={i} className="anim-pop mt-2 max-w-[560px]">
            <Card card={c} onAsk={onAsk} />
          </div>
        ))}
      </div>
    </li>
  );
}

function Thinking({ next }: { next: ChatAgent | null }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (next) return;
    const id = window.setInterval(() => setI((v) => (v + 1) % THINKING.length), 1300);
    return () => window.clearInterval(id);
  }, [next]);
  const t = next ? { agent: next, text: `${AGENT[next].label} is typing…` } : THINKING[i]!;
  return (
    <li className="flex items-center gap-2.5" aria-live="polite">
      <AgentAvatar agent={t.agent} bob />
      <span className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-3.5 py-2 text-[13px] text-muted-foreground">
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2].map((d) => (
            <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60" style={{ animationDelay: `${d * 140}ms` }} />
          ))}
        </span>
        {t.text}
      </span>
    </li>
  );
}

/* ------------------------------------------------------------------ page */

export function ChatClient() {
  const reduced = usePrefersReducedMotion();
  const [messages, setMessages] = useState<Message[]>([]);
  const [context, setContext] = useState<ChatContext>({});
  const [suggestions, setSuggestions] = useState<string[]>(DEFAULT_SUGGESTIONS);
  const [input, setInput] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messagesRef = useRef(messages);
  const contextRef = useRef(context);
  messagesRef.current = messages;
  contextRef.current = context;

  useEffect(() => {
    const saved = load();
    setMessages(saved.messages);
    setContext(saved.context);
    setLoaded(true);
    // Open with a question from the link: /chat?q=is+bonk+safe
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) window.setTimeout(() => void ask(q.slice(0, 500)), 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loaded) save(messages, context);
  }, [messages, context, loaded]);

  const pending = messages.find((m) => m.role === "agent" && !m.shown) as Extract<Message, { role: "agent" }> | undefined;

  // Reveal the agents' replies one at a time, like they're taking turns.
  useEffect(() => {
    if (!pending) return;
    const id = window.setTimeout(
      () => setMessages((ms) => ms.map((m) => (m.id === pending.id ? { ...m, shown: true } : m))),
      reduced ? 0 : 380 + Math.min(500, pending.reply.text.length * 3),
    );
    return () => window.clearTimeout(id);
  }, [pending, reduced]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "end" });
  }, [messages, waiting, reduced]);

  const ask = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || waiting) return;
      setInput("");
      setNote(null);
      const userMsg: Message = { id: newId(), role: "user", text: q };
      const history: ChatTurn[] = messagesRef.current
        .filter((m) => m.role === "user" || (m.role === "agent" && m.reply.agent === "super"))
        .slice(-6)
        .map((m) => (m.role === "user" ? { role: "user" as const, text: m.text } : { role: "assistant" as const, text: (m as Extract<Message, { role: "agent" }>).reply.text }));
      // The user's agent wallets ride along so "how's my bag?" works.
      const ctx = { ...contextRef.current, wallets: agentWallets() };
      setMessages((ms) => [...ms, userMsg]);
      setWaiting(true);
      try {
        const res: ChatResponse = await nortaiApi.chat({ message: q, context: ctx, history });
        setMessages((ms) => [...ms, ...res.replies.map((reply) => ({ id: newId(), role: "agent" as const, reply, shown: false }))]);
        setContext(res.context);
        setSuggestions(res.suggestions.length ? res.suggestions : DEFAULT_SUGGESTIONS);
        setNote(res.ai.note);
      } catch (err) {
        setMessages((ms) => [...ms, { id: newId(), role: "agent", reply: { agent: "super", text: describeError(err) }, shown: true }]);
      } finally {
        setWaiting(false);
        inputRef.current?.focus();
      }
    },
    [waiting],
  );

  const reset = () => {
    setMessages([]);
    setContext({});
    setSuggestions(DEFAULT_SUGGESTIONS);
    setNote(null);
  };

  const visible = messages.filter((m) => m.role === "user" || m.shown);
  const busy = waiting || Boolean(pending);
  const empty = visible.length === 0 && !busy;

  return (
    <main className="mx-auto flex w-full max-w-[880px] flex-1 flex-col px-4 pb-6 pt-8 sm:px-6 sm:pt-12">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="type-eyebrow">Chat · the council</div>
          <h1 className="type-title mt-2 text-foreground">Ask the council.</h1>
          <p className="type-body mt-1.5 max-w-[560px]">
            Paste a contract or name a token. The agents check it and answer in plain words. Ask follow-ups like &ldquo;who holds it?&rdquo; or &ldquo;did the dev sell?&rdquo;.
          </p>
        </div>
        {visible.length > 0 && (
          <button
            type="button"
            onClick={reset}
            disabled={busy}
            className="pressable inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border-strong bg-card px-3 text-[13px] font-medium text-foreground hover:bg-muted disabled:opacity-50"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" /> New chat
          </button>
        )}
      </div>

      <div className="mt-6 flex-1">
        {empty ? (
          <div className="flex flex-col items-center rounded-[22px] border border-border bg-card px-5 py-10 text-center">
            <div className="flex items-end -space-x-2">
              {(["price", "safety", "super", "liquidity", "market"] as const).map((a, i) => (
                <span key={a} className={cn("anim-bob", a === "super" && "z-10")} style={{ animationDelay: `${i * 180}ms` }}>
                  <AgentAvatar agent={a} size={a === "super" ? 72 : 52} />
                </span>
              ))}
            </div>
            <p className="mt-5 text-[17px] font-medium text-foreground">The council is in session.</p>
            <p className="mt-1 max-w-[440px] text-[13.5px] text-muted-foreground">
              The Safety, Liquidity, Market and Price agents each answer what they know, then nortAI sums it up. Facts come from CoinGecko data and fixed rules.
            </p>
          </div>
        ) : (
          <ol className="space-y-5" aria-label="Conversation">
            {visible.map((m) =>
              m.role === "user" ? (
                <li key={m.id} className="anim-rise flex justify-end">
                  <span className="max-w-[80%] whitespace-pre-line break-words rounded-2xl rounded-tr-md bg-foreground px-3.5 py-2.5 text-[14px] leading-relaxed text-background">{m.text}</span>
                </li>
              ) : (
                <AgentMessage key={m.id} reply={m.reply} onAsk={(q) => void ask(q)} />
              ),
            )}
            {busy && <Thinking next={pending ? pending.reply.agent : null} />}
          </ol>
        )}
        <div ref={endRef} className="h-2" />
      </div>

      {/* Composer */}
      <div className="sticky bottom-3 z-20 mt-6">
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              disabled={busy}
              onClick={() => void ask(s)}
              className="shrink-0 rounded-full border border-border bg-card/90 px-3 py-1.5 text-[12.5px] font-medium text-foreground backdrop-blur hover:bg-muted disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(input);
          }}
          className="flex items-end gap-2 rounded-2xl border border-border-strong bg-card/95 p-2 shadow-lg backdrop-blur"
        >
          <label htmlFor="chat-input" className="sr-only">
            Ask the council
          </label>
          <textarea
            id="chat-input"
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, 500))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void ask(input);
              }
            }}
            rows={1}
            placeholder={context.token?.symbol ? `Ask about ${context.token.symbol}, or anything else…` : "Paste a contract or ask about a token…"}
            className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-2.5 py-2.5 text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send"
            className="pressable flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-40"
          >
            {waiting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ArrowUp className="size-4" aria-hidden="true" />}
          </button>
        </form>
        <p className="mt-1.5 text-center text-[11.5px] text-muted-foreground">
          {note ?? "Agents answer from CoinGecko data and fixed rules."} Not financial advice.
        </p>
      </div>
    </main>
  );
}
