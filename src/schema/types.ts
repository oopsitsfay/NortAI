// Asset-agnostic evidence schema with Stock Token specialisations.
// Strictly separates:
//   1. observations (raw facts as received, with provenance + timestamps/blocks)
//   2. derivations  (deterministic transformations computed from observations)
//   3. signals      (deterministic rule evaluations over observations + derivations + session)
//   4. interpretation (optional model output, clearly labelled and never mixed into facts)
import { z } from "zod";
import type { MarketSession, TokenizationWindow } from "../core/session";

export const SCHEMA_ID = "agent-evidence/asset-state@0.1";
export const ENGINE_VERSION = "0.1.0";

export const BlockRefSchema = z.object({
  chain_id: z.number().int(),
  number: z.string(), // decimal string (BigInt-safe in JSON)
  hash: z.string(),
  timestamp: z.string(), // ISO-8601 UTC
});
export type BlockRef = z.infer<typeof BlockRefSchema>;

export const SourceRefSchema = z.object({
  id: z.string(),
  kind: z.enum(["onchain_rpc", "offchain_rest", "feed_registry", "documented_schedule", "inference_gateway"]),
  name: z.string(),
  endpoint: z.string().optional(),
  cache_window_sec: z.number().nullable().optional(),
  raw_hash: z.string().optional(),
  observed_at: z.string(),
  source_timestamp: z.string().nullable().optional(),
});
export type SourceRef = z.infer<typeof SourceRefSchema>;

export const AssetIdentityStatusSchema = z.enum([
  "matched_to_official_asset_record",
  "not_in_official_registry",
  "ambiguous",
  "registry_unavailable",
]);
export type AssetIdentityStatus = z.infer<typeof AssetIdentityStatusSchema>;

export const AssetIdentitySchema = z.object({
  asset_class: z.literal("stock_token"),
  symbol: z.string().nullable(),
  name: z.string().nullable(),
  chain: z.string(),
  chain_id: z.number().int(),
  contract: z.string().nullable(),
  official_id: z.string().nullable(), // RHJ uid()
  isin: z.string().nullable(),
  decimals: z.number().int().nullable(),
  registry_status: z.string().nullable(), // e.g. ASSET_STATUS_ACTIVE
  status: AssetIdentityStatusSchema,
  legal_note: z.string(),
  match_details: z.string().optional(),
});
export type AssetIdentity = z.infer<typeof AssetIdentitySchema>;

export const CapabilityValueSchema = z.enum([
  "tradable",
  "untradable",
  "position_closing_only",
  "position_opening_only",
  "null_from_source",
  "blank_from_source",
  "missing",
  "unrecognized",
]);
export type CapabilityValue = z.infer<typeof CapabilityValueSchema>;

export const ParsedCapabilityFieldSchema = z.object({
  status: CapabilityValueSchema,
  raw: z.unknown(),
});
export type ParsedCapabilityField = z.infer<typeof ParsedCapabilityFieldSchema>;

export const SessionCapabilitySchema = z.object({
  whole: ParsedCapabilityFieldSchema,
  fractional: ParsedCapabilityFieldSchema,
});
export type SessionCapability = z.infer<typeof SessionCapabilitySchema>;

export const ParsedTradingCapabilitiesSchema = z.object({
  source_shape: z.enum(["nested_sessions", "flat_underlier", "missing", "unrecognized"]),
  market: SessionCapabilitySchema,
  extended: SessionCapabilitySchema,
  overnight: SessionCapabilitySchema,
  notes: z.array(z.string()),
});
export type ParsedTradingCapabilities = z.infer<typeof ParsedTradingCapabilitiesSchema>;

export const ObservationStatusSchema = z.enum(["ok", "missing", "error"]);
export type ObservationStatus = z.infer<typeof ObservationStatusSchema>;

export const ObservationSchema = z.object({
  id: z.string(),
  type: z.string(),
  status: ObservationStatusSchema,
  source_id: z.string(),
  value: z.unknown(),
  unit: z.string().nullable().optional(),
  observed_at: z.string(),
  source_timestamp: z.string().nullable().optional(),
  block: BlockRefSchema.nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  error: z.string().optional(),
});
export type Observation = z.infer<typeof ObservationSchema>;

