// Optional AI summary adapter with a swappable model provider. Strictly gated behind AI_SUMMARY_API_KEY
// (or an explicit apiKey option).
//
// Providers (AI_SUMMARY_PROVIDER):
//   - "openai_compatible" (default): any service that speaks the OpenAI chat-completions format
//     (OpenAI, OpenRouter, Groq, Together, a local server, ...). Set AI_SUMMARY_BASE_URL to point elsewhere.
//   - "anthropic": the Anthropic Messages API. AI_SUMMARY_MODEL is required.
//   - "confidential_gateway": a confidential inference gateway that runs the model in an attested GPU
//     enclave and returns a signed inference receipt.
//
// Whatever the provider, nortAI hashes the exact model input (provider, model, system prompt, user prompt)
// and the returned text with keccak256, and stores both hashes on the interpretation. The interpretation
// sits inside the signed evidence package, so anyone can check that a summary was not edited after it was
// written. Only the confidential gateway adds a third-party receipt on top.
//
// Model output is ALWAYS returned inside `interpretation` with `labelled: "model_interpretation"`.
import canonicalizeImport from "canonicalize";
import { keccak256, stringToBytes } from "viem";
import type { UnsignedAssetStateEvidence } from "../core/engine";
import type { Interpretation } from "../schema/types";
import type { InterpreterAdapter } from "../service";
import type { FetchLike } from "./robinhood-rhj";

const canonicalize: (input: unknown) => string | undefined =
  typeof canonicalizeImport === "function"
    ? canonicalizeImport
    : (canonicalizeImport as unknown as { default: (input: unknown) => string | undefined }).default;

export type AiSummaryProvider = "openai_compatible" | "anthropic" | "confidential_gateway";
export const AI_SUMMARY_PROVIDERS: readonly AiSummaryProvider[] = ["openai_compatible", "anthropic", "confidential_gateway"];

export const DEFAULT_AI_SUMMARY_PROVIDER: AiSummaryProvider = "openai_compatible";

// Per-provider defaults. Override with AI_SUMMARY_BASE_URL / AI_SUMMARY_MODEL.
export const DEFAULT_OPENAI_COMPATIBLE_BASE_URL = "https://api.openai.com/v1";
export const DEFAULT_OPENAI_COMPATIBLE_MODEL = "gpt-4o-mini";
export const DEFAULT_ANTHROPIC_BASE_URL = "https://api.anthropic.com/v1";
export const ANTHROPIC_API_VERSION = "2023-06-01";
// Confidential inference gateway and enclave model (only used with provider "confidential_gateway").
export const DEFAULT_AI_SUMMARY_BASE_URL = "https://offrouter.org/v1";
export const DEFAULT_AI_SUMMARY_MODEL = "locksley-27b";

// Response headers the confidential gateway uses to return its signed inference receipt.
const RECEIPT_HEADER = "x-offrouter-receipt";
const RECEIPT_URL_HEADER = "x-offrouter-receipt-url";
const ATTESTATION_HEADER = "x-offrouter-attestation";
const TOOLS_HEADER = "x-offrouter-tools";

export interface AiSummaryOptions {
  provider?: AiSummaryProvider;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}

/** What one model call returns, already labelled with nortAI's own input/output hashes. */
export interface ChatModelResult {
  provider: Interpretation["provider"];
  model: string;
  text: string;
  /** keccak256 of the canonical {provider, model, system, user} input nortAI sent. */
  input_hash: string;
  /** keccak256 of the exact returned text. */
  text_hash: string;
  receipt_id: string | null;
  receipt_url: string | null;
  attestation_url: string | null;
  tools_used?: string[];
  privacy_note: string;
  generated_at: string;
}

export interface ChatModel {
  readonly provider: AiSummaryProvider;
  readonly enabled: boolean;
  readonly model: string;
  readonly endpoint: string;
  /** Why the model is off, when it is. */
  readonly disabledReason: string | null;
  complete(system: string, user: string, opts?: { maxTokens?: number }): Promise<ChatModelResult>;
}

