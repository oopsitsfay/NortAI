// Anchors each council run on Solana: one transaction whose Memo instruction holds the run id and head hash.
// The head hash commits to every entry of the run, and each run links to the previous run's head, so one memo
// pins the whole chain up to that point. Anyone can look the transaction up and compare the memo to the record.
//
// Turned on by SOLANA_ANCHOR_KEY (a funded Solana keypair: base58 secret, as Phantom exports it, or the JSON
// byte array solana-keygen writes). SOLANA_ANCHOR_CLUSTER picks mainnet-beta (default) or devnet, and
// SOLANA_ANCHOR_RPC_URL (or SOLANA_RPC_URL on mainnet) picks the RPC. Each anchor costs about 0.000006 SOL.
import {
  address,
  appendTransactionMessageInstructions,
  blockhash,
  createKeyPairSignerFromBytes,
  createTransactionMessage,
  getBase58Encoder,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type KeyPairSigner,
} from "@solana/kit";
import type { CouncilAnchor, CouncilAnchorCheck, CouncilCluster } from "./types";

export const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

/**
 * Compute budget for an anchor. The Memo program spends compute checking and logging the memo text;
 * 40k ran out on mainnet (ProgramFailedToComplete). 200k is the usual per-instruction default and
 * costs 2,000 lamports at the default priority fee.
 */
export const ANCHOR_COMPUTE_UNITS = 200_000;
const COMPUTE_BUDGET_PROGRAM_ID = "ComputeBudget111111111111111111111111111111";

const DEFAULT_RPC: Record<CouncilCluster, string> = {
  "mainnet-beta": "https://api.mainnet-beta.solana.com",
  devnet: "https://api.devnet.solana.com",
};

/** The memo text for a run: what the Solana transaction must hold for the anchor to check out. */
export function anchorMemo(runId: string, headHash: string): string {
  return `nortai:council:v1 run=${runId} head=${headHash}`;
}

export function explorerTxUrl(signature: string, cluster: CouncilCluster): string {
  return `https://explorer.solana.com/tx/${signature}${cluster === "devnet" ? "?cluster=devnet" : ""}`;
}

/** Reads a 64-byte Solana secret key from base58 text or a JSON byte array. */
export function parseSolanaSecretKey(raw: string): Uint8Array {
  // Every error here names the problem but never echoes the key: these messages reach logs.
  const text = raw.trim();
  let bytes: Uint8Array;
  if (text.startsWith("[")) {
    let arr: unknown;
    try {
      arr = JSON.parse(text);
    } catch {
      throw new SecretKeyFormatError("looks like a JSON array but isn't valid JSON");
    }
    if (!Array.isArray(arr) || !arr.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) throw new SecretKeyFormatError("expected a JSON array of bytes");
    bytes = Uint8Array.from(arr as number[]);
  } else {
    const bad = [...text].filter((ch) => !BASE58_ALPHABET.includes(ch)).length;
    if (bad > 0) {
      throw new SecretKeyFormatError(
        `has ${bad} character${bad === 1 ? "" : "s"} that base58 doesn't use (0, O, I, l, spaces, quotes or symbols); it was likely mistyped or copied with extra text`,
      );
    }
    try {
      bytes = new Uint8Array(getBase58Encoder().encode(text));
    } catch {
      throw new SecretKeyFormatError("isn't valid base58");
    }
  }
  if (bytes.length !== 64) throw new SecretKeyFormatError(`expected a 64-byte secret key, got ${bytes.length} bytes`);
  return bytes;
}

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** A key problem whose message is safe to log: it never contains the key. */
export class SecretKeyFormatError extends Error {}

/** Turns any key error into text safe for logs and pages. Library errors can embed the key, so they're not passed on. */
export function safeKeyError(err: unknown): string {
  if (err instanceof SecretKeyFormatError) return err.message;
  const code = (err as { context?: { __code?: unknown } } | null)?.context?.__code;
  return typeof code === "number" ? `the key was rejected (Solana error ${code})` : "the key was rejected";
}

function parseCluster(raw: string | undefined): CouncilCluster {
  return raw?.trim() === "devnet" ? "devnet" : "mainnet-beta";
}

function rpcUrlFor(cluster: CouncilCluster, env: Record<string, string | undefined>): string {
  return env.SOLANA_ANCHOR_RPC_URL || (cluster === "mainnet-beta" ? env.SOLANA_RPC_URL : undefined) || DEFAULT_RPC[cluster];
}

type FetchLike = typeof fetch;

