const { test } = require('node:test');
const assert = require('node:assert');
const { analyzePosts } = require('../src/app');
const { clearCache } = require('../src/api/impactEngine');

test('analyzePosts attaches an impact result to each post', async () => {
  clearCache();
  const posts = [
    { id: '1', text: 'Tariffs on China incoming', date: '2026-05-30', timestamp: 2, source: 'truth_social', url: 'u', author: 'x' },
    { id: '2', text: 'Thank you Ohio', date: '2026-05-30', timestamp: 1, source: 'truth_social', url: 'u', author: 'x' },
  ];
  const classify = async () => ({ es: { direction: 'bearish', magnitude: 3, confidence: 0.9, rationale: 'llm' } });
  const analyzed = await analyzePosts(posts, { classify, threshold: 2 });
  assert.strictEqual(analyzed.length, 2);
  assert.ok(analyzed[0].impact);
  assert.strictEqual(analyzed[0].impact.postId, '1');
});
