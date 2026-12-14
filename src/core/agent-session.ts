// Phase 2 stateful agent sessions: saved watchlists, per-asset change cursors, and a hash-chained
// transcript that binds every evidence package served inside a session to its position in the chain.
//
// Chain construction (all hashes are keccak256 over RFC 8785 canonical JSON):
//   1. Before an evidence package is sealed, its reserved `agent_session` slot is filled with
//      { id, seq, prev_hash }, so the package's content_hash + EIP-712 signature commit to its
//      position in the session.
//   2. After sealing, a transcript entry is appended whose `entry_hash` commits to the session id,
//      seq, prev_hash, asset, the package's content_hash, checked_at, the signal fingerprint, and
//      whether the signals changed since this asset's previous entry.
//   3. The next entry's prev_hash is this entry_hash.
// Anyone holding an export can re-verify the whole chain offline (verifyAgentSessionExport), and can
// additionally cross-check any evidence packages they kept against it.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import canonicalizeImport from "canonicalize";
import { keccak256, stringToBytes } from "viem";
import type { AgentSessionSlot, AssetStateEvidence, Signal } from "../schema/types";
import { computeContentHash } from "./proof";

const canonicalize: (input: unknown) => string | undefined =
  typeof canonicalizeImport === "function"
    ? canonicalizeImport
    : (canonicalizeImport as unknown as { default: (input: unknown) => string | undefined }).default;

export const AGENT_SESSION_SCHEMA = "agent-evidence/agent-session@0.1";

/** Absolute watchlist ceiling; the REST API applies the caller's tier cap on top of this. */
export const MAX_WATCHLIST_SIZE = 250;
const WATCHLIST_ENTRY_RE = /^(?:[A-Za-z0-9.\-]{1,15}|0x[0-9a-fA-F]{40})$/;
const SESSION_ID_RE = /^as_[0-9a-f]{24}$/;

export interface TranscriptEntry {
  seq: number;
  prev_hash: string | null;
  kind: "asset_state";
  /** Resolved ticker (or the watchlist entry when it did not resolve). */
  asset: string;
  content_hash: string;
  signer: string | null;
  checked_at: string;
  /** keccak256 of the canonical (id, status, severity) list of the package's signals. */
  signal_fingerprint: string;
  /** True when this is the asset's first entry or its signal fingerprint differs from its previous entry. */
  changed: boolean;
  entry_hash: string;
}

export interface AssetCursor {
  seq: number;
  content_hash: string;
  signal_fingerprint: string;
  checked_at: string;
}

export interface AgentSessionView {
  schema: typeof AGENT_SESSION_SCHEMA;
  id: string;
  label: string | null;
  created_at: string;
  updated_at: string;
  expires_at: string;
  watchlist: string[];
  seq: number;
  head_hash: string | null;
  /** First seq still held in memory (older entries are trimmed once the transcript cap is reached). */
  transcript_from_seq: number | null;
  cursors: Record<string, AssetCursor>;
}

export interface AgentSessionExport {
  schema: typeof AGENT_SESSION_SCHEMA;
  exported_at: string;
  session: {
    id: string;
    label: string | null;
    created_at: string;
    watchlist: string[];
    seq: number;
    head_hash: string | null;
  };
  transcript: TranscriptEntry[];
}

interface AgentSessionRecord {
  id: string;
  label: string | null;
  keyHash: Buffer;
  createdAtMs: number;
  updatedAtMs: number;
  watchlist: string[];
  seq: number;
  headHash: string | null;
  cursors: Map<string, AssetCursor>;
  transcript: TranscriptEntry[];
}

export interface AgentSessionStoreOptions {
  /** Idle time before a session expires (default 7 days). */
  ttlSec?: number;
  /** Maximum live sessions held by this instance; the least recently used is evicted (default 10,000). */
  maxSessions?: number;
  /** Transcript entries kept in memory per session; older ones are trimmed (default 2,000). */
  maxTranscriptEntries?: number;
  now?: () => number;
}

export type WatchlistResult = { ok: true; watchlist: string[] } | { ok: false; code: string; message: string };

function hashKey(key: string): Buffer {
  return createHash("sha256").update(key).digest();
}

function canonicalKeccak(value: unknown): string {
  const canon = canonicalize(value);
  if (!canon) throw new Error("RFC 8785 canonicalization returned empty output");
  return keccak256(stringToBytes(canon));
}

