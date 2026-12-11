// Client-side Vanilla JS powering the Live Stock Token Proof Explorer:
// - Live 1-second ET/UTC clock + 24-hour ET session timeline marker
// - Deep-linked ?asset=<SYM>&tab=<TAB> state + shareable URLs
// - Searchable 36/212 official directory + arbitrary ticker/0x lookup
// - Visual Price Basis Reconciliation strip + Corporate Actions + Raw Observations provenance
// - One-click Offline Proof Verify, On-Chain Block Anchor Verify, Tamper Test, and JSON Download
// - Dedicated Verify Any Proof workbench (paste or upload any JSON evidence package)
// - Live Alert Scanner with X/Telegram copy and click-to-inspect
// - Developer copy-paste snippets (curl, MCP, standalone verifier) + Non-Custodial Wallet Auth

export const EXPLORER_JS = `
const state = {
  assets: [],
  onlyWithFeeds: true,
  selectedSymbol: "GOOGL",
  currentPkg: null,
  bearerToken: null,
  callerTier: "free",
  callerWallet: null,
};

const FEATURED = ["GOOGL", "NVDA", "TSLA", "AAPL", "SPY", "ANT"];
const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

let toastTimer = null;
function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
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
  if (["official", "tradable", "current", "agree", "healthy", "ok_without_sequencer_feed", "none", "ok"].includes(s)) return sevBadge("info", s);
  if (["market_closed", "market_closed_expected", "no_feed_listed", "recent_corporate_action", "insufficient_data", "missing"].includes(s)) return '<span class="badge badge-neutral">' + esc(s) + "</span>";
  if (["halted", "transfers_paused", "inactive", "oracle_paused", "invalid_non_positive_price", "paused_by_issuer", "stale", "onchain_mismatch", "unofficial", "sequencer_down", "error"].includes(s)) return sevBadge("critical", s);
  return sevBadge("warning", s);
}

function syncUrl(symbol, tab) {
  const u = new URL(window.location.href);
  if (symbol) u.searchParams.set("asset", symbol);
  if (tab) u.searchParams.set("tab", tab);
  window.history.replaceState({}, "", u.toString());
}

// Live 1-second ET/UTC clock + 24h ET session progress marker
function tickLiveClock() {
  const now = new Date();
  const etStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hourCycle: "h23",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(now);
  const utcStr = now.toISOString().slice(11, 19) + " UTC";
  $("live-clock-pill").textContent = etStr + " ET · " + utcStr;

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", hour: "2-digit", minute: "2-digit" })
      .formatToParts(now)
      .map((p) => [p.type, p.value])
  );
  const mins = Number(parts.hour) * 60 + Number(parts.minute);
  const pct = (mins / 1440) * 100;
  const marker = $("tl-now-marker");
  if (marker) {
    marker.style.left = pct.toFixed(2) + "%";
    marker.title = "Now: " + etStr + " ET";
  }
  $("tl-now-label").textContent = "Now: " + etStr + " ET (" + utcStr + ")";
}

// Tabs
function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === "panel-" + tabName));
  syncUrl(state.selectedSymbol, tabName);
  if (tabName === "alerts") loadAlerts(false);
  if (tabName === "dev") { loadTiers(); renderDevSnippets(); }
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

// Featured quick chips
function renderFeaturedChips() {
  $("featured-strip").innerHTML =
    '<span class="featured-label">Quick inspect:</span>' +
    FEATURED.map((sym) => {
      const act = sym.toUpperCase() === String(state.selectedSymbol).toUpperCase() ? " active-chip" : "";
      return '<button type="button" class="chip-btn' + act + '" data-chip="' + sym + '">' + sym + "</button>";
    }).join("");
  document.querySelectorAll("[data-chip]").forEach((btn) => {
    btn.addEventListener("click", () => selectAsset(btn.dataset.chip, true));
  });
}

function selectAsset(symbolOrAddress, switchToExplorer) {
  state.selectedSymbol = symbolOrAddress;
  if (switchToExplorer) switchTab("explorer");
  else syncUrl(symbolOrAddress, "explorer");
  renderFeaturedChips();
  renderDirectory();
  loadAssetState(symbolOrAddress);
}

// Direct lookup form (supports any symbol OR raw 0x contract address, including unofficial addresses!)
$("lookup-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("lookup-input").value.trim();
  if (!q) return;
  selectAsset(q, true);
});

// Keyboard shortcuts: '/' focuses search, Escape clears
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    $("search-input").focus();
  }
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
  $("clk-tw-sub").textContent =
    (d.tokenization_window.open ? "Closes " : "Opens ") +
    new Date(d.tokenization_window.open ? d.tokenization_window.closes_at : d.tokenization_window.opens_at).toUTCString().replace("GMT", "UTC");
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
    $("dir-list").innerHTML =
      '<div class="loading-state">No official match for "' + esc(q) + '".<br/><button id="btn-probe-unmatched" class="btn-sm" style="margin-top:8px" type="button">Run Official Registry Check Anyway</button></div>';
    const b = $("btn-probe-unmatched");
    if (b) b.addEventListener("click", () => selectAsset($("search-input").value.trim(), false));
    return;
  }
  $("dir-list").innerHTML = filtered
    .map((a) => {
      const sel = a.symbol.toUpperCase() === String(state.selectedSymbol).toUpperCase() ? " selected" : "";
      const feeds = a.chainlink_feeds || [];
      const has247 = feeds.some((f) => f.schedule === "tokenized_equity_24_7_smoothed");
      const unverified = feeds.some((f) => f.multiplier_adjusted !== true);
      let badges = "";
      if (feeds.length === 0) badges += '<span class="badge badge-neutral">API only</span>';
      else if (unverified) badges += '<span class="badge badge-warn">unverified</span>';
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
    el.addEventListener("click", () => selectAsset(el.dataset.sym, false));
  });
}

$("search-input").addEventListener("input", renderDirectory);
$("search-input").addEventListener("keydown", (e) => {
  if (e.key === "Escape") { $("search-input").value = ""; renderDirectory(); }
  if (e.key === "Enter" && $("search-input").value.trim()) selectAsset($("search-input").value.trim(), false);
});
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

async function loadAssetState(symbolOrAddress) {
  $("dossier-root").innerHTML =
    '<div class="skeleton-stack"><div class="skel" style="width:42%;height:28px"></div><div class="skel" style="width:70%"></div><div class="skel" style="height:88px"></div><div class="skel" style="height:180px"></div></div>';
  const res = await fetch("/v1/assets/" + encodeURIComponent(symbolOrAddress) + "/state", { headers: authHeaders() });
  const pkg = await res.json();
  if (!res.ok) {
    $("dossier-root").innerHTML = '<div class="loading-state">Error: ' + esc(pkg.error?.message || res.status) + "</div>";
    return;
  }
  state.currentPkg = pkg;
  renderDossier(pkg);
  renderDevSnippets();
}

function renderBasisCard(pkg) {
  const drv = (dId) => pkg.derivations.find((d) => d.id === dId);
  const rhRaw = drv("drv_rhj_underlying_mid");
  const multDrv = drv("drv_onchain_multiplier");
  const rhNorm = drv("drv_rhj_normalised_token_mid");
  const spread = drv("drv_rhj_spread_bps");
  const clObs = pkg.observations.filter((o) => o.type === "chainlink_price_feed");

  const normSteps = [];
  if (rhRaw && rhRaw.value) {
    normSteps.push(
      '<div class="basis-step"><div class="basis-step-tag">1. Raw Underlying Mid (RHJ)</div><div class="basis-step-val">$' +
      esc(rhRaw.value) + '</div><div class="basis-step-sub">Unadjusted share basis' +
      (spread && spread.value !== null ? " · spread " + esc(spread.value) + " bps" : "") + "</div></div>"
    );
  }
  if (multDrv && multDrv.value) {
    normSteps.push(
      '<div class="basis-step"><div class="basis-step-tag">2. × ERC-8056 uiMultiplier()</div><div class="basis-step-val">' +
      esc(Number(multDrv.value).toFixed(6)) + '×</div><div class="basis-step-sub">Exact 1e18 shares-per-token</div></div>'
    );
  }
  if (rhNorm && rhNorm.value) {
    normSteps.push(
      '<div class="basis-step"><div class="basis-step-tag">3. Normalised Token Mid</div><div class="basis-step-val">$' +
      esc(rhNorm.value) + '</div><div class="basis-step-sub">Comparable token basis (USD)</div></div>'
    );
  }

  let hasUnverified = false;
  const feedSteps = [];
  clObs.forEach((o) => {
    const suffix = o.id.replace(/^obs_/, "");
    const pDrv = drv("drv_" + suffix + "_price");
    const cmp = drv("drv_" + suffix + "_vs_rhj_bps");
    const fSig = pkg.signals.find((s) => s.id === "sig_freshness_" + suffix);
    const meta = o.metadata || {};
    if (meta.multiplier_adjusted !== true) hasUnverified = true;
    const tag = meta.schedule === "tokenized_equity_24_7_smoothed" ? "Chainlink 24/7 Smoothed" : meta.multiplier_adjusted === true ? "Chainlink 24/5 TRV" : "Chainlink Equity (Unverified Basis)";
    feedSteps.push(
      '<div class="basis-step basis-feed-step"><div class="basis-step-tag">' + esc(tag) + '</div><div class="basis-step-val">' +
      (pDrv && pDrv.value ? "$" + esc(pDrv.value) : "—") + '</div><div class="basis-step-sub">' +
      (cmp && cmp.value !== null ? "Δ " + esc(cmp.value) + " bps vs RHJ" : (meta.multiplier_adjusted !== true ? "Basis comparison skipped" : "No comparison")) +
      (fSig && fSig.details && fSig.details.age_sec != null ? " · age " + esc(fSig.details.age_sec) + "s" : "") + "</div></div>"
    );
  });

  if (normSteps.length === 0 && feedSteps.length === 0) return "";
  return (
    '<div class="basis-card">' +
      '<div class="sec-title" style="margin-bottom:2px"><span>Price Basis Reconciliation</span><span class="mono" style="font-weight:400">Exact 1e18 BigInt Normalisation</span></div>' +
      (normSteps.length ? '<div class="basis-flow">' + normSteps.join("") + "</div>" : "") +
      (feedSteps.length ? '<div class="basis-feeds">' + feedSteps.join("") + "</div>" : "") +
      (hasUnverified
        ? '<div class="basis-warn-banner"><strong>Unverified Feed Basis:</strong> This Chainlink equity feed is not explicitly labelled as a Robinhood multiplier-adjusted Tokenized Equity feed. Cross-basis price comparison is deliberately skipped to prevent false discrepancies.</div>'
        : "") +
    "</div>"
  );
}

function renderCorporateActions(pkg) {
  const caObs = pkg.observations.find((o) => o.id === "obs_rhj_corporate_actions");
  if (!caObs || caObs.status !== "ok" || !Array.isArray(caObs.value) || caObs.value.length === 0) return "";
  const fmtDate = (d) => (d && d.year ? d.year + "-" + String(d.month).padStart(2, "0") + "-" + String(d.day).padStart(2, "0") : "unscheduled");
  return (
    '<div>' +
      '<h3 class="sec-title"><span>Corporate Actions Ledger</span><span class="mono" style="font-weight:400">' + caObs.value.length + ' record(s)</span></h3>' +
      '<div class="ca-list">' +
        caObs.value.slice(0, 6).map((ca) => {
          const inProg = ca.status === "CORPORATE_ACTION_STATUS_IN_PROGRESS";
          const typeLabel = String(ca.type || "").replace("CORPORATE_ACTION_TYPE_", "").replace(/_/g, " ");
          const detailsStr = ca.details ? Object.entries(ca.details).map(([k, v]) => k + ": " + JSON.stringify(v)).join(" ") : "";
          return (
            '<div class="ca-item' + (inProg ? "" : " completed") + '">' +
              '<div>' + (inProg ? sevBadge("warning", "IN PROGRESS") : '<span class="badge badge-neutral">COMPLETED</span>') +
              ' <strong class="mono">' + esc(typeLabel) + '</strong> <span class="mono" style="color:var(--ink-secondary)">' + esc(detailsStr) + "</span></div>" +
              '<div class="mono" style="font-size:11.5px;color:var(--ink-secondary)">Ex-date: ' + esc(fmtDate(ca.exDate)) + " · Process: " + esc(fmtDate(ca.processDate)) + "</div>" +
            "</div>"
          );
        }).join("") +
      "</div>" +
    "</div>"
  );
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
        '<div class="asset-sub">' + esc(id.name || "Not found in official Robinhood Chain registry") + (blockscout ? ' · <a href="' + blockscout + '" target="_blank" rel="noopener">' + esc(id.contract) + " ↗</a>" : "") + "</div>" +
        '<div class="asset-sub" style="margin-top:3px">Pinned block: ' + (block ? "#" + esc(block.number) + " (" + esc(block.hash.slice(0, 14)) + "…)" : "none") + " · Content hash: " + esc(pkg.evidence.content_hash.slice(0, 18)) + "…</div>" +
      "</div>" +
      '<div class="actions-row">' +
        '<button id="btn-verify-offline" class="btn-primary" type="button">Verify Proof (Offline)</button>' +
        '<button id="btn-verify-onchain" type="button">Verify On-Chain Block</button>' +
        '<button id="btn-tamper-test" class="btn-danger-ghost" type="button">Tamper Test</button>' +
        '<button id="btn-share-link" type="button">Share Link</button>' +
        '<button id="btn-download-json" type="button">Download JSON</button>' +
      "</div>" +
    "</div>" +

    '<div id="verify-box" class="verify-box"></div>' +

    '<div class="metrics-grid">' +
      '<div class="metric-box">' +
        '<div class="metric-label">Normalised Token Mid</div>' +
        '<div class="metric-val">' + (rhNorm && rhNorm.value ? "$" + esc(rhNorm.value) : "—") + "</div>" +
        '<div class="metric-note">Raw share: ' + (rhRaw && rhRaw.value ? "$" + esc(rhRaw.value) : "—") + "</div>" +
      "</div>" +
      '<div class="metric-box">' +
        '<div class="metric-label">Primary Chainlink Feed</div>' +
        '<div class="metric-val">' + (firstCl && firstCl.value ? "$" + esc(firstCl.value) : "No feed") + "</div>" +
        '<div class="metric-note">Spread vs RHJ: ' + (firstCmp && firstCmp.value !== null ? esc(firstCmp.value) + " bps" : "n/a") + "</div>" +
      "</div>" +
      '<div class="metric-box">' +
        '<div class="metric-label">On-Chain uiMultiplier()</div>' +
        '<div class="metric-val">' + (multDrv && multDrv.value ? esc(Number(multDrv.value).toFixed(6)) + "×" : "—") + "</div>" +
        '<div class="metric-note">oraclePaused: ' + esc(String(pkg.session.oracle_paused)) + " · halt: " + esc(String(pkg.session.trading_halt)) + "</div>" +
      "</div>" +
      '<div class="metric-box">' +
        '<div class="metric-label">Corporate Action Context</div>' +
        '<div class="metric-val" style="font-size:13px;margin-top:6px">' + (ca ? statusBadge(ca.status) : "—") + "</div>" +
        '<div class="metric-note">Session bucket: ' + esc(pkg.session.active_session_capability.capability_key || "closed") + "</div>" +
      "</div>" +
    "</div>" +

    renderBasisCard(pkg) +
    renderCorporateActions(pkg) +

    '<div>' +
      '<h3 class="sec-title"><span>Deterministic Signals</span><span class="mono" style="font-weight:400">' + pkg.signals.length + ' rules · ' + esc(pkg.signals[0]?.rules_version || "") + '</span></h3>' +
      '<div class="table-wrap"><table class="ledger"><colgroup><col style="width:19%"/><col style="width:23%"/><col style="width:18%"/><col style="width:40%"/></colgroup><thead><tr><th>Signal</th><th>Subject</th><th>Status</th><th>Explanation</th></tr></thead><tbody>' +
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
      '<h3 class="sec-title"><span>Per-Session Trading Capabilities</span><span class="mono" style="font-weight:400">shape: ' + esc(pkg.session.asset_capabilities.source_shape) + "</span></h3>" +
      '<div class="table-wrap"><table class="ledger"><colgroup><col style="width:20%"/><col style="width:40%"/><col style="width:40%"/></colgroup><thead><tr><th>Session Bucket</th><th>Whole Share</th><th>Fractional</th></tr></thead><tbody>' +
        ["market", "extended", "overnight"].map((k) => {
          const b = pkg.session.asset_capabilities[k];
          return "<tr><td class='mono' style='font-weight:600'>" + k + "</td><td>" + statusBadge(b.whole.status) + " <span class='mono' style='color:var(--ink-muted)'>(" + esc(String(b.whole.raw)) + ")</span></td><td>" + statusBadge(b.fractional.status) + " <span class='mono' style='color:var(--ink-muted)'>(" + esc(String(b.fractional.raw)) + ")</span></td></tr>";
        }).join("") +
      "</tbody></table></div>" +
    "</div>" +

    '<details class="raw-block"><summary>Normalised Derivations (' + pkg.derivations.length + ' exact BigInt calculations) &amp; Raw Observations Provenance (' + pkg.observations.length + ')</summary>' +
      '<div class="table-wrap" style="margin-top:10px"><table class="ledger"><colgroup><col style="width:28%"/><col style="width:18%"/><col style="width:20%"/><col style="width:34%"/></colgroup><thead><tr><th>Derivation</th><th>Value</th><th>Unit</th><th>Formula</th></tr></thead><tbody>' +
        pkg.derivations.map((d) =>
          "<tr><td class='mono'>" + esc(d.id) + "</td><td class='mono' style='font-weight:600'>" + esc(d.value ?? "null") + "</td><td class='mono'>" + esc(d.unit || "—") + "</td><td class='mono' style='color:var(--ink-secondary)'>" + esc(d.formula) + "</td></tr>"
        ).join("") +
      "</tbody></table></div>" +
      '<div class="table-wrap" style="margin-top:10px"><table class="ledger"><colgroup><col style="width:26%"/><col style="width:12%"/><col style="width:22%"/><col style="width:40%"/></colgroup><thead><tr><th>Observation ID</th><th>Status</th><th>Source</th><th>Source Timestamp / Block</th></tr></thead><tbody>' +
        pkg.observations.map((o) =>
          "<tr><td class='mono'>" + esc(o.id) + "</td><td>" + statusBadge(o.status) + "</td><td class='mono'>" + esc(o.source_id) + "</td><td class='mono'>" + esc(o.source_timestamp || o.observed_at) + (o.block ? " · blk #" + esc(o.block.number) : "") + "</td></tr>"
        ).join("") +
      "</tbody></table></div>" +
    "</details>" +

    '<div>' +
      '<h3 class="sec-title"><span>Proof &amp; Privacy Boundaries</span></h3>' +
      '<div class="boundaries-grid">' +
        '<div><strong>Integrity ≠ Truth</strong>' + esc(pkg.proof_boundaries.integrity_not_truth) + "</div>" +
        '<div><strong>On-Chain Reproducibility</strong>' + esc(pkg.proof_boundaries.onchain_reproducibility) + "</div>" +
        '<div><strong>Off-Chain API Attestation</strong>' + esc(pkg.proof_boundaries.offchain_api_attestation) + "</div>" +
        '<div><strong>Model Boundary</strong>' + esc(pkg.proof_boundaries.model_interpretation_boundary) + "</div>" +
      "</div>" +
    "</div>" +

    '<details class="raw-block"><summary>Inspect Full Signed Evidence JSON (' + pkg.evidence.sources.length + ' provenance sources · ' + esc(pkg.evidence.canonicalization) + ')</summary>' +
      '<pre class="json-view">' + esc(JSON.stringify(pkg, null, 2)) + "</pre>" +
    "</details>";

  $("btn-verify-offline").addEventListener("click", () => runVerify(pkg, false, false, $("verify-box")));
  $("btn-verify-onchain").addEventListener("click", () => runVerify(pkg, true, false, $("verify-box")));
  $("btn-tamper-test").addEventListener("click", () => {
    const fake = JSON.parse(JSON.stringify(pkg));
    const pObs = fake.observations.find((o) => o.id === "obs_rhj_price");
    if (pObs && pObs.value) pObs.value.bid = "999999.00";
    else fake.asset_identity.symbol = "TAMPERED";
    runVerify(fake, false, true, $("verify-box"));
  });
  $("btn-share-link").addEventListener("click", async () => {
    const u = new URL(window.location.href);
    u.searchParams.set("asset", id.symbol || pkg.query.input);
    u.searchParams.set("tab", "explorer");
    await navigator.clipboard.writeText(u.toString());
    showToast("Shareable proof link copied");
  });
  $("btn-download-json").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (id.symbol || "asset") + "-evidence" + (block ? "-blk" + block.number : "") + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
    showToast("Downloaded signed evidence JSON");
  });
}

async function runVerify(pkg, onchain, isTamper, targetEl, expectedSigner) {
  targetEl.className = "verify-box visible";
  targetEl.innerHTML = '<div class="mono">Running ' + (onchain ? "offline + live Robinhood Chain pinned-block" : "RFC 8785 hash, EIP-712, and deterministic rule recomputation") + " checks…</div>";
  const body = { evidence: pkg, onchain };
  if (expectedSigner) body.expected_signer = expectedSigner;
  const res = await fetch("/v1/verify", {
    method: "POST",
    headers: { "content-type": "application/json", ...authHeaders() },
    body: JSON.stringify(body),
  });
  const r = await res.json();
  targetEl.className = "verify-box visible " + (r.valid ? "pass" : "fail");
  const title = isTamper
    ? (r.valid ? "Unexpectedly passed tamper test" : "Tamper Detected — Verification Rejected Package")
    : (r.valid ? "Proof Verified (" + r.checks.length + "/" + r.checks.length + " checks passed)" : "Verification Failed");
  targetEl.innerHTML =
    '<div class="verify-head"><span>' + esc(title) + '</span><span class="mono" style="font-size:11.5px">signer: ' + esc(r.recovered_signer || "none") + "</span></div>" +
    (r.checks || []).map((c) =>
      '<div class="verify-check"><span class="chk-tag ' + (c.passed ? "chk-pass" : "chk-fail") + '">' + (c.passed ? "[PASS]" : "[FAIL]") + '</span><span><strong>' + esc(c.name) + ":</strong> " + esc(c.details) + "</span></div>"
    ).join("");
}

// Alerts Tab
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
  $("alerts-list").innerHTML = d.alerts.map((a, idx) =>
    '<div class="alert-card">' +
      '<div class="alert-top">' +
        '<div>' + sevBadge(a.severity, a.severity.toUpperCase()) + ' <strong class="mono">' + esc(a.symbol) + "</strong> — " + esc(a.title) + "</div>" +
        '<span class="mono" style="font-size:11.5px;color:var(--ink-muted)">blk #' + esc(a.proof_ref.block_number || "n/a") + " · " + esc(a.proof_ref.content_hash.slice(0, 14)) + "…</span>" +
      "</div>" +
      '<div style="font-size:13px;color:var(--ink-secondary)">' + esc(a.summary) + "</div>" +
      '<div class="alert-copy">' + esc(a.formatted.x_post) + "</div>" +
      '<div class="alert-actions">' +
        '<button type="button" class="btn-sm" data-inspect="' + esc(a.symbol) + '">Inspect ' + esc(a.symbol) + " Proof</button>" +
        '<button type="button" class="btn-sm" data-copy-x="' + idx + '">Copy X Post</button>' +
        '<button type="button" class="btn-sm" data-copy-tg="' + idx + '">Copy Telegram Markdown</button>' +
      "</div>" +
    "</div>"
  ).join("");

  document.querySelectorAll("[data-inspect]").forEach((b) => {
    b.addEventListener("click", () => selectAsset(b.dataset.inspect, true));
  });
  document.querySelectorAll("[data-copy-x]").forEach((b) => {
    b.addEventListener("click", async () => {
      await navigator.clipboard.writeText(d.alerts[Number(b.dataset.copyX)].formatted.x_post);
      showToast("Copied X post");
    });
  });
  document.querySelectorAll("[data-copy-tg]").forEach((b) => {
    b.addEventListener("click", async () => {
      await navigator.clipboard.writeText(d.alerts[Number(b.dataset.copyTg)].formatted.telegram_markdown);
      showToast("Copied Telegram Markdown");
    });
  });
}

$("btn-scan-alerts").addEventListener("click", () => loadAlerts(true));
$("alert-sev").addEventListener("change", () => loadAlerts(false));

// Verify Any Proof Workbench
$("btn-wb-load-current").addEventListener("click", () => {
  if (!state.currentPkg) { showToast("Load an asset first"); return; }
  $("wb-json").value = JSON.stringify(state.currentPkg, null, 2);
  showToast("Loaded current " + (state.currentPkg.asset_identity.symbol || "asset") + " package");
});
$("btn-wb-load-tampered").addEventListener("click", () => {
  if (!state.currentPkg) { showToast("Load an asset first"); return; }
  const fake = JSON.parse(JSON.stringify(state.currentPkg));
  const pObs = fake.observations.find((o) => o.id === "obs_rhj_price");
  if (pObs && pObs.value) pObs.value.bid = "999999.00";
  else fake.asset_identity.symbol = "TAMPERED";
  $("wb-json").value = JSON.stringify(fake, null, 2);
  showToast("Loaded tampered copy — click Verify");
});
$("wb-file").addEventListener("change", async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  $("wb-json").value = await f.text();
  showToast("Loaded " + f.name);
});
$("btn-wb-run").addEventListener("click", () => {
  let pkg;
  try { pkg = JSON.parse($("wb-json").value); }
  catch (err) {
    const box = $("wb-result");
    box.className = "verify-box visible fail";
    box.innerHTML = '<div class="verify-head">Invalid JSON</div><div class="mono">' + esc(err.message) + "</div>";
    return;
  }
  const onchain = $("wb-onchain").checked;
  const expected = $("wb-signer").value.trim() || undefined;
  runVerify(pkg, onchain, false, $("wb-result"), expected);
});

// Developers & Utility Tiers Tab
function renderDevSnippets() {
  const origin = window.location.origin;
  const sym = (state.currentPkg && state.currentPkg.asset_identity.symbol) || state.selectedSymbol || "GOOGL";
  const curlCmd = "curl -s " + origin + "/v1/assets/" + encodeURIComponent(sym) + "/state | jq '{identity: .asset_identity.status, session: .session.end_user_clock.name, signals: [.signals[] | {id, status}], hash: .evidence.content_hash}'";
  const verifyCmd = "curl -s " + origin + "/v1/assets/" + encodeURIComponent(sym) + "/state | npm run verify -- - --onchain";
  const mcpJson = JSON.stringify({ mcpServers: { "evidence-layer": { command: "npx", args: ["tsx", "src/mcp/server.ts"] } } }, null, 2);
  const tsCode = 'const res = await fetch("' + origin + '/v1/assets/' + sym + '/state");\\nconst pkg = await res.json();\\nconst check = await fetch("' + origin + '/v1/verify", {\\n  method: "POST",\\n  headers: { "content-type": "application/json" },\\n  body: JSON.stringify({ evidence: pkg, onchain: true })\\n}).then(r => r.json());\\nconsole.log(check.valid, pkg.signals);';

  $("dev-snippets").innerHTML = [
    { id: "sn-curl", title: "REST API (curl)", code: curlCmd },
    { id: "sn-verify", title: "Zero-Trust On-Chain CLI Verify", code: verifyCmd },
    { id: "sn-ts", title: "TypeScript / Agent Fetch + Verify", code: tsCode },
    { id: "sn-mcp", title: "MCP Server Config (Claude / Cursor)", code: mcpJson },
  ].map((s) =>
    '<div class="snippet-card">' +
      '<div class="snippet-head"><h3>' + esc(s.title) + '</h3><button type="button" class="btn-sm" data-copy-sn="' + s.id + '">Copy</button></div>' +
      '<pre class="code-snippet" id="' + s.id + '">' + esc(s.code) + "</pre>" +
    "</div>"
  ).join("");

  document.querySelectorAll("[data-copy-sn]").forEach((b) => {
    b.addEventListener("click", async () => {
      await navigator.clipboard.writeText($(b.dataset.copySn).textContent);
      showToast("Copied snippet");
    });
  });
}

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
    showToast("No browser wallet detected — use /v1/auth/nonce via API");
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
    const signature = await window.ethereum.request({ method: "personal_sign", params: [nonceData.message, address] });
    const verRes = await fetch("/v1/auth/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address, signature }),
    });
    const verData = await verRes.json();
    if (!verRes.ok) { showToast("Verification failed: " + (verData.error?.message || verRes.status)); return; }
    state.bearerToken = verData.token;
    state.callerTier = verData.policy.id;
    state.callerWallet = address;
    $("tier-pill").textContent = "tier: " + state.callerTier + " (" + address.slice(0, 6) + "…" + address.slice(-4) + ")";
    $("tier-pill").className = "badge badge-ok";
    $("wallet-btn").textContent = "Wallet Verified";
    showToast("Verified wallet (" + state.callerTier + " tier)");
    loadTiers();
  } catch (err) {
    showToast("Wallet sign-in cancelled");
  }
});

// Boot from URL query params (?asset=NVDA&tab=explorer)
(function boot() {
  const params = new URLSearchParams(window.location.search);
  const assetParam = params.get("asset");
  const tabParam = params.get("tab");
  if (assetParam) state.selectedSymbol = assetParam.trim();
  renderFeaturedChips();
  tickLiveClock();
  setInterval(tickLiveClock, 1000);
  loadSessionClocks();
  setInterval(loadSessionClocks, 30_000);
  loadDirectory();
  loadTiers();
  renderDevSnippets();
  if (tabParam && ["explorer", "alerts", "verify", "dev"].includes(tabParam)) switchTab(tabParam);
})();
`;
