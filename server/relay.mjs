// Alpha Glance local relay (development / simulator backend).
//
// Why this exists: the Even Hub simulator's WebView has no direct internet
// egress in sandboxed environments, and api.binance.com geo-blocks some
// regions (HTTP 451). This tiny backend fetches the same public market data
// from Binance's official data endpoint (data-api.binance.vision) and serves
// it to the app with open CORS. On a real phone the app talks to Binance
// directly and never touches this relay; it is only a fallback.
//
// Usage: node server/relay.mjs   (listens on 127.0.0.1:8787)

import { createServer } from 'node:http';

const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT'];
const UPSTREAM = 'https://data-api.binance.vision/api/v3/ticker/24hr?symbols=' +
  encodeURIComponent(JSON.stringify(SYMBOLS));

const server = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.url === '/ticker') {
    try {
      const upstream = await fetch(UPSTREAM);
      const body = await upstream.text();
      res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
      res.end(body);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: String(err) }));
    }
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  }
});

server.listen(8787, '127.0.0.1', () => {
  console.log('Alpha Glance relay listening on http://127.0.0.1:8787');
});
