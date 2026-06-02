/* ============================================================
 * Polymarket Dashboard — frontend
 * Saved markets + bets live in localStorage so your dashboard
 * persists across reloads without any login.
 * ============================================================ */

const STORE_KEY = "pmd:savedMarkets";

/** @type {Record<string, SavedMarket>} */
let saved = loadSaved();
let exploreMarkets = [];
let pendingMarket = null; // market awaiting bet details in the modal

/* ---------------- Storage ---------------- */
function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
  } catch {
    return {};
  }
}
function persist() {
  localStorage.setItem(STORE_KEY, JSON.stringify(saved));
  updateDashCount();
}

/* ---------------- Formatting helpers ---------------- */
const usd = (n) =>
  "$" + Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
const usdCents = (n) =>
  "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function timeLeft(endDate) {
  if (!endDate) return "No end date";
  const ms = Date.parse(endDate) - Date.now();
  if (!Number.isFinite(ms)) return "No end date";
  if (ms <= 0) return "Ended";
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  if (days > 0) return `${days}d ${hours}h left`;
  const mins = Math.floor((ms % 3600000) / 60000);
  return `${hours}h ${mins}m left`;
}

/* ---------------- API ---------------- */
async function apiGet(url) {
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

/* ============================================================
 * EXPLORE VIEW
 * ============================================================ */
const $search = document.getElementById("search-input");
const $exploreSort = document.getElementById("explore-sort");
const $exploreGrid = document.getElementById("explore-grid");
const $exploreStatus = document.getElementById("explore-status");

let searchTimer = null;
function scheduleExplore() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadExplore, 250);
}

async function loadExplore() {
  const search = $search.value.trim();
  const sort = $exploreSort.value;
  $exploreStatus.textContent = search ? `Searching “${search}”…` : "Loading top markets…";
  try {
    const params = new URLSearchParams({ search, sort, limit: "48" });
    const { markets, count } = await apiGet(`/api/markets?${params}`);
    exploreMarkets = markets;
    $exploreStatus.textContent = search
      ? `${count} market${count === 1 ? "" : "s"} match “${search}”`
      : `Showing top ${markets.length} markets by ${sortLabel(sort)}`;
    renderExplore();
  } catch (err) {
    $exploreStatus.textContent = "";
    $exploreGrid.innerHTML = errorState(err.message);
  }
}

function sortLabel(sort) {
  return (
    {
      "volume-desc": "volume",
      "volume-asc": "lowest volume",
      "liquidity-desc": "liquidity",
      "liquidity-asc": "lowest liquidity",
      "ending-soon": "ending soonest",
      "ending-late": "ending latest",
    }[sort] || "volume"
  );
}

function renderExplore() {
  if (!exploreMarkets.length) {
    $exploreGrid.innerHTML = `<div class="empty"><div class="big">🤷</div>No markets found. Try a different search.</div>`;
    return;
  }
  $exploreGrid.innerHTML = exploreMarkets.map(exploreCard).join("");
}

function exploreCard(m) {
  const isAdded = Boolean(saved[m.id]);
  return `
    <article class="card">
      <div class="card-top">
        ${m.image ? `<img class="card-thumb" src="${esc(m.image)}" alt="" onerror="this.style.display='none'"/>` : ""}
        <p class="card-q">${esc(m.question)}</p>
        <button class="btn-add ${isAdded ? "is-added" : ""}" title="${isAdded ? "Already on your dashboard" : "Add to My Dashboard"}"
          data-add="${esc(m.id)}">${isAdded ? "✓" : "+"}</button>
      </div>
      ${outcomesHTML(m)}
      <div class="meta">
        <span>Volume <b>${usd(m.volume)}</b></span>
        <span>Liquidity <b>${usd(m.liquidity)}</b></span>
        <span>⏳ <b>${esc(timeLeft(m.endDate))}</b></span>
      </div>
    </article>`;
}

function outcomesHTML(m) {
  const top = [...m.outcomes].sort((a, b) => b.price - a.price).slice(0, 3);
  return `<div class="outcomes">${top
    .map(
      (o) =>
        `<div class="outcome"><span class="o-label">${esc(o.label)}</span><span class="o-odds">${o.odds.toFixed(1)}%</span></div>`
    )
    .join("")}</div>`;
}

