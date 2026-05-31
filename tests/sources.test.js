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

test('collectPosts does not collapse distinct posts with empty text', async () => {
  const a = async () => [{ id: '1', text: '', timestamp: 1, source: 's1', url: 'u', author: 'x', date: '' }];
  const b = async () => [{ id: '2', text: '', timestamp: 2, source: 's2', url: 'u', author: 'x', date: '' }];
  const posts = await collectPosts({ adapters: [a, b] });
  assert.strictEqual(posts.length, 2);
});

test('normalizeForDedup truncates to 120 characters', () => {
  const long = 'a'.repeat(200);
  assert.strictEqual(normalizeForDedup(long).length, 120);
});

const { AuthError } = require('../src/auth/errors');

test('collectPosts isolates a generic adapter failure but re-throws AuthError', async () => {
  const authAdapter = async () => { throw new AuthError('token expired'); };
  await assert.rejects(() => collectPosts({ adapters: [authAdapter] }), AuthError);

  const genericAdapter = async () => { throw new Error('network down'); };
  const posts = await collectPosts({ adapters: [genericAdapter] });
  assert.deepStrictEqual(posts, []); // isolated, returns empty (no throw)
});
