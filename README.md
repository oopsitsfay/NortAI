# NortAI

**A council of agents that checks stock tokens on Solana against the real stock, before you or your agent trade, and signs every answer into a record anyone can re-check.**

Live: [nortai.vercel.app](https://nortai.vercel.app) · Built on CoinGecko market and on-chain data · Records anchored on Solana

A tokenized stock should track one real share. On Solana it often doesn't: tokens trade all weekend while the real market is closed, and many sit in thin pools. An agent trading blind can't tell. NortAI asks four questions for every token, gives one plain verdict, checks a trade's size against the pools before any money moves, and keeps a signed, hash-chained record that anyone can verify and re-run.

---

## What it does

| | |
|---|---|
| **Stock token council** | Four agents (Price, Peg, Liquidity, Market) check each of the 100+ stock tokens live on Solana, and nortAI turns their findings into one verdict: checks out, needs care or fails checks. |
| **Pre-trade guardrail** | Before a trade, an agent sends the token, side and size. The council runs fresh, gets the price impact for that exact size from Jupiter, and answers **allow**, **caution** or **block**, with reasons. |
| **Proof** | Every input, finding, verdict and trade check is a hash-linked entry. The run is signed (EIP-712), its head hash is written to Solana in a Memo transaction, and `verify` re-checks every hash and the signature, then re-runs the agents and the guardrail. |
| **For agents** | Everything is a REST call or an MCP tool: `run_stock_token_council`, `check_trade`, `verify_council_run`, `list_solana_stock_tokens` and more. |
| **Also** | A market radar, a rug check for any token on Solana, Base, Ethereum and BNB Chain, a chat with the agents, and watch agents that scan your wallet for rug signs. |

Pages: `/` (radar and stock token council) · `/check` (rug check) · `/chat` (ask the council) · `/agent` (your watch agent)

---

## The stock token council

| Agent | Reads | Checks |
|---|---|---|
| Price | CoinGecko on-chain token prices and last trade | Price age; per-share gap between chains |
| Peg | Token price vs nortAI's signed real-stock price | Gap to one share, softened when the stock market is closed |
| Liquidity | Pool reserves and 24h volume (CoinGecko on-chain) | Thin pools or low volume |
| Market | nortAI session clocks, halts, corporate actions | Whether the market is open, halted or mid split/dividend |
| nortAI (super agent) | All findings | One plain verdict per token, plus an optional AI summary |

The agents are fixed rules ([src/council](src/council)), so the same inputs always give the same finding. The council covers **Solana (xStocks)** by default, and **Robinhood Chain** when asked (`venues=solana,robinhood_chain`). The token list comes live from CoinGecko, so new listings show up without a code change.

- `GET /v1/council?symbols=NVDA,TSLA&venues=solana&summary=false&fresh=true`
- `GET /v1/council/tokens` (every stock token on Solana), `GET /v1/council/status`, `GET /v1/council/latest`, `GET /v1/council/runs/:id`
- MCP tools: `run_stock_token_council`, `list_solana_stock_tokens`

## Pre-trade guardrail

```bash
curl -X POST https://nortai.vercel.app/v1/council/check-trade \
  -H 'content-type: application/json' \
  -d '{"symbol":"MRVLx","side":"buy","amount_usd":10000}'
# → { "action": "block", "line": "Block: …", "reasons": [...], "estimate": { "price_impact_pct": 86.19, "price_impact_source": "jupiter" | "pool_estimate", ... }, ... }
```

The guardrail runs the council for that one token, then applies fixed rules ([src/council/trade-gate.ts](src/council/trade-gate.ts), `trade-gate@1.1.0`):

- **Price impact** from Jupiter's quote for the exact size (buys: USDC in; sells: USDC out). Caution at 1%, block at 3%. If Jupiter can't be reached, it falls back to an estimate from pool depth and says so.
- **Size against volume:** caution when the trade is 25% or more of the token's 24h volume.
- **The council's verdict:** a token that fails checks is blocked.

The check is logged as a `trade_check` entry in the run's record, with the intent and the quote, so `verify` can recompute it. Also `GET /v1/council/check-trade?symbol=…&side=…&amount_usd=…` and the MCP tool `check_trade`.

## Proof: signed, chained, anchored

- Each run is a chain of entries (`run_header`, inputs, each agent's findings, verdicts, trade checks), each hashed with keccak256 over canonical JSON and linked to the one before. Each run also links to the previous run.
- The head hash is signed with EIP-712 (`CouncilAttestation`) by `EVIDENCE_SIGNER_KEY`.
- With `SOLANA_ANCHOR_KEY` set, the head hash is written to Solana in one Memo transaction per run: `nortai:council:v1 run=<id> head=<head_hash>`.
- `POST /v1/council/verify` (MCP: `verify_council_run`) runs 13 checks: payload and entry hashes, chain links, head hash, that findings, decisions, summary and header match the record, recomputed findings and decisions, the trade check against the record and recomputed, and the signature. If the run was anchored, it also reads the memo back from Solana.

A signature proves the record came from nortAI's key and hasn't changed. It does not prove the data was right; re-running the agents shows the verdict follows from the logged inputs.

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

## Market radar

Beyond stock tokens, the home page shows what moves across crypto, all from CoinGecko:

- **Top gainers and losers** among the top 1,000 coins, and the **largest meme coins** with 7-day sparklines. Press a coin for hourly candles.
- **Hot Solana pools** drawn as tanks: the level is the pool's liquidity, bubbles are buys, drops are sells, and the colour turns amber or red when 24h volume is 15× or 60× the pool. Press a pool for hourly candles with volume and its live trades.
- **nortAI's brief**: the price, liquidity and market agents each say what they see, and the super agent gives one overall mood. The brief is fixed rules ([src/markets/radar.ts](src/markets/radar.ts)), so the same data always gives the same brief. With an AI model configured it is also rewritten in plain words, labelled and hashed.

Endpoints: `GET /v1/markets`, `GET /v1/markets/rules`, `GET /v1/markets/pools/:address/trades`, `GET /v1/markets/pools/:address/candles`, `GET /v1/markets/coins/:id/candles`.

## Chat and watch agents

- **`/chat`**: paste a contract or name a token and the agents answer, with rug checks, holders, creator sells, charts, gainers, losers and hot pools. `POST /v1/chat`; MCP tool `ask_nortai`.
- **`/agent`**: sign in with Privy, give your watch agent your Solana wallets, and it checks every token you hold and alerts you when the dev sells, liquidity is pulled or the risk goes up. Without sign-in it runs locally in the browser. `GET|PUT|DELETE /v1/me/agent`, `POST /v1/me/agent/scan`, `POST /v1/wallet/scan`. A daily Vercel cron (`/v1/agents/cron`, protected by `CRON_SECRET`) scans agents that are due.

---

## Quickstart

```bash
npm install
npm run dev         # site at http://localhost:3000 and the REST API at /v1/*
npm run typecheck
npm test
```

Set at least `COINGECKO_API_KEY` (and `COINGECKO_API_PLAN=demo` for a Demo key). Copy [.env.example](.env.example) to `.env.local` for the rest.

```bash
npm run mcp         # MCP server over stdio
npm run api         # the REST API alone on a standalone Hono server
npm run keygen      # make an EVIDENCE_SIGNER_KEY (run it on your own computer)
npm run keygen:solana  # make a Solana wallet for SOLANA_ANCHOR_KEY (run it on your own computer)
```

Never commit or share a private key. Put keys only in Vercel's Environment Variables or your local `.env.local`.

## Configuration

| Setting | Needed | What it does |
|---|---|---|
| `COINGECKO_API_KEY`, `COINGECKO_API_PLAN` | Yes | All market data. `pro` (default, pro-api.coingecko.com) or `demo`. The key is only sent as a request header. When CoinGecko errors or rate-limits, nortAI retries once, then serves its last good copy for up to 30 minutes, marked `stale`. |
| `EVIDENCE_SIGNER_KEY` | For production | The EIP-712 signing key. Without it a temporary key is made at every start, so signatures can't be tied to nortAI over time. |
| Redis: `KV_REST_API_URL` + `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) | For production | Keeps runs and records for 30 days and shares caches between server instances. On Vercel, add Upstash Redis from the Marketplace. Without it, everything is in memory. |
| `SOLANA_ANCHOR_KEY` (+ `SOLANA_ANCHOR_CLUSTER`, `SOLANA_ANCHOR_RPC_URL`) | Optional | Anchors each run's head hash on Solana. Fund the wallet with about 0.01 SOL; each anchor costs about 0.000006 SOL. `SOLANA_ANCHOR_CLUSTER=devnet` uses devnet. At most one anchor every 20 seconds per server. |
| `JUPITER_API_KEY` (or `JUPITER_QUOTE_URL`) | Optional | Higher limits for the guardrail's Jupiter quotes. |
| `PRIVY_APP_ID` / `NEXT_PUBLIC_PRIVY_APP_ID` | For `/agent` sign-in | Privy app id; no secret is needed. Never put a Privy app secret in a `NEXT_PUBLIC_` variable. |
| `CRON_SECRET` | For scheduled scans | Protects `/v1/agents/cron`. |
| `AI_SUMMARY_API_KEY` (+ `AI_SUMMARY_PROVIDER`, `AI_SUMMARY_MODEL`, `AI_SUMMARY_BASE_URL`) | Optional | Plain-words summaries, always labelled and hashed. Providers: `openai_compatible` (default model `gpt-4o-mini`), `anthropic`, `confidential_gateway`. |
| `AUTH_SECRET` | Optional | Persistent secret for wallet-auth tokens on the Robinhood Chain API. |
| `ROBINHOOD_RPC_URL`, `SEQUENCER_UPTIME_FEED`, `UTILITY_TOKEN_*`, `*_TIER_MIN_TOKENS` | Optional | The Robinhood Chain evidence layer (below). |

`GET /v1/health` shows `signer_persistent` and `storage`.

## Deploying to Vercel

The site is a Next.js app ([vercel.json](vercel.json) sets the framework, region `iad1` and the daily agent cron). The REST API is served by the same deployment through [src/app/v1/[[...route]]/route.ts](src/app/v1/[[...route]]/route.ts).

1. Import the repository at [vercel.com/new](https://vercel.com/new).
2. Add `COINGECKO_API_KEY` and `EVIDENCE_SIGNER_KEY`, and a Redis database from the Marketplace.
3. Optional: `SOLANA_ANCHOR_KEY`, `PRIVY_APP_ID`, `CRON_SECRET`, `AI_SUMMARY_API_KEY`.
4. Deploy. `/v1/*` serves the CORS-enabled REST API; `/openapi.json` and `/llms.txt` describe it.

## Films

[video/](video) holds two Remotion films in NortAI's brand, with an ElevenLabs voiceover: a brand film (about 1:13) and a product demo (about 1:54). Scripts and scene timings are in [video/scripts/voiceover.md](video/scripts/voiceover.md).

```bash
cd video && npm install && npm run render   # writes out/NortAI_Brand_Film.mp4 and out/NortAI_Demo_Film.mp4
```

---

## Robinhood Chain evidence layer

NortAI started as a read-only, session-aware evidence layer for **Stock Tokens on Robinhood Chain (chain ID 4663)**. Its pages are off the website for now, but the API and MCP tools still work:

- `GET /v1/session[?at=ISO8601]`, `GET /v1/assets[?with_feeds=true]`, `GET /v1/assets/:symbolOrAddress/state[?explain=true]`, `GET /v1/assets/states?symbols=NVDA,GOOGL`
- `GET /v1/alerts`, `POST /v1/verify`, `GET /v1/tiers`, `POST /v1/auth/nonce`, `POST /v1/auth/verify`
- Agent sessions: `POST /v1/agent-sessions` and the routes below
- MCP tools: `get_market_session`, `list_stock_tokens`, `get_asset_state`, `verify_evidence`, `get_alerts`, and the agent-session tools
- `npm run smoke` checks all 36 Chainlink-fed Stock Tokens on mainnet.

### Architecture

Every response (`agent-evidence/asset-state@0.1`) strictly separates four layers:

1. **`observations`** — raw facts as collected, each with its source provenance, observation timestamp, source timestamp, raw HTTP body `keccak256` hash, or single-block Multicall3 anchor (`block.number` + `block.hash`).
2. **`derivations`** — deterministic exact BigInt (`1e18` fixed-point) transformations over `observations` (e.g., normalising raw underlying-equity `bid/ask` by `uiMultiplier()` before comparing with Chainlink's multiplier-adjusted Total Return Value).
3. **`signals`** — deterministic rule evaluations (`identity_check`, `session_availability`, `data_freshness`, `source_agreement`, `corporate_action_context`, `infrastructure_health`) with explicit input IDs, rules, thresholds, and `rules_version`.
4. **`interpretation`** — optional plain-English LLM summary run in an attested confidential GPU enclave, strictly labelled `model_interpretation` with receipt ID, attestation URL, and privacy boundary notes. Never mixed into observations or signals.

The `agent_session` slot carries Phase 2 stateful agent sessions (saved watchlists, change cursors, hash-chained transcripts; see [Agent Sessions](#agent-sessions)). It stays `null` for stateless calls. x402 payments are still planned.

#### Documented Session Clocks

Three independent clocks are tracked without conflating them:

- **`end_user_clock` (`robinhood_end_user`)** — Regular `09:30–16:00 ET` (half-days `13:00`), Extended `07:00–09:30` & `16:00–20:00 ET` (half-days `17:00`; fractional after-hours cutoff `19:30`), Overnight `20:00–07:00 ET` Sun–Fri before a trading day.
- **`oracle_24_5_clock` (`chainlink_24_5_feed`)** — Chainlink's 24/5 schedule (`04:00–09:30` pre-market, `09:30–16:00` regular, `16:00–20:00` post-market, `20:00–04:00` overnight).
- **`tokenization_window`** — Primary mint/burn window (`Mon 02:00 – Sat 02:00 Europe/Paris`, CET/CEST), kept strictly separate from end-user tradability.

Computed deterministically from documented Robinhood Help Center rules, Chainlink tokenized-equity docs, and the NYSE 2026–2027 holiday/early-close calendar. Dates outside calendar coverage resolve to `unknown`.

### Agent Sessions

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

### Standalone proof verification

Verify any exported evidence package without trusting the API server:

```bash
# Offline: checks RFC 8785 keccak256 hash, EIP-712 signature, and bit-for-bit deterministic rule recomputation
npm run verify -- package.json

# With live Robinhood Chain block-hash + historical Multicall3 state re-read
npm run verify -- package.json --onchain --expected-signer 0x...
```

### X & Telegram alert bot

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

## Boundaries

- **Read-only, not financial advice.** No custody, no transaction signing for users, no buy or sell recommendations. The guardrail flags risk; it doesn't trade.
- **Integrity is not truth.** Hashes and signatures prove a record came from nortAI's key and wasn't changed. On-chain reads can be re-checked at their block; off-chain responses are recorded as the exact bytes seen (`raw_hash`).
- **Fixed rules, labelled AI.** Verdicts come from fixed, versioned rules. AI summaries are optional, labelled as model output, hashed, and never mixed into findings.
- **A low-risk result** only means none of the checked warning signs showed up.
