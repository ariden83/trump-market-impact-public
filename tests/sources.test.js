const { test } = require('node:test');
const assert = require('node:assert');
const { normalizeForDedup, collectPosts } = require('../src/sources');

test('normalizeForDedup strips urls, punctuation and case', () => {
  const a = normalizeForDedup('Tariffs on CHINA!! https://t.co/abc');
  const b = normalizeForDedup('tariffs on china');
  assert.strictEqual(a, b);
});

test('collectPosts dedups across sources by content and sorts newest first', async () => {
  const truth = async () => [
    { id: '1', text: 'Tariffs on China', date: '2026-05-30', timestamp: 200, source: 'truth_social', url: 'u1', author: 'realDonaldTrump' },
  ];
  const twitter = async () => [
    { id: 't9', text: 'Tariffs on China!!', date: '2026-05-30', timestamp: 100, source: 'twitter', url: 'u2', author: 'realDonaldTrump' },
    { id: 't8', text: 'Gas prices are way down', date: '2026-05-30', timestamp: 300, source: 'twitter', url: 'u3', author: 'realDonaldTrump' },
  ];
  const posts = await collectPosts({ adapters: [truth, twitter] });
  assert.strictEqual(posts.length, 2); // China duplicate removed
  assert.strictEqual(posts[0].timestamp, 300); // newest first
  assert.strictEqual(posts.find(p => p.text === 'Tariffs on China').source, 'truth_social'); // first seen kept
});

test('collectPosts isolates a failing adapter', async () => {
  const ok = async () => [{ id: '1', text: 'hi', date: '2026-05-30', timestamp: 1, source: 'truth_social', url: 'u', author: 'x' }];
  const bad = async () => { throw new Error('boom'); };
  const posts = await collectPosts({ adapters: [ok, bad] });
  assert.strictEqual(posts.length, 1);
});
