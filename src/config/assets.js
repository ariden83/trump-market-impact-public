// src/config/assets.js
// Single source of truth for the tracked assets. `key` is used everywhere
// (impact engine, REST routes, frontend); `symbol` is the Yahoo Finance ticker.
module.exports = [
  { key: 'brent', label: 'Brent', symbol: 'BZ=F' },
  { key: 'wti', label: 'WTI', symbol: 'CL=F' },
  { key: 'gold', label: 'Gold', symbol: 'GC=F' },
  { key: 'es', label: 'S&P futures (ES)', symbol: 'ES=F' },
  { key: 'nq', label: 'NASDAQ futures (NQ)', symbol: 'NQ=F' },
  { key: 'vix', label: 'VIX', symbol: '^VIX' },
  { key: 'dxy', label: 'DXY', symbol: 'DX-Y.NYB' },
  { key: 'usdcnh', label: 'USD/CNH', symbol: 'CNH=X' },
  { key: 'us10y', label: 'US 10Y yield', symbol: '^TNX' },
  { key: 'btc', label: 'BTC', symbol: 'BTC-USD' },
];
