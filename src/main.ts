// Alpha Glance — live Binance watchlist for Even Realities G2 glasses.
// Track 03 (Exchanges & Stocks): real Binance public market data, end to end.
// The page runs inside the Even App WebView and drives the glasses through the
// Even Hub SDK; outside the WebView (plain browser) it degrades to a mirror
// panel so the same flow can be reviewed and demoed.

import {
  waitForEvenAppBridge,
  StartUpPageCreateResult,
  CreateStartUpPageContainer,
  RebuildPageContainer,
  ListContainerProperty,
  ListItemContainerProperty,
  TextContainerProperty,
  TextContainerUpgrade,
  MenuContainerProperty,
  MenuItemProperty,
  type EvenAppBridge,
} from '@evenrealities/even_hub_sdk';

const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT'];
const QUERY = '?symbols=' + encodeURIComponent(JSON.stringify(SYMBOLS));
// Binance's official public data endpoint first (api.binance.com geo-blocks
// some regions with HTTP 451; the .vision data host does not). The local
// relay is a dev/simulator fallback for sandboxes without WebView egress.
const ENDPOINTS = [
  'https://data-api.binance.vision/api/v3/ticker/24hr' + QUERY,
  'https://api.binance.com/api/v3/ticker/24hr' + QUERY,
  'http://127.0.0.1:8787/ticker',
];
const REFRESH_MS = 30_000;

type Ticker = {
  symbol: string;
  lastPrice: number;
  priceChangePercent: number;
  highPrice: number;
  lowPrice: number;
  quoteVolume: number;
};

type View = { kind: 'list' } | { kind: 'detail'; symbol: string };

type Alert = { target: number; dir: 'above' | 'below' };

let bridge: EvenAppBridge | null = null;
let tickers = new Map<string, Ticker>();
let alerts = new Map<string, Alert>();
let view: View = { kind: 'list' };
let started = false;

const mirrorEl = document.getElementById('glasses')!;
const logEl = document.getElementById('log')!;

function log(msg: string): void {
  const line = `[${new Date().toLocaleTimeString('en-GB')}] ${msg}`;
  logEl.textContent = line + '\n' + logEl.textContent;
  console.log(line);
}

function fmtPrice(n: number): string {
  if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (n >= 1) return n.toFixed(2);
  return n.toFixed(4);
}

function fmtChange(pct: number): string {
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
}

function fmtVolume(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toFixed(0);
}

function base(symbol: string): string {
  return symbol.replace(/USDT$/, '');
}

// ---------- price alerts (the write action: set from the glasses, persisted) ----------

