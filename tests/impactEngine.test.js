const { test } = require('node:test');
const assert = require('node:assert');
const { analyzePost, clearCache } = require('../src/api/impactEngine');

test('low-materiality posts stay on the rules engine (no LLM call)', async () => {
  clearCache();
  let llmCalls = 0;
  const classify = async () => { llmCalls++; return {}; };
  const post = { id: 'a1', text: 'Thank you to the great state of Ohio!' };
  const result = await analyzePost(post, { classify, threshold: 2 });
  assert.strictEqual(result.engine, 'rules');
  assert.strictEqual(llmCalls, 0);
});

test('material posts use the LLM per-asset map but keep rules themes', async () => {
  clearCache();
  const classify = async () => ({ es: { direction: 'bearish', magnitude: 3, confidence: 0.9, rationale: 'llm' } });
  const post = { id: 'a2', text: 'Huge new tariffs on China starting Monday' };
  const result = await analyzePost(post, { classify, threshold: 2 });
  assert.strictEqual(result.engine, 'llm');
  assert.ok(result.themes.includes('tariffs_china'));
  assert.strictEqual(result.perAsset.es.rationale, 'llm');
});

test('LLM failure falls back to rules', async () => {
  clearCache();
  const classify = async () => { throw new Error('api down'); };
  const post = { id: 'a3', text: 'Tariffs on China incoming' };
  const result = await analyzePost(post, { classify, threshold: 2 });
  assert.strictEqual(result.engine, 'rules');
});

test('results are cached by post id (analyzed once)', async () => {
  clearCache();
  let llmCalls = 0;
  const classify = async () => { llmCalls++; return {}; };
  const post = { id: 'a4', text: 'Tariffs on China incoming' };
  await analyzePost(post, { classify, threshold: 2 });
  await analyzePost(post, { classify, threshold: 2 });
  assert.strictEqual(llmCalls, 1);
  const first = await analyzePost(post, { classify, threshold: 2 });
  assert.strictEqual(first.engine, 'llm'); // the cached result is the LLM result
});

test('LLM-failure results are not cached and are retried next cycle', async () => {
  clearCache();
  let llmCalls = 0;
  const classify = async () => { llmCalls++; throw new Error('api down'); };
  const post = { id: 'a5', text: 'Tariffs on China incoming' };
  await analyzePost(post, { classify, threshold: 2 });
  await analyzePost(post, { classify, threshold: 2 });
  assert.strictEqual(llmCalls, 2); // not cached -> retried
});
