const { test } = require('node:test');
const assert = require('node:assert');
const { formatChartResponse, getAssetData, getAllAssets } = require('../src/api/marketData');

function fakeChart(price) {
  return {
    data: { chart: { result: [{
      meta: { currency: 'USD', symbol: 'ES=F', regularMarketPrice: price, chartPreviousClose: price - 5, regularMarketTime: 1748606400, exchangeName: 'CME', instrumentType: 'FUTURE' },
      timestamp: [1748606400],
      indicators: { quote: [{ open: [price], high: [price], low: [price], close: [price], volume: [10] }] },
    }] } },
  };
}

test('formatChartResponse extracts metadata and data points', () => {
  const out = formatChartResponse(fakeChart(5000));
  assert.strictEqual(out.metadata.regularMarketPrice, 5000);
  assert.strictEqual(out.metadata.change, 5);
  assert.strictEqual(out.data[0].close, 5000);
});

test('getAssetData uses the injected httpGet and tags the asset', async () => {
  const httpGet = async () => fakeChart(100);
  const asset = { key: 'wti', label: 'WTI', symbol: 'CL=F' };
  const out = await getAssetData(asset, '1d', { httpGet, useCache: false });
  assert.strictEqual(out.key, 'wti');
  assert.strictEqual(out.currentPrice.price, 100);
});

test('getAllAssets isolates a failing asset', async () => {
  let n = 0;
  const httpGet = async () => { n++; if (n === 2) throw new Error('rate limited'); return fakeChart(50); };
  const assets = [
    { key: 'a', label: 'A', symbol: 'A' },
    { key: 'b', label: 'B', symbol: 'B' },
    { key: 'c', label: 'C', symbol: 'C' },
  ];
  const out = await getAllAssets('1d', { httpGet, useCache: false, assets });
  assert.strictEqual(out.length, 3);
  assert.strictEqual(out.find(x => x.key === 'b').error, true);
  assert.strictEqual(out.find(x => x.key === 'a').currentPrice.price, 50);
});

test('formatChartResponse falls back to a synthetic point when market is closed', () => {
  const resp = { data: { chart: { result: [{
    meta: { currency: 'USD', symbol: '^VIX', regularMarketPrice: 18, chartPreviousClose: 17, regularMarketTime: 1748606400 },
  }] } } };
  const out = formatChartResponse(resp);
  assert.strictEqual(out.data.length, 1);
  assert.strictEqual(out.data[0].close, 18);
  assert.ok(out.metadata.changePercent !== null);
});

test('formatChartResponse throws on a Yahoo error response', () => {
  const resp = { data: { chart: { result: null, error: { code: 'Not Found', description: 'no such symbol' } } } };
  assert.throws(() => formatChartResponse(resp), /Yahoo Finance/);
});

test('formatChartResponse yields null change when previousClose is missing', () => {
  const resp = { data: { chart: { result: [{
    meta: { currency: 'USD', symbol: 'X', regularMarketPrice: 10, regularMarketTime: 1748606400 },
    timestamp: [1748606400], indicators: { quote: [{ open: [10], high: [10], low: [10], close: [10], volume: [1] }] },
  }] } } };
  const out = formatChartResponse(resp);
  assert.strictEqual(out.metadata.change, null);
  assert.strictEqual(out.metadata.changePercent, null);
});

test('getAssetData requests a daily interval for the 2y range', async () => {
  let calledUrl;
  const httpGet = async (url) => {
    calledUrl = url;
    return { data: { chart: { result: [{
      meta: { regularMarketPrice: 1, regularMarketTime: 1, chartPreviousClose: 1, currency: 'USD' },
      timestamp: [1748606400],
      indicators: { quote: [{ open: [1], high: [1], low: [1], close: [1], volume: [1] }] },
    }] } } };
  };
  const out = await getAssetData({ key: 'es', label: 'ES', symbol: 'ES=F' }, '2y', { httpGet, useCache: false });
  assert.match(calledUrl, /range=2y/);
  assert.match(calledUrl, /interval=1d/);
  assert.ok(Array.isArray(out.history));
});
