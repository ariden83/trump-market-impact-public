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

test('GET /api/assets returns an array', async () => {
  const app = createApp({ service: { getAssets: async () => [{ key: 'es', currentPrice: { price: 5000 } }] } });
  const { status, body } = await get(app, '/api/assets');
  assert.strictEqual(status, 200);
  assert.ok(Array.isArray(body));
  assert.strictEqual(body[0].key, 'es');
});

test('GET /api/posts returns analyzed posts', async () => {
  const app = createApp({ service: { getPosts: async () => [{ id: '1', text: 'hi', impact: { postId: '1' } }] } });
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
  const app = createApp({ service: { getPosts: async () => [{ id: '1', impact: { postId: '1' } }] } });
  const { status, body } = await get(app, '/api/impact/latest');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.postId, '1');
});

test('GET /api/impact/latest returns null when there are no posts', async () => {
  const app = createApp({ service: { getPosts: async () => [] } });
  const { body } = await get(app, '/api/impact/latest');
  assert.strictEqual(body, null);
});

test('an API route returns 500 JSON when the service throws', async () => {
  const app = createApp({ service: { getAssets: async () => { throw new Error('boom'); } } });
  const { status, body } = await get(app, '/api/assets');
  assert.strictEqual(status, 500);
  assert.ok(body.error);
});
