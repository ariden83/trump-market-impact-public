// tests/successRates.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const { computeSuccessRates } = require('../src/api/successRates');

function fakeStore(posts) {
  return { getByTimeRange: () => posts };
}

function fakeGetAsset(candles) {
  return async () => ({ history: candles });
}

function candle(ts, close) {
  return { timestamp: ts, open: close, high: close, low: close, close };
}

function post(timestampMs, direction) {
  return {
    id: 'p1', timestamp: timestampMs,
    impact: { perAsset: { a: { direction, magnitude: 1, confidence: 0.8, rationale: '' } } },
  };
}

const assets = [{ key: 'a', label: 'Asset A', symbol: 'A' }];

test('bullish prediction + price rises → success counted', async () => {
  const ts = 1000000;
  const result = await computeSuccessRates({
    store: fakeStore([post(ts * 1000, 'bullish')]),
    getAssetData: fakeGetAsset([candle(ts, 100), candle(ts + 3600, 105)]),
    assets, period: '1y',
  });
  assert.strictEqual(result.assets[0].windows['1h'].success, 1);
  assert.strictEqual(result.assets[0].windows['1h'].total, 1);
  assert.strictEqual(result.assets[0].windows['1h'].rate, 1);
});

test('bullish prediction + price falls → failure counted', async () => {
  const ts = 1000000;
  const result = await computeSuccessRates({
    store: fakeStore([post(ts * 1000, 'bullish')]),
    getAssetData: fakeGetAsset([candle(ts, 100), candle(ts + 3600, 95)]),
    assets, period: '1y',
  });
  assert.strictEqual(result.assets[0].windows['1h'].success, 0);
  assert.strictEqual(result.assets[0].windows['1h'].total, 1);
  assert.strictEqual(result.assets[0].windows['1h'].rate, 0);
});

test('bearish prediction + price falls → success counted', async () => {
  const ts = 1000000;
  const result = await computeSuccessRates({
    store: fakeStore([post(ts * 1000, 'bearish')]),
    getAssetData: fakeGetAsset([candle(ts, 100), candle(ts + 3600, 90)]),
    assets, period: '1y',
  });
  assert.strictEqual(result.assets[0].windows['1h'].success, 1);
  assert.strictEqual(result.assets[0].windows['1h'].total, 1);
});

test('post out of session (no ref candle) → ignored', async () => {
  const ts = 1000000;
  const result = await computeSuccessRates({
    store: fakeStore([post(ts * 1000, 'bullish')]),
    getAssetData: fakeGetAsset([candle(ts - 7200, 100), candle(ts - 3600, 105)]),
    assets, period: '1y',
  });
  assert.strictEqual(result.assets[0].windows['1h'].total, 0);
  assert.strictEqual(result.assets[0].windows['1h'].rate, null);
});

test('no candle at +1h window → not counted for that window', async () => {
  const ts = 1000000;
  const result = await computeSuccessRates({
    store: fakeStore([post(ts * 1000, 'bullish')]),
    getAssetData: fakeGetAsset([candle(ts, 100)]),
    assets, period: '1y',
  });
  assert.strictEqual(result.assets[0].windows['1h'].total, 0);
  assert.strictEqual(result.assets[0].windows['1h'].rate, null);
});

test('total=0 → rate=null (no division by zero)', async () => {
  const result = await computeSuccessRates({
    store: fakeStore([]),
    getAssetData: fakeGetAsset([]),
    assets, period: '1y',
  });
  for (const w of Object.values(result.assets[0].windows)) {
    assert.strictEqual(w.total, 0);
    assert.strictEqual(w.rate, null);
  }
});

test('getAssetData failure → asset returns all-null rates', async () => {
  const ts = 1000000;
  const result = await computeSuccessRates({
    store: fakeStore([post(ts * 1000, 'bullish')]),
    getAssetData: async () => { throw new Error('Yahoo unavailable'); },
    assets, period: '1y',
  });
  for (const w of Object.values(result.assets[0].windows)) {
    assert.strictEqual(w.total, 0);
    assert.strictEqual(w.rate, null);
  }
});
