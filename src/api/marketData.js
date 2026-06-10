// src/api/marketData.js
const axios = require('axios');
const moment = require('moment');
const storage = require('node-persist');
const assetsConfig = require('../config/assets');

const BASE_URL = 'https://query1.finance.yahoo.com/v8/finance/chart/';
const PERIODS = {
  '1d': { interval: '5m' },
  '5d': { interval: '30m' },
  '1mo': { interval: '1h' },
  '6mo': { interval: '1h' },
  '1y': { interval: '1h' },
  '2y': { interval: '1h' },
};
const CACHE_TTL_MS = 5 * 60 * 1000;

let storageReady = false;
async function initStorage() {
  if (!storageReady) {
    await storage.init({ dir: '/tmp/tmi-cache', ttl: CACHE_TTL_MS });
    storageReady = true;
  }
}

function defaultHttpGet(url) {
  return axios.get(url);
}

function formatChartResponse(response) {
  const results = response && response.data && response.data.chart && response.data.chart.result;
  if (!results || results.length === 0) {
    const err = response && response.data && response.data.chart && response.data.chart.error;
    throw new Error(err ? `Yahoo Finance: ${err.code} — ${err.description}` : 'Yahoo Finance returned no data');
  }
  const result = results[0];
  const meta = result.meta;
  const timestamps = result.timestamp || [];
  const quote = result.indicators && result.indicators.quote && result.indicators.quote[0];

  let data = [];
  if (timestamps.length && quote && quote.close) {
    data = timestamps.map((ts, i) => ({
      date: moment.unix(ts).format('YYYY-MM-DD'),
      timestamp: ts,
      open: quote.open ? quote.open[i] : null,
      high: quote.high ? quote.high[i] : null,
      low: quote.low ? quote.low[i] : null,
      close: quote.close[i],
      volume: quote.volume ? quote.volume[i] : null,
    }));
  } else {
    const price = meta.regularMarketPrice ?? meta.chartPreviousClose;
    if (price != null) {
      data = [{ date: moment.unix(meta.regularMarketTime).format('YYYY-MM-DD'), timestamp: meta.regularMarketTime, open: price, high: price, low: price, close: price, volume: 0 }];
    }
  }

  const prev = meta.chartPreviousClose;
  const hasPrev = typeof prev === 'number' && prev !== 0;
  const change = hasPrev ? meta.regularMarketPrice - prev : null;
  const changePercent = hasPrev ? (change / prev) * 100 : null;
  const metadata = {
    currency: meta.currency,
    symbol: meta.symbol,
    exchangeName: meta.exchangeName,
    instrumentType: meta.instrumentType,
    regularMarketPrice: meta.regularMarketPrice,
    previousClose: meta.chartPreviousClose,
    regularMarketTime: meta.regularMarketTime,
    change,
    changePercent,
  };
  return { metadata, data };
}

async function getAssetData(asset, period = '1d', { httpGet = defaultHttpGet, useCache = true, interval: intervalOverride } = {}) {
  const interval = intervalOverride || (PERIODS[period] || PERIODS['1d']).interval;
  const cacheKey = `${asset.symbol}:${period}:${interval}`;

  if (useCache) {
    await initStorage();
    const cached = await storage.getItem(cacheKey).catch(() => null);
    if (cached) return cached;
  }

  const url = `${BASE_URL}${encodeURIComponent(asset.symbol)}?region=US&interval=${interval}&range=${period}&includeAdjustedClose=true`;
  const response = await httpGet(url);
  const { metadata, data } = formatChartResponse(response);
  const out = {
    key: asset.key,
    label: asset.label,
    symbol: asset.symbol,
    currentPrice: {
      price: metadata.regularMarketPrice,
      change: metadata.change,
      changePercent: metadata.changePercent,
      currency: metadata.currency,
      timestamp: metadata.regularMarketTime,
    },
    history: data,
  };

  if (useCache) await storage.setItem(cacheKey, out).catch(() => {});
  return out;
}

async function getAllAssets(period = '1d', { httpGet = defaultHttpGet, useCache = true, assets = assetsConfig } = {}) {
  const results = await Promise.all(assets.map(async (asset) => {
    try {
      return await getAssetData(asset, period, { httpGet, useCache });
    } catch (err) {
      console.error(`Market data failed for ${asset.key}:`, err.message);
      return { key: asset.key, label: asset.label, symbol: asset.symbol, error: true, message: err.message };
    }
  }));
  return results;
}

module.exports = { formatChartResponse, getAssetData, getAllAssets, PERIODS };