/** Deterministic fingerprint of a package's signal outcomes, used for change cursors. */
export function signalFingerprint(signals: Pick<Signal, "id" | "status" | "severity">[]): string {
  const rows = signals
    .map((s) => ({ id: s.id, status: s.status, severity: s.severity }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return canonicalKeccak(rows);
}

export function computeEntryHash(sessionId: string, entry: Omit<TranscriptEntry, "entry_hash">): string {
  return canonicalKeccak({
    schema: AGENT_SESSION_SCHEMA,
    session_id: sessionId,
    seq: entry.seq,
    prev_hash: entry.prev_hash,
    kind: entry.kind,
    asset: entry.asset,
    content_hash: entry.content_hash,
    signer: entry.signer,
    checked_at: entry.checked_at,
    signal_fingerprint: entry.signal_fingerprint,
    changed: entry.changed,
  });
}

/** Normalises a watchlist: trims, upper-cases tickers, lower-cases 0x addresses, de-duplicates (order kept). */
export function normaliseWatchlist(input: unknown, maxSize = MAX_WATCHLIST_SIZE): WatchlistResult {
  if (!Array.isArray(input)) {
    return { ok: false, code: "invalid_watchlist", message: "Watchlist must be an array of ticker symbols or 0x addresses." };
  }
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") {
      return { ok: false, code: "invalid_watchlist", message: "Watchlist entries must be strings." };
    }
    const trimmed = raw.trim();
    if (!WATCHLIST_ENTRY_RE.test(trimmed)) {
      return { ok: false, code: "invalid_watchlist_entry", message: `Not a ticker symbol or 0x address: ${JSON.stringify(raw)}` };
    }
    const norm = trimmed.startsWith("0x") ? trimmed.toLowerCase() : trimmed.toUpperCase();
    if (!out.includes(norm)) out.push(norm);
  }
  const cap = Math.min(maxSize, MAX_WATCHLIST_SIZE);
  if (out.length > cap) {
    return {
      ok: false,
      code: "watchlist_limit_exceeded",
      message: `Watchlist holds up to ${cap} assets for this caller (got ${out.length}).`,
    };
  }
  return { ok: true, watchlist: out };
}

/**
 * In-memory agent session store (same persistence model as nonces, rate windows and alerts).
 * Sessions survive restarts and move between serverless instances through export/import,
 * which re-verifies the hash chain before restoring.
 */
export class AgentSessionStore {
  private readonly sessions = new Map<string, AgentSessionRecord>();
  private readonly locks = new Map<string, Promise<unknown>>();
  private readonly ttlMs: number;
  private readonly maxSessions: number;
  private readonly maxTranscriptEntries: number;
  private readonly now: () => number;

  constructor(opts: AgentSessionStoreOptions = {}) {
    this.ttlMs = (opts.ttlSec ?? 7 * 24 * 3600) * 1000;
    this.maxSessions = opts.maxSessions ?? 10_000;
    this.maxTranscriptEntries = Math.max(1, opts.maxTranscriptEntries ?? 2_000);
    this.now = opts.now ?? Date.now;
  }

  get size(): number {
    this.pruneExpired();
    return this.sessions.size;
  }

  create(opts: { watchlist?: string[]; label?: string | null } = {}): { session: AgentSessionView; key: string } {
    this.pruneExpired();
    const id = `as_${randomBytes(12).toString("hex")}`;
    const key = `nsk_${randomBytes(24).toString("base64url")}`;
    const nowMs = this.now();
    const rec: AgentSessionRecord = {
      id,
      label: opts.label ?? null,
      keyHash: hashKey(key),
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      watchlist: [...(opts.watchlist ?? [])],
      seq: 0,
      headHash: null,
      cursors: new Map(),
      transcript: [],
    };
    this.insert(rec);
    return { session: this.view(rec), key };
  }

  /** Returns the session view when `key` matches, otherwise null (missing, expired, or wrong key). */
  authorize(id: string, key: string | null | undefined): AgentSessionView | null {
    const rec = this.getRecord(id);
    if (!rec || !key) return null;
    const presented = hashKey(key);
    if (presented.length !== rec.keyHash.length || !timingSafeEqual(presented, rec.keyHash)) return null;
    this.touch(rec);
    return this.view(rec);
  }

  get(id: string): AgentSessionView | null {
    const rec = this.getRecord(id);
    return rec ? this.view(rec) : null;
  }

  delete(id: string): boolean {
    return this.sessions.delete(id);
  }

  setWatchlist(id: string, watchlist: string[]): AgentSessionView | null {
    const rec = this.getRecord(id);
    if (!rec) return null;
    rec.watchlist = [...watchlist];
    this.touch(rec);
    return this.view(rec);
  }