/* ============================================================
 * BET MODAL  (the "+" flow)
 * ============================================================ */
const $modal = document.getElementById("bet-modal");
const $betTitle = document.getElementById("bet-modal-title");
const $betQ = document.getElementById("bet-modal-q");
const $betOutcome = document.getElementById("bet-outcome");
const $betAmount = document.getElementById("bet-amount");

function openBetModal(market, existing) {
  pendingMarket = market;
  $betTitle.textContent = existing ? "Edit your bet" : "Add to dashboard";
  $betQ.textContent = market.question;
  $betOutcome.innerHTML = market.outcomes
    .map((o) => `<option value="${esc(o.label)}">${esc(o.label)} — ${o.odds.toFixed(1)}%</option>`)
    .join("");
  if (existing) {
    $betOutcome.value = existing.outcome;
    $betAmount.value = existing.amount || "";
  } else {
    $betAmount.value = "";
  }
  $modal.hidden = false;
  $betAmount.focus();
}
function closeBetModal() {
  $modal.hidden = true;
  pendingMarket = null;
}

function saveBet() {
  if (!pendingMarket) return;
  const m = pendingMarket;
  const outcome = $betOutcome.value;
  const amount = Math.max(0, Number($betAmount.value) || 0);
  const picked = m.outcomes.find((o) => o.label === outcome) || m.outcomes[0];

  saved[m.id] = {
    id: m.id,
    question: m.question,
    slug: m.slug,
    url: m.url,
    image: m.image,
    endDate: m.endDate,
    volume: m.volume,
    liquidity: m.liquidity,
    outcomes: m.outcomes,
    // user's bet
    outcome,
    amount,
    oddsAtBet: picked ? picked.odds : null,
    addedAt: saved[m.id]?.addedAt || Date.now(),
  };
  persist();
  closeBetModal();
  renderExplore();
  if (currentView === "dashboard") renderDashboard();
}

/* ============================================================
 * MY DASHBOARD VIEW
 * ============================================================ */
const $dashGrid = document.getElementById("dash-grid");
const $dashStats = document.getElementById("dash-stats");
const $dashStatus = document.getElementById("dash-status");
const $dashFilter = document.getElementById("dash-filter");
const $dashCount = document.getElementById("dash-count");

function updateDashCount() {
  $dashCount.textContent = Object.keys(saved).length;
}

function dashList() {
  const items = Object.values(saved);
  const filter = $dashFilter.value;
  const sorters = {
    "ending-soon": (a, b) => endTs(a) - endTs(b),
    "highest-bet": (a, b) => (b.amount || 0) - (a.amount || 0),
    "highest-volume": (a, b) => (b.volume || 0) - (a.volume || 0),
    "lowest-volume": (a, b) => (a.volume || 0) - (b.volume || 0),
    "highest-liquidity": (a, b) => (b.liquidity || 0) - (a.liquidity || 0),
    all: (a, b) => (b.addedAt || 0) - (a.addedAt || 0),
  };
  return items.sort(sorters[filter] || sorters.all);
}
function endTs(m) {
  const t = m.endDate ? Date.parse(m.endDate) : NaN;
  return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
}

function renderDashboard() {
  const items = dashList();

  // Stats
  const totalBet = items.reduce((s, m) => s + (Number(m.amount) || 0), 0);
  const totalVol = items.reduce((s, m) => s + (Number(m.volume) || 0), 0);
  $dashStats.innerHTML = `
    <div class="stat"><div class="stat-val">${items.length}</div><div class="stat-label">Markets</div></div>
    <div class="stat"><div class="stat-val">${usdCents(totalBet)}</div><div class="stat-label">Total wagered</div></div>
    <div class="stat"><div class="stat-val">${usd(totalVol)}</div><div class="stat-label">Combined volume</div></div>`;

  if (!items.length) {
    $dashGrid.innerHTML = `<div class="empty"><div class="big">📊</div>
      Your dashboard is empty.<br/>Head to <b>Explore</b>, search a market and hit <b>+</b> to add it.</div>`;
    return;
  }
  $dashGrid.innerHTML = items.map(dashCard).join("");
}

