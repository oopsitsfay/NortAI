"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { Bell, Check, LogIn, LogOut, MessageCircle, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import type { PortfolioScan, TokenSnapshot, WatchAlert, WatchedToken, WatchRules } from "@/agents/wallet";
import { emptyAgent, loadAgent, type LocalAgent, saveAgent } from "@/lib/agent-local";
import { type AgentStatus, describeError, nortaiApi } from "@/lib/nortai-client";
import { cn } from "@/lib/utils";
import { CoinLogo, fmtPct, fmtUsd } from "./market-radar";
import { Mascot } from "./mascot";
import { checkHref, LEVEL } from "./token-check";

/* ------------------------------------------------------------------ helpers */

const SOLANA_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EVM_RE = /^0x[0-9a-fA-F]{40}$/;
const NETWORKS = [
  { id: "solana", label: "Solana" },
  { id: "base", label: "Base" },
  { id: "eth", label: "Ethereum" },
  { id: "bsc", label: "BNB Chain" },
] as const;
const DEFAULT_RULES: WatchRules = { alert_level: "high", score_drop: 15, liquidity_drop_pct: 50, top10_rise_pts: 15, creator_sells: true, min_value_usd: 1 };
const AUTO_SCAN_AFTER_MS = 10 * 60_000;
const SEEN_KEY = "nortai:agent:seen:v1";
const LEVEL_SHORT = { low: "Low", medium: "Medium", high: "High", unknown: "No data" } as const;

const short = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);
const validToken = (t: WatchedToken) => (t.network === "solana" ? SOLANA_RE.test(t.address) : EVM_RE.test(t.address));

