// The council's tamper-proof record. Same construction as nortAI's agent session transcript:
// keccak256 over RFC 8785 canonical JSON, each entry linked to the one before it, and the head hash
// signed with nortAI's EIP-712 key.
//
// A run's entries, in order:
//   0. run_header      (sources with raw response hashes, thresholds, rules version, previous run's head)
//   per ticker:
//      agent_inputs    (everything the agents read about that ticker)
//      agent_finding   (one entry per finding, with the agent's reasoning)
//      super_decision  (the super agent's decision)
//   last, optional:
//      ai_summary      (model text with nortAI's input_hash and text_hash)
//
// verifyCouncilRun re-checks every hash and the signature, and also re-runs the four agents and the super
// agent from the logged inputs, so a changed finding or decision is caught even if its hashes were redone.
import canonicalizeImport from "canonicalize";
import { keccak256, recoverTypedDataAddress, stringToBytes, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hashModelText } from "../adapters/ai-summary";
import { EIP712_DOMAIN } from "../core/proof";
import { runAgents } from "./agents";
import { decide } from "./super-agent";
import {
  COUNCIL_SCHEMA,
  type AgentFinding,
  type CouncilAssetInput,
  type CouncilEntry,
  type CouncilEntryKind,
  type CouncilAnchorCheck,
  type CouncilRun,
  type CouncilRunHeader,
  type CouncilSignature,
  type CouncilSummary,
  type SuperDecision,
} from "./types";
import { gateTrade, type TradeCheck } from "./trade-gate";

const canonicalize: (input: unknown) => string | undefined =
  typeof canonicalizeImport === "function"
    ? canonicalizeImport
    : (canonicalizeImport as unknown as { default: (input: unknown) => string | undefined }).default;

export function canonicalHash(value: unknown): string {
  const canon = canonicalize(value);
  if (!canon) throw new Error("RFC 8785 canonicalization returned empty output");
  return keccak256(stringToBytes(canon));
}

export const COUNCIL_EIP712_TYPES = {
  CouncilAttestation: [
    { name: "schema", type: "string" },
    { name: "runId", type: "string" },
    { name: "checkedAt", type: "string" },
    { name: "headHash", type: "bytes32" },
  ],
} as const;

export function computeCouncilEntryHash(runId: string, e: Omit<CouncilEntry, "entry_hash" | "payload">): string {
  return canonicalHash({
    schema: COUNCIL_SCHEMA,
    run_id: runId,
    seq: e.seq,
    prev_hash: e.prev_hash,
    kind: e.kind,
    symbol: e.symbol,
    agent: e.agent,
    payload_hash: e.payload_hash,
  });
}

class EntryChain {
  readonly entries: CouncilEntry[] = [];
  private prev: string | null;
  constructor(private readonly runId: string, prevHead: string | null) {
    this.prev = prevHead;
  }
  add(kind: CouncilEntryKind, symbol: string | null, agent: CouncilEntry["agent"], payload: unknown): void {
    const base = { seq: this.entries.length, prev_hash: this.prev, kind, symbol, agent, payload_hash: canonicalHash(payload) };
    const entry_hash = computeCouncilEntryHash(this.runId, base);
    this.entries.push({ ...base, payload, entry_hash });
    this.prev = entry_hash;
  }
  get head(): string {
    if (!this.prev) throw new Error("empty council record");
    return this.prev;
  }
}

export interface BuildRecordInput {
  header: CouncilRunHeader;
  inputs: CouncilAssetInput[];
  findings: AgentFinding[];
  decisions: SuperDecision[];
  summary: CouncilSummary | null;
  summaryNote: string | null;
  tradeCheck?: TradeCheck | null;
  signerPrivateKey?: Hex;
}

