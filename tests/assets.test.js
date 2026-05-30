const { test } = require('node:test');
const assert = require('node:assert');
const assets = require('../src/config/assets');

test('assets is a non-empty array with the expected keys', () => {
  const keys = assets.map(a => a.key);
  assert.deepStrictEqual(
    keys,
    ['brent', 'wti', 'gold', 'es', 'nq', 'vix', 'dxy', 'usdcnh', 'us10y', 'btc']
  );
});

test('every asset has key, label, and a Yahoo symbol', () => {
  for (const a of assets) {
    assert.ok(a.key && typeof a.key === 'string');
    assert.ok(a.label && typeof a.label === 'string');
    assert.ok(a.symbol && typeof a.symbol === 'string');
  }
});
