# NortAI (`nortai`)

A **read-only, session-aware, agent-readable proof and signal layer** for tokenized financial assets, starting with **Stock Tokens on Robinhood Chain (chain ID 4663)** and optional **OffRouter** confidential inference (`locksley-27b`).

Answers one question cleanly:
> *What is the current, evidence-backed state of this Stock Token, in this session, according to these sources — and can another agent inspect how that answer was produced?*

---

## Architecture

Every response (`agent-evidence/asset-state@0.1`) strictly separates four layers:

1. **`observations`** — raw facts as collected, each with its source provenance, observation timestamp, source timestamp, raw HTTP body `keccak256` hash, or single-block Multicall3 anchor (`block.number` + `block.hash`).
2. **`derivations`** — deterministic exact BigInt (`1e18` fixed-point) transformations over `observations` (e.g., normalising raw underlying-equity `bid/ask` by `uiMultiplier()` before comparing with Chainlink's multiplier-adjusted Total Return Value).
3. **`signals`** — deterministic rule evaluations (`identity_check`, `session_availability`, `data_freshness`, `source_agreement`, `corporate_action_context`, `infrastructure_health`) with explicit input IDs, rules, thresholds, and `rules_version`.
4. **`interpretation`** — optional LLM summary via OffRouter (`locksley-27b`), strictly labelled `model_interpretation` with receipt ID, attestation URL, and privacy boundary notes. Never mixed into observations or signals.

A reserved `agent_session: null` slot is built into the contract for Phase 2 stateful agent sessions (watchlists, cursors, hash-chained transcripts, x402 payments).

### Documented Session Clocks

Three independent clocks are tracked without conflating them:

- **`end_user_clock` (`robinhood_end_user`)** — Regular `09:30–16:00 ET` (half-days `13:00`), Extended `07:00–09:30` & `16:00–20:00 ET` (half-days `17:00`; fractional after-hours cutoff `19:30`), Overnight `20:00–07:00 ET` Sun–Fri before a trading day.
- **`oracle_24_5_clock` (`chainlink_24_5_feed`)** — Chainlink's 24/5 schedule (`04:00–09:30` pre-market, `09:30–16:00` regular, `16:00–20:00` post-market, `20:00–04:00` overnight).
- **`tokenization_window`** — Primary mint/burn window (`Mon 02:00 – Sat 02:00 Europe/Paris`, CET/CEST), kept strictly separate from end-user tradability.

Computed deterministically from documented Robinhood Help Center rules, Chainlink tokenized-equity docs, and the NYSE 2026–2027 holiday/early-close calendar. Dates outside calendar coverage resolve to `unknown`.

---

## Quickstart

```bash
npm install
npm run typecheck
npm test            # unit tests + fault-injection, gating & alert suites (35 tests)
npm run smoke       # live mainnet check across all 36 Chainlink-fed Stock Tokens
```

### Run the Live Proof Explorer & REST API

```bash
npm run dev         # serves Live Proof Explorer at / and REST API at /v1/*
```

Endpoints:
- `GET /` — **Live Stock Token Proof Explorer** web UI (session clocks, 36/212 token ledger, offline & on-chain proof verification, live Tamper Test, Alert Scanner, and Wallet Tier Sign-In)
- `GET /v1/health`
- `GET /v1/session[?at=ISO8601]`
- `GET /v1/assets[?with_feeds=true]`
- `GET /v1/assets/:symbolOrAddress/state[?explain=true]`
- `GET /v1/assets/states?symbols=NVDA,GOOGL,TSLA` (or `?with_feeds=true`, capped by hold-to-access tier)
- `GET /v1/alerts[?severity=warning&symbol=GOOGL&scan=true]` (proof-linked alerts with X & Telegram formatting)
- `POST /v1/verify`
- `GET /v1/tiers` · `POST /v1/auth/nonce` · `POST /v1/auth/verify` (non-custodial hold-to-access wallet auth via live `balanceOf()`)
- `GET /openapi.json` · `GET /llms.txt`

### Run the MCP Server (stdio)

```bash
npm run mcp
```

Tools: `get_market_session`, `list_stock_tokens`, `get_asset_state`, `verify_evidence`, `get_alerts`.

### Standalone Proof Verification

Verify any exported evidence package without trusting the API server:

```bash
# Offline: checks RFC 8785 keccak256 hash, EIP-712 signature, and bit-for-bit deterministic rule recomputation
npm run verify -- package.json

# With live Robinhood Chain block-hash + historical Multicall3 state re-read
npm run verify -- package.json --onchain --expected-signer 0x...
```

---

## Configuration

| Env var | Required | Default | Purpose |
|---|---|---|---|
| `PORT` | No | `3000` | REST + Explorer server port |
| `ROBINHOOD_RPC_URL` | No | `https://rpc.mainnet.chain.robinhood.com` | Robinhood Chain (4663) JSON-RPC (use an archive RPC like Alchemy for production) |
| `EVIDENCE_SIGNER_KEY` | No | Ephemeral dev key | `0x`-prefixed 32-byte private key for EIP-712 attestations |
| `UTILITY_TOKEN_ADDRESS` | No | Pre-launch (`null`) | ERC-20 utility token contract on Robinhood Chain (4663) to activate hold-to-access `Holder` / `Builder` tiers |
| `UTILITY_TOKEN_SYMBOL` | No | `NORT` | Display symbol for the utility token in `/v1/tiers` and the Explorer |
| `HOLDER_TIER_MIN_TOKENS` | No | `10000` | Minimum whole-token balance for `Holder` tier |
| `BUILDER_TIER_MIN_TOKENS` | No | `100000` | Minimum whole-token balance for `Builder` tier |
| `AUTH_SECRET` | No | Random per boot | HMAC-SHA256 secret for signing wallet auth bearer tokens |
| `SEQUENCER_UPTIME_FEED` | No | Unconfigured | Optional Chainlink L2 Sequencer Uptime Feed proxy address when published for chain 4663 |
| `OFFROUTER_API_KEY` | No | Disabled | Enables `?explain=true` / `include_interpretation` via OffRouter |
| `OFFROUTER_MODEL` | No | `locksley-27b` | OffRouter model ID |

See [NortAI_Architecture_Utility_and_OffRouter_Roadmap.docx](docs/NortAI_Architecture_Utility_and_OffRouter_Roadmap.docx) for the full architecture, user adoption, utility token design, and 4-stage OffRouter integration roadmap.

---

## Deploying to Vercel (Zero Config)

Vercel detects the default Hono export in [src/index.ts](src/index.ts) automatically (Node.js Fluid Compute, US East `iad1` via [vercel.json](vercel.json)):

1. Push this repository to GitHub and import it at [vercel.com/new](https://vercel.com/new).
2. Add persistent Environment Variables in Vercel Project Settings (see [.env.example](.env.example)):
   - `EVIDENCE_SIGNER_KEY` — persistent `0x` 32-byte private key so every serverless instance signs with the same EIP-712 signer address.
   - `AUTH_SECRET` — persistent random secret for verifying wallet-auth bearer tokens across instances.
   - *(Optional later)* `UTILITY_TOKEN_ADDRESS`, `ROBINHOOD_RPC_URL`, `OFFROUTER_API_KEY`.
3. Deploy — `GET /` serves the Live Proof Explorer UI and `/v1/*` serves the CORS-enabled REST API.

## X & Telegram Alert Bot

Run a live dry-run locally (no API keys required):

```bash
npm run alert-bot -- --dry-run
```

For free scheduled posting every 15 minutes on a public GitHub repo, enable [.github/workflows/alert-bot.yml](.github/workflows/alert-bot.yml) and configure repository secrets (`TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` and/or `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET`) plus repository variable `EVIDENCE_API_URL` (your deployed Vercel URL).

---

## Design System (`DESIGN.md`)

NortAI ships a canonical 9-section [`DESIGN.md`](DESIGN.md) at the repository root (following the `awesome-design-md` standard) so any AI coding or design agent stays locked to NortAI's Clean Architectural Light + Pitch-Black Obsidian Dark design language:

- **[`DESIGN.md`](DESIGN.md)** — Full visual theme, color tokens, Geist + Instrument Serif + Geist Mono hierarchy, components, layout rules, elevation, do's & don'ts, responsive guardrails, and agent prompt guide.
- **[`design-system/nortai/preview.html`](design-system/nortai/preview.html)** — Interactive Architectural Light visual specimen catalog (with Light/Dark toggle & click-to-copy tokens).
- **[`design-system/nortai/preview-dark.html`](design-system/nortai/preview-dark.html)** — Obsidian Dark visual specimen catalog.

---

## Proof & Privacy Boundaries

- **Read-only, not financial advice.** No custody, transaction signing, or buy/sell recommendations.
- **Integrity ≠ truth.** The RFC 8785 hash and EIP-712 signature prove integrity and origin from the signing key; on-chain reads are independently reproducible at the pinned block, while off-chain REST responses are attested as the exact bytes observed (`raw_hash`).
- **OffRouter receipts.** A signed OffRouter receipt attests enclave execution over hashed payloads, not factual correctness. Plain `locksley-27b` calls transit OffRouter's gateway in memory (not stored, not E2EE yet per OffRouter docs).