function canonicalKeccak(value: unknown): string {
  const canon = canonicalize(value);
  if (!canon) throw new Error("RFC 8785 canonicalization returned empty output");
  return keccak256(stringToBytes(canon));
}

/** Hash of the exact model input. Recompute it from the same four fields to check a summary's input. */
export function hashModelInput(input: { provider: string; model: string; system: string; user: string }): string {
  return canonicalKeccak({ provider: input.provider, model: input.model, system: input.system, user: input.user });
}

/** Hash of the exact model output text. */
export function hashModelText(text: string): string {
  return keccak256(stringToBytes(text));
}

export function resolveAiSummaryProvider(value: string | undefined): AiSummaryProvider {
  const v = (value ?? "").trim().toLowerCase();
  if (!v) return DEFAULT_AI_SUMMARY_PROVIDER;
  if (v === "openai" || v === "openai_compatible") return "openai_compatible";
  if (v === "anthropic") return "anthropic";
  if (v === "confidential" || v === "confidential_gateway" || v === "confidential_ai") return "confidential_gateway";
  throw new Error(`Unknown AI_SUMMARY_PROVIDER "${value}". Use one of: ${AI_SUMMARY_PROVIDERS.join(", ")}.`);
}

const HASH_NOTE =
  "nortAI hashed the exact model input and output (input_hash, text_hash) and signs them inside the evidence, so the summary can't be changed afterwards without breaking the proof. The hashes don't prove the text is correct.";

