const { test } = require('node:test');
const assert = require('node:assert');
const { normalizeStatus, fetchPosts, resolvePython } = require('../src/sources/truthSocial');
const { AuthError } = require('../src/auth/errors');

test('resolvePython prefers an explicit PYTHON_BIN over auto-detection', () => {
  const prev = process.env.PYTHON_BIN;
  process.env.PYTHON_BIN = '/custom/bin/python';
  try {
    assert.strictEqual(resolvePython(), '/custom/bin/python');
  } finally {
    if (prev === undefined) delete process.env.PYTHON_BIN;
    else process.env.PYTHON_BIN = prev;
  }
});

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

test('fetchPosts normalizes raw statuses from the injected fetch', async () => {
  const rawFetch = async (token) => {
    assert.strictEqual(token, 'tok');
    return [
      { id: '200', created_at: '2026-05-30T08:00:00Z', content: 'Drill baby drill', url: 'u', account: { username: 'realDonaldTrump' } },
    ];
  };
  const posts = await fetchPosts({ token: 'tok', rawFetch });
  assert.strictEqual(posts.length, 1);
  assert.strictEqual(posts[0].text, 'Drill baby drill');
});

test('fetchPosts throws AuthError when no token is available', async () => {
  await assert.rejects(
    () => fetchPosts({ token: null, rawFetch: async () => [] }),
    AuthError,
  );
});

test('fetchPosts propagates AuthError from the raw fetch (no fixtures)', async () => {
  const rawFetch = async () => { throw new AuthError('token expired'); };
  await assert.rejects(() => fetchPosts({ token: 'tok', rawFetch }), AuthError);
});

test('fetchPosts propagates a generic error (no fixtures fallback)', async () => {
  const rawFetch = async () => { throw new Error('cloudflare blocked'); };
  await assert.rejects(() => fetchPosts({ token: 'tok', rawFetch }), /cloudflare blocked/);
});

const { fetchSince, fetchBefore } = require('../src/sources/truthSocial');

test('fetchSince passes the --since flag and normalizes', async () => {
  const rawFetch = async (token, args) => {
    assert.strictEqual(token, 'tok');
    assert.deepStrictEqual(args, ['--since', '500']);
    return [{ id: '501', created_at: '2026-05-30T08:00:00Z', content: 'newer', url: 'u', account: { username: 'realDonaldTrump' } }];
  };
  const posts = await fetchSince('500', { token: 'tok', rawFetch });
  assert.strictEqual(posts.length, 1);
  assert.strictEqual(posts[0].text, 'newer');
});

test('fetchBefore passes the --before flag and normalizes', async () => {
  const rawFetch = async (token, args) => {
    assert.deepStrictEqual(args, ['--before', '100']);
    return [{ id: '99', created_at: '2026-05-29T08:00:00Z', content: 'older', url: 'u', account: { username: 'realDonaldTrump' } }];
  };
  const posts = await fetchBefore('100', { token: 'tok', rawFetch });
  assert.strictEqual(posts[0].text, 'older');
});

test('fetchSince throws AuthError without a token', async () => {
  const { AuthError } = require('../src/auth/errors');
  await assert.rejects(() => fetchSince('1', { token: null, rawFetch: async () => [] }), AuthError);
});

const { fetchStatus } = require('../src/sources/truthSocial');

test('fetchStatus fetches one status by id and normalizes it', async () => {
  const rawFetch = async (token, id) => {
    assert.strictEqual(id, '777');
    return [{ id: '777', created_at: '2026-05-30T08:00:00Z', content: 'repaired text', url: 'u', account: { username: 'realDonaldTrump' } }];
  };
  const p = await fetchStatus('777', { token: 'tok', rawFetch });
  assert.strictEqual(p.id, '777');
  assert.strictEqual(p.text, 'repaired text');
});

test('fetchStatus returns null on empty result', async () => {
  const p = await fetchStatus('1', { token: 'tok', rawFetch: async () => [] });
  assert.strictEqual(p, null);
});
