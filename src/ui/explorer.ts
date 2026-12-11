// Semantic HTML5 shell for the Live Stock Token Proof Explorer served at GET /.
import type { EvidenceService } from "../service.js";
import { EXPLORER_CLIENT_VERSION } from "./version.js";
import { EXPLORER_JS } from "./client.js";
import { EXPLORER_CSS } from "./styles.js";

export function renderExplorerHtml(service: EvidenceService): string {
  const signer = service.signerAddress ?? "unsigned";
  const gatingMode = service.tokenGate.isActive ? "active" : "pre_launch";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Evidence Layer — Verifiable Stock Token Proof Explorer (Robinhood Chain)</title>
  <meta name="description" content="Read-only, session-aware proof and signal layer for Stock Tokens on Robinhood Chain (chain ID 4663). Inspect exact multiplier normalisation, corporate actions, live session clocks, and verify EIP-712 proofs on-chain." />
  <meta property="og:title" content="Evidence Layer — Stock Token Proof Explorer" />
  <meta property="og:description" content="Session-aware, agent-readable proof and signal layer for Stock Tokens on Robinhood Chain (4663)." />
  <meta property="og:type" content="website" />
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23162235'/%3E%3Cpath d='M9 16.5l4.8 4.8L23 11' stroke='%230d7a59' stroke-width='3.2' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,500;0,6..72,600;1,6..72,400&display=swap" rel="stylesheet" />
  <style>${EXPLORER_CSS}</style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand-lockup">
        <div class="brand-mark" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
        </div>
        <div>
          <div class="brand-title">Evidence Layer</div>
          <div class="brand-sub">Robinhood Chain (4663) · v${EXPLORER_CLIENT_VERSION}</div>
        </div>
      </div>

      <div class="topbar-right">
        <span id="live-clock-pill" class="live-clock-pill">— ET · — UTC</span>
        <nav class="nav-links" aria-label="Machine discovery links">
          <a href="/openapi.json" target="_blank" rel="noopener">openapi.json</a>
          <a href="/llms.txt" target="_blank" rel="noopener">llms.txt</a>
          <a href="/v1/health" target="_blank" rel="noopener">health</a>
        </nav>
        <span id="tier-pill" class="badge badge-neutral">tier: free (${gatingMode})</span>
        <button id="wallet-btn" type="button">Verify Wallet</button>
      </div>
    </div>
  </header>

  <main class="shell">
    <!-- Editorial Masthead & Direct Lookup -->
    <section class="hero-band">
      <div class="hero-copy">
        <h1>Verifiable state for Stock Tokens on Robinhood Chain.</h1>
        <p>Deterministic session clocks, exact 18-decimal corporate-action normalisation, and block-pinned EIP-712 proofs built for software agents, protocols, and auditors.</p>
      </div>
      <form id="lookup-form" class="quick-lookup" role="search">
        <input id="lookup-input" class="field-input" type="text" placeholder="Inspect any ticker or 0x contract…" aria-label="Inspect any ticker or contract address" />
        <button type="submit" class="btn-primary">Inspect</button>
      </form>
    </section>

    <!-- Live Documented Clocks + Visual 24h ET Session Bar -->
    <section class="clocks-card" aria-label="Documented market session clocks">
      <div class="clocks-strip">
        <div class="clock-cell">
          <div class="clock-label">Robinhood End-User Clock (ET)</div>
          <div class="clock-value-row">
            <span id="clk-eu-name" class="clock-state">—</span>
            <span id="clk-eu-cap" class="badge badge-neutral">—</span>
          </div>
          <div id="clk-eu-next" class="clock-sub">Loading documented schedule…</div>
        </div>
        <div class="clock-cell">
          <div class="clock-label">Chainlink 24/5 Oracle Clock (ET)</div>
          <div class="clock-value-row">
            <span id="clk-or-name" class="clock-state">—</span>
            <span id="clk-or-early" class="badge badge-neutral">—</span>
          </div>
          <div id="clk-or-next" class="clock-sub">Pre-market starts 04:00 ET</div>
        </div>
        <div class="clock-cell">
          <div class="clock-label">Tokenization Window (CET/CEST)</div>
          <div class="clock-value-row">
            <span id="clk-tw-name" class="clock-state">—</span>
            <span class="badge badge-neutral">AP mint/burn only</span>
          </div>
          <div id="clk-tw-sub" class="clock-sub">Mon 02:00 – Sat 02:00 Europe/Paris</div>
        </div>
      </div>

      <div class="timeline-bar-wrap">
        <div class="timeline-head">
          <span>24-Hour US Eastern Session Map (Robinhood End-User · Chainlink 24/5 pre-market opens 04:00 ET)</span>
          <span id="tl-now-label">—</span>
        </div>
        <div class="timeline-track" role="img" aria-label="24-hour ET trading session timeline">
          <div class="tl-seg tl-overnight" style="width:29.17%">Overnight (00–07)</div>
          <div class="tl-seg tl-pre" style="width:10.42%">Pre</div>
          <div class="tl-seg tl-regular" style="width:27.08%">Regular (09:30–16:00)</div>
          <div class="tl-seg tl-post" style="width:16.67%">After-Hours</div>
          <div class="tl-seg tl-overnight" style="width:16.66%">Overnight</div>
          <div id="tl-now-marker" class="tl-now-marker" style="left:0%"></div>
        </div>
        <div class="timeline-ticks">
          <span>00:00 ET</span><span>04:00 (CL)</span><span>07:00 (RH)</span><span>09:30</span><span>16:00</span><span>20:00</span><span>24:00</span>
        </div>
      </div>
    </section>

    <!-- Tabs & Quick-Jump Featured Chips -->
    <div class="nav-row">
      <div class="tabs" role="tablist">
        <button class="tab-btn active" role="tab" data-tab="explorer" id="tab-explorer">Proof Explorer</button>
        <button class="tab-btn" role="tab" data-tab="alerts" id="tab-alerts">Live Alerts</button>
        <button class="tab-btn" role="tab" data-tab="verify" id="tab-verify">Verify Any Proof</button>
        <button class="tab-btn" role="tab" data-tab="dev" id="tab-dev">Developers &amp; Utility</button>
      </div>
      <div id="featured-strip" class="featured-strip" aria-label="Featured Stock Tokens"></div>
    </div>

    <!-- TAB 1: Proof Explorer -->
    <section id="panel-explorer" class="tab-panel active">
      <div class="explorer-grid">
        <aside class="panel dir-sticky" aria-label="Official Stock Token directory">
          <div class="panel-header">
            <h2 class="panel-title">Official Stock Tokens</h2>
            <span id="dir-count" class="mono" style="font-size:11.5px;color:var(--ink-muted)">—</span>
          </div>
          <div class="dir-controls">
            <input id="search-input" class="field-input" type="search" placeholder="Filter ticker, name, or 0x… (press /)" aria-label="Filter Stock Tokens" />
            <div class="filter-row">
              <button id="filter-feeds" class="filter-btn active" type="button">Chainlink-Fed</button>
              <button id="filter-all" class="filter-btn" type="button">All Official</button>
            </div>
          </div>
          <div id="dir-list" class="dir-list">
            <div class="loading-state">Loading Robinhood Chain registry…</div>
          </div>
        </aside>

        <article class="panel" aria-label="Asset evidence dossier">
          <div id="dossier-root" class="dossier-body">
            <div class="loading-state">Loading live Stock Token evidence…</div>
          </div>
        </article>
      </div>
    </section>

    <!-- TAB 2: Live Alerts -->
    <section id="panel-alerts" class="tab-panel">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Proof-Linked Alert Feed</h2>
            <div style="font-size:12px;color:var(--ink-muted);margin-top:2px">Every alert links to a signed RFC 8785 content hash and Robinhood Chain block anchor, ready for X and Telegram bots.</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <select id="alert-sev" class="field-input" style="width:auto;padding:6px 10px" aria-label="Filter alerts by severity">
              <option value="">All severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>
            <button id="btn-scan-alerts" class="btn-primary" type="button">Run Live Scan</button>
          </div>
        </div>
        <div id="alerts-list">
          <div class="loading-state">Click "Run Live Scan" or inspect tokens in Proof Explorer to populate verifiable alerts.</div>
        </div>
      </div>
    </section>

    <!-- TAB 3: Verify Any Proof Workbench -->
    <section id="panel-verify" class="tab-panel">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Zero-Trust Proof Verifier Workbench</h2>
            <div style="font-size:12px;color:var(--ink-muted);margin-top:2px">Paste or upload any <span class="mono">agent-evidence/asset-state@0.1</span> JSON package to re-check its canonical hash, EIP-712 signature, deterministic rules, and canonical Robinhood Chain block anchor.</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button id="btn-wb-load-current" type="button">Load Current Asset</button>
            <button id="btn-wb-load-tampered" class="btn-danger-ghost" type="button">Load Tampered Copy</button>
            <label class="btn" for="wb-file" style="margin:0">Upload .json<input id="wb-file" type="file" accept=".json,application/json" style="display:none" /></label>
          </div>
        </div>
        <div class="workbench-grid">
          <div style="display:flex;flex-direction:column;gap:10px">
            <textarea id="wb-json" class="json-input" placeholder='Paste an AssetStateEvidence JSON package here, or click "Load Current Asset"…'></textarea>
            <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
              <input id="wb-signer" class="field-input" style="flex:1;min-width:220px" type="text" placeholder="Optional expected EIP-712 signer (0x…)" value="${signer !== "unsigned" ? signer : ""}" />
              <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer">
                <input id="wb-onchain" type="checkbox" checked /> Verify On-Chain Block Anchor
              </label>
              <button id="btn-wb-run" class="btn-primary" type="button">Verify Package</button>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px">
            <div id="wb-result" class="verify-box visible">
              <div class="verify-head">Ready to verify</div>
              <div style="font-size:12.5px;color:var(--ink-secondary)">Click <strong>Load Current Asset</strong> or paste any signed JSON package to run all cryptographic and deterministic rule checks live.</div>
            </div>
            <div style="font-size:12px;color:var(--ink-secondary);padding:12px 14px;border:1px solid var(--line);border-radius:6px;background:var(--surface-subtle)">
              <strong style="display:block;color:var(--ink);margin-bottom:4px">What verification checks</strong>
              1. <strong>RFC 8785 keccak256</strong> matches <span class="mono">evidence.content_hash</span>.<br/>
              2. <strong>EIP-712 signature</strong> recovers the claimed signer (and optional expected signer).<br/>
              3. <strong>Deterministic recomputation</strong> re-runs exact BigInt derivations &amp; signal rules over raw observations (catching forged signals even if re-signed).<br/>
              4. <strong>On-chain anchor</strong> re-checks canonical block hash and re-reads <span class="mono">uiMultiplier()</span> + Chainlink feeds at the pinned block.
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- TAB 4: Developers & Utility Tiers -->
    <section id="panel-dev" class="tab-panel">
      <div class="panel" style="margin-bottom:18px">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Agent &amp; Developer Quickstart</h2>
            <div style="font-size:12px;color:var(--ink-muted);margin-top:2px">CORS-enabled read-only REST API, MCP server tools, standalone CLI verifier, and <a href="/llms.txt" target="_blank">/llms.txt</a> discovery.</div>
          </div>
          <span class="mono" style="font-size:11.5px;color:var(--ink-secondary)">EIP-712 Signer: ${signer}</span>
        </div>
        <div id="dev-snippets" class="dev-grid"></div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Non-Custodial Utility Tiers &amp; Fee-to-Infrastructure Loop</h2>
            <div id="tiers-mode-note" style="font-size:12px;color:var(--ink-muted);margin-top:2px">Loading tier policy…</div>
          </div>
          <span class="badge badge-neutral">Chain 4663 · Non-Custodial balanceOf()</span>
        </div>
        <div id="tiers-grid" class="tiers-grid"></div>
        <div style="padding:0 18px 18px;font-size:12.5px;color:var(--ink-secondary);line-height:1.6">
          <strong>Fee-to-Infrastructure Loop:</strong> Holding the utility token grants hold-to-access API/MCP tiers via signed EIP-191 messages and live <span class="mono">ERC20.balanceOf()</span> reads (zero staking lockup, zero custody). Protocol fees transparently fund dedicated archive RPCs, OffRouter confidential GPU enclave allowances (<span class="mono">locksley-27b</span>), hardware-attested TEE signing, and new RWA adapters — never promised as yield or dividends.
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div><strong>Evidence Layer</strong> · Read-only Stock Token proof &amp; signal infrastructure on Robinhood Chain (chain ID 4663). Not financial advice.</div>
    <div class="mono">Signer: ${signer}</div>
  </footer>

  <div id="toast" class="toast" role="status" aria-live="polite"></div>

  <script>${EXPLORER_JS}</script>
</body>
</html>`;
}