/** Builds the chat model for the configured provider. Never throws on missing keys; check `enabled`. */
export function createChatModel(opts: AiSummaryOptions = {}): ChatModel {
  const provider = opts.provider ?? resolveAiSummaryProvider(process.env.AI_SUMMARY_PROVIDER);
  const apiKey = opts.apiKey ?? process.env.AI_SUMMARY_API_KEY;
  const envBase = process.env.AI_SUMMARY_BASE_URL || undefined;
  const envModel = process.env.AI_SUMMARY_MODEL || undefined;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 25_000;

  const defaults: Record<AiSummaryProvider, { base: string; model: string | null }> = {
    openai_compatible: { base: DEFAULT_OPENAI_COMPATIBLE_BASE_URL, model: DEFAULT_OPENAI_COMPATIBLE_MODEL },
    anthropic: { base: DEFAULT_ANTHROPIC_BASE_URL, model: null },
    confidential_gateway: { base: DEFAULT_AI_SUMMARY_BASE_URL, model: DEFAULT_AI_SUMMARY_MODEL },
  };
  const baseUrl = (opts.baseUrl ?? envBase ?? defaults[provider].base).replace(/\/+$/, "");
  const model = opts.model ?? envModel ?? defaults[provider].model ?? "";
  const endpoint = provider === "anthropic" ? `${baseUrl}/messages` : `${baseUrl}/chat/completions`;

  let disabledReason: string | null = null;
  if (!apiKey) disabledReason = "AI_SUMMARY_API_KEY is not configured.";
  else if (!model) disabledReason = `AI_SUMMARY_MODEL is required for provider "${provider}".`;

  const publicProvider: Interpretation["provider"] = provider === "confidential_gateway" ? "confidential_ai" : provider;

  async function complete(system: string, user: string, callOpts: { maxTokens?: number } = {}): Promise<ChatModelResult> {
    if (disabledReason) throw new Error(`AI summary requested but ${disabledReason}`);
    const maxTokens = callOpts.maxTokens ?? 350;
    const inputHash = hashModelInput({ provider: publicProvider, model, system, user });

    let res: Response;
    if (provider === "anthropic") {
      res = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "x-api-key": apiKey as string,
          "anthropic-version": ANTHROPIC_API_VERSION,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          temperature: 0.1,
          system,
          messages: [{ role: "user", content: user }],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } else {
      res = await fetchImpl(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          temperature: 0.1,
          stream: false,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    }

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`AI summary provider HTTP ${res.status}: ${errBody.slice(0, 200)}`);
    }

    let text: string | undefined;
    let responseId: string | undefined;
    if (provider === "anthropic") {
      const json = (await res.json()) as { id?: string; content?: { type?: string; text?: string }[] };
      responseId = json.id;
      text = json.content
        ?.filter((c) => c.type === undefined || c.type === "text")
        .map((c) => c.text ?? "")
        .join("")
        .trim();
    } else {
      const json = (await res.json()) as { id?: string; choices?: { message?: { content?: string } }[] };
      responseId = json.id;
      text = json.choices?.[0]?.message?.content?.trim();
    }
    if (!text) throw new Error("AI summary provider returned an empty completion.");

    const base = {
      provider: publicProvider,
      model,
      text,
      input_hash: inputHash,
      text_hash: hashModelText(text),
      generated_at: new Date().toISOString(),
    };

    if (provider !== "confidential_gateway") {
      return {
        ...base,
        receipt_id: responseId ?? null,
        receipt_url: null,
        attestation_url: null,
        privacy_note: `Not run in an attested enclave. ${HASH_NOTE}`,
      };
    }

    const receiptId = res.headers.get(RECEIPT_HEADER);
    const receiptUrl = res.headers.get(RECEIPT_URL_HEADER) ?? (receiptId ? `${baseUrl}/private/receipts/${receiptId}` : null);
    const attestationUrl = res.headers.get(ATTESTATION_HEADER) ?? `${baseUrl}/private/attestation?model=${encodeURIComponent(model)}`;
    const toolsHeader = res.headers.get(TOOLS_HEADER);
    const toolsUsed = toolsHeader ? toolsHeader.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
    return {
      ...base,
      receipt_id: receiptId ?? responseId ?? null,
      receipt_url: receiptUrl,
      attestation_url: attestationUrl,
      tools_used: toolsUsed,
      privacy_note:
        model === DEFAULT_AI_SUMMARY_MODEL
          ? `Executed in an attested confidential GPU enclave (Intel TDX + NVIDIA CC). Plain calls transit the inference gateway in memory (not stored, not end-to-end encrypted yet). The receipt proves enclave execution over hashed payloads, not factual correctness. ${HASH_NOTE}`
          : `Executed in a confidential GPU enclave. The receipt proves enclave execution over hashed payloads, not factual correctness. ${HASH_NOTE}`,
    };
  }

  return {
    provider,
    enabled: disabledReason === null,
    model,
    endpoint,
    disabledReason,
    complete,
  };
}

const SYSTEM_PROMPT = `You are explaining a deterministic, evidence-backed financial asset state package for a software agent or developer.
Strict rules:
- Use ONLY the facts, observations, derivations, and signals provided in the JSON input. Never invent prices, timestamps, or trading availability.
- Highlight session context, any stale/missing/unrecognized/conflicting signals, corporate-action notices, and basis caveats.
- State uncertainty explicitly when fields are null, missing, or unverified.
- Never give financial advice or recommend buying, selling, or holding any asset.
- Keep the explanation concise (3-5 sentences, plain factual prose).`;

export class AiSummaryInterpreter implements InterpreterAdapter {
  readonly provider: AiSummaryProvider;
  readonly model: string;
  readonly enabled: boolean;
  readonly endpoint: string;
  readonly chat: ChatModel;

  constructor(opts: AiSummaryOptions = {}) {
    this.chat = createChatModel(opts);
    this.provider = this.chat.provider;
    this.model = this.chat.model;
    this.enabled = this.chat.enabled;
    this.endpoint = this.chat.endpoint;
  }

  async explain(evidence: UnsignedAssetStateEvidence): Promise<Interpretation> {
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

    const result = await this.chat.complete(
      SYSTEM_PROMPT,
      `Summarize this deterministic evidence package:\n${JSON.stringify(compactInput)}`,
    );
    return { labelled: "model_interpretation", ...result };
  }
}