export async function buildCouncilRecord(input: BuildRecordInput): Promise<CouncilRun> {
  const { header } = input;
  // The first entry links to the previous run's head, chaining runs together.
  const chain = new EntryChain(header.run_id, header.prev_run_head);
  chain.add("run_header", null, null, header);
  for (const assetInput of input.inputs) {
    chain.add("agent_inputs", assetInput.symbol, null, assetInput);
    for (const f of input.findings.filter((x) => x.symbol === assetInput.symbol)) chain.add("agent_finding", f.symbol, f.agent, f);
    const d = input.decisions.find((x) => x.symbol === assetInput.symbol);
    if (d) chain.add("super_decision", d.symbol, "super", d);
  }
  if (input.tradeCheck) chain.add("trade_check", input.tradeCheck.intent.symbol, "super", input.tradeCheck);
  if (input.summary) chain.add("ai_summary", null, "super", input.summary);

  const head = chain.head;
  let signature: CouncilSignature | null = null;
  if (input.signerPrivateKey) {
    const account = privateKeyToAccount(input.signerPrivateKey);
    const sig = await account.signTypedData({
      domain: EIP712_DOMAIN,
      types: COUNCIL_EIP712_TYPES,
      primaryType: "CouncilAttestation",
      message: { schema: COUNCIL_SCHEMA, runId: header.run_id, checkedAt: header.checked_at, headHash: head as Hex },
    });
    signature = { scheme: "eip712", domain: { ...EIP712_DOMAIN }, signer: account.address, signature: sig };
  }

  return {
    schema: COUNCIL_SCHEMA,
    run_id: header.run_id,
    checked_at: header.checked_at,
    symbols: header.symbols,
    decisions: input.decisions,
    findings: input.findings,
    summary: input.summary,
    summary_note: input.summaryNote,
    ...(input.tradeCheck ? { trade_check: input.tradeCheck } : {}),
    entries: chain.entries,
    head_hash: head,
    signature,
  };
}

export interface CouncilCheck {
  name: string;
  passed: boolean;
  detail?: string;
}

export interface CouncilVerification {
  valid: boolean;
  run_id: string | null;
  head_hash: string | null;
  signer: string | null;
  checks: CouncilCheck[];
  /** What Solana says about the run's anchor, when it has one and the verifier looked it up. */
  anchor?: CouncilAnchorCheck | null;
}

