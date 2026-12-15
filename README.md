# NortAI (`nortai`)

A **read-only, session-aware, agent-readable proof and signal layer** for tokenized financial assets, starting with **Stock Tokens on Robinhood Chain (chain ID 4663)** and optional **verifiable AI summaries** (a model running in a confidential GPU enclave, returning a signed inference receipt).

Answers one question cleanly:
> *What is the current, evidence-backed state of this Stock Token, in this session, according to these sources — and can another agent inspect how that answer was produced?*

---

## Rug check (any token)

Paste a contract address (or search a name) on the home page or the `/check` page and the council checks it, on **Solana, Base, Ethereum and BNB Chain**, from CoinGecko's on-chain data:

| Agent | Checks |
|---|---|
| Safety | Mint authority, freeze authority, honeypot flag, how much the creator holds and whether the creator's wallet sold in recent trades, top-10 holder share, holder count, socials, GeckoTerminal trust score |
| Liquidity | Pool liquidity, liquidity against the token's value, still on a launchpad |
| Market | Pool age (most rugs happen in the first hours), sell pressure, a crash in the last hour |
| Price | 24h move (context only) |

nortAI turns this into a **0-100 safety score** (low, some or high risk) with every reason and its points. A honeypot, or a creator who can both print and freeze, is always high risk; a token with almost no safety data can never score as low risk. The rules are fixed ([src/markets/token-check.ts](src/markets/token-check.ts)). With an AI model set, nortAI also explains the result in plain words, labelled and hashed. A low-risk score only means none of the checked warning signs showed up.

Watched tokens and recent checks are kept in the visitor's browser. On each visit the watched tokens are re-checked and flagged when their risk went up. A check opens on its own page and can be shared as a link: `/check?t=solana:<address>`.

- `GET /v1/tokens/:network/:address[?ai=false]`, `GET /v1/tokens/:address` (guesses the network), `GET /v1/tokens/search?q=bonk`, `GET /v1/tokens/rules`
- MCP tools: `check_token`, `search_tokens`, `get_market_radar`

## Production setup

| Setting | Why |
|---|---|
| `COINGECKO_API_KEY` (and `COINGECKO_API_PLAN=demo` for a Demo key) | All market data. On a Demo key, gainers and losers are worked out from the top 250 coins. |
| `EVIDENCE_SIGNER_KEY` | The EIP-712 signing key. Without it a temporary key is made at every start, so signatures can't be tied to nortAI over time. Make one with `npm run keygen` on your own computer and add it in Vercel → Settings → Environment Variables. |
| Redis (`KV_REST_API_URL` + `KV_REST_API_TOKEN`, or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) | Keeps council runs and the record's chain for 30 days across restarts, and shares the radar and token checks between server instances for a minute so CoinGecko is called less. In Vercel, add a Redis database (Upstash) from the Marketplace; it sets these for you. Without it, everything is in memory. |
| `SOLANA_ANCHOR_KEY` (+ `SOLANA_ANCHOR_CLUSTER`, `SOLANA_ANCHOR_RPC_URL`) | Optional. Writes each council run's head hash to Solana in a Memo transaction, and verify then checks it there. Make a wallet with `npm run keygen:solana` on your own computer, send it about 0.01 SOL (each anchor costs about 0.000006 SOL), and add the secret in Vercel. `SOLANA_ANCHOR_CLUSTER=devnet` uses devnet instead of mainnet. |
| `JUPITER_API_KEY` (or `JUPITER_QUOTE_URL`) | Optional. The pre-trade guardrail asks Jupiter's free quote API for each trade's real price impact; a key gives higher limits. Without a reachable quote it falls back to a pool-depth estimate and says so. |
| `AI_SUMMARY_API_KEY` (+ `AI_SUMMARY_PROVIDER`, `AI_SUMMARY_MODEL`) | Optional. Lets nortAI explain the brief, the council and token checks in plain words. |

`GET /v1/health` shows `signer_persistent` and `storage`. When CoinGecko errors or rate-limits, nortAI retries once and then serves its last good copy for up to 30 minutes, marked `stale`.

## Market radar

Beyond stock tokens, the home page shows what moves across crypto, all from CoinGecko:

