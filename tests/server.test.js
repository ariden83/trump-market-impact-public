const { test } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../index');

async function get(app, urlPath) {
  const server = app.listen(0);
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`);
    return { status: res.status, body: await res.json() };
  } finally {
    server.close();
  }
}

async function getText(app, urlPath) {
  const server = app.listen(0);
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`);
    return { status: res.status, body: await res.text(), contentType: res.headers.get('content-type') };
  } finally {
    server.close();
  }
}

async function post(app, urlPath, payload) {
  const server = app.listen(0);
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    });
    return { status: res.status, body: await res.json() };
  } finally {
    server.close();
  }
}

function fakeSession(initial = false) {
  let token = initial ? 'tok' : null;
  let username = initial ? 'user' : null;
  return {
    set: (t, u) => { token = t; username = u; },
    clear: () => { token = null; username = null; },
    isAuthenticated: () => Boolean(token),
    getToken: () => token,
    getUsername: () => username,
  };
}

test('GET /api/assets returns an array', async () => {
  const app = createApp({ service: { getAssets: async () => [{ key: 'es', currentPrice: { price: 5000 } }] } });
  const { status, body } = await get(app, '/api/assets');
  assert.strictEqual(status, 200);
  assert.ok(Array.isArray(body));
  assert.strictEqual(body[0].key, 'es');
});

test('GET /api/posts returns analyzed posts', async () => {
  const app = createApp({ session: fakeSession(true), service: { getPosts: async () => [{ id: '1', text: 'hi', impact: { postId: '1' } }] } });
  const { status, body } = await get(app, '/api/posts');
  assert.strictEqual(status, 200);
  assert.strictEqual(body[0].impact.postId, '1');
});

test('GET /api/asset/:key/history passes through the period', async () => {
  const app = createApp({ service: { getAssetHistory: async (key, period) => ({ key, period }) } });
  const { body } = await get(app, '/api/asset/wti/history?period=5d');
  assert.strictEqual(body.key, 'wti');
  assert.strictEqual(body.period, '5d');
});

test('GET /api/impact/latest returns the first post impact', async () => {
  const app = createApp({ session: fakeSession(true), service: { getPosts: async () => [{ id: '1', impact: { postId: '1' } }] } });
  const { status, body } = await get(app, '/api/impact/latest');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.postId, '1');
});

test('GET /api/impact/latest returns null when there are no posts', async () => {
  const app = createApp({ session: fakeSession(true), service: { getPosts: async () => [] } });
  const { body } = await get(app, '/api/impact/latest');
  assert.strictEqual(body, null);
});

test('POST /api/auth/login stores the session on success', async () => {
  const session = fakeSession(false);
  const auth = { login: async (u, p) => 'tok-xyz' };
  const app = createApp({ session, auth });
  const { status, body } = await post(app, '/api/auth/login', { username: 'u', password: 'p' });
  assert.strictEqual(status, 200);
  assert.strictEqual(body.authenticated, true);
  assert.strictEqual(body.username, 'u');
  assert.strictEqual(session.isAuthenticated(), true);
});

test('POST /api/auth/login returns 401 on bad credentials', async () => {
  const session = fakeSession(false);
  const auth = { login: async () => { throw new Error('bad creds'); } };
  const app = createApp({ session, auth });
  const { status, body } = await post(app, '/api/auth/login', { username: 'u', password: 'x' });
  assert.strictEqual(status, 401);
  assert.strictEqual(body.authenticated, false);
  assert.strictEqual(session.isAuthenticated(), false);
});

test('POST /api/auth/login returns 400 when fields are missing', async () => {
  const app = createApp({ session: fakeSession(false), auth: { login: async () => 'tok' } });
  const { status } = await post(app, '/api/auth/login', { username: 'u' });
  assert.strictEqual(status, 400);
});

test('GET /api/auth/status reflects the session', async () => {
  const app = createApp({ session: fakeSession(true) });
  const { body } = await get(app, '/api/auth/status');
  assert.strictEqual(body.authenticated, true);
  assert.strictEqual(body.username, 'user');
});