  /** Serialises work per session so transcript appends never interleave. */
  async withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(id) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    const tail = run.catch(() => undefined);
    this.locks.set(id, tail);
    try {
      return await run;
    } finally {
      if (this.locks.get(id) === tail) this.locks.delete(id);
    }
  }

  /** Slot to embed in the next evidence package before it is sealed. Call inside withLock. */
  nextSlot(id: string): AgentSessionSlot | null {
    const rec = this.getRecord(id);
    if (!rec) return null;
    return { id: rec.id, seq: rec.seq + 1, prev_hash: rec.headHash };
  }

  /** Appends a sealed package that carries the slot returned by nextSlot. Call inside withLock. */
  append(id: string, pkg: AssetStateEvidence): TranscriptEntry {
    const rec = this.getRecord(id);
    if (!rec) throw new Error(`Unknown agent session ${id}`);
    const slot = pkg.agent_session;
    if (!slot || slot.id !== rec.id || slot.seq !== rec.seq + 1 || slot.prev_hash !== rec.headHash) {
      throw new Error("Evidence package agent_session slot does not match the session head");
    }
    const asset = (pkg.asset_identity.symbol ?? pkg.query.input).toUpperCase();
    const fingerprint = signalFingerprint(pkg.signals);
    const prevCursor = rec.cursors.get(asset);
    const base: Omit<TranscriptEntry, "entry_hash"> = {
      seq: slot.seq,
      prev_hash: slot.prev_hash,
      kind: "asset_state",
      asset,
      content_hash: pkg.evidence.content_hash,
      signer: pkg.evidence.signature?.signer ?? null,
      checked_at: pkg.session.checked_at,
      signal_fingerprint: fingerprint,
      changed: !prevCursor || prevCursor.signal_fingerprint !== fingerprint,
    };
    const entry: TranscriptEntry = { ...base, entry_hash: computeEntryHash(rec.id, base) };
    rec.transcript.push(entry);
    if (rec.transcript.length > this.maxTranscriptEntries) {
      rec.transcript.splice(0, rec.transcript.length - this.maxTranscriptEntries);
    }
    rec.seq = entry.seq;
    rec.headHash = entry.entry_hash;
    rec.cursors.set(asset, {
      seq: entry.seq,
      content_hash: entry.content_hash,
      signal_fingerprint: fingerprint,
      checked_at: entry.checked_at,
    });
    this.touch(rec);
    return entry;
  }

  transcript(id: string, opts: { afterSeq?: number; limit?: number } = {}): TranscriptEntry[] | null {
    const rec = this.getRecord(id);
    if (!rec) return null;
    const after = opts.afterSeq ?? 0;
    const limit = Math.max(1, Math.min(1000, opts.limit ?? 200));
    return rec.transcript.filter((e) => e.seq > after).slice(0, limit);
  }

  exportSession(id: string): AgentSessionExport | null {
    const rec = this.getRecord(id);
    if (!rec) return null;
    return {
      schema: AGENT_SESSION_SCHEMA,
      exported_at: new Date(this.now()).toISOString(),
      session: {
        id: rec.id,
        label: rec.label,
        created_at: new Date(rec.createdAtMs).toISOString(),
        watchlist: [...rec.watchlist],
        seq: rec.seq,
        head_hash: rec.headHash,
      },
      transcript: rec.transcript.map((e) => ({ ...e })),
    };
  }

  /**
   * Restores an exported session after verifying its hash chain. A fresh key is issued; the old key
   * is never part of an export. Fails when the id is already live on this instance.
   */
  importSession(
    exported: AgentSessionExport,
    opts: { maxWatchlist?: number } = {},
  ):
    | { ok: true; session: AgentSessionView; key: string; verification: AgentSessionVerificationReport }
    | { ok: false; code: string; message: string; verification?: AgentSessionVerificationReport } {
    const verification = verifyAgentSessionExport(exported);
    if (!verification.valid) {
      return { ok: false, code: "invalid_transcript", message: "Session export failed hash-chain verification.", verification };
    }
    const wl = normaliseWatchlist(exported.session.watchlist, opts.maxWatchlist);
    if (!wl.ok) return { ok: false, code: wl.code, message: wl.message, verification };
    if (this.getRecord(exported.session.id)) {
      return { ok: false, code: "session_exists", message: `Agent session ${exported.session.id} is already live on this instance.`, verification };
    }

    const key = `nsk_${randomBytes(24).toString("base64url")}`;
    const nowMs = this.now();
    const createdMs = Date.parse(exported.session.created_at);
    const transcript = exported.transcript.slice(-this.maxTranscriptEntries).map((e) => ({ ...e }));
    const cursors = new Map<string, AssetCursor>();
    for (const e of exported.transcript) {
      cursors.set(e.asset, { seq: e.seq, content_hash: e.content_hash, signal_fingerprint: e.signal_fingerprint, checked_at: e.checked_at });
    }
    const rec: AgentSessionRecord = {
      id: exported.session.id,
      label: typeof exported.session.label === "string" ? exported.session.label.slice(0, 120) : null,
      keyHash: hashKey(key),
      createdAtMs: Number.isFinite(createdMs) ? createdMs : nowMs,
      updatedAtMs: nowMs,
      watchlist: wl.watchlist,
      seq: exported.session.seq,
      headHash: exported.session.head_hash,
      cursors,
      transcript,
    };
    this.insert(rec);
    return { ok: true, session: this.view(rec), key, verification };
  }

  private insert(rec: AgentSessionRecord) {
    this.sessions.set(rec.id, rec);
    while (this.sessions.size > this.maxSessions) {
      const oldest = this.sessions.keys().next().value;
      if (oldest === undefined) break;
      this.sessions.delete(oldest);
    }
  }

  private touch(rec: AgentSessionRecord) {
    rec.updatedAtMs = this.now();
    // Re-insert to keep Map iteration order = least recently used first.
    this.sessions.delete(rec.id);
    this.sessions.set(rec.id, rec);
  }

  private getRecord(id: string): AgentSessionRecord | null {
    const rec = this.sessions.get(id);
    if (!rec) return null;
    if (this.now() - rec.updatedAtMs > this.ttlMs) {
      this.sessions.delete(id);
      return null;
    }
    return rec;
  }

  private pruneExpired() {
    const nowMs = this.now();
    for (const [id, rec] of this.sessions) {
      if (nowMs - rec.updatedAtMs > this.ttlMs) this.sessions.delete(id);
    }
  }

  private view(rec: AgentSessionRecord): AgentSessionView {
    return {
      schema: AGENT_SESSION_SCHEMA,
      id: rec.id,
      label: rec.label,
      created_at: new Date(rec.createdAtMs).toISOString(),
      updated_at: new Date(rec.updatedAtMs).toISOString(),
      expires_at: new Date(rec.updatedAtMs + this.ttlMs).toISOString(),
      watchlist: [...rec.watchlist],
      seq: rec.seq,
      head_hash: rec.headHash,
      transcript_from_seq: rec.transcript[0]?.seq ?? null,
      cursors: Object.fromEntries(rec.cursors),
    };
  }
}

