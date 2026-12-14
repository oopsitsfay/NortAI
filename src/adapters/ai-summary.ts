// Optional verifiable AI summary adapter: a confidential inference gateway running the model
// inside an attested GPU enclave. Strictly gated behind AI_SUMMARY_API_KEY (or explicit apiKey option).
// Model output is ALWAYS returned inside `interpretation` with `labelled: "model_interpretation"`,
// accompanied by the gateway's signed receipt ID, attestation URL, and honest privacy notes
// (calls with live tools are not end-to-end encrypted yet; passing `tools: []` keeps the gateway out of tool execution).
import type { UnsignedAssetStateEvidence } from "../core/engine";
import type { Interpretation } from "../schema/types";
import type { InterpreterAdapter } from "../service";
import type { FetchLike } from "./robinhood-rhj";

// Default confidential inference gateway and enclave model. Override with AI_SUMMARY_BASE_URL / AI_SUMMARY_MODEL.
export const DEFAULT_AI_SUMMARY_BASE_URL = "https://offrouter.org/v1";
export const DEFAULT_AI_SUMMARY_MODEL = "locksley-27b";

// Response headers the default gateway uses to return its signed inference receipt.
const RECEIPT_HEADER = "x-offrouter-receipt";
const RECEIPT_URL_HEADER = "x-offrouter-receipt-url";
const ATTESTATION_HEADER = "x-offrouter-attestation";
const TOOLS_HEADER = "x-offrouter-tools";

export interface AiSummaryOptions {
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

export class AiSummaryInterpreter implements InterpreterAdapter {
  readonly model: string;
  readonly enabled: boolean;
  readonly endpoint: string;
  private readonly apiKey: string | undefined;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;

  constructor(opts: AiSummaryOptions = {}) {
    this.apiKey = opts.apiKey ?? process.env.AI_SUMMARY_API_KEY;
    this.baseUrl = (opts.baseUrl ?? process.env.AI_SUMMARY_BASE_URL ?? DEFAULT_AI_SUMMARY_BASE_URL).replace(/\/+$/, "");
    this.model = opts.model ?? process.env.AI_SUMMARY_MODEL ?? DEFAULT_AI_SUMMARY_MODEL;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? 25_000;
    this.enabled = Boolean(this.apiKey);
    this.endpoint = `${this.baseUrl}/chat/completions`;
  }

  async explain(evidence: UnsignedAssetStateEvidence): Promise<Interpretation> {
    if (!this.apiKey) {
      throw new Error("AI summary requested but AI_SUMMARY_API_KEY is not configured.");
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

    const res = await this.fetchImpl(this.endpoint, {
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
      throw new Error(`AI summary gateway HTTP ${res.status}: ${errBody.slice(0, 200)}`);
    }

    const receiptId = res.headers.get(RECEIPT_HEADER);
    const receiptUrl = res.headers.get(RECEIPT_URL_HEADER) ?? (receiptId ? `${this.baseUrl}/private/receipts/${receiptId}` : null);
    const attestationUrl =
      res.headers.get(ATTESTATION_HEADER) ?? `${this.baseUrl}/private/attestation?model=${encodeURIComponent(this.model)}`;
    const toolsHeader = res.headers.get(TOOLS_HEADER);
    const toolsUsed = toolsHeader ? toolsHeader.split(",").map((s) => s.trim()).filter(Boolean) : undefined;

    const json = (await res.json()) as {
      id?: string;
      choices?: { message?: { content?: string } }[];
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error("AI summary gateway returned an empty completion.");
    }

    return {
      labelled: "model_interpretation",
      provider: "confidential_ai",
      model: this.model,
      text,
      receipt_id: receiptId ?? json.id ?? null,
      receipt_url: receiptUrl,
      attestation_url: attestationUrl,
      tools_used: toolsUsed,
      privacy_note:
        this.model === DEFAULT_AI_SUMMARY_MODEL
          ? "Executed in an attested confidential GPU enclave (Intel TDX + NVIDIA CC). Plain calls transit the inference gateway in memory (not stored, not end-to-end encrypted yet). The receipt proves enclave execution over hashed payloads, not factual correctness."
          : "Executed in a confidential GPU enclave. The receipt proves enclave execution over hashed payloads, not factual correctness.",
      generated_at: new Date().toISOString(),
    };
  }
}
