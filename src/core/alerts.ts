// Proof-linked change detector and alert feed.
// Surfaces both notable live conditions (halts, oracle pauses, in-progress corporate actions,
// feed divergences, zero-price anomalies) and state transitions between scans, attaching the
// exact content_hash + block reference and X/Telegram-ready bot copy.
import { createHash } from "node:crypto";
import type { AssetStateEvidence, Signal } from "../schema/types.js";

export type AlertKind =
  | "session_transition"
  | "tokenization_window_transition"
  | "availability_alert"
  | "oracle_anomaly"
  | "source_divergence"
  | "corporate_action"
  | "identity_mismatch"
  | "infrastructure_alert";

export interface EvidenceAlert {
  id: string;
  kind: AlertKind;
  severity: "info" | "warning" | "critical";
  symbol: string;
  contract: string | null;
  detected_at: string;
  title: string;
  summary: string;
  details: Record<string, unknown>;
  proof_ref: {
    content_hash: string;
    signer: string | null;
    block_number: string | null;
    block_hash: string | null;
    checked_at: string;
  };
  formatted: {
    x_post: string;
    telegram_markdown: string;
  };
}

function makeAlertId(kind: AlertKind, symbol: string, key: string): string {
  return "alt_" + createHash("sha256").update(`${kind}|${symbol}|${key}`).digest("hex").slice(0, 16);
}

function shortHash(h: string): string {
  return h.length > 14 ? `${h.slice(0, 10)}…${h.slice(-4)}` : h;
}

function buildFormatted(
  symbol: string,
  severity: EvidenceAlert["severity"],
  title: string,
  summary: string,
  contentHash: string,
  blockNumber: string | null,
): { x_post: string; telegram_markdown: string } {
  const tag = severity === "critical" ? "[ALERT]" : severity === "warning" ? "[NOTICE]" : "[STATE]";
  const blockPart = blockNumber ? ` | blk #${blockNumber}` : "";
  const rawX = `${tag} $${symbol} (Robinhood Chain): ${title}. ${summary} Proof: ${shortHash(contentHash)}${blockPart} (read-only, not financial advice)`;
  const x_post = rawX.length <= 280 ? rawX : `${rawX.slice(0, 277)}...`;
  const telegram_markdown = [
    `*${tag} ${symbol} — ${title}*`,
    summary,
    `• Chain: Robinhood Chain (4663)${blockNumber ? ` · Block \`${blockNumber}\`` : ""}`,
    `• Proof hash: \`${contentHash}\``,
    `_Read-only evidence signal · Not financial advice_`,
  ].join("\n");
  return { x_post, telegram_markdown };
}

function extractProofRef(pkg: AssetStateEvidence): EvidenceAlert["proof_ref"] {
  const block = pkg.observations.find((o) => o.block)?.block ?? null;
  return {
    content_hash: pkg.evidence.content_hash,
    signer: pkg.evidence.signature?.signer ?? null,
    block_number: block?.number ?? null,
    block_hash: block?.hash ?? null,
    checked_at: pkg.session.checked_at,
  };
}

function signalById(pkg: AssetStateEvidence, id: string): Signal | undefined {
  return pkg.signals.find((s) => s.id === id);
}