- **Top gainers and losers** among the top 1,000 coins, and the **largest meme coins** with 7-day sparklines. Press a coin for hourly candles.
- **Hot Solana pools** drawn as tanks: the level is the pool's liquidity, bubbles are buys, drops are sells, and the colour turns amber or red when 24h volume is 15× or 60× the pool. Press a pool for hourly candles with volume and its live trades.
- **nortAI's brief**: the price, liquidity and market agents each say what they see, and the super agent gives one overall mood. The brief is fixed rules ([src/markets/radar.ts](src/markets/radar.ts)), so the same data always gives the same brief. With an AI model configured it is also rewritten in plain words, labelled and hashed.

Endpoints: `GET /v1/markets`, `GET /v1/markets/rules`, `GET /v1/markets/pools/:address/trades`, `GET /v1/markets/pools/:address/candles`, `GET /v1/markets/coins/:id/candles`.

## Agent council (CoinGecko Long Tail, agent track)

The home page is a **stock token council**: four specialist agents and a super agent that check tokenized stocks on **Solana (xStocks)** first, and on **Robinhood Chain** when asked (`venues=solana,robinhood_chain`).

| Agent | Reads | Checks |
|---|---|---|
| Price | CoinGecko on-chain token prices and last trade (`/onchain/simple/networks/solana/token_price`), category markets | Price age; per-share gap between chains |
| Peg | Token price vs nortAI's signed real-stock price | Gap to one share, softened when the stock market is closed |
| Liquidity | Pool reserves and 24h volume (CoinGecko on-chain) | Thin pools or low volume |
| Market | nortAI session clocks, halts, corporate actions | Whether the market is open, halted or mid split/dividend |
| Super | All findings | One plain verdict per token, plus an optional AI summary |

The agents are fixed rules ([src/council](src/council)), so the same inputs always give the same finding. Every input, finding, verdict and summary is a hash-linked entry; the run's head hash is signed with EIP-712 (`CouncilAttestation`), and each run links to the previous one. `POST /v1/council/verify` re-checks every hash and the signature, then re-runs all five agents from the logged inputs.

- `GET /v1/council?symbols=NVDA,TSLA&venues=solana,robinhood_chain&summary=false&fresh=true`
- `GET /v1/council/status`, `GET /v1/council/latest`, `GET /v1/council/runs/:id`, `POST /v1/council/verify`
- MCP tools: `run_stock_token_council`, `verify_council_run`

Set `COINGECKO_API_KEY` (and `COINGECKO_API_PLAN=demo` for a Demo key). The key is only ever sent as a request header.

The Robinhood Chain pages (Explorer, Alerts, Verify, Developers) have been taken off the website for now and will be integrated again later; the API endpoints below still work.

## Architecture

Every response (`agent-evidence/asset-state@0.1`) strictly separates four layers:

