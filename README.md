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

## Run it

```bash
npm install
cp .env.example .env      # optional: add your POLYMARKET_API_KEY / PORT
npm start
```

Then open <http://localhost:3000>.

For development with auto-reload: `npm run dev`.

## How it works

```
public/            Frontend (vanilla JS, no build step)
  index.html       Markup for the two views + bet modal
  styles.css       70% white / 30% blue theme
  app.js           Search, add-to-dashboard, bets, filters, refresh
server.js          Express server: serves the UI and proxies the Polymarket API
                   (caches markets, handles search/sort/filter, hides the API key)
```

The server fetches a batch of active markets from the Gamma API, caches them for a
minute, and serves search / sort / filter from memory so the UI feels instant.
Your saved markets and bet amounts are stored in `localStorage` in your browser.
