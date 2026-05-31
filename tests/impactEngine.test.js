const { test } = require('node:test');
const assert = require('node:assert');
const { runRules, runLlm } = require('../src/api/impactEngine');

test('runRules returns a deterministic rules impact', () => {
  const post = { id: 'r1', text: 'Huge new tariffs on China starting Monday' };
  const result = runRules(post);
  assert.strictEqual(result.engine, 'rules');
  assert.strictEqual(result.postId, 'r1');
  assert.ok(result.materiality > 0);
  assert.ok(result.perAsset);
});

test('runLlm keeps rules themes but uses the injected classify per-asset map', async () => {
  const post = { id: 'r2', text: 'Huge new tariffs on China starting Monday' };
  const classify = async () => ({ es: { direction: 'bearish', magnitude: 3, confidence: 0.9, rationale: 'llm' } });
  const result = await runLlm(post, { classify });
  assert.strictEqual(result.engine, 'llm');
  assert.ok(result.themes.includes('tariffs_china'));
  assert.strictEqual(result.perAsset.es.rationale, 'llm');
});

test('runLlm propagates classify errors', async () => {
  const classify = async () => { throw new Error('api down'); };
  await assert.rejects(() => runLlm({ id: 'r3', text: 'Tariffs on China' }, { classify }), /api down/);
});