1. **`observations`** — raw facts as collected, each with its source provenance, observation timestamp, source timestamp, raw HTTP body `keccak256` hash, or single-block Multicall3 anchor (`block.number` + `block.hash`).
2. **`derivations`** — deterministic exact BigInt (`1e18` fixed-point) transformations over `observations` (e.g., normalising raw underlying-equity `bid/ask` by `uiMultiplier()` before comparing with Chainlink's multiplier-adjusted Total Return Value).
3. **`signals`** — deterministic rule evaluations (`identity_check`, `session_availability`, `data_freshness`, `source_agreement`, `corporate_action_context`, `infrastructure_health`) with explicit input IDs, rules, thresholds, and `rules_version`.
4. **`interpretation`** — optional plain-English LLM summary run in an attested confidential GPU enclave, strictly labelled `model_interpretation` with receipt ID, attestation URL, and privacy boundary notes. Never mixed into observations or signals.

The `agent_session` slot carries Phase 2 stateful agent sessions (saved watchlists, change cursors, hash-chained transcripts; see [Agent Sessions](#agent-sessions-phase-2)). It stays `null` for stateless calls. x402 payments are still planned.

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
npm test            # unit tests + fault-injection, gating, alert & agent-session suites
npm run smoke       # live mainnet check across all 36 Chainlink-fed Stock Tokens
```

### Run the website & REST API

```bash
npm run dev         # Next.js site (/) + REST API at /v1/*
npm run api         # optional: the REST API alone on a standalone Hono server (GET / returns an API index)
```

Pages:
- `/` — the agent council: nortAI's brief, gainers, losers and meme coins, hot Solana pools, and the stock token council

Endpoints:
- `GET /v1/health`
- `GET /v1/session[?at=ISO8601]`
- `GET /v1/assets[?with_feeds=true]`
- `GET /v1/assets/:symbolOrAddress/state[?explain=true]`
- `GET /v1/assets/states?symbols=NVDA,GOOGL,TSLA` (or `?with_feeds=true`, capped by hold-to-access tier)
- `GET /v1/alerts[?severity=warning&symbol=GOOGL&scan=true]` (proof-linked alerts with X & Telegram formatting)
- `POST /v1/verify`
- `GET /v1/tiers` · `POST /v1/auth/nonce` · `POST /v1/auth/verify` (non-custodial hold-to-access wallet auth via live `balanceOf()`)
- `POST /v1/agent-sessions` · `GET|DELETE /v1/agent-sessions/:id` · `PUT|PATCH /v1/agent-sessions/:id/watchlist` · `GET /v1/agent-sessions/:id/states[?only_changed=true]` · `GET /v1/agent-sessions/:id/transcript` · `GET /v1/agent-sessions/:id/export` · `POST /v1/agent-sessions/import` · `POST /v1/agent-sessions/verify` (see [Agent Sessions](#agent-sessions-phase-2))
- `GET /openapi.json` · `GET /llms.txt`

### Run the MCP Server (stdio)

```bash
npm run mcp
```

Tools: `get_market_session`, `list_stock_tokens`, `get_asset_state`, `verify_evidence`, `get_alerts`, plus agent sessions: `create_agent_session`, `update_agent_watchlist`, `get_agent_session_states`, `get_agent_session_transcript`, `export_agent_session`, `import_agent_session`, `verify_agent_session`.

### Agent Sessions (Phase 2)

A saved session gives an agent a watchlist it can re-read in one call, tells it what changed since its last read, and leaves a tamper-evident record of everything it was served.

```bash
# 1. Create a session (watchlist capped by tier: 5 free, 40 holder, 250 builder). The key is shown once.
curl -X POST localhost:3000/v1/agent-sessions -H 'content-type: application/json' \
  -d '{"watchlist":["NVDA","GOOGL","TSLA"],"label":"my-agent"}'

# 2. Read every watchlist asset. Each item has a signed evidence package and a transcript entry.
curl localhost:3000/v1/agent-sessions/as_.../states?only_changed=true -H 'x-agent-session-key: nsk_...'

# 3. Save it, restore it later (or on another instance), and verify it offline.
curl localhost:3000/v1/agent-sessions/as_.../export -H 'x-agent-session-key: nsk_...' > session.json
curl -X POST localhost:3000/v1/agent-sessions/import -H 'content-type: application/json' -d @session.json
curl -X POST localhost:3000/v1/agent-sessions/verify -H 'content-type: application/json' -d @session.json
```

How it fits the proof model:

- **Bound packages.** Before a package is sealed, its `agent_session` slot is set to `{ id, seq, prev_hash }`, so the RFC 8785 hash and EIP-712 signature commit to the package's position in the session.
- **Hash-chained transcript.** Each read appends an entry whose `entry_hash` (keccak256 over canonical JSON) commits to the session id, `seq`, `prev_hash`, asset, the package's `content_hash`, signer, `checked_at`, a signal fingerprint and the `changed` flag. The next entry's `prev_hash` is that hash.
- **Change cursors.** The signal fingerprint is the hash of every signal's `(id, status, severity)`. `changed` is true on an asset's first read or when its fingerprint differs from its previous read, so `?only_changed=true` returns only assets whose signals moved (every read is still recorded).
- **Saved sessions.** Sessions live in memory on the instance (idle expiry 7 days, 10,000 sessions, last 2,000 transcript entries each). An export holds the watchlist and transcript but never the key; import re-verifies the whole chain, keeps the session id, and issues a fresh key, so a session can survive restarts or move between serverless instances.
- **Keys.** The session key goes in `X-Agent-Session-Key`. Only its SHA-256 is stored. A wrong key and a missing session both return 404.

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
| `PORT` | No | `3000` | Standalone API server port (`npm run api`) |
| `ROBINHOOD_RPC_URL` | No | `https://rpc.mainnet.chain.robinhood.com` | Robinhood Chain (4663) JSON-RPC (use an archive RPC like Alchemy for production) |
| `EVIDENCE_SIGNER_KEY` | No | Ephemeral dev key | `0x`-prefixed 32-byte private key for EIP-712 attestations |
| `SOLANA_ANCHOR_KEY` | No | Off | Funded Solana wallet (base58 secret or JSON byte array) that writes each council run's head hash to Solana |
| `SOLANA_ANCHOR_CLUSTER` | No | `mainnet-beta` | `mainnet-beta` or `devnet` |
| `SOLANA_ANCHOR_RPC_URL` | No | `SOLANA_RPC_URL`, else the public RPC | Solana RPC used to send and look up anchors |
| `UTILITY_TOKEN_ADDRESS` | No | Pre-launch (`null`) | ERC-20 utility token contract on Robinhood Chain (4663) to activate hold-to-access `Holder` / `Builder` tiers |
| `UTILITY_TOKEN_SYMBOL` | No | `NORT` | Display symbol for the utility token in `/v1/tiers` and the Explorer |
| `HOLDER_TIER_MIN_TOKENS` | No | `10000` | Minimum whole-token balance for `Holder` tier |
| `BUILDER_TIER_MIN_TOKENS` | No | `100000` | Minimum whole-token balance for `Builder` tier |
| `AUTH_SECRET` | No | Random per boot | HMAC-SHA256 secret for signing wallet auth bearer tokens |
| `SEQUENCER_UPTIME_FEED` | No | Unconfigured | Optional Chainlink L2 Sequencer Uptime Feed proxy address when published for chain 4663 |
| `AI_SUMMARY_PROVIDER` | No | `openai_compatible` | `openai_compatible`, `anthropic` or `confidential_gateway` (signed enclave receipts) |
| `AI_SUMMARY_API_KEY` | No | Disabled | Enables `?explain=true` / `include_interpretation` and the council's AI summary |
| `AI_SUMMARY_BASE_URL` | No | Provider default | Base URL for the chosen provider |
| `AI_SUMMARY_MODEL` | No | `gpt-4o-mini` (openai_compatible) | Model ID; required for `anthropic` |
| `COINGECKO_API_KEY` | For the council | Disabled | CoinGecko key the council agents read prices, pools and volume with |
| `COINGECKO_API_PLAN` | No | `pro` | `pro` (Analyst and up, pro-api.coingecko.com) or `demo` |

See [NortAI_Architecture_Utility_and_Verifiable_AI_Roadmap.docx](docs/NortAI_Architecture_Utility_and_Verifiable_AI_Roadmap.docx) for the full architecture, user adoption, utility token design, and 4-stage verifiable AI roadmap.

---

## Deploying to Vercel

The site is a Next.js app ([vercel.json](vercel.json) sets `"framework": "nextjs"` and region `iad1`). The REST API is served by the same deployment through the catch-all route in [src/app/v1/[[...route]]/route.ts](src/app/v1/[[...route]]/route.ts).

1. Push this repository to GitHub and import it at [vercel.com/new](https://vercel.com/new).
2. Add persistent Environment Variables in Vercel Project Settings (see [.env.example](.env.example)):
   - `EVIDENCE_SIGNER_KEY` — persistent `0x` 32-byte private key so every serverless instance signs with the same EIP-712 signer address.
   - `AUTH_SECRET` — persistent random secret for verifying wallet-auth bearer tokens across instances.
   - `COINGECKO_API_KEY` for the agent council.
   - *(Optional)* `SOLANA_ANCHOR_KEY` — a funded Solana wallet (`npm run keygen:solana`) that anchors each council run on Solana.
   - *(Optional later)* `UTILITY_TOKEN_ADDRESS`, `ROBINHOOD_RPC_URL`, `AI_SUMMARY_PROVIDER` + `AI_SUMMARY_API_KEY`.
3. Deploy — the pages above are served by Next.js and `/v1/*` serves the CORS-enabled REST API.

[src/index.ts](src/index.ts) still exports a plain Hono app for running the API on other hosts; Vercel doesn't use it.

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
- **AI summary receipts.** A signed inference receipt attests enclave execution over hashed payloads, not factual correctness. Plain calls transit the inference gateway in memory (not stored, not end-to-end encrypted yet).