async function rpcCall<T>(fetchImpl: FetchLike, url: string, method: string, params: unknown[], timeoutMs = 8000): Promise<T> {
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Solana RPC ${method} answered HTTP ${res.status}`);
  const body = (await res.json()) as { result?: T; error?: RpcError };
  if (body.error) throw new Error(`Solana RPC ${method}: ${describeRpcError(body.error)}`);
  return body.result as T;
}

type RpcError = { message?: string; data?: { err?: unknown; logs?: unknown } };

/** Adds the reason a simulation failed, in plain words when it's a known one (an empty or missing fee payer). */
export function describeRpcError(error: RpcError): string {
  const message = error.message ?? "error";
  const err = error.data?.err;
  if (err === undefined || err === null) return message;
  const code = typeof err === "string" ? err : JSON.stringify(err);
  if (code === "AccountNotFound" || code === "InsufficientFundsForFee" || code === "InsufficientFundsForRent") {
    return `${message}: the anchor wallet has no SOL to pay the fee (${code}). Send a little SOL to the payer address.`;
  }
  return `${message}: ${code.slice(0, 200)}`;
}

function u32le(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n, true);
  return b;
}

function u64le(n: bigint): Uint8Array {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, n, true);
  return b;
}

export interface SolanaAnchorOptions {
  secretKey: Uint8Array;
  cluster?: CouncilCluster;
  rpcUrl?: string;
  fetch?: FetchLike;
  /** Shortest gap between two anchors from this server, so a burst of runs can't drain the wallet (default 20 s). */
  minIntervalMs?: number;
  /** Priority fee in micro-lamports per compute unit (default 10 000, about 0.0000005 SOL a memo). */
  priorityMicroLamports?: bigint;
}

/** Sends anchor transactions. One per server, built from SOLANA_ANCHOR_KEY. */
export class SolanaAnchor {
  readonly cluster: CouncilCluster;
  readonly rpcUrl: string;
  private readonly secretKey: Uint8Array;
  private readonly fetchImpl: FetchLike;
  private readonly minIntervalMs: number;
  private readonly priority: bigint;
  private signerPromise: Promise<KeyPairSigner> | null = null;
  private lastSentMs = 0;

  constructor(opts: SolanaAnchorOptions) {
    this.secretKey = opts.secretKey;
    this.cluster = opts.cluster ?? "mainnet-beta";
    this.rpcUrl = opts.rpcUrl ?? DEFAULT_RPC[this.cluster];
    this.fetchImpl = opts.fetch ?? fetch;
    this.minIntervalMs = opts.minIntervalMs ?? 20_000;
    this.priority = opts.priorityMicroLamports ?? 10_000n;
  }

  /** Builds the anchor from the environment, or returns null when SOLANA_ANCHOR_KEY isn't set or can't be read. */
  static fromEnv(env: Record<string, string | undefined> = process.env): SolanaAnchor | null {
    const raw = env.SOLANA_ANCHOR_KEY;
    if (!raw?.trim()) return null;
    try {
      const cluster = parseCluster(env.SOLANA_ANCHOR_CLUSTER);
      return new SolanaAnchor({ secretKey: parseSolanaSecretKey(raw), cluster, rpcUrl: rpcUrlFor(cluster, env) });
    } catch (err) {
      console.warn(`[nortai] SOLANA_ANCHOR_KEY ignored: ${safeKeyError(err)}`);
      return null;
    }
  }

  private signer(): Promise<KeyPairSigner> {
    this.signerPromise ??= createKeyPairSignerFromBytes(this.secretKey);
    return this.signerPromise;
  }

  /** The wallet that pays for and signs every anchor. */
  async payer(): Promise<string> {
    return (await this.signer()).address;
  }

  /** Sends the memo for a run and returns where to find it. It doesn't wait for confirmation; verify checks that. */
  async anchor(run: { run_id: string; head_hash: string }, nowMs = Date.now()): Promise<CouncilAnchor> {
    if (nowMs - this.lastSentMs < this.minIntervalMs) {
      throw new Error("skipped: the last anchor was sent moments ago; the next run's anchor covers this one through the chain");
    }
    this.lastSentMs = nowMs;
    const signer = await this.signer();
    const memo = anchorMemo(run.run_id, run.head_hash);
    const latest = await rpcCall<{ value: { blockhash: string; lastValidBlockHeight: number } }>(
      this.fetchImpl,
      this.rpcUrl,
      "getLatestBlockhash",
      [{ commitment: "confirmed" }],
    );
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(signer, m),
      (m) =>
        setTransactionMessageLifetimeUsingBlockhash(
          { blockhash: blockhash(latest.value.blockhash), lastValidBlockHeight: BigInt(latest.value.lastValidBlockHeight) },
          m,
        ),
      (m) =>
        appendTransactionMessageInstructions(
          [
            { programAddress: address(COMPUTE_BUDGET_PROGRAM_ID), data: Uint8Array.from([2, ...u32le(ANCHOR_COMPUTE_UNITS)]) },
            { programAddress: address(COMPUTE_BUDGET_PROGRAM_ID), data: Uint8Array.from([3, ...u64le(this.priority)]) },
            { programAddress: address(MEMO_PROGRAM_ID), data: new TextEncoder().encode(memo) },
          ],
          m,
        ),
    );
    const signed = await signTransactionMessageWithSigners(message);
    const wire = getBase64EncodedWireTransaction(signed);
    const signature = getSignatureFromTransaction(signed);
    const sent = await rpcCall<string>(this.fetchImpl, this.rpcUrl, "sendTransaction", [
      wire,
      { encoding: "base64", preflightCommitment: "confirmed", maxRetries: 5 },
    ]);
    return {
      chain: "solana",
      cluster: this.cluster,
      program: MEMO_PROGRAM_ID,
      memo,
      tx_signature: sent || signature,
      payer: signer.address,
      sent_at: new Date(nowMs).toISOString(),
      explorer_url: explorerTxUrl(sent || signature, this.cluster),
    };
  }
}

interface ParsedTx {
  slot: number;
  blockTime: number | null;
  meta: { err: unknown } | null;
  transaction: {
    message: {
      accountKeys: ({ pubkey: string; signer?: boolean } | string)[];
      instructions: { programId?: string; program?: string; parsed?: unknown; data?: string }[];
    };
  };
}

/** Looks anchors up on Solana. Needs no key, so any server (or anyone) can check any run's anchor. */
export class SolanaAnchorReader {
  private readonly fetchImpl: FetchLike;
  private readonly env: Record<string, string | undefined>;
  private readonly rpcOverride?: Partial<Record<CouncilCluster, string>>;

  constructor(opts: { fetch?: FetchLike; env?: Record<string, string | undefined>; rpcUrls?: Partial<Record<CouncilCluster, string>> } = {}) {
    this.fetchImpl = opts.fetch ?? fetch;
    this.env = opts.env ?? process.env;
    this.rpcOverride = opts.rpcUrls;
  }

  async check(anchor: CouncilAnchor, run: { run_id: string; head_hash: string }, nowMs = Date.now()): Promise<CouncilAnchorCheck> {
    const base = { tx_signature: anchor.tx_signature, cluster: anchor.cluster, explorer_url: explorerTxUrl(anchor.tx_signature, anchor.cluster) };
    const expected = anchorMemo(run.run_id, run.head_hash);
    if (anchor.memo !== expected) {
      return { ...base, status: "mismatch", detail: "the anchor's memo doesn't name this run's head hash", slot: null, block_time: null };
    }
    const url = this.rpcOverride?.[anchor.cluster] ?? rpcUrlFor(anchor.cluster, this.env);
    let tx: ParsedTx | null;
    try {
      tx = await rpcCall<ParsedTx | null>(this.fetchImpl, url, "getTransaction", [
        anchor.tx_signature,
        { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 0 },
      ]);
    } catch (err) {
      return { ...base, status: "unreachable", detail: `couldn't reach Solana: ${err instanceof Error ? err.message : String(err)}`, slot: null, block_time: null };
    }
    if (!tx) {
      const ageMs = nowMs - Date.parse(anchor.sent_at);
      return ageMs < 120_000
        ? { ...base, status: "pending", detail: "sent, waiting for Solana to confirm it", slot: null, block_time: null }
        : { ...base, status: "missing", detail: "Solana has no transaction with this signature", slot: null, block_time: null };
    }
    const at = { slot: tx.slot, block_time: tx.blockTime ? new Date(tx.blockTime * 1000).toISOString() : null };
    if (tx.meta?.err) return { ...base, ...at, status: "failed", detail: "the transaction failed on Solana" };
    const keys = tx.transaction.message.accountKeys.map((k) => (typeof k === "string" ? k : k.pubkey));
    if (keys[0] !== anchor.payer) return { ...base, ...at, status: "mismatch", detail: `paid by ${keys[0]}, not ${anchor.payer}` };
    const memos = tx.transaction.message.instructions
      .filter((ix) => ix.programId === MEMO_PROGRAM_ID)
      .map((ix) => (typeof ix.parsed === "string" ? ix.parsed : null));
    if (!memos.includes(expected)) return { ...base, ...at, status: "mismatch", detail: "the memo on Solana doesn't match this run's head hash" };
    return { ...base, ...at, status: "confirmed", detail: `memo matches the head hash, slot ${tx.slot}` };
  }
}