function dashCard(m) {
  const current = (m.outcomes.find((o) => o.label === m.outcome) || {}).odds;
  return `
    <article class="card">
      <div class="card-top">
        ${m.image ? `<img class="card-thumb" src="${esc(m.image)}" alt="" onerror="this.style.display='none'"/>` : ""}
        <p class="card-q">${esc(m.question)}</p>
      </div>

      <div class="bet-info">
        <span class="bet-label">Bet: <b>${esc(m.outcome)}</b></span>
        <span><b>${usdCents(m.amount)}</b></span>
      </div>

      <div class="meta">
        <span>Odds now <b>${current != null ? current.toFixed(1) + "%" : "—"}</b></span>
        ${m.oddsAtBet != null ? `<span>At bet <b>${m.oddsAtBet.toFixed(1)}%</b></span>` : ""}
        <span>Vol <b>${usd(m.volume)}</b></span>
        <span>⏳ <b>${esc(timeLeft(m.endDate))}</b></span>
      </div>

      <div class="card-actions">
        <button class="btn-ghost" data-edit="${esc(m.id)}">Edit bet</button>
        <a class="link" href="${esc(m.url)}" target="_blank" rel="noopener">View ↗</a>
        <button class="btn-danger" data-remove="${esc(m.id)}" style="margin-left:auto">Remove</button>
      </div>
    </article>`;
}

// Pull fresh odds/volume for saved markets.
async function refreshDashboard() {
  const ids = Object.keys(saved);
  if (!ids.length) return;
  $dashStatus.textContent = "Refreshing live odds…";
  try {
    const { markets } = await apiGet(`/api/markets/by-id?ids=${encodeURIComponent(ids.join(","))}`);
    for (const m of markets) {
      if (saved[m.id]) {
        saved[m.id].outcomes = m.outcomes;
        saved[m.id].volume = m.volume;
        saved[m.id].liquidity = m.liquidity;
        saved[m.id].endDate = m.endDate;
      }
    }
    persist();
    renderDashboard();
    $dashStatus.textContent = `Updated ${new Date().toLocaleTimeString()}`;
  } catch (err) {
    $dashStatus.textContent = "Could not refresh: " + err.message;
  }
}

/* ============================================================
 * Wiring / events
 * ============================================================ */
let currentView = "explore";

function switchView(view) {
  currentView = view;
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.view === view));
  document.getElementById("view-explore").classList.toggle("is-active", view === "explore");
  document.getElementById("view-dashboard").classList.toggle("is-active", view === "dashboard");
  if (view === "dashboard") renderDashboard();
}

document.querySelectorAll(".tab").forEach((t) =>
  t.addEventListener("click", () => switchView(t.dataset.view))
);

$search.addEventListener("input", scheduleExplore);
$exploreSort.addEventListener("change", loadExplore);
$dashFilter.addEventListener("change", renderDashboard);
document.getElementById("refresh-btn").addEventListener("click", refreshDashboard);

// Delegated clicks for dynamically rendered buttons.
document.body.addEventListener("click", (e) => {
  const addId = e.target.closest("[data-add]")?.dataset.add;
  if (addId) {
    const market = exploreMarkets.find((m) => m.id === addId);
    if (market) openBetModal(market, saved[market.id]);
    return;
  }
  const editId = e.target.closest("[data-edit]")?.dataset.edit;
  if (editId && saved[editId]) {
    openBetModal(saved[editId], saved[editId]);
    return;
  }
  const removeId = e.target.closest("[data-remove]")?.dataset.remove;
  if (removeId) {
    delete saved[removeId];
    persist();
    renderDashboard();
    renderExplore();
  }
});

document.getElementById("bet-save").addEventListener("click", saveBet);
document.getElementById("bet-cancel").addEventListener("click", closeBetModal);
$modal.addEventListener("click", (e) => {
  if (e.target === $modal) closeBetModal();
});

/* ---------------- Utilities ---------------- */
function esc(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}
function errorState(msg) {
  return `<div class="empty"><div class="big">⚠️</div>${esc(msg)}<br/>
    <span style="font-size:13px">Check your connection or POLYMARKET_GAMMA_URL in .env.</span></div>`;
}

/* ---------------- Boot ---------------- */
updateDashCount();
loadExplore();
