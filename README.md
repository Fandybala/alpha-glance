# Alpha Glance

**Your Binance watchlist, at a glance — on Even Realities G2 glasses.**

Alpha Glance turns the G2 glasses into a one-glance market terminal. Open the app
and you get a live watchlist of the major USDT pairs with real Binance prices and
24h change. Select a coin and its glance card fills the display: last price, 24h
change, high/low and quote volume — big, monochrome, readable in a second.
Prices refresh every 30 seconds while you wear the glasses. No account, no API
key, no custody: read-only public market data only.

## Track

**03 — Exchanges & Stocks (Binance).** The app is built entirely on the Binance
public REST API, one of the apps listed for this track.

## Who it is for

Crypto holders and traders who check prices dozens of times a day and want the
answer without reaching for their phone — walking, commuting, in a meeting.
The whole interaction is: look, tap once, look away.

## How it works

- A WebView page (TypeScript + Vite) runs inside the Even App and drives the
  glasses through `@evenrealities/even_hub_sdk`.
- On launch it creates the startup page: a header text container plus a list
  container holding the watchlist (BTC, ETH, SOL, BNB, XRP, DOGE vs USDT).
- Prices come from `GET https://api.binance.com/api/v3/ticker/24hr`
  (keyless public endpoint, whitelisted in `app.json`).
- Selecting a list item rebuilds the page as a detail glance card
  (price / change / 24h high / low / volume). Tapping the card or the
  **Watchlist** menu item returns to the list; **Refresh** re-fetches on demand.
- The detail card is also where you act: **Alert +1%** / **Alert −1%** sets a
  one-shot price alert from the glasses. Alerts persist in app storage, are
  checked on every refresh, and when one triggers the card shows the crossing
  and the alert clears itself. **Clear alert** removes it manually.
- A 30-second timer keeps the visible card current with incremental text
  upgrades (no full rebuild on the detail page).
- Outside the Even App WebView the same page degrades to a mirror panel that
  shows exactly what the glasses display, so the flow can be reviewed in any
  browser.

## Safety

Read-only market data. The app never asks for credentials, never holds funds,
never places orders, and gives no financial advice.

## Setup

```bash
npm install
npm run dev        # local dev server on http://127.0.0.1:5173
npm run build      # production build into dist/
```

Run it in the Even Hub simulator by pointing the simulator at the dev server
URL, or package it for a device:

```bash
evenhub pack app.json dist   # produces the .ehpk package
```

## What existed before the hackathon (disclosure)

Nothing of this app existed before the build week. The only pre-existing
assets are public open-source libraries (`@evenrealities/even_hub_sdk`, Vite,
TypeScript) and the Binance public API. All application code, the app.json
manifest and this README were written during the hackathon build week
(23–29 Nov 2026).

## Feature requests for the Even Hub APIs (max 5)

1. **Document the simulator automation port** — an official endpoint list for
   input injection and frame capture would make CI demos and regression
   testing straightforward; today the surface has to be discovered by probing.
2. **Align the SDK README with the shipped types** — the README shows plain
   object literals for containers, but SDK 0.0.16 ships classes with
   constructors; the examples should construct the classes.
3. **Per-item brightness in list containers** — one brightness level per list
   item would let apps tint a row (e.g. dim the losers, brighten the gainers)
   without leaving the list idiom.
4. **Single-item list label upgrade** — a `listItemUpgrade` counterpart to
   `textContainerUpgrade` so a live list can update one row without a full
   page rebuild (which resets scroll position).
5. **Headless simulator mode** — a flag to run without WebKitGTK/a display for
   CI screenshots would help teams automate demo capture.
