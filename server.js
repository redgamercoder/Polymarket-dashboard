import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = process.env.PORT || 3000;
const GAMMA_URL = (process.env.POLYMARKET_GAMMA_URL || "https://gamma-api.polymarket.com").replace(/\/$/, "");
const API_KEY = process.env.POLYMARKET_API_KEY || "";

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

/* ------------------------------------------------------------------ *
 * Polymarket data layer
 * ------------------------------------------------------------------ */

// Small in-memory cache so we don't hammer the Polymarket API on every
// keystroke. Markets don't change second-to-second, so a short TTL is fine.
const cache = { data: [], fetchedAt: 0 };
const CACHE_TTL_MS = 60 * 1000; // 1 minute

function authHeaders() {
  const headers = { Accept: "application/json" };
  if (API_KEY) headers.Authorization = `Bearer ${API_KEY}`;
  return headers;
}

// Polymarket returns some array fields as JSON-encoded strings.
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

// Normalise a raw Gamma market into the shape the frontend expects.
function normaliseMarket(m) {
  const outcomes = parseMaybeJSON(m.outcomes, []);
  const prices = parseMaybeJSON(m.outcomePrices, []).map(toNumber);

  const outcomeList = outcomes.map((label, i) => ({
    label,
    // Polymarket prices are 0..1 probabilities.
    price: prices[i] ?? 0,
    odds: Math.round((prices[i] ?? 0) * 1000) / 10, // percent, 1 decimal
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

async function fetchMarketsFromPolymarket() {
  // Pull a generous batch of active, open markets sorted by volume. We then do
  // search / sort / filter in memory so the UI feels instant.
  const params = new URLSearchParams({
    active: "true",
    closed: "false",
    archived: "false",
    limit: "500",
    order: "volumeNum",
    ascending: "false",
  });
  const url = `${GAMMA_URL}/markets?${params.toString()}`;
  const res = await fetch(url, { headers: authHeaders() });
  if (!res.ok) {
    throw new Error(`Polymarket API responded ${res.status} ${res.statusText}`);
  }
  const json = await res.json();
  const list = Array.isArray(json) ? json : json.data || json.markets || [];
  return list.map(normaliseMarket).filter((m) => m.question && m.outcomes.length);
}

async function getMarkets() {
  const fresh = Date.now() - cache.fetchedAt < CACHE_TTL_MS;
  if (fresh && cache.data.length) return cache.data;
  const data = await fetchMarketsFromPolymarket();
  cache.data = data;
  cache.fetchedAt = Date.now();
  return data;
}

/* ------------------------------------------------------------------ *
 * Sorting / filtering helpers
 * ------------------------------------------------------------------ */

const SORTERS = {
  "volume-desc": (a, b) => b.volume - a.volume,
  "volume-asc": (a, b) => a.volume - b.volume,
  "liquidity-desc": (a, b) => b.liquidity - a.liquidity,
  "liquidity-asc": (a, b) => a.liquidity - b.liquidity,
  "ending-soon": (a, b) => endTs(a) - endTs(b),
  "ending-late": (a, b) => endTs(b) - endTs(a),
};

function endTs(m) {
  const t = m.endDate ? Date.parse(m.endDate) : NaN;
  return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
}

/* ------------------------------------------------------------------ *
 * Routes
 * ------------------------------------------------------------------ */

// Search + browse markets.
app.get("/api/markets", async (req, res) => {
  try {
    const { search = "", sort = "volume-desc", limit = "40" } = req.query;
    let markets = await getMarkets();

    const q = String(search).trim().toLowerCase();
    if (q) {
      markets = markets.filter(
        (m) =>
          m.question.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q)
      );
    }

    const sorter = SORTERS[sort] || SORTERS["volume-desc"];
    markets = [...markets].sort(sorter);

    const max = Math.min(parseInt(limit, 10) || 40, 200);
    res.json({ count: markets.length, markets: markets.slice(0, max) });
  } catch (err) {
    res.status(502).json({
      error: "Could not reach the Polymarket API.",
      detail: err.message,
    });
  }
});

// Fetch fresh data for a specific set of markets (used by My Dashboard to
// refresh live odds/volume for the markets a user has saved).
app.get("/api/markets/by-id", async (req, res) => {
  try {
    const ids = String(req.query.ids || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const all = await getMarkets();
    const byId = new Map(all.map((m) => [m.id, m]));
    const markets = ids.map((id) => byId.get(id)).filter(Boolean);
    res.json({ markets });
  } catch (err) {
    res.status(502).json({ error: "Could not reach the Polymarket API.", detail: err.message });
  }
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, hasApiKey: Boolean(API_KEY), gamma: GAMMA_URL });
});

app.listen(PORT, () => {
  console.log(`\n  Polymarket dashboard running:  http://localhost:${PORT}`);
  console.log(`  Polymarket API:                ${GAMMA_URL}`);
  console.log(`  API key configured:            ${API_KEY ? "yes" : "no (not required for market data)"}\n`);
});
