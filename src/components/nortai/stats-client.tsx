"use client";

import React, { useEffect, useState } from "react";
import { Anchor, Bot, ExternalLink, Globe, Loader2, Plug, RefreshCw } from "lucide-react";
import type { UsageEvent, UsageSnapshot } from "@/store/usage";
import { cn } from "@/lib/utils";
import { GlassPanel, SectionHeader } from "./glass";

const REFRESH_MS = 20_000;

const SOURCE_LABEL: Record<string, string> = {
  agent: "Agents & scripts (REST)",
  mcp: "MCP clients",
  browser: "Browsers on other sites",
  site: "This website",
  cron: "Scheduled scans",
  telegram: "Telegram bot",
};

const VERDICT_TONE: Record<string, string> = {
  allow: "text-emerald-accent",
  clear: "text-emerald-accent",
  caution: "text-amber-accent",
  unavailable: "text-muted-foreground",
  block: "text-crimson-accent",
  problem: "text-crimson-accent",
};

const nf = new Intl.NumberFormat("en-US");

function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86_400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86_400)}d ago`;
}

function Kpi({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card/60 p-4 sm:p-5">
      <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{label}</div>
      <div className="mt-2 text-3xl font-semibold tabular-nums text-foreground sm:text-4xl">{value}</div>
      {note && <div className="mt-1 text-sm text-muted-foreground">{note}</div>}
    </div>
  );
}

function Bars({ rows, total }: { rows: [string, number][]; total: number }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nothing yet.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map(([label, n]) => (
        <li key={label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-mono text-[13px] text-foreground">{label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{nf.format(n)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-muted">
            <div className="h-1.5 rounded-full bg-emerald-accent" style={{ width: `${total ? Math.max(2, (n / total) * 100) : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function DayChart({ days }: { days: UsageSnapshot["days"] }) {
  const max = Math.max(1, ...days.map((d) => d.calls));
  return (
    <div>
      <div className="flex h-40 items-end gap-1.5" role="img" aria-label="API calls per day, last 14 days">
        {days.map((d) => (
          <div key={d.date} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.date}: ${d.calls} calls, ${d.outside_calls} from outside`}>
            <div className="flex w-full flex-col justify-end overflow-hidden rounded-t-md bg-emerald-accent/25" style={{ height: `${(d.calls / max) * 100}%` }}>
              <div className="w-full bg-emerald-accent" style={{ height: `${d.calls ? (d.outside_calls / d.calls) * 100 : 0}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[11px] text-muted-foreground">
        <span>{days[0]?.date.slice(5)}</span>
        <span>{days.at(-1)?.date.slice(5)}</span>
      </div>
      <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-accent" /> from outside (agents, MCP, other sites)</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-accent/25" /> this website</span>
      </div>
    </div>
  );
}

function EventRow({ e, now }: { e: UsageEvent; now: number }) {
  const what =
    e.kind === "check_trade"
      ? `check-trade · ${e.side ?? ""} $${nf.format(e.amount_usd ?? 0)} ${e.symbols.join(", ")}${e.price_impact_pct != null ? ` · ${e.price_impact_pct.toFixed(2)}% impact` : ""}`
      : `council · ${e.symbols.join(", ")}`;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-2.5 text-sm last:border-0">
      <span className="w-16 shrink-0 font-mono text-xs text-muted-foreground">{ago(e.at, now)}</span>
      <span className="min-w-0 flex-1 truncate text-foreground">{what}</span>
      <span className={cn("font-mono text-xs uppercase", VERDICT_TONE[e.verdict] ?? "text-muted-foreground")}>{e.verdict}</span>
      <span className="w-14 shrink-0 text-right font-mono text-[11px] text-muted-foreground">{e.source ?? "—"}</span>
      {e.anchor_tx ? (
        <a className="text-emerald-accent hover:underline" href={`https://solscan.io/tx/${e.anchor_tx}`} target="_blank" rel="noreferrer" title="Anchored on Solana">
          <Anchor className="h-3.5 w-3.5" />
        </a>
      ) : (
        <span className="w-3.5" />
      )}
    </li>
  );
}

export function StatsClient() {
  const [data, setData] = useState<UsageSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let stop = false;
    const load = async () => {
      try {
        const res = await fetch("/v1/stats", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as UsageSnapshot;
        if (!stop) {
          setData(json);
          setError(null);
          setNow(Date.now());
        }
      } catch (err) {
        if (!stop) setError(err instanceof Error ? err.message : String(err));
      }
    };
    void load();
    const t = setInterval(load, REFRESH_MS);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);

  if (!data) {
    return (
      <GlassPanel>
        <div className="flex items-center gap-2 text-muted-foreground">
          {error ? `Couldn't load the stats (${error}).` : (<><Loader2 className="h-4 w-4 animate-spin" /> Loading the counters…</>)}
        </div>
      </GlassPanel>
    );
  }

  const outsideCalls = (data.calls.by_source.agent ?? 0) + (data.calls.by_source.mcp ?? 0) + (data.calls.by_source.browser ?? 0) + (data.calls.by_source.telegram ?? 0);
  const sources = Object.entries(data.calls.by_source).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k, n]) => [SOURCE_LABEL[k] ?? k, n] as [string, number]);
  const endpoints = Object.entries(data.calls.by_endpoint).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const verdicts = Object.entries(data.council.verdicts).sort((a, b) => b[1] - a[1]);
  const verdictTotal = verdicts.reduce((s, [, n]) => s + n, 0);

  return (
    <div className="space-y-6">
      <GlassPanel>
        <SectionHeader
          eyebrow="Live usage"
          title="Who is using nort"
          description={
            <>
              Every call to the API and the hosted MCP server is counted here, live. Callers are counted by a salted hash of their IP (or Telegram chat): no IP,
              hash or user agent is stored in readable form or shown.{" "}
              {data.since ? `Counting since ${new Date(data.since).toUTCString().replace(" GMT", " UTC")}.` : "Counting starts with the first call."}
            </>
          }
          action={
            <span className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
              <RefreshCw className="h-3.5 w-3.5" /> updates every 20s
            </span>
          }
        />
        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="API + MCP calls" value={nf.format(data.calls.total)} note={`${nf.format(data.calls.today)} today`} />
          <Kpi label="From outside" value={nf.format(outsideCalls)} note="agents, MCP, other sites" />
          <Kpi label="Distinct callers" value={nf.format(data.callers.total)} note={`${nf.format(data.callers.outside_total)} outside the site`} />
          <Kpi label="Runs anchored on Solana" value={nf.format(data.anchors.sent)} note={`${nf.format(data.council.runs)} council runs, ${nf.format(data.council.trade_checks)} trade checks`} />
        </div>
      </GlassPanel>

      <div className="grid gap-6 lg:grid-cols-2">
        <GlassPanel>
          <h3 className="type-heading text-foreground">Calls per day</h3>
          <div className="mt-5"><DayChart days={data.days} /></div>
        </GlassPanel>
        <GlassPanel>
          <h3 className="type-heading text-foreground">Where calls come from</h3>
          <div className="mt-5"><Bars rows={sources} total={data.calls.total} /></div>
        </GlassPanel>
        <GlassPanel>
          <h3 className="type-heading text-foreground">Busiest endpoints and tools</h3>
          <div className="mt-5"><Bars rows={endpoints} total={data.calls.total} /></div>
        </GlassPanel>
        <GlassPanel>
          <h3 className="type-heading text-foreground">What the council decided</h3>
          <div className="mt-5"><Bars rows={verdicts.map(([k, n]) => [k.replace(":", " · "), n])} total={verdictTotal} /></div>
          {data.anchors.last && (
            <a
              href={data.anchors.last.explorer_url}
              target="_blank"
              rel="noreferrer"
              className="mt-6 flex items-center gap-2 rounded-xl border border-emerald-border bg-emerald-soft px-3 py-2.5 text-sm text-foreground hover:underline"
            >
              <Anchor className="h-4 w-4 text-emerald-accent" />
              <span className="min-w-0 flex-1 truncate">
                Last anchor: <span className="font-mono">{data.anchors.last.tx.slice(0, 10)}…</span> · {ago(data.anchors.last.at, now)}
              </span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
          )}
        </GlassPanel>
      </div>

      <GlassPanel>
        <h3 className="type-heading text-foreground">Which agents use nort</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          The app name each MCP client sends when it connects to nortai.vercel.app/mcp. Only the name is kept.
        </p>
        {data.mcp_clients?.length ? (
          <ul className="mt-5 flex flex-wrap gap-3">
            {data.mcp_clients.map((c) => (
              <li key={c.name} className="min-w-[150px] flex-1 rounded-2xl border border-border bg-card/60 px-4 py-3 sm:flex-none">
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <Plug className="h-4 w-4 text-emerald-accent" /> {c.name}
                </div>
                <div className="mt-1 text-xs tabular-nums text-muted-foreground">
                  {nf.format(c.callers)} {c.callers === 1 ? "caller" : "callers"} · {nf.format(c.connections)} {c.connections === 1 ? "connection" : "connections"}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No MCP connections yet.</p>
        )}
      </GlassPanel>

      <GlassPanel>
        <h3 className="type-heading text-foreground">Latest runs</h3>
        <p className="mt-1 text-sm text-muted-foreground">Council runs and trade checks as they are sealed, newest first.</p>
        {data.recent.length ? (
          <ul className="mt-4">{data.recent.slice(0, 20).map((e) => <EventRow key={e.run_id} e={e} now={now} />)}</ul>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No runs yet.</p>
        )}
      </GlassPanel>

      <GlassPanel>
        <h3 className="type-heading text-foreground">Plug your agent in</h3>
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          <div className="min-w-0 rounded-2xl border border-border bg-card/60 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground"><Plug className="h-4 w-4" /> MCP, no key</div>
            <pre className="mt-3 whitespace-pre-wrap break-all rounded-lg bg-muted p-3 font-mono text-xs text-foreground">claude mcp add --transport http nortai https://nortai.vercel.app/mcp</pre>
          </div>
          <div className="min-w-0 rounded-2xl border border-border bg-card/60 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground"><Bot className="h-4 w-4" /> REST, before a swap</div>
            <pre className="mt-3 whitespace-pre-wrap break-all rounded-lg bg-muted p-3 font-mono text-xs text-foreground">{`curl "https://nortai.vercel.app/v1/council/check-trade?side=buy&symbol=NVDA&amount_usd=10000"`}</pre>
          </div>
          <div className="min-w-0 rounded-2xl border border-border bg-card/60 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground"><Globe className="h-4 w-4" /> These numbers, as JSON</div>
            <pre className="mt-3 whitespace-pre-wrap break-all rounded-lg bg-muted p-3 font-mono text-xs text-foreground">curl https://nortai.vercel.app/v1/stats</pre>
          </div>
        </div>
      </GlassPanel>
    </div>
  );
}