/** Pure detector comparing an optional previous evidence snapshot with a new one. */
export function detectEvidenceAlerts(prev: AssetStateEvidence | undefined, next: AssetStateEvidence): EvidenceAlert[] {
  const alerts: EvidenceAlert[] = [];
  const symbol = next.asset_identity.symbol ?? next.query.input;
  const contract = next.asset_identity.contract;
  const proof_ref = extractProofRef(next);
  const detected_at = next.session.checked_at;

  const push = (
    kind: AlertKind,
    severity: EvidenceAlert["severity"],
    dedupKey: string,
    title: string,
    summary: string,
    details: Record<string, unknown>,
  ) => {
    alerts.push({
      id: makeAlertId(kind, symbol, dedupKey),
      kind,
      severity,
      symbol,
      contract,
      detected_at,
      title,
      summary,
      details,
      proof_ref,
      formatted: buildFormatted(symbol, severity, title, summary, proof_ref.content_hash, proof_ref.block_number),
    });
  };

  // 1. Transition alerts (only when previous state exists)
  if (prev) {
    const prevSess = prev.session.end_user_clock.name;
    const nextSess = next.session.end_user_clock.name;
    if (prevSess !== nextSess) {
      push(
        "session_transition",
        "info",
        `${prevSess}->${nextSess}@${next.session.end_user_clock.started_at ?? detected_at}`,
        `Session shifted ${prevSess} → ${nextSess}`,
        `Robinhood end-user session moved from ${prevSess} to ${nextSess}; oracle 24/5 clock is ${next.session.oracle_24_5_clock.name}.`,
        { from: prevSess, to: nextSess, oracle_24_5: next.session.oracle_24_5_clock.name },
      );
    }

    if (prev.session.tokenization_window.open !== next.session.tokenization_window.open) {
      const state = next.session.tokenization_window.open ? "OPEN" : "CLOSED";
      push(
        "tokenization_window_transition",
        "info",
        `tokwin:${state}@${next.session.tokenization_window.opens_at}`,
        `Tokenization window is now ${state}`,
        `Primary mint/burn window (Mon 02:00 – Sat 02:00 CET/CEST) transitioned to ${state}.`,
        { open: next.session.tokenization_window.open, opens_at: next.session.tokenization_window.opens_at, closes_at: next.session.tokenization_window.closes_at },
      );
    }
  }

  // 2. Active condition alerts (emitted on first detection or when status changes)
  const idSig = signalById(next, "sig_identity");
  if (idSig && (idSig.status === "onchain_mismatch" || idSig.status === "unofficial")) {
    const prevStatus = prev ? signalById(prev, "sig_identity")?.status : undefined;
    if (prevStatus !== idSig.status) {
      push("identity_mismatch", "critical", `id:${idSig.status}`, `Identity check: ${idSig.status}`, idSig.explanation, idSig.details ?? {});
    }
  }

  const availSig = signalById(next, "sig_session_availability");
  if (availSig && ["halted", "transfers_paused", "inactive", "untradable"].includes(availSig.status)) {
    const prevStatus = prev ? signalById(prev, "sig_session_availability")?.status : undefined;
    if (prevStatus !== availSig.status) {
      push(
        "availability_alert",
        availSig.severity,
        `avail:${availSig.status}`,
        `Availability: ${availSig.status}`,
        availSig.explanation,
        availSig.details ?? {},
      );
    }
  }

  const caSig = signalById(next, "sig_corporate_action");
  if (caSig && ["oracle_paused", "pending_multiplier_update", "in_progress_corporate_action"].includes(caSig.status)) {
    const prevStatus = prev ? signalById(prev, "sig_corporate_action")?.status : undefined;
    if (prevStatus !== caSig.status) {
      push(
        "corporate_action",
        caSig.severity,
        `ca:${caSig.status}`,
        `Corporate action: ${caSig.status.replace(/_/g, " ")}`,
        caSig.explanation,
        caSig.details ?? {},
      );
    }
  }

  for (const sig of next.signals) {
    if (sig.type === "data_freshness" && ["invalid_non_positive_price", "paused_by_issuer", "stale"].includes(sig.status)) {
      const prevStatus = prev ? signalById(prev, sig.id)?.status : undefined;
      if (prevStatus !== sig.status) {
        push(
          "oracle_anomaly",
          sig.severity,
          `${sig.id}:${sig.status}`,
          `${sig.subject}: ${sig.status.replace(/_/g, " ")}`,
          sig.explanation,
          sig.details ?? {},
        );
      }
    }
    if (sig.type === "source_agreement" && (sig.status === "diverge" || sig.status === "unverified_basis")) {
      const prevStatus = prev ? signalById(prev, sig.id)?.status : undefined;
      if (prevStatus !== sig.status) {
        push(
          "source_divergence",
          sig.severity,
          `${sig.id}:${sig.status}`,
          `${sig.subject}: ${sig.status.replace(/_/g, " ")}`,
          sig.explanation,
          sig.details ?? {},
        );
      }
    }
  }

  const infraSig = signalById(next, "sig_infrastructure_health");
  if (infraSig && (infraSig.status === "sequencer_down" || infraSig.status === "degraded")) {
    const prevStatus = prev ? signalById(prev, "sig_infrastructure_health")?.status : undefined;
    if (prevStatus !== infraSig.status) {
      push(
        "infrastructure_alert",
        infraSig.severity,
        `infra:${infraSig.status}`,
        `Infrastructure: ${infraSig.status}`,
        infraSig.explanation,
        infraSig.details ?? {},
      );
    }
  }

  return alerts;
}

/** Stateful ring-buffer alert monitor fed by every single-asset or bulk evidence read. */
export class AlertMonitor {
  private readonly lastBySymbol = new Map<string, AssetStateEvidence>();
  private readonly alerts: EvidenceAlert[] = [];
  private readonly seenIds = new Set<string>();

  constructor(private readonly maxAlerts = 200) {}

  ingest(pkg: AssetStateEvidence): EvidenceAlert[] {
    const key = (pkg.asset_identity.symbol ?? pkg.query.input).toUpperCase();
    const prev = this.lastBySymbol.get(key);
    const detected = detectEvidenceAlerts(prev, pkg);
    this.lastBySymbol.set(key, pkg);

    for (const a of detected) {
      if (this.seenIds.has(a.id)) continue;
      this.seenIds.add(a.id);
      this.alerts.unshift(a);
    }
    if (this.alerts.length > this.maxAlerts) {
      const removed = this.alerts.splice(this.maxAlerts);
      for (const r of removed) this.seenIds.delete(r.id);
    }
    return detected;
  }

  list(opts: { severity?: EvidenceAlert["severity"]; symbol?: string; kind?: AlertKind; limit?: number } = {}): EvidenceAlert[] {
    let out = this.alerts;
    if (opts.severity) out = out.filter((a) => a.severity === opts.severity);
    if (opts.symbol) {
      const sym = opts.symbol.toUpperCase();
      out = out.filter((a) => a.symbol.toUpperCase() === sym);
    }
    if (opts.kind) out = out.filter((a) => a.kind === opts.kind);
    return out.slice(0, opts.limit ?? 50);
  }

  get trackedCount(): number {
    return this.lastBySymbol.size;
  }

  clear(): void {
    this.lastBySymbol.clear();
    this.alerts.length = 0;
    this.seenIds.clear();
  }
}