async function persistAlert(symbol: string): Promise<void> {
  const key = `alert:${symbol}`;
  const value = alerts.has(symbol) ? JSON.stringify(alerts.get(symbol)) : '';
  try {
    if (bridge) await bridge.setLocalStorage(key, value);
    else if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch { /* storage is best-effort */ }
}

async function loadAlerts(): Promise<void> {
  for (const s of SYMBOLS) {
    try {
      const raw = bridge ? await bridge.getLocalStorage(`alert:${s}`) : localStorage.getItem(`alert:${s}`);
      if (raw) alerts.set(s, JSON.parse(raw) as Alert);
    } catch { /* ignore a corrupt entry */ }
  }
  if (alerts.size) log(`Restored ${alerts.size} price alert(s)`);
}

async function setAlert(symbol: string, dir: 'above' | 'below'): Promise<void> {
  const t = tickers.get(symbol);
  if (!t) return;
  const target = dir === 'above' ? t.lastPrice * 1.01 : t.lastPrice * 0.99;
  alerts.set(symbol, { target, dir });
  await persistAlert(symbol);
  log(`Alert set: ${base(symbol)} ${dir} $${fmtPrice(target)}`);
  await showDetail(symbol);
}

async function clearAlert(symbol: string): Promise<void> {
  alerts.delete(symbol);
  await persistAlert(symbol);
  log(`Alert cleared: ${base(symbol)}`);
  await showDetail(symbol);
}

function checkAlerts(): void {
  for (const [symbol, a] of [...alerts]) {
    const t = tickers.get(symbol);
    if (!t) continue;
    const hit = a.dir === 'above' ? t.lastPrice >= a.target : t.lastPrice <= a.target;
    if (hit) {
      alerts.delete(symbol);
      void persistAlert(symbol);
      log(`ALERT HIT: ${base(symbol)} crossed ${a.dir} $${fmtPrice(a.target)} — now $${fmtPrice(t.lastPrice)}`);
      if (view.kind === 'detail' && view.symbol === symbol) void showDetail(symbol);
    }
  }
}

function alertLine(symbol: string): string {
  const a = alerts.get(symbol);
  return a ? `\nAlert: ${a.dir} $${fmtPrice(a.target)}` : '';
}

function listLabels(): string[] {
  return SYMBOLS.map((s) => {
    const t = tickers.get(s);
    if (!t) return `${base(s)}  loading…`;
    return `${base(s)}  ${fmtPrice(t.lastPrice)}  ${fmtChange(t.priceChangePercent)}`;
  });
}

function mirrorList(): void {
  mirrorEl.textContent = 'ALPHA GLANCE — LIVE WATCHLIST\n\n' + listLabels().join('\n');
}

function mirrorDetail(t: Ticker): void {
  mirrorEl.textContent =
    `${base(t.symbol)} / USDT\n\n$${fmtPrice(t.lastPrice)}\n${fmtChange(t.priceChangePercent)} today\n\n` +
    `24h High  $${fmtPrice(t.highPrice)}\n24h Low   $${fmtPrice(t.lowPrice)}\n24h Vol   ${fmtVolume(t.quoteVolume)} USDT` +
    alertLine(t.symbol);
}

// ---------- glasses pages ----------

function listParts() {
  return {
    containerTotalNum: 2,
    textObject: [new TextContainerProperty({
      xPosition: 16, yPosition: 10, width: 544, height: 48,
      containerID: 1, containerName: 'header', zOrderIndex: 1,
      content: 'ALPHA GLANCE — LIVE WATCHLIST', isEventCapture: 0,
    })],
    listObject: [new ListContainerProperty({
      xPosition: 16, yPosition: 66, width: 544, height: 206,
      containerID: 2, containerName: 'watchlist', zOrderIndex: 2,
      itemContainer: new ListItemContainerProperty({ itemCount: SYMBOLS.length, itemName: listLabels() }),
      isEventCapture: 1,
    })],
    menuObject: new MenuContainerProperty({ menuItems: [new MenuItemProperty({ itemName: 'Refresh', itemID: 1 })] }),
  };
}

function listPage(): CreateStartUpPageContainer {
  return new CreateStartUpPageContainer(listParts());
}

function listPageRebuild(): RebuildPageContainer {
  return new RebuildPageContainer(listParts());
}

function detailPage(t: Ticker): RebuildPageContainer {
  return new RebuildPageContainer({
    containerTotalNum: 3,
    textObject: [
      new TextContainerProperty({
        xPosition: 16, yPosition: 10, width: 544, height: 40,
        containerID: 1, containerName: 'detail-title', zOrderIndex: 1,
        content: `${base(t.symbol)} / USDT`, isEventCapture: 0,
      }),
      new TextContainerProperty({
        xPosition: 16, yPosition: 58, width: 544, height: 84,
        containerID: 2, containerName: 'detail-main', zOrderIndex: 2,
        content: `$${fmtPrice(t.lastPrice)}\n${fmtChange(t.priceChangePercent)} today`,
        isEventCapture: 1,
      }),
      new TextContainerProperty({
        xPosition: 16, yPosition: 150, width: 544, height: 110,
        containerID: 3, containerName: 'detail-stats', zOrderIndex: 3,
        content: `24h High  $${fmtPrice(t.highPrice)}\n24h Low   $${fmtPrice(t.lowPrice)}\n24h Vol   ${fmtVolume(t.quoteVolume)} USDT${alertLine(t.symbol)}`,
        isEventCapture: 0,
      }),
    ],
    menuObject: new MenuContainerProperty({
      menuItems: [
        new MenuItemProperty({ itemName: 'Refresh', itemID: 1 }),
        new MenuItemProperty({ itemName: 'Watchlist', itemID: 2 }),
        new MenuItemProperty({ itemName: 'Alert +1%', itemID: 3 }),
        new MenuItemProperty({ itemName: 'Alert -1%', itemID: 4 }),
        ...(alerts.has(t.symbol) ? [new MenuItemProperty({ itemName: 'Clear alert', itemID: 5 })] : []),
      ],
    }),
  });
}

async function showList(): Promise<void> {
  view = { kind: 'list' };
  mirrorList();
  if (!bridge) return;
  if (!started) {
    const result = await bridge.createStartUpPageContainer(listPage());
    started = result === StartUpPageCreateResult.success;
    log(`Startup page: ${result}`);
  } else {
    await bridge.rebuildPageContainer(listPageRebuild());
  }
}

async function showDetail(symbol: string): Promise<void> {
  const t = tickers.get(symbol);
  if (!t) return;
  view = { kind: 'detail', symbol };
  mirrorDetail(t);
  if (!bridge) return;
  await bridge.rebuildPageContainer(detailPage(t));
}

// ---------- data ----------

async function fetchTickers(): Promise<boolean> {
  let lastErr: unknown = null;
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
      const rows = (await res.json()) as Record<string, string>[];
      for (const r of rows) {
        tickers.set(r.symbol, {
          symbol: r.symbol,
          lastPrice: parseFloat(r.lastPrice),
          priceChangePercent: parseFloat(r.priceChangePercent),
          highPrice: parseFloat(r.highPrice),
          lowPrice: parseFloat(r.lowPrice),
          quoteVolume: parseFloat(r.quoteVolume),
        });
      }
      return true;
    } catch (err) {
      lastErr = err;
    }
  }
  log(`Market fetch failed: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`);
  return false;
}

