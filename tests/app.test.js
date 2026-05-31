process.env.POSTS_DB = ':memory:';
const { test } = require('node:test');
const assert = require('node:assert');
const app = require('../src/app');

test('getPosts reads recent posts (with displayed impact) from the store', async () => {
  const s = app.getStore();
  s.upsertPost({ id: '1', text: 'Tariffs on China', date: '2026-05-30', timestamp: 2, source: 'truth_social', url: 'u', author: 'x' });
  s.saveRulesImpact('1', { postId: '1', themes: ['tariffs_china'], materiality: 3, engine: 'rules', perAsset: {} }, 'done');
  s.saveLlmImpact('1', null, 'skipped', 0);
  const posts = await app.getPosts({ limit: 10 });
  assert.strictEqual(posts.length, 1);
  assert.strictEqual(posts[0].id, '1');
  assert.strictEqual(posts[0].impact.engine, 'rules');
});