export const DerivationSchema = z.object({
  id: z.string(),
  type: z.string(),
  status: z.enum(["ok", "insufficient_data", "invalid_input"]),
  inputs: z.array(z.string()), // observation or derivation IDs
  formula: z.string(),
  value: z.unknown(),
  unit: z.string().nullable().optional(),
  notes: z.array(z.string()).optional(),
});
export type Derivation = z.infer<typeof DerivationSchema>;

export const SignalSchema = z.object({
  id: z.string(),
  type: z.string(),
  subject: z.string(),
  status: z.string(),
  severity: z.enum(["info", "warning", "critical"]),
  inputs: z.array(z.string()),
  rule: z.string(),
  rules_version: z.string(),
  thresholds: z.record(z.string(), z.unknown()).optional(),
  details: z.record(z.string(), z.unknown()).optional(),
  explanation: z.string(),
});
export type Signal = z.infer<typeof SignalSchema>;

export const InterpretationSchema = z.object({
  labelled: z.literal("model_interpretation"),
  /** "confidential_ai" = attested enclave gateway; the others are plain model services (see adapters/ai-summary.ts). */
  provider: z.enum(["confidential_ai", "openai_compatible", "anthropic"]),
  model: z.string(),
  text: z.string(),
  /** keccak256 of the canonical {provider, model, system, user} input nortAI sent to the model. */
  input_hash: z.string().optional(),
  /** keccak256 of the exact returned text. */
  text_hash: z.string().optional(),
  receipt_id: z.string().nullable(),
  receipt_url: z.string().nullable(),
  attestation_url: z.string().nullable(),
  tools_used: z.array(z.string()).optional(),
  privacy_note: z.string(),
  generated_at: z.string(),
});
export type Interpretation = z.infer<typeof InterpretationSchema>;

export const SignatureSchema = z.object({
  scheme: z.literal("eip712"),
  domain: z.object({
    name: z.string(),
    version: z.string(),
    chainId: z.number().int(),
  }),
  signer: z.string(),
  signature: z.string(),
});
export type ProofSignature = z.infer<typeof SignatureSchema>;

export const EvidenceSchema = z.object({
  canonicalization: z.literal("rfc8785"),
  hash_algorithm: z.literal("keccak256"),
  content_hash: z.string(),
  signed_fields: z.array(z.string()),
  sources: z.array(SourceRefSchema),
  signature: SignatureSchema.nullable(),
});
export type Evidence = z.infer<typeof EvidenceSchema>;

export const ProofBoundariesSchema = z.object({
  read_only: z.literal(true),
  not_financial_advice: z.literal(true),
  integrity_not_truth: z.string(),
  onchain_reproducibility: z.string(),
  offchain_api_attestation: z.string(),
  session_schedule_authority: z.string(),
  model_interpretation_boundary: z.string(),
});
export type ProofBoundaries = z.infer<typeof ProofBoundariesSchema>;

/** Session block attached to an AssetStateEvidence package. */
export interface AssetSessionContext {
  checked_at: string;
  end_user_clock: MarketSession;
  oracle_24_5_clock: MarketSession;
  tokenization_window: TokenizationWindow;
  asset_capabilities: ParsedTradingCapabilities;
  active_session_capability: {
    session_name: MarketSession["name"];
    capability_key: MarketSession["capability_key"];
    whole: ParsedCapabilityField;
    fractional: ParsedCapabilityField;
    fractional_clock_open: boolean | null;
  };
  trading_halt: boolean | null;
  oracle_paused: boolean | null;
  transfers_paused: boolean | null;
}

/** Phase 2 stateful agent session slot: binds a package to its position in a session's hash-chained transcript. */
export interface AgentSessionSlot {
  id: string;
  seq: number;
  prev_hash: string | null;
}

/** Top-level response returned to agents and verified by standalone verifiers. */
export interface AssetStateEvidence {
  schema: typeof SCHEMA_ID;
  engine_version: typeof ENGINE_VERSION;
  query: {
    input: string;
    requested_at: string;
    include_interpretation: boolean;
  };
  asset_identity: AssetIdentity;
  session: AssetSessionContext;
  observations: Observation[];
  derivations: Derivation[];
  signals: Signal[];
  interpretation: Interpretation | null;
  /** Set when served inside an agent session (see core/agent-session.ts); null for stateless calls. */
  agent_session: AgentSessionSlot | null;
  evidence: Evidence;
  proof_boundaries: ProofBoundaries;
}
