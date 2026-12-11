// Self-contained Vanilla HTML/CSS/JS Live Stock Token Proof Explorer served at GET /.
// Editorial financial-instrument aesthetic: warm paper surface, crisp hairlines, tabular monospace
// numbers, strict separation of observations / derivations / signals / proofs, live tamper test,
// alert scanner with X/Telegram copy, and non-custodial wallet tier sign-in.
import type { EvidenceService } from "../service.js";

export function renderExplorerHtml(service: EvidenceService): string {
  const signer = service.signerAddress ?? "unsigned";
  const gatingMode = service.tokenGate.isActive ? "active" : "pre_launch";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Evidence Layer — Robinhood Chain Stock Token Proof Explorer</title>
  <meta name="description" content="Read-only, session-aware proof and signal explorer for Stock Tokens on Robinhood Chain (chain ID 4663). Inspect normalised prices, corporate actions, and verify EIP-712 proofs live." />
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23182334'/%3E%3Cpath d='M9 17l5 5 9-11' stroke='%230e7c5b' stroke-width='3.2' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #f6f5f0;
      --surface: #ffffff;
      --surface-subtle: #fbfaf7;
      --ink: #121417;
      --ink-secondary: #4a525d;
      --ink-muted: #767f8b;
      --line: #e4e1d8;
      --line-strong: #cfcac0;
      --ok: #0e7c5b;
      --ok-bg: #eaf6f1;
      --warn: #a65e00;
      --warn-bg: #fdf4e3;
      --crit: #b42318;
      --crit-bg: #fceceb;
      --accent: #182334;
      --accent-hover: #273750;
      --mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      --sans: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --radius: 8px;
      --shadow-sm: 0 1px 2px rgba(18, 20, 23, 0.04);
      --shadow-md: 0 6px 20px rgba(18, 20, 23, 0.06);
    }

    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--sans);
      font-size: 14px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }

    .mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }

    /* Top Header */
    header.topbar {
      background: var(--surface);
      border-bottom: 1px solid var(--line);
      position: sticky;
      top: 0;
      z-index: 30;
    }
    .topbar-inner {
      max-width: 1400px;
      margin: 0 auto;
      padding: 14px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    .brand {
      display: flex;
      align-items: baseline;
      gap: 12px;
    }
    .brand h1 {
      margin: 0;
      font-size: 17px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    .brand-meta {
      font-size: 12px;
      color: var(--ink-muted);
      font-family: var(--mono);
    }
    .topbar-right {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }
    .nav-links {
      display: flex;
      gap: 14px;
      font-size: 12.5px;
      color: var(--ink-secondary);
      font-family: var(--mono);
    }

    /* Buttons */
    button, .btn {
      font-family: var(--sans);
      font-size: 12.5px;
      font-weight: 500;
      border-radius: 6px;
      padding: 7px 13px;
      border: 1px solid var(--line-strong);
      background: var(--surface);
      color: var(--ink);
      cursor: pointer;
      transition: background 120ms ease, border-color 120ms ease, transform 80ms ease;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    button:hover { background: var(--surface-subtle); border-color: var(--ink-muted); }
    button:active { transform: translateY(1px); }
    button:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-primary {
      background: var(--accent);
      color: #fff;
      border-color: var(--accent);
    }
    .btn-primary:hover { background: var(--accent-hover); border-color: var(--accent-hover); }
    .btn-danger-ghost { color: var(--crit); border-color: #e6c5c2; }
    .btn-danger-ghost:hover { background: var(--crit-bg); border-color: var(--crit); }

    /* Shell */
    main.shell {
      max-width: 1400px;
      margin: 0 auto;
      padding: 20px 24px 48px;
    }

    /* Session Clocks Strip */
    .clocks-strip {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      box-shadow: var(--shadow-sm);
      margin-bottom: 18px;
      overflow: hidden;
    }
    .clock-cell {
      padding: 14px 18px;
      border-right: 1px solid var(--line);
    }
    .clock-cell:last-child { border-right: none; }
    .clock-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--ink-muted);
      margin-bottom: 4px;
    }
    .clock-value-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .clock-state {
      font-family: var(--mono);
      font-size: 15px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .clock-sub {
      margin-top: 4px;
      font-size: 12px;
      color: var(--ink-secondary);
      font-family: var(--mono);
    }

    /* Tabs */
    .tabs {
      display: flex;
      gap: 4px;
      border-bottom: 1px solid var(--line);
      margin-bottom: 18px;
    }
    .tab-btn {
      border: none;
      border-bottom: 2px solid transparent;
      border-radius: 0;
      background: transparent;
      padding: 9px 16px;
      font-size: 13.5px;
      font-weight: 500;
      color: var(--ink-secondary);
    }
    .tab-btn:hover { background: transparent; color: var(--ink); border-bottom-color: var(--line-strong); }
    .tab-btn.active { color: var(--ink); font-weight: 600; border-bottom-color: var(--accent); }
    .tab-panel { display: none; }
    .tab-panel.active { display: block; }

    /* Status Badges */
    .badge {
      display: inline-block;
      font-family: var(--mono);
      font-size: 11px;
      font-weight: 500;
      padding: 2px 7px;
      border-radius: 4px;
      border: 1px solid transparent;
      white-space: nowrap;
    }
    .badge-ok { background: var(--ok-bg); color: var(--ok); border-color: #cbe7dc; }
    .badge-warn { background: var(--warn-bg); color: var(--warn); border-color: #f2dfb8; }
    .badge-crit { background: var(--crit-bg); color: var(--crit); border-color: #f3c6c2; }
    .badge-neutral { background: #efeee8; color: var(--ink-secondary); border-color: var(--line); }

    /* Explorer Split Layout */
    .explorer-grid {
      display: grid;
      grid-template-columns: 350px minmax(0, 1fr);
      gap: 18px;
      align-items: start;
    }

    .panel {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      box-shadow: var(--shadow-sm);
    }
    .panel-header {
      padding: 14px 16px;
      border-bottom: 1px solid var(--line);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .panel-title {
      font-size: 13px;
      font-weight: 600;
      letter-spacing: -0.01em;
      margin: 0;
    }

    /* Asset Directory */
    .dir-controls {
      padding: 12px 14px;
      border-bottom: 1px solid var(--line);
      background: var(--surface-subtle);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .search-input {
      width: 100%;
      padding: 8px 10px;
      border: 1px solid var(--line-strong);
      border-radius: 6px;
      font-family: var(--mono);
      font-size: 12.5px;
      background: var(--surface);
      color: var(--ink);
    }
    .search-input:focus { outline: 2px solid rgba(24, 35, 52, 0.16); border-color: var(--accent); }
    .filter-row {
      display: flex;
      gap: 6px;
    }
    .filter-btn {
      flex: 1;
      justify-content: center;
      padding: 5px 8px;
      font-size: 12px;
    }
    .filter-btn.active { background: var(--accent); color: #fff; border-color: var(--accent); }

    .dir-list {
      max-height: 700px;
      overflow-y: auto;
    }
    .dir-item {
      width: 100%;
      text-align: left;
      border: none;
      border-bottom: 1px solid var(--line);
      border-radius: 0;
      background: var(--surface);
      padding: 10px 14px;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .dir-item:hover { background: var(--surface-subtle); }
    .dir-item.selected { background: #eef1f5; box-shadow: inset 3px 0 0 var(--accent); }
    .dir-item-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      width: 100%;
    }
    .dir-sym { font-family: var(--mono); font-weight: 600; font-size: 13.5px; color: var(--ink); }
    .dir-name { font-size: 12px; color: var(--ink-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; width: 100%; }
    .dir-badges { display: flex; gap: 4px; flex-wrap: wrap; }

    /* Evidence Dossier */
    .dossier-body { padding: 18px 20px; display: flex; flex-direction: column; gap: 20px; }
    .dossier-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--line);
    }
    .asset-title { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; margin: 0 0 4px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .asset-sub { font-family: var(--mono); font-size: 12px; color: var(--ink-secondary); word-break: break-all; }

    .actions-row { display: flex; gap: 8px; flex-wrap: wrap; }

    /* Key Metrics Row */
    .metrics-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    .metric-box {
      padding: 12px 14px;
      background: var(--surface-subtle);
      border: 1px solid var(--line);
      border-radius: 6px;
      min-width: 0;
    }
    .metric-box .badge { white-space: normal; word-break: break-word; line-height: 1.3; }
    .metric-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-muted); font-weight: 600; }
    .metric-val { font-family: var(--mono); font-size: 17px; font-weight: 600; margin-top: 4px; color: var(--ink); overflow-wrap: anywhere; }
    .metric-note { font-family: var(--mono); font-size: 11px; color: var(--ink-secondary); margin-top: 2px; overflow-wrap: anywhere; }

    /* Section Headings */
    .sec-title {
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--ink-secondary);
      margin: 0 0 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    /* Tables */
    .table-wrap { width: 100%; overflow-x: auto; }
    table.ledger {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
      table-layout: fixed;
    }
    table.ledger th {
      text-align: left;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--ink-muted);
      font-weight: 600;
      padding: 8px 10px;
      border-bottom: 1px solid var(--line-strong);
      background: var(--surface-subtle);
    }
    table.ledger td {
      padding: 9px 10px;
      border-bottom: 1px solid var(--line);
      vertical-align: top;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    table.ledger tr:last-child td { border-bottom: none; }

    /* Verification Box */
    .verify-box {
      padding: 14px 16px;
      border-radius: 6px;
      border: 1px solid var(--line-strong);
      background: var(--surface-subtle);
      display: none;
    }
    .verify-box.visible { display: block; }
    .verify-box.pass { border-color: #9bd3be; background: var(--ok-bg); }
    .verify-box.fail { border-color: #e8a7a2; background: var(--crit-bg); }
    .verify-head { font-weight: 600; font-size: 13.5px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
    .verify-check { font-family: var(--mono); font-size: 12px; padding: 4px 0; display: flex; gap: 8px; }

    /* Boundaries */
    .boundaries-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      font-size: 12px;
      color: var(--ink-secondary);
      background: var(--surface-subtle);
      border: 1px solid var(--line);
      border-radius: 6px;
      padding: 14px;
    }
    .boundaries-grid strong { color: var(--ink); display: block; margin-bottom: 2px; font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.04em; }

    details.raw-block {
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--surface-subtle);
      padding: 10px 14px;
    }
    details.raw-block summary { cursor: pointer; font-weight: 600; font-size: 12.5px; color: var(--ink-secondary); }
    pre.json-view {
      margin: 10px 0 0;
      padding: 12px;
      background: #14171c;
      color: #e7ebf0;
      border-radius: 6px;
      font-family: var(--mono);
      font-size: 11.5px;
      overflow-x: auto;
      max-height: 420px;
    }

    /* Alerts & Tiers Views */
    .alert-card {
      padding: 14px 16px;
      border-bottom: 1px solid var(--line);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .alert-card:last-child { border-bottom: none; }
    .alert-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
    .alert-copy {
      background: var(--surface-subtle);
      border: 1px solid var(--line);
      border-radius: 6px;
      padding: 9px 12px;
      font-family: var(--mono);
      font-size: 11.5px;
      color: var(--ink-secondary);
      white-space: pre-wrap;
    }

    .tiers-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
      padding: 18px;
    }
    .tier-card {
      border: 1px solid var(--line);
      border-radius: var(--radius);
      padding: 18px;
      background: var(--surface-subtle);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .tier-card.active-tier { background: var(--surface); border-color: var(--accent); box-shadow: var(--shadow-md); }
    .tier-name { font-size: 16px; font-weight: 700; margin: 0; }
    .tier-req { font-family: var(--mono); font-size: 12px; color: var(--ink-secondary); }
    .tier-list { list-style: none; padding: 0; margin: 6px 0 0; font-size: 12.5px; display: flex; flex-direction: column; gap: 6px; }
    .tier-list li { display: flex; justify-content: space-between; border-bottom: 1px dashed var(--line); padding-bottom: 5px; }

    .loading-state { padding: 36px 20px; text-align: center; color: var(--ink-muted); font-family: var(--mono); font-size: 12.5px; }

    @media (max-width: 1024px) {
      .explorer-grid { grid-template-columns: 1fr; }
      .clocks-strip { grid-template-columns: 1fr; }
      .clock-cell { border-right: none; border-bottom: 1px solid var(--line); }
      .clock-cell:last-child { border-bottom: none; }
      .metrics-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .tiers-grid { grid-template-columns: 1fr; }
      .boundaries-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <h1>Evidence Layer</h1>
        <span class="brand-meta">Robinhood Chain (4663) · Read-Only Proof Explorer</span>
      </div>
      <div class="topbar-right">
        <nav class="nav-links" aria-label="Developer resources">
          <a href="/openapi.json" target="_blank">openapi.json</a>
          <a href="/llms.txt" target="_blank">llms.txt</a>
          <a href="/v1/health" target="_blank">health</a>
        </nav>
        <span id="tier-pill" class="badge badge-neutral">tier: free (${gatingMode})</span>
        <button id="wallet-btn" type="button">Verify Wallet</button>
      </div>
    </div>
  </header>

  <main class="shell">
    <!-- Live Documented Session Clocks -->
    <section class="clocks-strip" aria-label="Documented market session clocks">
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
    </section>

    <!-- Primary Tabs -->
    <div class="tabs" role="tablist">
      <button class="tab-btn active" role="tab" data-tab="explorer" id="tab-explorer">Proof Explorer</button>
      <button class="tab-btn" role="tab" data-tab="alerts" id="tab-alerts">Live Alert Feed</button>
      <button class="tab-btn" role="tab" data-tab="tiers" id="tab-tiers">Utility Tiers &amp; Signer</button>
    </div>

    <!-- TAB 1: Proof Explorer -->
    <section id="panel-explorer" class="tab-panel active">
      <div class="explorer-grid">
        <!-- Left: Stock Token Directory -->
        <aside class="panel" aria-label="Stock Token directory">
          <div class="panel-header">
            <h2 class="panel-title">Official Stock Tokens</h2>
            <span id="dir-count" class="mono" style="font-size:12px;color:var(--ink-muted)">—</span>
          </div>
          <div class="dir-controls">
            <input id="search-input" class="search-input" type="search" placeholder="Filter ticker, name, or 0x address…" aria-label="Filter Stock Tokens" />
            <div class="filter-row">
              <button id="filter-feeds" class="filter-btn active" type="button">Chainlink-Fed</button>
              <button id="filter-all" class="filter-btn" type="button">All Official</button>
            </div>
          </div>
          <div id="dir-list" class="dir-list">
            <div class="loading-state">Loading Robinhood Chain registry…</div>
          </div>
        </aside>

        <!-- Right: Live Evidence Dossier -->
        <article class="panel" aria-label="Asset evidence dossier">
          <div id="dossier-root" class="dossier-body">
            <div class="loading-state">Select a Stock Token to inspect its live signed evidence package.</div>
          </div>
        </article>
      </div>
    </section>

    <!-- TAB 2: Live Alert Feed -->
    <section id="panel-alerts" class="tab-panel">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Proof-Linked Alert Feed</h2>
            <div style="font-size:12px;color:var(--ink-muted);margin-top:2px">Every alert links to a signed content hash and block anchor, formatted for X &amp; Telegram bots.</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <select id="alert-sev" class="search-input" style="width:auto;padding:6px 8px">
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

    <!-- TAB 3: Utility Tiers & Signer -->
    <section id="panel-tiers" class="tab-panel">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Non-Custodial Utility Tiers &amp; Infrastructure Loop</h2>
            <div id="tiers-mode-note" style="font-size:12px;color:var(--ink-muted);margin-top:2px">Loading tier policy…</div>
          </div>
          <span class="mono" style="font-size:11.5px;color:var(--ink-secondary)">EIP-712 Signer: ${signer}</span>
        </div>
        <div id="tiers-grid" class="tiers-grid"></div>
        <div style="padding:0 18px 18px;font-size:12.5px;color:var(--ink-secondary)">
          <strong>How fees sustain the layer:</strong> Utility access is checked via non-custodial <span class="mono">ERC20.balanceOf()</span> on Robinhood Chain (no staking lockups, no custody). Protocol and ecosystem fees fund dedicated archive RPCs, OffRouter confidential enclave allowances (<span class="mono">locksley-27b</span>), TEE signing, and new RWA adapters — never promised as yield or dividends.
        </div>
      </div>
    </section>
  </main>

  <script>
    const state = {
      assets: [],
      onlyWithFeeds: true,
      selectedSymbol: "GOOGL",
      currentPkg: null,
      bearerToken: null,
      callerTier: "free",
      callerWallet: null,
    };

    const $ = (id) => document.getElementById(id);

    function esc(s) {
      return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    function authHeaders() {
      return state.bearerToken ? { Authorization: "Bearer " + state.bearerToken } : {};
    }

    function sevBadge(sev, text) {
      const cls = sev === "critical" ? "badge-crit" : sev === "warning" ? "badge-warn" : "badge-ok";
      return '<span class="badge ' + cls + '">' + esc(text) + "</span>";
    }

    function statusBadge(status) {
      const s = String(status || "");
      if (["official", "tradable", "current", "agree", "healthy", "ok_without_sequencer_feed", "none"].includes(s)) return sevBadge("info", s);
      if (["market_closed", "market_closed_expected", "no_feed_listed", "recent_corporate_action", "insufficient_data"].includes(s)) return '<span class="badge badge-neutral">' + esc(s) + "</span>";
      if (["halted", "transfers_paused", "inactive", "oracle_paused", "invalid_non_positive_price", "paused_by_issuer", "stale", "onchain_mismatch", "unofficial", "sequencer_down"].includes(s)) return sevBadge("critical", s);
      return sevBadge("warning", s);
    }

    // Tabs
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        $("panel-" + btn.dataset.tab).classList.add("active");
        if (btn.dataset.tab === "alerts") loadAlerts(false);
        if (btn.dataset.tab === "tiers") loadTiers();
      });
    });

    async function loadSessionClocks() {
      const res = await fetch("/v1/session", { headers: authHeaders() });
      const d = await res.json();
      $("clk-eu-name").textContent = d.end_user_clock.name.toUpperCase();
      $("clk-eu-cap").textContent = d.end_user_clock.capability_key ? "bucket: " + d.end_user_clock.capability_key : "market closed";
      $("clk-eu-next").textContent = d.end_user_clock.next
        ? "Next: " + d.end_user_clock.next.name + " @ " + new Date(d.end_user_clock.next.at).toUTCString().replace("GMT", "UTC")
        : (d.end_user_clock.reason || "");

      $("clk-or-name").textContent = d.oracle_24_5_clock.name.toUpperCase();
      $("clk-or-early").textContent = d.oracle_24_5_clock.early_close ? "early close" : (d.oracle_24_5_clock.holiday || "standard day");
      $("clk-or-next").textContent = d.oracle_24_5_clock.next
        ? "Next: " + d.oracle_24_5_clock.next.name + " @ " + new Date(d.oracle_24_5_clock.next.at).toUTCString().replace("GMT", "UTC")
        : "";

      $("clk-tw-name").textContent = d.tokenization_window.open ? "OPEN" : "CLOSED";
      $("clk-tw-name").style.color = d.tokenization_window.open ? "var(--ok)" : "var(--ink-secondary)";
      $("clk-tw-sub").textContent = (d.tokenization_window.open ? "Closes " : "Opens ") + new Date(d.tokenization_window.open ? d.tokenization_window.closes_at : d.tokenization_window.opens_at).toUTCString().replace("GMT", "UTC");
    }

    async function loadDirectory() {
      const res = await fetch("/v1/assets", { headers: authHeaders() });
      const d = await res.json();
      if (!res.ok) {
        $("dir-list").innerHTML = '<div class="loading-state">Upstream error: ' + esc(d.error?.message || res.status) + "</div>";
        return;
      }
      state.assets = d.assets || [];
      $("filter-feeds").textContent = "Chainlink-Fed (" + d.with_chainlink_feeds + ")";
      $("filter-all").textContent = "All Official (" + d.total + ")";
      renderDirectory();
      loadAssetState(state.selectedSymbol);
    }

    function renderDirectory() {
      const q = $("search-input").value.trim().toLowerCase();
      const filtered = state.assets.filter((a) => {
        if (state.onlyWithFeeds && (!a.chainlink_feeds || a.chainlink_feeds.length === 0)) return false;
        if (!q) return true;
        return (
          a.symbol.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          (a.contract && a.contract.toLowerCase().includes(q))
        );
      });
      $("dir-count").textContent = filtered.length + " shown";
      if (filtered.length === 0) {
        $("dir-list").innerHTML = '<div class="loading-state">No matching official Stock Tokens.</div>';
        return;
      }
      $("dir-list").innerHTML = filtered
        .map((a) => {
          const sel = a.symbol === state.selectedSymbol ? " selected" : "";
          const feeds = a.chainlink_feeds || [];
          const has247 = feeds.some((f) => f.schedule === "tokenized_equity_24_7_smoothed");
          const unverified = feeds.some((f) => f.multiplier_adjusted !== true);
          let badges = "";
          if (feeds.length === 0) badges += '<span class="badge badge-neutral">API only</span>';
          else if (unverified) badges += '<span class="badge badge-warn">unverified basis</span>';
          else badges += '<span class="badge badge-ok">24/5</span>';
          if (has247) badges += '<span class="badge badge-ok">24/7</span>';
          return (
            '<button type="button" class="dir-item' + sel + '" data-sym="' + esc(a.symbol) + '">' +
            '<div class="dir-item-top"><span class="dir-sym">' + esc(a.symbol) + '</span><span class="dir-badges">' + badges + "</span></div>" +
            '<div class="dir-name">' + esc(a.name.replace(" • Robinhood Token", "")) + "</div>" +
            "</button>"
          );
        })
        .join("");

      document.querySelectorAll(".dir-item").forEach((el) => {
        el.addEventListener("click", () => {
          state.selectedSymbol = el.dataset.sym;
          renderDirectory();
          loadAssetState(state.selectedSymbol);
        });
      });
    }

    $("search-input").addEventListener("input", renderDirectory);
    $("filter-feeds").addEventListener("click", () => {
      state.onlyWithFeeds = true;
      $("filter-feeds").classList.add("active");
      $("filter-all").classList.remove("active");
      renderDirectory();
    });
    $("filter-all").addEventListener("click", () => {
      state.onlyWithFeeds = false;
      $("filter-all").classList.add("active");
      $("filter-feeds").classList.remove("active");
      renderDirectory();
    });

    async function loadAssetState(symbol) {
      $("dossier-root").innerHTML = '<div class="loading-state">Fetching live Robinhood API + Chainlink Multicall3 state for ' + esc(symbol) + "…</div>";
      const res = await fetch("/v1/assets/" + encodeURIComponent(symbol) + "/state", { headers: authHeaders() });
      const pkg = await res.json();
      if (!res.ok) {
        $("dossier-root").innerHTML = '<div class="loading-state">Error: ' + esc(pkg.error?.message || res.status) + "</div>";
        return;
      }
      state.currentPkg = pkg;
      renderDossier(pkg);
    }

    function renderDossier(pkg) {
      const id = pkg.asset_identity;
      const block = (pkg.observations.find((o) => o.block) || {}).block;
      const drv = (dId) => pkg.derivations.find((d) => d.id === dId);
      const sig = (sId) => pkg.signals.find((s) => s.id === sId);

      const rhNorm = drv("drv_rhj_normalised_token_mid");
      const rhRaw = drv("drv_rhj_underlying_mid");
      const multDrv = drv("drv_onchain_multiplier");
      const firstCl = pkg.derivations.find((d) => d.type === "oracle_price_decimal" && d.status === "ok");
      const firstCmp = pkg.derivations.find((d) => d.id.startsWith("drv_chainlink") && d.id.endsWith("_vs_rhj_bps"));
      const avail = sig("sig_session_availability");
      const ca = sig("sig_corporate_action");

      const blockscout = id.contract ? "https://robinhoodchain.blockscout.com/address/" + id.contract : null;

      $("dossier-root").innerHTML =
        '<div class="dossier-head">' +
          '<div>' +
            '<h2 class="asset-title">' + esc(id.symbol || pkg.query.input) + " " + statusBadge(id.status === "matched_to_official_asset_record" ? "official" : id.status) + " " + (avail ? statusBadge(avail.status) : "") + "</h2>" +
            '<div class="asset-sub">' + esc(id.name || "Unresolved") + (blockscout ? ' · <a href="' + blockscout + '" target="_blank">' + esc(id.contract) + "</a>" : "") + "</div>" +
            '<div class="asset-sub" style="margin-top:3px">Pinned block: ' + (block ? "#" + esc(block.number) + " (" + esc(block.hash.slice(0, 14)) + "…)" : "none") + " · Hash: " + esc(pkg.evidence.content_hash.slice(0, 18)) + "…</div>" +
          "</div>" +
          '<div class="actions-row">' +
            '<button id="btn-verify-offline" class="btn-primary" type="button">Verify Proof (Offline)</button>' +
            '<button id="btn-verify-onchain" type="button">Verify On-Chain Block</button>' +
            '<button id="btn-tamper-test" class="btn-danger-ghost" type="button">Run Tamper Test</button>' +
            '<button id="btn-copy-json" type="button">Copy JSON</button>' +
          "</div>" +
        "</div>" +

        '<div id="verify-box" class="verify-box"></div>' +

        '<div class="metrics-grid">' +
          '<div class="metric-box">' +
            '<div class="metric-label">RHJ Normalised Token Mid</div>' +
            '<div class="metric-val">' + (rhNorm && rhNorm.value ? "$" + esc(rhNorm.value) : "—") + "</div>" +
            '<div class="metric-note">Raw share mid: ' + (rhRaw && rhRaw.value ? "$" + esc(rhRaw.value) : "—") + "</div>" +
          "</div>" +
          '<div class="metric-box">' +
            '<div class="metric-label">Chainlink Token Feed</div>' +
            '<div class="metric-val">' + (firstCl && firstCl.value ? "$" + esc(firstCl.value) : "No feed") + "</div>" +
            '<div class="metric-note">Diff vs RHJ: ' + (firstCmp && firstCmp.value !== null ? esc(firstCmp.value) + " bps" : "n/a") + "</div>" +
          "</div>" +
          '<div class="metric-box">' +
            '<div class="metric-label">On-Chain uiMultiplier()</div>' +
            '<div class="metric-val">' + (multDrv && multDrv.value ? esc(Number(multDrv.value).toFixed(6)) + "×" : "—") + "</div>" +
            '<div class="metric-note">oraclePaused: ' + esc(String(pkg.session.oracle_paused)) + " · halt: " + esc(String(pkg.session.trading_halt)) + "</div>" +
          "</div>" +
          '<div class="metric-box">' +
            '<div class="metric-label">Corporate Action Context</div>' +
            '<div class="metric-val" style="font-size:13.5px;margin-top:6px">' + (ca ? statusBadge(ca.status) : "—") + "</div>" +
            '<div class="metric-note">Active bucket: ' + esc(pkg.session.active_session_capability.capability_key || "closed") + "</div>" +
          "</div>" +
        "</div>" +

        '<div>' +
          '<h3 class="sec-title"><span>Deterministic Signals</span><span class="mono" style="font-weight:400">' + pkg.signals.length + ' rules evaluated</span></h3>' +
          '<div class="table-wrap"><table class="ledger"><colgroup><col style="width:20%"/><col style="width:22%"/><col style="width:18%"/><col style="width:40%"/></colgroup><thead><tr><th>Signal</th><th>Subject</th><th>Status</th><th>Explanation</th></tr></thead><tbody>' +
            pkg.signals.map((s) =>
              "<tr>" +
              '<td class="mono">' + esc(s.type) + "</td>" +
              '<td class="mono">' + esc(s.subject) + "</td>" +
              "<td>" + statusBadge(s.status) + "</td>" +
              "<td>" + esc(s.explanation) + "</td>" +
              "</tr>"
            ).join("") +
          "</tbody></table></div>" +
        "</div>" +

        '<div>' +
          '<h3 class="sec-title"><span>Normalised Derivations (Exact 1e18 BigInt Math)</span><span class="mono" style="font-weight:400">' + pkg.derivations.length + ' computed</span></h3>' +
          '<div class="table-wrap"><table class="ledger"><colgroup><col style="width:28%"/><col style="width:18%"/><col style="width:20%"/><col style="width:34%"/></colgroup><thead><tr><th>Derivation</th><th>Value</th><th>Unit</th><th>Formula</th></tr></thead><tbody>' +
            pkg.derivations.map((d) =>
              "<tr>" +
              '<td class="mono">' + esc(d.id) + "</td>" +
              '<td class="mono" style="font-weight:600">' + esc(d.value ?? "null") + "</td>" +
              '<td class="mono">' + esc(d.unit || "—") + "</td>" +
              '<td class="mono" style="color:var(--ink-secondary)">' + esc(d.formula) + "</td>" +
              "</tr>"
            ).join("") +
          "</tbody></table></div>" +
        "</div>" +

        '<div>' +
          '<h3 class="sec-title"><span>Per-Session Trading Capabilities</span><span class="mono" style="font-weight:400">shape: ' + esc(pkg.session.asset_capabilities.source_shape) + "</span></h3>" +
          '<div class="table-wrap"><table class="ledger"><colgroup><col style="width:20%"/><col style="width:40%"/><col style="width:40%"/></colgroup><thead><tr><th>Session Bucket</th><th>Whole Share</th><th>Fractional</th></tr></thead><tbody>' +
            ["market", "extended", "overnight"].map((k) => {
              const b = pkg.session.asset_capabilities[k];
              return "<tr><td class='mono' style='font-weight:600'>" + k + "</td><td>" + statusBadge(b.whole.status) + " <span class='mono' style='color:var(--ink-muted)'>(" + esc(String(b.whole.raw)) + ")</span></td><td>" + statusBadge(b.fractional.status) + " <span class='mono' style='color:var(--ink-muted)'>(" + esc(String(b.fractional.raw)) + ")</span></td></tr>";
            }).join("") +
          "</tbody></table></div>" +
        "</div>" +

        '<div>' +
          '<h3 class="sec-title"><span>Proof &amp; Privacy Boundaries</span></h3>' +
          '<div class="boundaries-grid">' +
            '<div><strong>Integrity ≠ Truth</strong>' + esc(pkg.proof_boundaries.integrity_not_truth) + "</div>" +
            '<div><strong>On-Chain Reproducibility</strong>' + esc(pkg.proof_boundaries.onchain_reproducibility) + "</div>" +
            '<div><strong>Off-Chain API Attestation</strong>' + esc(pkg.proof_boundaries.offchain_api_attestation) + "</div>" +
            '<div><strong>Model Boundary</strong>' + esc(pkg.proof_boundaries.model_interpretation_boundary) + "</div>" +
          "</div>" +
        "</div>" +

        '<details class="raw-block"><summary>Inspect Full Signed Evidence JSON (' + pkg.observations.length + ' raw observations, ' + pkg.evidence.sources.length + ' sources)</summary>' +
          '<pre class="json-view">' + esc(JSON.stringify(pkg, null, 2)) + "</pre>" +
        "</details>";

      $("btn-verify-offline").addEventListener("click", () => runVerify(pkg, false, false));
      $("btn-verify-onchain").addEventListener("click", () => runVerify(pkg, true, false));
      $("btn-tamper-test").addEventListener("click", () => {
        const fake = JSON.parse(JSON.stringify(pkg));
        const pObs = fake.observations.find((o) => o.id === "obs_rhj_price");
        if (pObs && pObs.value) pObs.value.bid = "999999.00";
        else fake.asset_identity.symbol = "TAMPERED";
        runVerify(fake, false, true);
      });
      $("btn-copy-json").addEventListener("click", async () => {
        await navigator.clipboard.writeText(JSON.stringify(pkg, null, 2));
        $("btn-copy-json").textContent = "Copied!";
        setTimeout(() => ($("btn-copy-json").textContent = "Copy JSON"), 1400);
      });
    }

    async function runVerify(pkg, onchain, isTamper) {
      const box = $("verify-box");
      box.className = "verify-box visible";
      box.innerHTML = '<div class="mono">Running ' + (onchain ? "offline + live Robinhood Chain block anchor" : "offline hash, EIP-712, and deterministic rule recomputation") + " verification…</div>";
      const res = await fetch("/v1/verify", {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders() },
        body: JSON.stringify({ evidence: pkg, onchain }),
      });
      const r = await res.json();
      box.className = "verify-box visible " + (r.valid ? "pass" : "fail");
      const title = isTamper
        ? (r.valid ? "Unexpectedly passed tamper test" : "Tamper Detected — Verification Rejected Package")
        : (r.valid ? "Proof Verified (" + r.checks.length + "/" + r.checks.length + " checks passed)" : "Verification Failed");
      box.innerHTML =
        '<div class="verify-head"><span>' + esc(title) + '</span><span class="mono" style="font-size:11.5px">signer: ' + esc(r.recovered_signer || "none") + "</span></div>" +
        (r.checks || []).map((c) =>
          '<div class="verify-check"><span>' + (c.passed ? "[PASS]" : "[FAIL]") + '</span><span><strong>' + esc(c.name) + ":</strong> " + esc(c.details) + "</span></div>"
        ).join("");
    }

    async function loadAlerts(doScan) {
      const sev = $("alert-sev").value;
      const qs = new URLSearchParams();
      if (doScan) qs.set("scan", "true");
      if (sev) qs.set("severity", sev);
      if (doScan) $("alerts-list").innerHTML = '<div class="loading-state">Scanning live Stock Tokens on Robinhood Chain…</div>';
      const res = await fetch("/v1/alerts?" + qs.toString(), { headers: authHeaders() });
      const d = await res.json();
      if (!res.ok) {
        $("alerts-list").innerHTML = '<div class="loading-state">Error: ' + esc(d.error?.message || res.status) + "</div>";
        return;
      }
      if (!d.alerts || d.alerts.length === 0) {
        $("alerts-list").innerHTML = '<div class="loading-state">No alerts matching filter yet (' + d.tracked_assets + ' assets tracked). Click "Run Live Scan" to sample live tokens.</div>';
        return;
      }
      $("alerts-list").innerHTML = d.alerts.map((a) =>
        '<div class="alert-card">' +
          '<div class="alert-top">' +
            '<div>' + sevBadge(a.severity, a.severity.toUpperCase()) + ' <strong class="mono">' + esc(a.symbol) + "</strong> — " + esc(a.title) + "</div>" +
            '<span class="mono" style="font-size:11.5px;color:var(--ink-muted)">blk #' + esc(a.proof_ref.block_number || "n/a") + " · " + esc(a.proof_ref.content_hash.slice(0, 14)) + "…</span>" +
          "</div>" +
          '<div style="font-size:13px;color:var(--ink-secondary)">' + esc(a.summary) + "</div>" +
          '<div class="alert-copy"><strong>X Post:</strong> ' + esc(a.formatted.x_post) + "</div>" +
        "</div>"
      ).join("");
    }

    $("btn-scan-alerts").addEventListener("click", () => loadAlerts(true));
    $("alert-sev").addEventListener("change", () => loadAlerts(false));

    async function loadTiers() {
      const res = await fetch("/v1/tiers", { headers: authHeaders() });
      const d = await res.json();
      $("tiers-mode-note").textContent = d.note;
      $("tiers-grid").innerHTML = (d.tiers || []).map((t) => {
        const active = d.caller && d.caller.tier === t.id ? " active-tier" : "";
        return (
          '<div class="tier-card' + active + '">' +
            '<div style="display:flex;justify-content:space-between;align-items:center">' +
              '<h3 class="tier-name">' + esc(t.label) + "</h3>" +
              (active ? '<span class="badge badge-ok">active</span>' : "") +
            "</div>" +
            '<div class="tier-req">Hold ≥ ' + esc(Number(t.min_tokens).toLocaleString()) + " " + esc(d.token_symbol) + " (chain 4663)</div>" +
            '<div style="font-size:12.5px;color:var(--ink-secondary)">' + esc(t.description) + "</div>" +
            '<ul class="tier-list">' +
              '<li><span>Rate limit</span><strong class="mono">' + t.rate_limit_per_min + " req/min</strong></li>" +
              '<li><span>Bulk batch cap</span><strong class="mono">' + t.max_bulk_assets + " tokens</strong></li>" +
              '<li><span>Alerts access</span><strong class="mono">' + esc(t.alerts_access) + "</strong></li>" +
              '<li><span>OffRouter explains / wk</span><strong class="mono">' + t.weekly_explain_quota + "</strong></li>" +
              '<li><span>x402 USDG discount</span><strong class="mono">' + t.x402_discount_pct + "%</strong></li>" +
            "</ul>" +
          "</div>"
        );
      }).join("");
    }

    // Non-custodial EIP-1193 wallet verification
    $("wallet-btn").addEventListener("click", async () => {
      if (!window.ethereum) {
        alert("No browser wallet (MetaMask / Rabby / EIP-1193) detected. You can also authenticate programmatically via POST /v1/auth/nonce and POST /v1/auth/verify.");
        return;
      }
      try {
        const [address] = await window.ethereum.request({ method: "eth_requestAccounts" });
        const nonceRes = await fetch("/v1/auth/nonce", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ address }),
        });
        const nonceData = await nonceRes.json();
        const signature = await window.ethereum.request({
          method: "personal_sign",
          params: [nonceData.message, address],
        });
        const verRes = await fetch("/v1/auth/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ address, signature }),
        });
        const verData = await verRes.json();
        if (!verRes.ok) {
          alert("Verification failed: " + (verData.error?.message || verRes.status));
          return;
        }
        state.bearerToken = verData.token;
        state.callerTier = verData.policy.id;
        state.callerWallet = address;
        $("tier-pill").textContent = "tier: " + state.callerTier + " (" + address.slice(0, 6) + "…" + address.slice(-4) + ")";
        $("tier-pill").className = "badge badge-ok";
        $("wallet-btn").textContent = "Wallet Verified";
        loadTiers();
      } catch (err) {
        alert("Wallet sign-in cancelled or failed: " + (err.message || err));
      }
    });

    // Boot
    loadSessionClocks();
    loadDirectory();
    loadTiers();
    setInterval(loadSessionClocks, 30_000);
  </script>
</body>
</html>`;
}