test('GET /api/posts returns 409 when not authenticated', async () => {
  const app = createApp({ session: fakeSession(false), service: { getPosts: async () => [] } });
  const { status, body } = await get(app, '/api/posts');
  assert.strictEqual(status, 409);
  assert.strictEqual(body.error, 'auth_required');
});

test('GET /api/posts returns posts when authenticated', async () => {
  const app = createApp({
    session: fakeSession(true),
    service: { getPosts: async () => [{ id: '1', impact: { postId: '1' } }] },
  });
  const { status, body } = await get(app, '/api/posts');
  assert.strictEqual(status, 200);
  assert.strictEqual(body[0].impact.postId, '1');
});

test('POST /api/auth/logout clears the session', async () => {
  const session = fakeSession(true);
  const app = createApp({ session });
  const { status, body } = await post(app, '/api/auth/logout', {});
  assert.strictEqual(status, 200);
  assert.strictEqual(body.authenticated, false);
  assert.strictEqual(session.isAuthenticated(), false);
});

test('POST /api/auth/login triggers onAuthenticated', async () => {
  let called = false;
  const app = createApp({
    session: fakeSession(false),
    auth: { login: async () => 'tok' },
    onAuthenticated: async () => { called = true; },
  });
  await post(app, '/api/auth/login', { username: 'u', password: 'p' });
  // onAuthenticated is fire-and-forget; give the microtask queue a tick.
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(called, true);
});

test('GET /api/posts clears session and returns 409 when the service throws AuthError', async () => {
  const { AuthError } = require('../src/auth/errors');
  const session = fakeSession(true);
  const app = createApp({
    session,
    service: { getPosts: async () => { throw new AuthError('token expired'); } },
  });
  const { status, body } = await get(app, '/api/posts');
  assert.strictEqual(status, 409);
  assert.strictEqual(body.error, 'auth_required');
  assert.strictEqual(session.isAuthenticated(), false);
});

test('GET /api/posts forwards limit/offset to the service and returns posts', async () => {
  let seenArgs;
  const app = createApp({
    session: fakeSession(true),
    service: { getPosts: async (args) => { seenArgs = args; return [{ id: '1', impact: { postId: '1' } }]; } },
  });
  const { status, body } = await get(app, '/api/posts?limit=10&offset=5');
  assert.strictEqual(status, 200);
  assert.strictEqual(body[0].id, '1');
  assert.strictEqual(seenArgs.limit, 10);
  assert.strictEqual(seenArgs.offset, 5);
});

test('GET /api/sync/status returns archive summary + backfilling flag', async () => {
  const app = createApp({
    session: fakeSession(true),
    service: { getStore: () => ({ summary: () => ({ total: 3, oldestTimestamp: 1717000000000, newestTimestamp: 1717100000000 }) }) },
    getBackfilling: () => true,
  });
  const { status, body } = await get(app, '/api/sync/status');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.total, 3);
  assert.strictEqual(body.backfilling, true);
  assert.strictEqual(typeof body.oldestDate, 'string');
});

test('GET /api/sync/status is gated when unauthenticated', async () => {
  const app = createApp({ session: fakeSession(false), service: {} });
  const { status } = await get(app, '/api/sync/status');
  assert.strictEqual(status, 409);
});

test('GET /api/post/:id/analysis returns rules + llm from the store', async () => {
  const app = createApp({
    session: fakeSession(true),
    service: { getStore: () => ({ getAnalysis: (id) => ({ id, text: 't', date: 'd', rules: { perAsset: {} }, llm: null, llm_status: 'skipped', llm_attempts: 0 }) }) },
  });
  const { status, body } = await get(app, '/api/post/42/analysis');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.id, '42');
  assert.strictEqual(body.llm_status, 'skipped');
});

test('GET /api/post/:id/analysis returns 404 when missing', async () => {
  const app = createApp({ session: fakeSession(true), service: { getStore: () => ({ getAnalysis: () => null }) } });
  const { status } = await get(app, '/api/post/999/analysis');
  assert.strictEqual(status, 404);
});

test('GET /api/post/:id/analysis is gated when unauthenticated', async () => {
  const app = createApp({ session: fakeSession(false), service: {} });
  const { status } = await get(app, '/api/post/1/analysis');
  assert.strictEqual(status, 409);
});

