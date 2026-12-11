#!/usr/bin/env tsx
// Lightweight read-only X & Telegram alert bot for Robinhood Chain Stock Tokens.
// Modes:
//   1. API mode (set EVIDENCE_API_URL=https://your-app.vercel.app): polls GET /v1/alerts?scan=true
//   2. Standalone mode (no EVIDENCE_API_URL): scans live Chainlink-fed Stock Tokens directly
//
// Usage:
//   npm run alert-bot -- --dry-run
//   EVIDENCE_API_URL=https://your-app.vercel.app TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=... npm run alert-bot
import type { Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { dispatchAlerts, type MinSeverity } from "../src/bot/dispatch.js";
import type { EvidenceAlert } from "../src/core/alerts.js";
import { EvidenceService } from "../src/service.js";

async function fetchAlerts(apiUrl?: string, bearerToken?: string, limit = 15): Promise<EvidenceAlert[]> {
  if (apiUrl) {
    const target = `${apiUrl.replace(/\/+$/, "")}/v1/alerts?scan=true&limit=${limit}`;
    const res = await fetch(target, {
      headers: bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {},
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) throw new Error(`Alert fetch failed: HTTP ${res.status} ${await res.text().catch(() => "")}`);
    const body = (await res.json()) as { alerts?: EvidenceAlert[] };
    return body.alerts ?? [];
  }

  // Standalone direct scan (no separate API deployment needed)
  const signerKey = (process.env.EVIDENCE_SIGNER_KEY as Hex | undefined) ?? generatePrivateKey();
  const service = new EvidenceService({ signerPrivateKey: signerKey });
  const dir = await service.listAssets({ onlyWithFeeds: true });
  if (!dir.ok) throw new Error(`Failed to list Stock Tokens: ${dir.error}`);
  await service.getAssetStates(dir.assets.map((a) => a.symbol));
  return service.alertMonitor.list({ limit });
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const apiIdx = args.indexOf("--api");
  const apiUrl = apiIdx !== -1 ? args[apiIdx + 1] : process.env.EVIDENCE_API_URL || undefined;
  const sevIdx = args.indexOf("--severity");
  const minSeverity = ((sevIdx !== -1 ? args[sevIdx + 1] : process.env.ALERT_MIN_SEVERITY) || "warning") as MinSeverity;
  const statePath = process.env.ALERT_STATE_PATH || ".alert-bot-state.json";
  const maxPerRun = Number(process.env.ALERT_MAX_PER_RUN ?? 5);

  const telegram =
    process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID
      ? { botToken: process.env.TELEGRAM_BOT_TOKEN, chatId: process.env.TELEGRAM_CHAT_ID }
      : undefined;

  const x =
    process.env.X_API_KEY && process.env.X_API_SECRET && process.env.X_ACCESS_TOKEN && process.env.X_ACCESS_SECRET
      ? {
          apiKey: process.env.X_API_KEY,
          apiSecret: process.env.X_API_SECRET,
          accessToken: process.env.X_ACCESS_TOKEN,
          accessSecret: process.env.X_ACCESS_SECRET,
        }
      : undefined;

  const alerts = await fetchAlerts(apiUrl, process.env.EVIDENCE_BEARER_TOKEN);
  const report = await dispatchAlerts(alerts, {
    dryRun,
    minSeverity,
    maxPerRun,
    statePath,
    explorerUrl: apiUrl || process.env.EXPLORER_PUBLIC_URL || undefined,
    telegram,
    x,
    discordWebhookUrl: process.env.DISCORD_WEBHOOK_URL || undefined,
  });

  console.log(JSON.stringify(report, null, 2));
  if (report.errors.length > 0 && report.dispatched === 0) process.exit(1);
}

main().catch((err) => {
  console.error("Alert bot failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
