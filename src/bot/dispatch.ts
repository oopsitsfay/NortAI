// Zero-dependency X (OAuth 1.0a API v2), Telegram Bot API, and optional Discord webhook
// dispatcher with JSON deduplication state for proof-linked Stock Token alerts.
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { FetchLike } from "../adapters/robinhood-rhj.js";
import type { EvidenceAlert } from "../core/alerts.js";

export type MinSeverity = "info" | "warning" | "critical";
const SEV_RANK: Record<MinSeverity, number> = { info: 0, warning: 1, critical: 2 };

export interface BotState {
  posted_ids: string[];
  last_run_at: string | null;
}

export interface AlertDispatchConfig {
  dryRun?: boolean;
  minSeverity?: MinSeverity;
  maxPerRun?: number;
  statePath?: string;
  explorerUrl?: string;
  telegram?: { botToken: string; chatId: string };
  x?: { apiKey: string; apiSecret: string; accessToken: string; accessSecret: string };
  discordWebhookUrl?: string;
  fetchImpl?: FetchLike;
}

export interface DispatchReport {
  total_received: number;
  eligible_new: number;
  dispatched: number;
  dry_run: boolean;
  channels: { telegram: number; x: number; discord: number };
  errors: { alert_id: string; channel: string; error: string }[];
  posted_alerts: { id: string; symbol: string; severity: string; x_post: string }[];
}

export function loadBotState(statePath: string): BotState {
  if (!existsSync(statePath)) return { posted_ids: [], last_run_at: null };
  try {
    const parsed = JSON.parse(readFileSync(statePath, "utf8")) as Partial<BotState>;
    return {
      posted_ids: Array.isArray(parsed.posted_ids) ? parsed.posted_ids.filter((x): x is string => typeof x === "string") : [],
      last_run_at: typeof parsed.last_run_at === "string" ? parsed.last_run_at : null,
    };
  } catch {
    return { posted_ids: [], last_run_at: null };
  }
}

export function saveBotState(statePath: string, state: BotState): void {
  const trimmed: BotState = {
    posted_ids: state.posted_ids.slice(-500),
    last_run_at: state.last_run_at,
  };
  writeFileSync(statePath, JSON.stringify(trimmed, null, 2) + "\n", "utf8");
}

/** RFC 3986 percent-encoding required for OAuth 1.0a signature base strings. */
function pctEncode(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** Builds an RFC 5849 OAuth 1.0a HMAC-SHA1 Authorization header for X API v2 POST requests. */
export function buildOAuth1Header(
  method: string,
  url: string,
  creds: { apiKey: string; apiSecret: string; accessToken: string; accessSecret: string },
  opts: { nonce?: string; timestamp?: string } = {},
): string {
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: creds.apiKey,
    oauth_nonce: opts.nonce ?? randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: opts.timestamp ?? String(Math.floor(Date.now() / 1000)),
    oauth_token: creds.accessToken,
    oauth_version: "1.0",
  };

  const u = new URL(url);
  const allParams: [string, string][] = Object.entries(oauthParams).map(([k, v]) => [pctEncode(k), pctEncode(v)]);
  u.searchParams.forEach((v, k) => allParams.push([pctEncode(k), pctEncode(v)]));
  allParams.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));

  const paramString = allParams.map(([k, v]) => `${k}=${v}`).join("&");
  const baseUrl = `${u.origin}${u.pathname}`;
  const baseString = [method.toUpperCase(), pctEncode(baseUrl), pctEncode(paramString)].join("&");
  const signingKey = `${pctEncode(creds.apiSecret)}&${pctEncode(creds.accessSecret)}`;
  const signature = createHmac("sha1", signingKey).update(baseString).digest("base64");

  const headerEntries: Record<string, string> = { ...oauthParams, oauth_signature: signature };
  const headerBody = Object.keys(headerEntries)
    .sort()
    .map((k) => `${pctEncode(k)}="${pctEncode(headerEntries[k]!)}"`)
    .join(", ");
  return `OAuth ${headerBody}`;
}

function appendExplorerLink(text: string, explorerUrl: string | undefined, maxLen?: number): string {
  if (!explorerUrl) return text;
  const suffix = `\n${explorerUrl.replace(/\/+$/, "")}`;
  if (maxLen && text.length + suffix.length > maxLen) return text;
  return text + suffix;
}

export async function dispatchAlerts(alerts: EvidenceAlert[], cfg: AlertDispatchConfig = {}): Promise<DispatchReport> {
  const fetchImpl = cfg.fetchImpl ?? fetch;
  const minSev = cfg.minSeverity ?? "warning";
  const maxPerRun = cfg.maxPerRun ?? 5;
  const hasLiveChannel = Boolean(cfg.telegram || cfg.x || cfg.discordWebhookUrl);
  const dryRun = Boolean(cfg.dryRun || !hasLiveChannel);

  const state: BotState = cfg.statePath ? loadBotState(cfg.statePath) : { posted_ids: [], last_run_at: null };
  const seen = new Set(state.posted_ids);

  const eligible = alerts.filter((a) => SEV_RANK[a.severity] >= SEV_RANK[minSev] && !seen.has(a.id));
  const batch = eligible.slice(0, maxPerRun);

  const report: DispatchReport = {
    total_received: alerts.length,
    eligible_new: eligible.length,
    dispatched: 0,
    dry_run: dryRun,
    channels: { telegram: 0, x: 0, discord: 0 },
    errors: [],
    posted_alerts: [],
  };

  for (const alert of batch) {
    const xText = appendExplorerLink(alert.formatted.x_post, cfg.explorerUrl, 280);
    const tgText = appendExplorerLink(alert.formatted.telegram_markdown, cfg.explorerUrl);
    let anySuccess = dryRun;

    if (!dryRun && cfg.telegram) {
      try {
        const res = await fetchImpl(`https://api.telegram.org/bot${cfg.telegram.botToken}/sendMessage`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            chat_id: cfg.telegram.chatId,
            text: tgText,
            parse_mode: "Markdown",
            disable_web_page_preview: true,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} ${await res.text().catch(() => "")}`);
        report.channels.telegram++;
        anySuccess = true;
      } catch (err) {
        report.errors.push({ alert_id: alert.id, channel: "telegram", error: err instanceof Error ? err.message : String(err) });
      }
    }

    if (!dryRun && cfg.x) {
      try {
        const url = "https://api.x.com/2/tweets";
        const auth = buildOAuth1Header("POST", url, cfg.x);
        const res = await fetchImpl(url, {
          method: "POST",
          headers: { Authorization: auth, "content-type": "application/json" },
          body: JSON.stringify({ text: xText }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} ${await res.text().catch(() => "")}`);
        report.channels.x++;
        anySuccess = true;
      } catch (err) {
        report.errors.push({ alert_id: alert.id, channel: "x", error: err instanceof Error ? err.message : String(err) });
      }
    }

    if (!dryRun && cfg.discordWebhookUrl) {
      try {
        const res = await fetchImpl(cfg.discordWebhookUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ content: tgText }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        report.channels.discord++;
        anySuccess = true;
      } catch (err) {
        report.errors.push({ alert_id: alert.id, channel: "discord", error: err instanceof Error ? err.message : String(err) });
      }
    }

    if (anySuccess) {
      report.dispatched++;
      report.posted_alerts.push({ id: alert.id, symbol: alert.symbol, severity: alert.severity, x_post: xText });
      if (!dryRun) state.posted_ids.push(alert.id);
    }
  }

  state.last_run_at = new Date().toISOString();
  if (cfg.statePath && !dryRun) saveBotState(cfg.statePath, state);

  return report;
}