async function refresh(): Promise<void> {
  const ok = await fetchTickers();
  if (!ok) return;
  checkAlerts();
  if (view.kind === 'list') {
    mirrorList();
    if (bridge && started) await bridge.rebuildPageContainer(listPageRebuild());
  } else {
    const t = tickers.get(view.symbol);
    if (!t) return;
    mirrorDetail(t);
    if (bridge) {
      await bridge.textContainerUpgrade(new TextContainerUpgrade({
        containerID: 2, containerName: 'detail-main',
        content: `$${fmtPrice(t.lastPrice)}\n${fmtChange(t.priceChangePercent)} today`,
      }));
      await bridge.textContainerUpgrade(new TextContainerUpgrade({
        containerID: 3, containerName: 'detail-stats',
        content: `24h High  $${fmtPrice(t.highPrice)}\n24h Low   $${fmtPrice(t.lowPrice)}\n24h Vol   ${fmtVolume(t.quoteVolume)} USDT${alertLine(t.symbol)}`,
      }));
    }
  }
}

// ---------- events ----------

function wireEvents(): void {
  if (!bridge) return;
  bridge.onLaunchSource((source) => log(`Launch source: ${source}`));
  bridge.onEvenHubEvent((event) => {
    if (event.listEvent && view.kind === 'list') {
      const idx = event.listEvent.currentSelectItemIndex;
      if (idx !== undefined && SYMBOLS[idx]) {
        log(`Selected ${SYMBOLS[idx]}`);
        void showDetail(SYMBOLS[idx]);
      }
    }
    if (event.textEvent && view.kind === 'detail' && event.textEvent.containerName === 'detail-main') {
      log('Detail tapped — back to watchlist');
      void showList();
    }
    if (event.menuItemClickEvent) {
      const id = event.menuItemClickEvent.itemID;
      if (id === 1) {
        log('Menu: Refresh');
        void refresh();
      } else if (id === 2) {
        log('Menu: Watchlist');
        void showList();
      } else if (id === 3 && view.kind === 'detail') {
        void setAlert(view.symbol, 'above');
      } else if (id === 4 && view.kind === 'detail') {
        void setAlert(view.symbol, 'below');
      } else if (id === 5 && view.kind === 'detail') {
        void clearAlert(view.symbol);
      }
    }
  });
}

// ---------- boot ----------

async function boot(): Promise<void> {
  mirrorEl.textContent = 'ALPHA GLANCE\n\nLoading live Binance prices…';
  const bridgePromise = waitForEvenAppBridge().catch(() => null);
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500));
  bridge = await Promise.race([bridgePromise, timeout]);
  log(bridge ? 'Even App bridge connected' : 'No bridge (browser mirror mode)');

  const ok = await fetchTickers();
  if (!ok) mirrorEl.textContent = 'ALPHA GLANCE\n\nMarket data unavailable — retrying every 30s.';
  await loadAlerts();
  wireEvents();
  await showList();
  setInterval(() => void refresh(), REFRESH_MS);
  log('Alpha Glance running');
}

void boot();