test('an API route returns 500 JSON when the service throws', async () => {
  const app = createApp({ service: { getAssets: async () => { throw new Error('boom'); } } });
  const { status, body } = await get(app, '/api/assets');
  assert.strictEqual(status, 500);
  assert.ok(body.error);
});

test('GET /api/asset/:key/impacts returns non-neutral markers for the asset', async () => {
  const posts = [
    { id: '1', text: 'Tariffs', date: '2026-05-02', timestamp: 2000, impact: { perAsset: { es: { direction: 'bearish', magnitude: 2, confidence: 0.8, rationale: 'r' }, gold: { direction: 'neutral', magnitude: 0, confidence: 0, rationale: '' } } } },
    { id: '2', text: 'Nothing', date: '2026-05-02', timestamp: 2100, impact: { perAsset: { es: { direction: 'neutral', magnitude: 0, confidence: 0, rationale: '' } } } },
  ];
  const app = createApp({
    session: fakeSession(true),
    service: { getStore: () => ({ getByTimeRange: () => posts }) },
  });
  const { status, body } = await get(app, '/api/asset/es/impacts?period=1y');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.length, 1);
  assert.strictEqual(body[0].direction, 'bearish');
  assert.strictEqual(body[0].magnitude, 2);
  assert.strictEqual(body[0].text, 'Tariffs');
});

test('GET /api/asset/:key/impacts is gated when unauthenticated', async () => {
  const app = createApp({ session: fakeSession(false), service: {} });
  const { status } = await get(app, '/api/asset/es/impacts');
  assert.strictEqual(status, 409);
});

test('GET /api/export is gated when unauthenticated', async () => {
  const app = createApp({ session: fakeSession(false), service: {} });
  const { status } = await get(app, '/api/export');
  assert.strictEqual(status, 409);
});

test('GET /api/export returns markdown with per-asset Évolution', async () => {
  // post on 2026-05-20; candle that day moved 80 → 81.6 = +2,0 %
  const post = { date: '2026-05-20', timestamp: Date.parse('2026-05-20T14:00:00Z'), text: 'Tariffs', impact: { perAsset: { brent: { direction: 'bearish', magnitude: 2, confidence: 0.8, rationale: 'r' } } } };
  const app = createApp({
    session: fakeSession(true),
    service: {
      getStore: () => ({ getByTimeRange: () => [post] }),
      getAssetHistory: async () => ({ history: [{ date: '2026-05-20', open: 80, close: 81.6, timestamp: Math.floor(Date.parse('2026-05-20T14:00:00Z') / 1000) }] }),
    },
  });
  const { status, body, contentType } = await getText(app, '/api/export?period=1y');
  assert.strictEqual(status, 200);
  assert.match(contentType, /text\/markdown/);
  assert.match(body, /## Brent \(1 posts\)/);
  assert.match(body, /▼ bearish/);
  assert.match(body, /▲ \+2,0 %/);
});

test('GET /api/stats/success-rates returns rate data', async () => {
  const fakeRates = {
    period: '1y',
    assets: [{ key: 'sp500', label: 'S&P 500', windows: {
      '1h': { success: 3, total: 5, rate: 0.6 },
      '2h': { success: 3, total: 5, rate: 0.6 },
      '12h': { success: 4, total: 5, rate: 0.8 },
    } }],
  };
  const app = createApp({
    service: { getStore: () => ({}) },
    computeSuccessRatesFn: async () => fakeRates,
  });
  const { status, body } = await get(app, '/api/stats/success-rates?period=1y');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.period, '1y');
  assert.ok(Array.isArray(body.assets));
  assert.strictEqual(body.assets[0].windows['1h'].rate, 0.6);
});

test('GET /api/stats/success-rates passes minMagnitude to function', async () => {
  let received;
  const app = createApp({
    service: { getStore: () => ({}) },
    computeSuccessRatesFn: async ({ minMagnitude }) => {
      received = minMagnitude;
      return { period: '1y', assets: [] };
    },
  });
  await get(app, '/api/stats/success-rates?period=1y&minMagnitude=2');
  assert.strictEqual(received, 2);
});
