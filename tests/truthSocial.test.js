const { test } = require('node:test');
const assert = require('node:assert');
const { normalizeStatus, fetchPosts } = require('../src/sources/truthSocial');

test('normalizeStatus maps a raw Truth Social status to a normalized post', () => {
  const raw = {
    id: '114',
    created_at: '2026-05-30T12:00:00.000Z',
    content: '<p>Tariffs on China are coming</p>',
    url: 'https://truthsocial.com/@realDonaldTrump/114',
    account: { username: 'realDonaldTrump' },
  };
  const post = normalizeStatus(raw);
  assert.strictEqual(post.id, '114');
  assert.strictEqual(post.text, 'Tariffs on China are coming'); // HTML stripped
  assert.strictEqual(post.source, 'truth_social');
  assert.strictEqual(post.date, '2026-05-30');
  assert.strictEqual(typeof post.timestamp, 'number');
  assert.strictEqual(post.author, 'realDonaldTrump');
});

test('fetchPosts falls back to fixtures when the raw fetch throws', async () => {
  const failingFetch = async () => { throw new Error('cloudflare blocked'); };
  const posts = await fetchPosts({ rawFetch: failingFetch });
  assert.ok(posts.length > 0);            // fixtures loaded
  assert.strictEqual(posts[0].source, 'truth_social');
});

test('fetchPosts normalizes raw statuses from the injected fetch', async () => {
  const rawFetch = async () => ([
    { id: '200', created_at: '2026-05-30T08:00:00Z', content: 'Drill baby drill', url: 'u', account: { username: 'realDonaldTrump' } },
  ]);
  const posts = await fetchPosts({ rawFetch });
  assert.strictEqual(posts.length, 1);
  assert.strictEqual(posts[0].text, 'Drill baby drill');
});

test('fetchPosts falls back to fixtures when the raw fetch returns an empty array', async () => {
  const emptyFetch = async () => [];
  const posts = await fetchPosts({ rawFetch: emptyFetch });
  assert.ok(posts.length > 0);
  assert.strictEqual(posts[0].source, 'truth_social');
});
