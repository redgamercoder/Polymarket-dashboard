# Polymarket Dashboard

A clean dashboard for tracking Polymarket bets. Search live markets, hit **+** to
add one to your personal dashboard, record how much you bet and on which outcome,
and watch the odds, volume and time-left — with filters for the markets that
matter (ending soon, your biggest bet, highest volume, and more).

The UI follows a **70% white / 30% blue** theme.

## Features

- 🔎 **Search bar** — type a topic (election, bitcoin, fed rate…) and browse live markets.
- ➕ **One-click add** — every market card has a `+`. Click it, choose your outcome
  and enter the amount you bet, and it lands on **My Dashboard**.
- 📊 **My Dashboard** — shows every saved market with:
  - the outcome you backed and **how much you bet**,
  - **odds now** vs. odds when you placed the bet,
  - market **volume**, **liquidity** and **time left**,
  - summary stats: number of markets, total wagered, combined volume.
- 🧮 **Filters & sorting** — Explore by highest/lowest volume, liquidity, ending
  soon/latest; Dashboard by ending soon, your highest bet, highest/lowest volume, etc.
- ↻ **Live refresh** — pull fresh odds & volume for your saved markets on demand.
- 💾 Your dashboard persists locally in the browser (no login required).

## Polymarket API

Market data comes from Polymarket's public **Gamma API**
(`https://gamma-api.polymarket.com`), which does **not** require a key for reading
markets, prices, volume and odds — so the dashboard works out of the box.

If you have a Polymarket API key (e.g. a CLOB credential), set `POLYMARKET_API_KEY`
in `.env` and it will be sent as a `Bearer` token on API requests. The key is only
ever used **server-side** — it is never exposed to the browser.

## Run it — pick whichever is easiest

The frontend talks to the Polymarket Gamma API **directly from the browser**, so
you don't actually need a server. Three ways to run it:

### 1. Host it free on GitHub Pages (no terminal, just a URL)
A workflow is included at `.github/workflows/pages.yml`.
1. Merge this branch to `main`.
2. Repo **Settings → Pages → Source: GitHub Actions**.
3. The action publishes the `public/` folder and gives you a live URL.

### 2. Open it locally with any static server
```bash
cd public
python3 -m http.server 8000   # then open http://localhost:8000
```
(Use a server rather than opening the file directly, so ES modules load.)

### 3. With the optional Node backend
```bash
npm install
cp .env.example .env      # optional: POLYMARKET_API_KEY / PORT
npm start                 # http://localhost:3000
```
Use this if you'd rather proxy the API through a server (e.g. to keep a key
server-side). It's entirely optional — the static site works on its own.

## How it works

```
public/            Frontend (vanilla JS, no build step) — works as a static site
  index.html       Markup for the two views + bet modal
  styles.css       70% white / 30% blue theme
  polymarket.js    Calls the Polymarket Gamma API directly; caches/sorts/filters
  app.js           Search, add-to-dashboard, bets, filters, refresh
server.js          OPTIONAL Express server: serves the UI and can proxy the
                   Polymarket API (handy if you want to hide an API key)
```

Markets are fetched from the Gamma API, cached for a minute, and searched /
sorted / filtered in memory so the UI feels instant. Your saved markets and bet
amounts are stored in `localStorage` in your browser.