function ago(iso: string | null): string {
  if (!iso) return "never";
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} d ago`;
}

function snapshotsOf(scan: PortfolioScan | null): Record<string, TokenSnapshot> {
  return scan ? Object.fromEntries(scan.holdings.map((h) => [`${h.network}:${h.address}`, h])) : {};
}

/* ------------------------------------------------------------------ Privy */

interface PrivyBits {
  ready: boolean;
  authenticated: boolean;
  login: () => void;
  logout: () => Promise<void>;
  getToken: () => Promise<string | null>;
  /** The agent's own Solana wallet, made by Privy at sign-in. */
  agentWallet: string | null;
  who: string | null;
}

/** The agent page, with Privy sign-in when the site has a Privy app. */
export function AgentApp() {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  if (!appId) return <AgentView privy={null} />;
  return (
    <PrivyProvider
      appId={appId}
      config={{
        appearance: { theme: "light", accentColor: "#0f8a5f", landingHeader: "Sign in to your nortAI agent" },
        embeddedWallets: { solana: { createOnLogin: "users-without-wallets" }, ethereum: { createOnLogin: "off" } },
      }}
    >
      <PrivyBridge />
    </PrivyProvider>
  );
}

function PrivyBridge() {
  const p = usePrivy();
  const accounts = (p.user?.linkedAccounts ?? []) as Array<{ type?: string; chainType?: string; address?: string; walletClientType?: string }>;
  const sol = accounts.find((a) => a.type === "wallet" && a.chainType === "solana" && a.walletClientType === "privy")?.address ?? null;
  const email = (p.user?.email as { address?: string } | undefined)?.address ?? null;
  const bits: PrivyBits = {
    ready: p.ready,
    authenticated: p.authenticated,
    login: () => p.login(),
    logout: () => p.logout(),
    getToken: () => p.getAccessToken(),
    agentWallet: sol,
    who: email,
  };
  return <AgentView privy={bits} />;
}

/* ------------------------------------------------------------------ the page */

interface Model {
  name: string;
  wallets: string[];
  tokens: WatchedToken[];
  rules: Partial<WatchRules>;
  agentWallet: string | null;
  scan: PortfolioScan | null;
  alerts: WatchAlert[];
}

function AgentView({ privy }: { privy: PrivyBits | null }) {
  const signedIn = Boolean(privy?.ready && privy.authenticated);
  const [status, setStatus] = useState<AgentStatus | null>(null);
  const [model, setModel] = useState<Model | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [seenAt, setSeenAt] = useState<string | null>(null);
  // A token sent from the rug check ("Have my agent watch it"), waiting to be added.
  const [pendingWatch, setPendingWatch] = useState<WatchedToken | null>(null);
  const [prefill, setPrefill] = useState<Model | null>(null);
  const autoScanned = useRef(false);
  const privyRef = useRef(privy);
  privyRef.current = privy;

  const token = useCallback(async () => {
    const t = await privyRef.current?.getToken();
    if (!t) throw new Error("Your sign-in expired. Sign in again.");
    return t;
  }, []);

  // Mirror the wallets to this browser so the chat knows "my bag".
  const mirror = useCallback((m: Model | null) => {
    if (!m) return saveAgent(null);
    const local = loadAgent() ?? emptyAgent();
    saveAgent({ ...local, name: m.name, wallets: [...new Set([...(m.agentWallet ? [m.agentWallet] : []), ...m.wallets])], tokens: m.tokens, rules: m.rules });
  }, []);

  useEffect(() => {
    nortaiApi.agentStatus().then(setStatus).catch(() => setStatus(null));
    const url = new URL(window.location.href);
    const w = url.searchParams.get("watch");
    if (w) {
      const i = w.indexOf(":");
      const t = { network: w.slice(0, i), address: w.slice(i + 1) } as WatchedToken;
      if (NETWORKS.some((n) => n.id === t.network) && validToken(t)) setPendingWatch(t);
      url.searchParams.delete("watch");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    try {
      setSeenAt(window.localStorage.getItem(SEEN_KEY));
    } catch {
      // ignore
    }
  }, []);

  // Load the agent: from the server when signed in, else from this browser.
  const hasPrivy = privy !== null;
  const privyReady = privy?.ready ?? true;
  useEffect(() => {
    if (hasPrivy && !privyReady) return;
    let cancelled = false;
    setLoaded(false);
    autoScanned.current = false;
    (async () => {
      if (signedIn) {
        try {
          const res = await nortaiApi.getMyAgent(await token());
          if (cancelled) return;
          const p = res.profile;
          const m: Model | null = p
            ? { name: p.name, wallets: p.wallets, tokens: p.tokens, rules: p.rules, agentWallet: p.agent_wallet, scan: res.last_scan, alerts: res.alerts }
            : null;
          setModel(m);
          if (m) mirror(m);
          setEditing(!m);
        } catch (e) {
          if (!cancelled) setError(e instanceof Error && !("code" in e) ? e.message : describeError(e));
        }
      } else {
        const a = loadAgent();
        setModel(a ? { name: a.name, wallets: a.wallets, tokens: a.tokens, rules: a.rules, agentWallet: null, scan: a.last_scan, alerts: a.alerts } : null);
        setEditing(!a);
      }
      if (!cancelled) setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [signedIn, hasPrivy, privyReady, token, mirror]);

  const scan = useCallback(async () => {
    if (!model) return;
    setScanning(true);
    setError(null);
    try {
      if (signedIn) {
        const res = await nortaiApi.scanMyAgent(await token());
        setModel((m) => (m ? { ...m, scan: res.scan, alerts: res.alerts } : m));
      } else {
        const res = await nortaiApi.scanWallets({ wallets: model.wallets, tokens: model.tokens, previous: snapshotsOf(model.scan), rules: model.rules });
        const alerts = [...res.alerts, ...model.alerts].slice(0, 50);
        setModel((m) => (m ? { ...m, scan: res, alerts } : m));
        const local = loadAgent() ?? emptyAgent();
        saveAgent({ ...local, name: model.name, wallets: model.wallets, tokens: model.tokens, rules: model.rules, last_scan: res, alerts });
      }
    } catch (e) {
      setError(describeError(e));
    } finally {
      setScanning(false);
    }
  }, [model, signedIn, token]);

  // A token sent from the rug check: open the form with it added.
  useEffect(() => {
    if (!loaded || !pendingWatch) return;
    const t = pendingWatch;
    setPendingWatch(null);
    const has = (m: Model | null) => m?.tokens.some((x) => x.network === t.network && x.address === t.address) ?? false;
    if (has(model)) {
      setNotice("Your agent already watches this token.");
      return;
    }
    const base: Model = model ?? (() => {
      const a = loadAgent();
      return { name: a?.name ?? "", wallets: a?.wallets ?? [], tokens: a?.tokens ?? [], rules: a?.rules ?? {}, agentWallet: null, scan: null, alerts: [] };
    })();
    setPrefill({ ...base, tokens: [...base.tokens.filter((x) => !(x.network === t.network && x.address === t.address)), t].slice(-10) });
    setNotice(model ? "The token is added below. Save to start watching it." : "Name your agent and it starts watching this token. Add your wallets too, if you like.");
    setEditing(true);
  }, [loaded, pendingWatch, model]);

  // Scan on open when the last look is old.
  useEffect(() => {
    if (!loaded || !model || editing || autoScanned.current) return;
    if (model.wallets.length + model.tokens.length + (model.agentWallet ? 1 : 0) === 0) return;
    autoScanned.current = true;
    const last = model.scan?.scanned_at ? Date.parse(model.scan.scanned_at) : 0;
    if (Date.now() - last > AUTO_SCAN_AFTER_MS) void scan();
  }, [loaded, model, editing, scan]);

  const save = async (form: Model) => {
    setError(null);
    setNotice(null);
    try {
      if (signedIn) {
        const res = await nortaiApi.saveMyAgent(await token(), {
          name: form.name,
          agent_wallet: privy?.agentWallet ?? null,
          wallets: form.wallets,
          tokens: form.tokens,
          rules: form.rules,
        });
        const p = res.profile;
        const m: Model = { name: p.name, wallets: p.wallets, tokens: p.tokens, rules: p.rules, agentWallet: p.agent_wallet, scan: model?.scan ?? null, alerts: model?.alerts ?? [] };
        setModel(m);
        mirror(m);
        if (res.problem) setNotice(res.problem);
      } else {
        const local = loadAgent() ?? emptyAgent();
        const next: LocalAgent = { ...local, name: form.name, wallets: form.wallets, tokens: form.tokens, rules: form.rules };
        saveAgent(next);
        setModel({ ...form, agentWallet: null, scan: model?.scan ?? null, alerts: model?.alerts ?? [] });
      }
      autoScanned.current = false;
      setEditing(false);
    } catch (e) {
      setError(describeError(e));
    }
  };

  const remove = async () => {
    if (!window.confirm("Delete your agent? Its alerts and last scan go too.")) return;
    try {
      if (signedIn) await nortaiApi.deleteMyAgent(await token());
      saveAgent(null);
      setModel(null);
      setEditing(true);
    } catch (e) {
      setError(describeError(e));
    }
  };

  const markSeen = () => {
    const now = new Date().toISOString();
    setSeenAt(now);
    try {
      window.localStorage.setItem(SEEN_KEY, now);
    } catch {
      // ignore
    }
  };

  const fresh = useMemo(() => (model?.alerts ?? []).filter((a) => !seenAt || a.at > seenAt), [model, seenAt]);

  return (
    <main className="mx-auto w-full max-w-[880px] flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="type-eyebrow">Agent · watch mode</div>
          <h1 className="type-title mt-2 text-foreground">Your agent.</h1>
          <p className="type-body mt-1.5 max-w-[580px]">
            Name an agent and give it your wallets. It checks every token you hold for rug signs and tells you when something changes: the dev sells, liquidity gets pulled, the risk goes up.
          </p>
        </div>
        {privy && (
          <SignInButton privy={privy} />
        )}
      </div>

      {privy && !signedIn && privy.ready && (
        <div className="mt-5 rounded-2xl border border-border bg-card px-4 py-3 text-[13.5px] text-muted-foreground">
          <span className="font-medium text-foreground">Working on this device only.</span> Sign in to keep your agent on any device
          {status?.scheduled_scans ? " and let it check while you're away" : ""}, and to give it its own wallet.
        </div>
      )}
      {!privy && (
        <div className="mt-5 rounded-2xl border border-border bg-card px-4 py-3 text-[13.5px] text-muted-foreground">
          Your agent lives in this browser. It checks your tokens whenever you open this page.
        </div>
      )}

      {error && (
        <div role="alert" className="mt-4 rounded-2xl border border-crimson-border bg-crimson-soft px-4 py-3 text-[13.5px] text-crimson-accent">
          {error}
        </div>
      )}
      {notice && (
        <div className="mt-4 flex items-start justify-between gap-3 rounded-2xl border border-amber-border bg-amber-soft px-4 py-3 text-[13.5px] text-foreground">
          {notice}
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>
      )}

      <div className="mt-6">
        {!loaded ? (
          <div className="h-48 animate-pulse rounded-[22px] border border-border bg-card" />
        ) : editing || !model ? (
          <SetupForm
            key={prefill ? "prefill" : "plain"}
            isNew={!model}
            initial={prefill ?? model ?? (() => {
              const a = loadAgent();
              return a ? { name: a.name, wallets: a.wallets, tokens: a.tokens, rules: a.rules, agentWallet: null, scan: null, alerts: [] } : null;
            })()}
            agentWallet={signedIn ? privy?.agentWallet ?? null : null}
            limits={status?.limits ?? { wallets: 5, tokens: 10 }}
            onSave={async (m) => {
              await save(m);
              setPrefill(null);
            }}
            onCancel={model ? () => (setEditing(false), setPrefill(null)) : null}
          />
        ) : (
          <div className="space-y-4">
            <AgentHeader
              model={model}
              scanning={scanning}
              onScan={scan}
              onEdit={() => setEditing(true)}
              onDelete={remove}
            />
            <AlertsPanel alerts={model.alerts} fresh={fresh} onSeen={markSeen} />
            <Holdings scan={model.scan} scanning={scanning} />
            <p className="px-1 text-[12.5px] text-muted-foreground">
              {signedIn && status?.scheduled_scans
                ? "Your agent also checks on its own once a day, and keeps the alerts for you here."
                : "Your agent checks when you open this page."}{" "}
              {signedIn && status?.storage === "memory_only" && "This server has no database yet, so your agent may be forgotten when it restarts. "}
              Not financial advice.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}

function SignInButton({ privy }: { privy: PrivyBits }) {
  if (!privy.ready) return <div className="h-9 w-24 animate-pulse rounded-xl bg-muted" />;
  if (!privy.authenticated) {
    return (
      <button
        type="button"
        onClick={privy.login}
        className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl bg-foreground px-3.5 text-[13px] font-medium text-background hover:opacity-90"
      >
        <LogIn className="size-3.5" aria-hidden="true" /> Sign in
      </button>
    );
  }
  return (
    <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
      {privy.who && <span className="hidden truncate sm:inline">{privy.who}</span>}
      <button
        type="button"
        onClick={() => void privy.logout()}
        className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-card px-3 text-[13px] font-medium text-foreground hover:bg-muted"
      >
        <LogOut className="size-3.5" aria-hidden="true" /> Sign out
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ setup */

function SetupForm({
  isNew,
  initial,
  agentWallet,
  limits,
  onSave,
  onCancel,
}: {
  isNew: boolean;
  initial: Model | null;
  agentWallet: string | null;
  limits: { wallets: number; tokens: number };
  onSave: (m: Model) => Promise<void>;
  onCancel: (() => void) | null;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [wallets, setWallets] = useState<string[]>(initial?.wallets ?? []);
  const [walletInput, setWalletInput] = useState("");
  const [tokens, setTokens] = useState<WatchedToken[]>(initial?.tokens ?? []);
  const [tokenNet, setTokenNet] = useState<WatchedToken["network"]>("solana");
  const [tokenInput, setTokenInput] = useState("");
  const [rules, setRules] = useState<WatchRules>({ ...DEFAULT_RULES, ...(initial?.rules ?? {}) });
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const addWallet = () => {
    const w = walletInput.trim();
    if (!w) return;
    if (EVM_RE.test(w)) return setProblem("Only Solana wallets can be read for now. For a token on another chain, add it below by contract.");
    if (!SOLANA_RE.test(w)) return setProblem("That doesn't look like a Solana wallet address.");
    if (wallets.includes(w)) return setWalletInput("");
    if (wallets.length >= limits.wallets) return setProblem(`Up to ${limits.wallets} wallets.`);
    setWallets([...wallets, w]);
    setWalletInput("");
    setProblem(null);
  };
  const addToken = () => {
    const t = { network: tokenNet, address: tokenInput.trim() };
    if (!t.address) return;
    if (!validToken(t)) return setProblem(`That isn't a ${NETWORKS.find((n) => n.id === tokenNet)!.label} contract address.`);
    if (tokens.some((x) => x.network === t.network && x.address === t.address)) return setTokenInput("");
    if (tokens.length >= limits.tokens) return setProblem(`Up to ${limits.tokens} tokens.`);
    setTokens([...tokens, t]);
    setTokenInput("");
    setProblem(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Take what's still typed in the boxes too.
    const w = walletInput.trim();
    const allWallets = w && SOLANA_RE.test(w) && !wallets.includes(w) ? [...wallets, w].slice(0, limits.wallets) : wallets;
    const t = { network: tokenNet, address: tokenInput.trim() };
    const allTokens = t.address && validToken(t) ? [...tokens, t].slice(0, limits.tokens) : tokens;
    if (!name.trim()) return setProblem("Give your agent a name.");
    if (allWallets.length + allTokens.length === 0 && !agentWallet) return setProblem("Add a wallet or a token for your agent to watch.");
    setBusy(true);
    await onSave({ name: name.trim(), wallets: allWallets, tokens: allTokens, rules, agentWallet, scan: null, alerts: [] });
    setBusy(false);
  };

  const field = "h-10 w-full rounded-xl border border-border-strong bg-background px-3 text-[14px] text-foreground outline-none focus:border-foreground";
  return (
    <form onSubmit={submit} className="rounded-[22px] border border-border bg-card p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <Mascot name="nortai" size={56} decorative />
        <div>
          <p className="text-[17px] font-semibold text-foreground">{isNew ? "Set up your agent" : "Change your agent"}</p>
          <p className="text-[13px] text-muted-foreground">It only reads. It never moves your funds.</p>
        </div>
      </div>

      <label className="mt-5 block text-[13px] font-medium text-foreground" htmlFor="agent-name">
        Name
      </label>
      <input id="agent-name" className={cn(field, "mt-1.5")} maxLength={40} placeholder="e.g. Rug radar" value={name} onChange={(e) => setName(e.target.value)} />

      {agentWallet && (
        <div className="mt-4 rounded-xl border border-emerald-border bg-emerald-soft px-3 py-2.5 text-[13px] text-foreground">
          <span className="font-medium">Agent wallet:</span> <span className="font-mono">{short(agentWallet)}</span>
          <span className="text-muted-foreground"> · made for your agent when you signed in, and watched too. Acting on its own comes later.</span>
        </div>
      )}

      <p className="mt-5 text-[13px] font-medium text-foreground">Wallets to watch (Solana)</p>
      <ul className="mt-1.5 space-y-1.5">
        {wallets.map((w) => (
          <li key={w} className="flex items-center justify-between rounded-xl border border-border bg-background px-3 py-2 font-mono text-[12.5px] text-foreground">
            <span className="truncate">{w}</span>
            <button type="button" aria-label={`Remove ${short(w)}`} onClick={() => setWallets(wallets.filter((x) => x !== w))} className="ml-2 text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {wallets.length < limits.wallets && (
        <div className="mt-1.5 flex gap-2">
          <input
            className={cn(field, "font-mono text-[13px]")}
            placeholder="Paste a Solana wallet address"
            value={walletInput}
            onChange={(e) => setWalletInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addWallet();
              }
            }}
            aria-label="Solana wallet address"
          />
          <button type="button" onClick={addWallet} className="pressable inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-border-strong px-3 text-[13px] font-medium text-foreground hover:bg-muted">
            <Plus className="size-4" aria-hidden="true" /> Add
          </button>
        </div>
      )}

      <p className="mt-5 text-[13px] font-medium text-foreground">
        Tokens to watch by contract <span className="font-normal text-muted-foreground">(optional, any chain)</span>
      </p>
      <ul className="mt-1.5 space-y-1.5">
        {tokens.map((t) => (
          <li key={`${t.network}:${t.address}`} className="flex items-center justify-between rounded-xl border border-border bg-background px-3 py-2 text-[12.5px] text-foreground">
            <span className="truncate">
              <span className="mr-2 rounded-md bg-muted px-1.5 py-0.5 text-[11px]">{NETWORKS.find((n) => n.id === t.network)?.label}</span>
              <span className="font-mono">{t.address}</span>
            </span>
            <button type="button" aria-label={`Remove ${short(t.address)}`} onClick={() => setTokens(tokens.filter((x) => x !== t))} className="ml-2 text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {tokens.length < limits.tokens && (
        <div className="mt-1.5 flex gap-2">
          <select className={cn(field, "w-auto shrink-0 pr-2")} value={tokenNet} onChange={(e) => setTokenNet(e.target.value as WatchedToken["network"])} aria-label="Network">
            {NETWORKS.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label}
              </option>
            ))}
          </select>
          <input
            className={cn(field, "font-mono text-[13px]")}
            placeholder="Contract address"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addToken();
              }
            }}
            aria-label="Token contract address"
          />
          <button type="button" onClick={addToken} className="pressable inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-border-strong px-3 text-[13px] font-medium text-foreground hover:bg-muted">
            <Plus className="size-4" aria-hidden="true" /> Add
          </button>
        </div>
      )}

      <details className="mt-5 rounded-xl border border-border bg-background px-3 py-2.5">
        <summary className="cursor-pointer text-[13px] font-medium text-foreground">When to alert me</summary>
        <div className="mt-3 grid gap-3 text-[13px] text-foreground sm:grid-cols-2">
          <label className="flex items-center justify-between gap-2">
            Alert at
            <select className={cn(field, "h-9 w-auto")} value={rules.alert_level} onChange={(e) => setRules({ ...rules, alert_level: e.target.value as WatchRules["alert_level"] })}>
              <option value="high">High risk only</option>
              <option value="medium">Medium risk or worse</option>
            </select>
          </label>
          <RuleNumber label="Score falls by" suffix="points" value={rules.score_drop} min={1} max={100} onChange={(v) => setRules({ ...rules, score_drop: v })} />
          <RuleNumber label="Liquidity falls by" suffix="%" value={rules.liquidity_drop_pct} min={1} max={100} onChange={(v) => setRules({ ...rules, liquidity_drop_pct: v })} />
          <RuleNumber label="Top 10 share rises by" suffix="points" value={rules.top10_rise_pts} min={1} max={100} onChange={(v) => setRules({ ...rules, top10_rise_pts: v })} />
          <RuleNumber label="Skip holdings under" suffix="$" value={rules.min_value_usd} min={0} max={100000} onChange={(v) => setRules({ ...rules, min_value_usd: v })} />
          <label className="flex items-center justify-between gap-2">
            The creator sells
            <input type="checkbox" className="size-4 accent-[#0f8a5f]" checked={rules.creator_sells} onChange={(e) => setRules({ ...rules, creator_sells: e.target.checked })} />
          </label>
        </div>
      </details>

      {problem && <p className="mt-4 text-[13px] text-crimson-accent">{problem}</p>}
      <div className="mt-5 flex gap-2">
        <button type="submit" disabled={busy} className="pressable inline-flex h-10 items-center gap-1.5 rounded-xl bg-foreground px-4 text-[14px] font-medium text-background hover:opacity-90 disabled:opacity-60">
          <Check className="size-4" aria-hidden="true" /> {isNew ? "Create agent" : "Save"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="pressable h-10 rounded-xl border border-border-strong px-4 text-[14px] font-medium text-foreground hover:bg-muted">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function RuleNumber({ label, suffix, value, min, max, onChange }: { label: string; suffix: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-2">
      {label}
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
          }}
          className="h-9 w-20 rounded-xl border border-border-strong bg-background px-2 text-right text-[13px] text-foreground outline-none focus:border-foreground"
        />
        {suffix}
      </span>
    </label>
  );
}