/** Re-checks a council record offline: hashes, links, signature, and a full re-run of agents and super agent. */
export async function verifyCouncilRun(run: CouncilRun, opts: { expectedSigner?: string } = {}): Promise<CouncilVerification> {
  const checks: CouncilCheck[] = [];
  const push = (name: string, passed: boolean, detail?: string) => checks.push({ name, passed, ...(detail ? { detail } : {}) });

  if (!run || run.schema !== COUNCIL_SCHEMA || !Array.isArray(run.entries) || run.entries.length === 0) {
    return { valid: false, run_id: null, head_hash: null, signer: null, checks: [{ name: "schema", passed: false, detail: `expected ${COUNCIL_SCHEMA} with entries` }] };
  }

  // 1. Entry hashes and links.
  let prev: string | null = (run.entries[0]?.prev_hash as string | null) ?? null;
  let linksOk = true;
  let payloadsOk = true;
  let entriesOk = true;
  run.entries.forEach((e, i) => {
    if (e.seq !== i || (i > 0 && e.prev_hash !== prev)) linksOk = false;
    if (canonicalHash(e.payload) !== e.payload_hash) payloadsOk = false;
    const { entry_hash, payload: _p, ...rest } = e;
    if (computeCouncilEntryHash(run.run_id, rest) !== entry_hash) entriesOk = false;
    prev = e.entry_hash;
  });
  push("payload_hashes", payloadsOk);
  push("entry_hashes", entriesOk);
  push("chain_links", linksOk);
  push("head_hash", prev === run.head_hash);

  // 2. The top-level findings/decisions/summary match what the record holds.
  const logged = (kind: CouncilEntryKind) => run.entries.filter((e) => e.kind === kind).map((e) => e.payload);
  push("findings_match_record", canonicalHash(logged("agent_finding")) === canonicalHash(run.findings ?? []));
  push("decisions_match_record", canonicalHash(logged("super_decision")) === canonicalHash(run.decisions ?? []));
  const loggedSummary = logged("ai_summary")[0] ?? null;
  push("summary_matches_record", canonicalHash({ s: loggedSummary }) === canonicalHash({ s: run.summary ?? null }));
  if (run.summary) push("summary_text_hash", hashModelText(run.summary.text) === run.summary.text_hash);

  // 3. Re-run the agents and the super agent from the logged inputs.
  const header = logged("run_header")[0] as CouncilRunHeader | undefined;
  if (!header) {
    push("recompute", false, "no run_header entry");
  } else {
    const nowMs = Date.parse(header.checked_at);
    const inputs = logged("agent_inputs") as CouncilAssetInput[];
    let findingsOk = true;
    let decisionsOk = true;
    const loggedFindings = logged("agent_finding") as AgentFinding[];
    const loggedDecisions = logged("super_decision") as SuperDecision[];
    for (const inp of inputs) {
      const recomputed = runAgents(inp, nowMs, header.thresholds);
      const mine = loggedFindings.filter((f) => f.symbol === inp.symbol);
      if (canonicalHash(recomputed) !== canonicalHash(mine)) findingsOk = false;
      const d = loggedDecisions.find((x) => x.symbol === inp.symbol);
      if (!d || canonicalHash(decide(inp.symbol, recomputed, inp.venues ?? [])) !== canonicalHash(d)) decisionsOk = false;
    }
    push("findings_recompute", findingsOk, findingsOk ? undefined : "an agent finding differs from a re-run over the logged inputs");
    push("decisions_recompute", decisionsOk, decisionsOk ? undefined : "a super agent decision differs from a re-run over the findings");
    push("header_matches_run", header.run_id === run.run_id && header.checked_at === run.checked_at);

    // A pre-trade check: re-run the guardrail over the same input and findings.
    const loggedTrade = (logged("trade_check")[0] ?? null) as TradeCheck | null;
    if (header.trade || loggedTrade || run.trade_check) {
      push("trade_check_matches_record", canonicalHash({ t: loggedTrade }) === canonicalHash({ t: run.trade_check ?? null }));
      const inp = inputs.find((i) => i.symbol === header.trade?.symbol);
      const sym = header.trade?.symbol;
      const recomputed = header.trade
        ? gateTrade(
            header.trade,
            inp,
            inp ? runAgents(inp, nowMs, header.thresholds) : [],
            loggedDecisions.find((d) => d.symbol === sym),
            header.trade_quote ?? null,
          )
        : null;
      const same = recomputed !== null && canonicalHash(recomputed) === canonicalHash(loggedTrade);
      push("trade_check_recompute", same, same ? undefined : "the guardrail's answer differs from a re-run over the logged inputs");
    }
  }

  // 4. Signature over the head hash.
  let signer: string | null = null;
  if (run.signature) {
    try {
      signer = await recoverTypedDataAddress({
        domain: run.signature.domain,
        types: COUNCIL_EIP712_TYPES,
        primaryType: "CouncilAttestation",
        message: { schema: COUNCIL_SCHEMA, runId: run.run_id, checkedAt: run.checked_at, headHash: run.head_hash as Hex },
        signature: run.signature.signature as Hex,
      });
      push("signature", signer.toLowerCase() === run.signature.signer.toLowerCase());
    } catch (err) {
      push("signature", false, err instanceof Error ? err.message : String(err));
    }
    if (opts.expectedSigner) push("expected_signer", (signer ?? "").toLowerCase() === opts.expectedSigner.toLowerCase());
  } else {
    push("signature", false, "record is unsigned");
  }

  return { valid: checks.every((c) => c.passed), run_id: run.run_id, head_hash: run.head_hash, signer, checks };
}
