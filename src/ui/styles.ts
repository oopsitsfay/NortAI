// Vanilla CSS design system for the Live Stock Token Proof Explorer.
// Aesthetic: Swiss financial editorial instrument — archival paper canvas, crisp hairlines,
// Newsreader serif display + Inter UI + JetBrains Mono tabular telemetry.

export const EXPLORER_CSS = `
:root {
  --bg: #f4f2ec;
  --surface: #ffffff;
  --surface-subtle: #faf9f5;
  --surface-inset: #f0eee7;
  --ink: #111316;
  --ink-secondary: #434b56;
  --ink-muted: #6e7784;
  --line: #e3e0d6;
  --line-strong: #cbc6b8;
  --ok: #0d7a59;
  --ok-bg: #e8f5ef;
  --ok-line: #b9e2d2;
  --warn: #9e5a00;
  --warn-bg: #fdf3e1;
  --warn-line: #efd4a3;
  --crit: #b42318;
  --crit-bg: #fcebe9;
  --crit-line: #f0beb9;
  --accent: #162235;
  --accent-hover: #243652;
  --serif: "Newsreader", Georgia, "Times New Roman", serif;
  --sans: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  --radius: 10px;
  --radius-sm: 6px;
  --shadow-xs: 0 1px 2px rgba(17, 19, 22, 0.04);
  --shadow-sm: 0 2px 8px rgba(17, 19, 22, 0.045), 0 1px 2px rgba(17, 19, 22, 0.03);
  --shadow-md: 0 10px 28px rgba(17, 19, 22, 0.07), 0 2px 6px rgba(17, 19, 22, 0.04);
}

*, *::before, *::after { box-sizing: border-box; }

html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--sans);
  font-size: 14px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
.mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }

/* Sticky Top Navigation */
header.topbar {
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--line);
  position: sticky;
  top: 0;
  z-index: 40;
}
.topbar-inner {
  max-width: 1420px;
  margin: 0 auto;
  padding: 12px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.brand-lockup {
  display: flex;
  align-items: center;
  gap: 11px;
}
.brand-mark {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  background: var(--accent);
  display: grid;
  place-items: center;
  flex-shrink: 0;
  box-shadow: var(--shadow-xs);
}
.brand-title {
  font-weight: 700;
  font-size: 15.5px;
  letter-spacing: -0.02em;
  color: var(--ink);
  line-height: 1.15;
}
.brand-sub {
  font-family: var(--mono);
  font-size: 11px;
  color: var(--ink-muted);
  letter-spacing: 0.01em;
}
.topbar-right {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.live-clock-pill {
  font-family: var(--mono);
  font-size: 11.5px;
  color: var(--ink-secondary);
  background: var(--surface-subtle);
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 5px 10px;
  font-variant-numeric: tabular-nums;
}
.nav-links {
  display: flex;
  gap: 12px;
  font-family: var(--mono);
  font-size: 12px;
  color: var(--ink-secondary);
}
.nav-links a { color: var(--ink-secondary); }
.nav-links a:hover { color: var(--ink); }

/* Buttons & Inputs */
button, .btn {
  font-family: var(--sans);
  font-size: 12.5px;
  font-weight: 500;
  border-radius: var(--radius-sm);
  padding: 7px 13px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
  transition: background 140ms ease, border-color 140ms ease, box-shadow 140ms ease, transform 80ms ease;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  white-space: nowrap;
}
button:hover { background: var(--surface-subtle); border-color: var(--ink-muted); }
button:active { transform: translateY(1px); }
button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible {
  outline: 2px solid rgba(22, 34, 53, 0.25);
  outline-offset: 1px;
}
button:disabled { opacity: 0.55; cursor: not-allowed; }
.btn-primary { background: var(--accent); color: #fff; border-color: var(--accent); }
.btn-primary:hover { background: var(--accent-hover); border-color: var(--accent-hover); }
.btn-ok { background: var(--ok); color: #fff; border-color: var(--ok); }
.btn-ok:hover { background: #0a6449; border-color: #0a6449; }
.btn-danger-ghost { color: var(--crit); border-color: var(--crit-line); background: var(--surface); }
.btn-danger-ghost:hover { background: var(--crit-bg); border-color: var(--crit); }
.btn-sm { padding: 5px 10px; font-size: 12px; }

/* Main Container */
main.shell {
  max-width: 1420px;
  margin: 0 auto;
  padding: 22px 24px 64px;
}

/* Editorial Hero Band */
.hero-band {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 24px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}
.hero-copy { max-width: 820px; }
.hero-copy h1 {
  margin: 0 0 6px;
  font-family: var(--serif);
  font-weight: 600;
  font-size: clamp(25px, 2.7vw, 32px);
  line-height: 1.15;
  letter-spacing: -0.02em;
  color: var(--ink);
  text-wrap: balance;
}
.hero-copy p {
  margin: 0;
  font-size: 14px;
  color: var(--ink-secondary);
}
.quick-lookup {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: min(360px, 100%);
  flex: 1 1 320px;
  max-width: 440px;
}
.field-input {
  width: 100%;
  padding: 8px 11px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  font-family: var(--mono);
  font-size: 12.5px;
  background: var(--surface);
  color: var(--ink);
  transition: border-color 140ms ease, box-shadow 140ms ease;
}
.field-input:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(22, 34, 53, 0.08); outline: none; }

/* Session Clocks & 24h ET Visual Timeline */
.clocks-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow-sm);
  margin-bottom: 18px;
  overflow: hidden;
}
.clocks-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.clock-cell {
  padding: 15px 20px;
  border-right: 1px solid var(--line);
}
.clock-cell:last-child { border-right: none; }
.clock-label {
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--ink-muted);
  margin-bottom: 5px;
}
.clock-value-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.clock-state {
  font-family: var(--mono);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.clock-sub {
  margin-top: 5px;
  font-size: 11.5px;
  color: var(--ink-secondary);
  font-family: var(--mono);
}

/* 24-Hour ET Session Bar */
.timeline-bar-wrap {
  border-top: 1px solid var(--line);
  background: var(--surface-subtle);
  padding: 10px 20px 12px;
}
.timeline-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-family: var(--mono);
  font-size: 11px;
  color: var(--ink-muted);
  margin-bottom: 6px;
  gap: 10px;
  flex-wrap: wrap;
}
.timeline-track {
  position: relative;
  height: 22px;
  display: flex;
  border-radius: 5px;
  overflow: hidden;
  border: 1px solid var(--line-strong);
  background: var(--surface-inset);
}
.tl-seg {
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--mono);
  font-size: 10px;
  font-weight: 500;
  color: var(--ink-secondary);
  border-right: 1px solid rgba(255, 255, 255, 0.7);
  overflow: hidden;
  white-space: nowrap;
  padding: 0 4px;
}
.tl-seg:last-of-type { border-right: none; }
.tl-overnight { background: #eae7de; color: #545b66; }
.tl-pre { background: #e3ece9; color: #195643; }
.tl-regular { background: #cde8dc; color: #0b5a42; font-weight: 600; }
.tl-post { background: #f3ead8; color: #7a4906; }
.tl-now-marker {
  position: absolute;
  top: -2px;
  bottom: -2px;
  width: 2.5px;
  background: var(--crit);
  box-shadow: 0 0 0 1px #fff;
  pointer-events: none;
  z-index: 3;
}
.timeline-ticks {
  display: flex;
  justify-content: space-between;
  font-family: var(--mono);
  font-size: 10px;
  color: var(--ink-muted);
  margin-top: 4px;
}

/* Featured Chips + Tabs Row */
.nav-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--line);
  margin-bottom: 18px;
}
.tabs {
  display: flex;
  gap: 2px;
}
.tab-btn {
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  background: transparent;
  padding: 10px 16px;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink-secondary);
}
.tab-btn:hover { background: transparent; color: var(--ink); border-bottom-color: var(--line-strong); }
.tab-btn.active { color: var(--ink); font-weight: 600; border-bottom-color: var(--accent); }
.tab-panel { display: none; }
.tab-panel.active { display: block; animation: fadeIn 160ms ease; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(2px); } to { opacity: 1; transform: translateY(0); } }

.featured-strip {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding-bottom: 6px;
}
.featured-label {
  font-family: var(--mono);
  font-size: 11px;
  color: var(--ink-muted);
  margin-right: 2px;
}
.chip-btn {
  font-family: var(--mono);
  font-size: 11.5px;
  padding: 4px 9px;
  border-radius: 5px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink-secondary);
}
.chip-btn:hover { border-color: var(--accent); color: var(--ink); background: var(--surface-subtle); }
.chip-btn.active-chip { background: var(--accent); color: #fff; border-color: var(--accent); }

/* Status Badges */
.badge {
  display: inline-flex;
  align-items: center;
  font-family: var(--mono);
  font-size: 11px;
  font-weight: 500;
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid transparent;
  white-space: nowrap;
  line-height: 1.4;
}
.badge-ok { background: var(--ok-bg); color: var(--ok); border-color: var(--ok-line); }
.badge-warn { background: var(--warn-bg); color: var(--warn); border-color: var(--warn-line); }
.badge-crit { background: var(--crit-bg); color: var(--crit); border-color: var(--crit-line); }
.badge-neutral { background: var(--surface-inset); color: var(--ink-secondary); border-color: var(--line); }

/* Explorer Split Workspace */
.explorer-grid {
  display: grid;
  grid-template-columns: 336px minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.panel {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow-sm);
  min-width: 0;
}
.panel-header {
  padding: 13px 16px;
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

/* Directory Sidebar */
.dir-sticky {
  position: sticky;
  top: 72px;
}
.dir-controls {
  padding: 12px 14px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.filter-row { display: flex; gap: 6px; }
.filter-btn { flex: 1; padding: 5px 8px; font-size: 12px; }
.filter-btn.active { background: var(--accent); color: #fff; border-color: var(--accent); }

.dir-list {
  max-height: calc(100vh - 250px);
  min-height: 440px;
  overflow-y: auto;
}
.dir-list::-webkit-scrollbar { width: 6px; }
.dir-list::-webkit-scrollbar-thumb { background: var(--line-strong); border-radius: 3px; }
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
  align-items: stretch;
  gap: 3px;
}
.dir-item:hover { background: var(--surface-subtle); }
.dir-item.selected { background: #edf0f5; box-shadow: inset 3px 0 0 var(--accent); }
.dir-item-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; width: 100%; }
.dir-sym { font-family: var(--mono); font-weight: 600; font-size: 13.5px; color: var(--ink); }
.dir-name { font-size: 12px; color: var(--ink-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dir-badges { display: flex; gap: 4px; flex-wrap: wrap; }

/* Asset Evidence Dossier */
.dossier-body { padding: 20px 22px; display: flex; flex-direction: column; gap: 22px; min-width: 0; }
.dossier-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--line);
}
.asset-title {
  font-family: var(--serif);
  font-size: 28px;
  font-weight: 600;
  letter-spacing: -0.02em;
  margin: 0 0 4px;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  line-height: 1.15;
}
.asset-sub { font-family: var(--mono); font-size: 12px; color: var(--ink-secondary); overflow-wrap: anywhere; }
.actions-row { display: flex; gap: 8px; flex-wrap: wrap; }

/* KPI Strip */
.metrics-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.metric-box {
  padding: 13px 15px;
  background: var(--surface-subtle);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  min-width: 0;
}
.metric-box .badge { white-space: normal; word-break: break-word; line-height: 1.3; }
.metric-label { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--ink-muted); font-weight: 600; }
.metric-val { font-family: var(--mono); font-size: 18px; font-weight: 600; margin-top: 5px; color: var(--ink); overflow-wrap: anywhere; }
.metric-note { font-family: var(--mono); font-size: 11px; color: var(--ink-secondary); margin-top: 3px; overflow-wrap: anywhere; }

/* Visual Price Basis Reconciliation Strip */
.basis-card {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
  padding: 14px 16px;
}
.basis-flow {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 10px;
}
.basis-feeds {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
  margin-top: 10px;
}
.basis-step.basis-feed-step {
  background: #fdfefe;
  border-color: var(--line-strong);
}
.basis-step {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  padding: 11px 13px;
  min-width: 0;
}
.basis-step-tag {
  font-family: var(--mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
}
.basis-step-val {
  font-family: var(--mono);
  font-size: 16px;
  font-weight: 600;
  margin: 4px 0 3px;
  color: var(--ink);
}
.basis-step-sub {
  font-family: var(--mono);
  font-size: 11px;
  color: var(--ink-secondary);
  overflow-wrap: anywhere;
}
.basis-warn-banner {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--warn-bg);
  border: 1px solid var(--warn-line);
  color: var(--warn);
  font-size: 12.5px;
}

/* Verification Drawer */
.verify-box {
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line-strong);
  background: var(--surface-subtle);
  display: none;
}
.verify-box.visible { display: block; animation: fadeIn 140ms ease; }
.verify-box.pass { border-color: var(--ok-line); background: var(--ok-bg); }
.verify-box.fail { border-color: var(--crit-line); background: var(--crit-bg); }
.verify-head { font-weight: 600; font-size: 13.5px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
.verify-check { font-family: var(--mono); font-size: 12px; padding: 4px 0; display: flex; gap: 8px; align-items: flex-start; overflow-wrap: anywhere; }
.chk-tag { font-weight: 600; flex-shrink: 0; }
.chk-pass { color: var(--ok); }
.chk-fail { color: var(--crit); }

/* Section Headings & Ledger Tables */
.sec-title {
  font-size: 11.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--ink-secondary);
  margin: 0 0 10px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.table-wrap { width: 100%; overflow-x: auto; border: 1px solid var(--line); border-radius: var(--radius-sm); }
table.ledger {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  table-layout: fixed;
  background: var(--surface);
}
table.ledger th {
  text-align: left;
  font-size: 10.5px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
  font-weight: 600;
  padding: 8px 11px;
  border-bottom: 1px solid var(--line-strong);
  background: var(--surface-subtle);
}
table.ledger td {
  padding: 9px 11px;
  border-bottom: 1px solid var(--line);
  vertical-align: top;
  overflow-wrap: anywhere;
  word-break: break-word;
}
table.ledger tbody tr:hover { background: #fcfbf8; }
table.ledger tr:last-child td { border-bottom: none; }

/* Corporate Actions Banner */
.ca-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ca-item {
  padding: 11px 14px;
  border: 1px solid var(--warn-line);
  background: var(--warn-bg);
  border-radius: var(--radius-sm);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12.5px;
}
.ca-item.completed { border-color: var(--line); background: var(--surface-subtle); }

/* Proof Boundaries */
.boundaries-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  font-size: 12px;
  color: var(--ink-secondary);
  background: var(--surface-subtle);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  padding: 14px 16px;
}
.boundaries-grid strong { color: var(--ink); display: block; margin-bottom: 3px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }

/* Raw Collapsibles & Code Blocks */
details.raw-block {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
  padding: 10px 14px;
}
details.raw-block summary { cursor: pointer; font-weight: 600; font-size: 12.5px; color: var(--ink-secondary); user-select: none; }
pre.json-view, pre.code-snippet {
  margin: 10px 0 0;
  padding: 13px 15px;
  background: #141820;
  color: #e6ebf2;
  border-radius: var(--radius-sm);
  font-family: var(--mono);
  font-size: 11.5px;
  line-height: 1.55;
  overflow-x: auto;
  max-height: 440px;
}

/* Alerts Tab */
.alert-card {
  padding: 16px 18px;
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.alert-card:last-child { border-bottom: none; }
.alert-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.alert-copy {
  background: var(--surface-subtle);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  font-family: var(--mono);
  font-size: 11.5px;
  color: var(--ink-secondary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.alert-actions { display: flex; gap: 8px; flex-wrap: wrap; }

/* Verify Workbench Tab */
.workbench-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  gap: 18px;
  padding: 18px;
}
textarea.json-input {
  width: 100%;
  min-height: 300px;
  font-family: var(--mono);
  font-size: 11.5px;
  padding: 12px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
  color: var(--ink);
  resize: vertical;
}

/* Developers & Tiers Tab */
.dev-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  padding: 18px;
}
.snippet-card {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
  padding: 14px 16px;
  min-width: 0;
}
.snippet-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.snippet-head h3 { margin: 0; font-size: 13.5px; font-weight: 600; }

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

/* Skeleton Loading & Toast */
.loading-state { padding: 38px 20px; text-align: center; color: var(--ink-muted); font-family: var(--mono); font-size: 12.5px; }
.skeleton-stack { display: flex; flex-direction: column; gap: 12px; }
.skel {
  height: 18px;
  border-radius: 5px;
  background: linear-gradient(90deg, #eeece5 25%, #f7f6f1 50%, #eeece5 75%);
  background-size: 200% 100%;
  animation: shimmer 1.2s infinite;
}
@keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }

.toast {
  position: fixed;
  right: 22px;
  bottom: 22px;
  background: var(--accent);
  color: #fff;
  font-family: var(--mono);
  font-size: 12px;
  padding: 10px 15px;
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-md);
  opacity: 0;
  transform: translateY(8px);
  pointer-events: none;
  transition: opacity 160ms ease, transform 160ms ease;
  z-index: 60;
}
.toast.show { opacity: 1; transform: translateY(0); }

/* Footer */
footer.site-footer {
  max-width: 1420px;
  margin: 0 auto;
  padding: 18px 24px 36px;
  border-top: 1px solid var(--line);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--ink-muted);
}

/* Responsive Breakpoints */
@media (max-width: 1080px) {
  .explorer-grid { grid-template-columns: 1fr; }
  .dir-sticky { position: static; }
  .dir-list { max-height: 320px; min-height: 220px; }
  .clocks-strip { grid-template-columns: 1fr; }
  .clock-cell { border-right: none; border-bottom: 1px solid var(--line); }
  .clock-cell:last-child { border-bottom: none; }
  .metrics-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .workbench-grid, .dev-grid, .tiers-grid, .boundaries-grid { grid-template-columns: 1fr; }
}
@media (max-width: 600px) {
  main.shell { padding: 14px 14px 48px; }
  .topbar-inner { padding: 10px 14px; }
  .metrics-grid, .basis-flow { grid-template-columns: 1fr; }
  .dossier-body { padding: 14px; }
  .nav-links { display: none; }
}
`;