/* ------------------------------------------------------------------ the agent */

function AgentHeader({ model, scanning, onScan, onEdit, onDelete }: { model: Model; scanning: boolean; onScan: () => void; onEdit: () => void; onDelete: () => void }) {
  const watching = model.wallets.length + (model.agentWallet ? 1 : 0);
  return (
    <div className="flex flex-col gap-4 rounded-[22px] border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <span className={cn(scanning && "anim-bob")}>
          <Mascot name="nortai" size={56} decorative />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[18px] font-semibold text-foreground">{model.name}</p>
          <p className="text-[13px] text-muted-foreground">
            Watching {watching} wallet{watching === 1 ? "" : "s"}
            {model.tokens.length ? ` and ${model.tokens.length} token${model.tokens.length === 1 ? "" : "s"}` : ""} · checked {scanning ? "now…" : ago(model.scan?.scanned_at ?? null)}
          </p>
          {model.scan && !scanning && <p className="mt-1 text-[13.5px] text-foreground">{model.scan.headline}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onScan}
          disabled={scanning}
          className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl bg-foreground px-3.5 text-[13px] font-medium text-background hover:opacity-90 disabled:opacity-60"
        >
          <RefreshCw className={cn("size-3.5", scanning && "animate-spin")} aria-hidden="true" /> {scanning ? "Checking…" : "Check now"}
        </button>
        <Link
          href={`/chat?q=${encodeURIComponent("how's my bag?")}`}
          className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-card px-3 text-[13px] font-medium text-foreground hover:bg-muted"
        >
          <MessageCircle className="size-3.5" aria-hidden="true" /> Ask in chat
        </Link>
        <button type="button" onClick={onEdit} aria-label="Edit agent" className="pressable inline-flex size-9 items-center justify-center rounded-xl border border-border-strong bg-card text-foreground hover:bg-muted">
          <Pencil className="size-3.5" aria-hidden="true" />
        </button>
        <button type="button" onClick={onDelete} aria-label="Delete agent" className="pressable inline-flex size-9 items-center justify-center rounded-xl border border-border-strong bg-card text-foreground hover:bg-muted">
          <Trash2 className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function AlertsPanel({ alerts, fresh, onSeen }: { alerts: WatchAlert[]; fresh: WatchAlert[]; onSeen: () => void }) {
  const [all, setAll] = useState(false);
  if (alerts.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-[13.5px] text-muted-foreground">
        <Bell className="size-4" aria-hidden="true" /> No alerts yet. Your agent tells you here when a token you hold gets riskier.
      </div>
    );
  }
  const freshIds = new Set(fresh.map((a) => a.id));
  const shown = all ? alerts : alerts.slice(0, 5);
  return (
    <section aria-label="Alerts" className="rounded-2xl border border-border bg-card p-1.5">
      <div className="flex items-center justify-between px-2.5 pb-1 pt-1.5">
        <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
          <Bell className="size-4" aria-hidden="true" /> Alerts
          {fresh.length > 0 && <span className="rounded-full bg-crimson-accent px-1.5 text-[11px] font-semibold text-white">{fresh.length} new</span>}
        </p>
        {fresh.length > 0 && (
          <button type="button" onClick={onSeen} className="text-[12.5px] text-muted-foreground hover:text-foreground">
            Mark all seen
          </button>
        )}
      </div>
      <ul>
        {shown.map((a) => (
          <li key={a.id}>
            <Link href={checkHref(a.network, a.address)} className={cn("flex gap-2.5 rounded-lg px-2.5 py-2 hover:bg-muted", freshIds.has(a.id) && "bg-muted/60")}>
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", a.severity === "danger" ? "bg-crimson-accent" : "bg-amber-accent")} aria-hidden="true" />
              <span className="min-w-0 flex-1 text-[13.5px] text-foreground">{a.text}</span>
              <span className="shrink-0 text-[11.5px] text-muted-foreground">{ago(a.at)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {alerts.length > 5 && (
        <button type="button" onClick={() => setAll(!all)} className="w-full px-2.5 py-1.5 text-left text-[12.5px] text-muted-foreground hover:text-foreground">
          {all ? "Show fewer" : `Show all ${alerts.length}`}
        </button>
      )}
    </section>
  );
}

function Holdings({ scan, scanning }: { scan: PortfolioScan | null; scanning: boolean }) {
  if (!scan) {
    return <div className={cn("h-40 rounded-2xl border border-border bg-card", scanning && "animate-pulse")} />;
  }
  const failed = scan.wallets.filter((w) => !w.ok);
  return (
    <section aria-label="Holdings" className="rounded-2xl border border-border bg-card p-1.5">
      <div className="flex items-baseline justify-between px-2.5 pb-1 pt-1.5 text-[13px]">
        <span className="font-medium text-foreground">Holdings</span>
        {scan.total_value_usd > 0 && <span className="font-mono tabular-nums text-foreground">{fmtUsd(scan.total_value_usd)}</span>}
      </div>
      {failed.map((w) => (
        <p key={w.address} className="px-2.5 py-1 text-[12.5px] text-crimson-accent">
          Couldn&rsquo;t read {short(w.address)}: {w.error}
        </p>
      ))}
      {scan.holdings.length === 0 ? (
        <p className="px-2.5 py-3 text-[13.5px] text-muted-foreground">No tokens worth checking yet.</p>
      ) : (
        <ul>
          {scan.holdings.map((h) => {
            const L = LEVEL[h.level];
            return (
              <li key={`${h.network}:${h.address}`}>
                <Link href={checkHref(h.network, h.address)} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-muted">
                  <CoinLogo src={h.image} symbol={h.symbol ?? "?"} size={26} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-foreground">
                      {h.symbol ?? short(h.address)} <span className="font-normal text-muted-foreground">{h.name}</span>
                    </span>
                    <span className="block truncate text-[12px] text-muted-foreground">{h.headline}</span>
                  </span>
                  <span className="hidden w-16 text-right font-mono text-[12.5px] tabular-nums sm:block">
                    <span className={(h.price_change_24h_pct ?? 0) >= 0 ? "text-emerald-accent" : "text-crimson-accent"}>{fmtPct(h.price_change_24h_pct)}</span>
                  </span>
                  <span className="w-16 text-right text-[12.5px] text-foreground">{h.value_usd !== null ? fmtUsd(h.value_usd) : "—"}</span>
                  <span className={cn("w-[78px] shrink-0 rounded-full border px-2 py-0.5 text-center text-[11.5px] font-medium", L.soft, L.text)}>
                    {h.score !== null ? `${h.score} · ` : ""}
                    {LEVEL_SHORT[h.level]}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {scan.skipped > 0 && (
        <p className="px-2.5 pb-1.5 pt-1 text-[12px] text-muted-foreground">
          {scan.skipped} small or unpriced token{scan.skipped > 1 ? "s" : ""} not checked.
        </p>
      )}
    </section>
  );
}
