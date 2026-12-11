// Optional OffRouter confidential inference adapter (default model: locksley-27b).
// Strictly gated behind OFFROUTER_API_KEY (or explicit apiKey option).
// Model output is ALWAYS returned inside `interpretation` with `labelled: "model_interpretation"`,
// accompanied by OffRouter's signed receipt ID, attestation URL, and honest privacy notes
// (Locksley calls with live tools are not E2EE yet; passing `tools: []` keeps OffRouter out of tool execution).
import type { UnsignedAssetStateEvidence } from "../core/engine.js";
import type { Interpretation } from "../schema/types.js";
import type { InterpreterAdapter } from "../service.js";
import type { FetchLike } from "./robinhood-rhj.js";

export const DEFAULT_OFFROUTER_BASE_URL = "https://offrouter.org/v1";
export const DEFAULT_OFFROUTER_MODEL = "locksley-27b";

export interface OffRouterOptions {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}

const SYSTEM_PROMPT = `You are explaining a deterministic, evidence-backed financial asset state package for a software agent or developer.
Strict rules:
- Use ONLY the facts, observations, derivations, and signals provided in the JSON input. Never invent prices, timestamps, or trading availability.
- Highlight session context, any stale/missing/unrecognized/conflicting signals, corporate-action notices, and basis caveats.
- State uncertainty explicitly when fields are null, missing, or unverified.
- Never give financial advice or recommend buying, selling, or holding any asset.
- Keep the explanation concise (3-5 sentences, plain factual prose).`;

export class OffRouterInterpreter implements InterpreterAdapter {
  readonly model: string;
  readonly enabled: boolean;
  private readonly apiKey: string | undefined;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;

  constructor(opts: OffRouterOptions = {}) {
    this.apiKey = opts.apiKey ?? process.env.OFFROUTER_API_KEY;
    this.baseUrl = (opts.baseUrl ?? process.env.OFFROUTER_BASE_URL ?? DEFAULT_OFFROUTER_BASE_URL).replace(/\/+$/, "");
    this.model = opts.model ?? process.env.OFFROUTER_MODEL ?? DEFAULT_OFFROUTER_MODEL;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? 25_000;
    this.enabled = Boolean(this.apiKey);
  }

  async explain(evidence: UnsignedAssetStateEvidence): Promise<Interpretation> {
    if (!this.apiKey) {
      throw new Error("OffRouter interpretation requested but OFFROUTER_API_KEY is not configured.");
    }

    // Send a compact factual summary of the deterministic package (not raw secrets/keys).
    const compactInput = {
      asset_identity: evidence.asset_identity,
      session: {
        checked_at: evidence.session.checked_at,
        end_user_session: evidence.session.end_user_clock.name,
        oracle_24_5_session: evidence.session.oracle_24_5_clock.name,
        tokenization_window_open: evidence.session.tokenization_window.open,
        active_session_capability: evidence.session.active_session_capability,
        trading_halt: evidence.session.trading_halt,
        oracle_paused: evidence.session.oracle_paused,
        transfers_paused: evidence.session.transfers_paused,
      },
      derivations: evidence.derivations,
      signals: evidence.signals,
    };

    const res = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 350,
        temperature: 0.1,
        stream: false,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `Summarize this deterministic evidence package:\n${JSON.stringify(compactInput)}` },
        ],
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`OffRouter HTTP ${res.status}: ${errBody.slice(0, 200)}`);
    }

    const receiptId = res.headers.get("x-offrouter-receipt");
    const receiptUrl = res.headers.get("x-offrouter-receipt-url") ?? (receiptId ? `${this.baseUrl}/private/receipts/${receiptId}` : null);
    const attestationUrl =
      res.headers.get("x-offrouter-attestation") ?? `${this.baseUrl}/private/attestation?model=${encodeURIComponent(this.model)}`;
    const toolsHeader = res.headers.get("x-offrouter-tools");
    const toolsUsed = toolsHeader ? toolsHeader.split(",").map((s) => s.trim()).filter(Boolean) : undefined;

    const json = (await res.json()) as {
      id?: string;
      choices?: { message?: { content?: string } }[];
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error("OffRouter returned an empty completion.");
    }

    return {
      labelled: "model_interpretation",
      provider: "offrouter",
      model: this.model,
      text,
      receipt_id: receiptId ?? json.id ?? null,
      receipt_url: receiptUrl,
      attestation_url: attestationUrl,
      tools_used: toolsUsed,
      privacy_note:
        this.model === "locksley-27b"
          ? "Executed in OffRouter's attested GPU enclave (Intel TDX + NVIDIA CC). Per OffRouter docs, plain Locksley calls transit the OffRouter gateway in memory (not stored, not E2EE yet). The receipt proves enclave execution over hashed payloads, not factual correctness."
          : "Executed via OffRouter GPU enclave. The receipt proves enclave execution over hashed payloads, not factual correctness.",
      generated_at: new Date().toISOString(),
    };
  }
}
