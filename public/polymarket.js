/* ============================================================
 * Polymarket client — talks to the public Gamma API directly
 * from the browser. This means the app can run with NO backend:
 * just open index.html or host the /public folder on GitHub Pages.
 *
 * The Gamma market-data API is public (no key needed) and sends
 * permissive CORS headers, so browser requests work fine.
 * ============================================================ */

const GAMMA_URL = "https://gamma-api.polymarket.com";

// Cache a batch of markets for a minute so search feels instant and we
// don't re-fetch on every keystroke.
const _cache = { data: [], fetchedAt: 0 };
const CACHE_TTL_MS = 60 * 1000;

function parseMaybeJSON(value, fallback) {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return fallback;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}
function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function normaliseMarket(m) {
  const outcomes = parseMaybeJSON(m.outcomes, []);
  const prices = parseMaybeJSON(m.outcomePrices, []).map(toNumber);
  const outcomeList = outcomes.map((label, i) => ({
    label,
    price: prices[i] ?? 0,
    odds: Math.round((prices[i] ?? 0) * 1000) / 10,
  }));
  return {
    id: String(m.id ?? m.conditionId ?? m.slug ?? ""),
    conditionId: m.conditionId || "",
    slug: m.slug || "",
    question: m.question || m.title || "Untitled market",
    description: m.description || "",
    image: m.image || m.icon || "",
    endDate: m.endDate || m.end_date_iso || null,
    volume: toNumber(m.volumeNum ?? m.volume),
    liquidity: toNumber(m.liquidityNum ?? m.liquidity),
    active: m.active !== false,
    closed: m.closed === true,
    url: m.slug ? `https://polymarket.com/market/${m.slug}` : "https://polymarket.com",
    outcomes: outcomeList,
  };
}

async function fetchAllMarkets() {
  const fresh = Date.now() - _cache.fetchedAt < CACHE_TTL_MS;
  if (fresh && _cache.data.length) return _cache.data;

  const params = new URLSearchParams({
    active: "true",
    closed: "false",
    archived: "false",
    limit: "500",
    order: "volumeNum",
    ascending: "false",
  });
  const res = await fetch(`${GAMMA_URL}/markets?${params}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Polymarket API responded ${res.status} ${res.statusText}`);
  const json = await res.json();
  const list = Array.isArray(json) ? json : json.data || json.markets || [];
  const data = list.map(normaliseMarket).filter((m) => m.question && m.outcomes.length);
  _cache.data = data;
  _cache.fetchedAt = Date.now();
  return data;
}

function endTs(m) {
  const t = m.endDate ? Date.parse(m.endDate) : NaN;
  return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
}
const SORTERS = {
  "volume-desc": (a, b) => b.volume - a.volume,
  "volume-asc": (a, b) => a.volume - b.volume,
  "liquidity-desc": (a, b) => b.liquidity - a.liquidity,
  "liquidity-asc": (a, b) => a.liquidity - b.liquidity,
  "ending-soon": (a, b) => endTs(a) - endTs(b),
  "ending-late": (a, b) => endTs(b) - endTs(a),
};

/** Search + sort markets, all client-side. */
export async function searchMarkets({ search = "", sort = "volume-desc", limit = 48 } = {}) {
  let markets = await fetchAllMarkets();
  const q = search.trim().toLowerCase();
  if (q) {
    markets = markets.filter(
      (m) => m.question.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)
    );
  }
  const count = markets.length;
  markets = [...markets].sort(SORTERS[sort] || SORTERS["volume-desc"]).slice(0, limit);
  return { count, markets };
}

/** Look up fresh data for specific saved markets. */
export async function marketsById(ids = []) {
  const all = await fetchAllMarkets();
  const byId = new Map(all.map((m) => [m.id, m]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}