export interface AgentSessionVerificationCheck {
  name: string;
  passed: boolean;
  skipped?: boolean;
  details: string;
}

export interface AgentSessionVerificationReport {
  valid: boolean;
  session_id: string | null;
  entries: number;
  from_seq: number | null;
  head_hash: string | null;
  checks: AgentSessionVerificationCheck[];
}

/**
 * Offline verification of an agent session export:
 *   1. every entry_hash recomputes from its fields,
 *   2. seq numbers are contiguous and each prev_hash links to the previous entry,
 *   3. `changed` flags are reproduced from the signal fingerprints,
 *   4. the session head (seq, head_hash) matches the last entry,
 *   5. optionally, supplied evidence packages hash to their recorded content_hash and carry the
 *      matching agent_session slot.
 * A trimmed transcript (first seq > 1) is verified from its first retained entry onward.
 */
export function verifyAgentSessionExport(
  exported: AgentSessionExport,
  opts: { packages?: AssetStateEvidence[] } = {},
): AgentSessionVerificationReport {
  const checks: AgentSessionVerificationCheck[] = [];
  const sessionId = typeof exported?.session?.id === "string" ? exported.session.id : null;
  const transcript = Array.isArray(exported?.transcript) ? exported.transcript : null;

  const shapeOk = exported?.schema === AGENT_SESSION_SCHEMA && sessionId !== null && SESSION_ID_RE.test(sessionId) && transcript !== null;
  checks.push({
    name: "export_shape",
    passed: shapeOk,
    details: shapeOk
      ? `Recognised ${AGENT_SESSION_SCHEMA} export for ${sessionId}.`
      : `Expected schema ${AGENT_SESSION_SCHEMA} with a session id and transcript array.`,
  });
  if (!shapeOk || !transcript || !sessionId) {
    return { valid: false, session_id: sessionId, entries: 0, from_seq: null, head_hash: null, checks };
  }

  let hashesOk = true;
  let linksOk = true;
  let flagsOk = true;
  const firstBad: string[] = [];
  const lastFingerprint = new Map<string, string>();
  for (let i = 0; i < transcript.length; i++) {
    const e = transcript[i]!;
    const { entry_hash, ...rest } = e;
    let recomputed: string | null = null;
    try {
      recomputed = computeEntryHash(sessionId, rest);
    } catch {
      recomputed = null;
    }
    if (recomputed !== entry_hash) {
      hashesOk = false;
      firstBad.push(`entry_hash mismatch at seq ${e.seq}`);
    }
    if (i === 0) {
      if (e.seq === 1 && e.prev_hash !== null) {
        linksOk = false;
        firstBad.push("genesis entry must have prev_hash null");
      }
    } else {
      const prev = transcript[i - 1]!;
      if (e.seq !== prev.seq + 1 || e.prev_hash !== prev.entry_hash) {
        linksOk = false;
        firstBad.push(`broken link between seq ${prev.seq} and ${e.seq}`);
      }
    }
    // `changed` can only be recomputed once the asset's previous entry is inside the transcript.
    const prevFp = lastFingerprint.get(e.asset);
    const fullHistory = transcript[0]!.seq === 1;
    if (prevFp !== undefined || fullHistory) {
      const expected = prevFp === undefined || prevFp !== e.signal_fingerprint;
      if (expected !== e.changed) {
        flagsOk = false;
        firstBad.push(`changed flag wrong at seq ${e.seq}`);
      }
    }
    lastFingerprint.set(e.asset, e.signal_fingerprint);
  }

  checks.push({
    name: "entry_hashes",
    passed: hashesOk,
    details: hashesOk ? `All ${transcript.length} entry hash(es) recompute from their fields.` : firstBad.find((m) => m.startsWith("entry_hash")) ?? "Entry hash mismatch.",
  });
  checks.push({
    name: "chain_links",
    passed: linksOk,
    details: linksOk ? "Seq numbers are contiguous and every prev_hash links to the previous entry." : firstBad.find((m) => m.includes("link") || m.includes("genesis")) ?? "Broken chain.",
  });
  checks.push({
    name: "change_flags",
    passed: flagsOk,
    details: flagsOk ? "Every changed flag reproduces from the signal fingerprints." : firstBad.find((m) => m.startsWith("changed")) ?? "Changed flag mismatch.",
  });

  const last = transcript[transcript.length - 1];
  const headOk = last
    ? exported.session.seq === last.seq && exported.session.head_hash === last.entry_hash
    : exported.session.seq === 0 && exported.session.head_hash === null;
  checks.push({
    name: "session_head",
    passed: headOk,
    details: headOk
      ? `Session head seq ${exported.session.seq} matches the last entry.`
      : `Session head (seq ${exported.session.seq}, ${exported.session.head_hash}) does not match the last transcript entry.`,
  });

  if (opts.packages && opts.packages.length > 0) {
    const bySeq = new Map(transcript.map((e) => [e.seq, e]));
    let pkgOk = true;
    let matched = 0;
    const problems: string[] = [];
    for (const pkg of opts.packages) {
      const slot = pkg.agent_session;
      if (!slot || slot.id !== sessionId) {
        pkgOk = false;
        problems.push(`package ${pkg.evidence?.content_hash ?? "?"} is not bound to this session`);
        continue;
      }
      const entry = bySeq.get(slot.seq);
      if (!entry) {
        pkgOk = false;
        problems.push(`no transcript entry for seq ${slot.seq}`);
        continue;
      }
      let computed: string | null = null;
      try {
        computed = computeContentHash(pkg);
      } catch {
        computed = null;
      }
      if (computed !== pkg.evidence.content_hash || entry.content_hash !== computed || entry.prev_hash !== slot.prev_hash) {
        pkgOk = false;
        problems.push(`package at seq ${slot.seq} does not match its transcript entry`);
        continue;
      }
      matched++;
    }
    checks.push({
      name: "evidence_packages",
      passed: pkgOk,
      details: pkgOk ? `${matched} evidence package(s) hash to their transcript entries.` : problems[0] ?? "Package mismatch.",
    });
  }

  return {
    valid: checks.every((c) => c.passed),
    session_id: sessionId,
    entries: transcript.length,
    from_seq: transcript[0]?.seq ?? null,
    head_hash: last?.entry_hash ?? null,
    checks,
  };
}
