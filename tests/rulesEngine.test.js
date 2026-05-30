const { test } = require('node:test');
const assert = require('node:assert');
const { detectThemes, scoreImpact, analyzeWithRules } = require('../src/api/rulesEngine');

test('detectThemes finds the China-tariffs theme', () => {
  const themes = detectThemes('We will impose massive TARIFFS on China immediately');
  assert.ok(themes.includes('tariffs_china'));
});

test('detectThemes returns [] when nothing matches', () => {
  assert.deepStrictEqual(detectThemes('Happy birthday to my wonderful supporters'), []);
});

test('scoreImpact turns China-tariffs into bearish equities and bullish gold', () => {
  const { perAsset, materiality } = scoreImpact(['tariffs_china']);
  assert.strictEqual(perAsset.es.direction, 'bearish');
  assert.strictEqual(perAsset.gold.direction, 'bullish');
  assert.strictEqual(perAsset.usdcnh.direction, 'bullish');
  assert.ok(materiality >= 1);
});

test('scoreImpact leaves untouched assets neutral with zero magnitude', () => {
  const { perAsset } = scoreImpact(['fed_dovish']);
  assert.strictEqual(perAsset.usdcnh.direction, 'neutral');
  assert.strictEqual(perAsset.usdcnh.magnitude, 0);
});

test('analyzeWithRules returns the full impact-result shape', () => {
  const post = { id: 'p1', text: 'Big new tariffs on China are coming' };
  const result = analyzeWithRules(post);
  assert.strictEqual(result.postId, 'p1');
  assert.strictEqual(result.engine, 'rules');
  assert.ok(Array.isArray(result.themes));
  assert.ok('es' in result.perAsset && 'btc' in result.perAsset);
  for (const v of Object.values(result.perAsset)) {
    assert.ok(['bullish', 'bearish', 'neutral'].includes(v.direction));
    assert.ok(typeof v.magnitude === 'number');
    assert.ok(typeof v.confidence === 'number');
    assert.ok(typeof v.rationale === 'string');
  }
});

test('detectThemes is safe on null, undefined, and non-string input', () => {
  assert.deepStrictEqual(detectThemes(null), []);
  assert.deepStrictEqual(detectThemes(undefined), []);
  assert.deepStrictEqual(detectThemes(42), []);
});
