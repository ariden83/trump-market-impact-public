const { test } = require('node:test');
const assert = require('node:assert');
const { createPostStore } = require('../src/store/postStore');
const { createSyncService } = require('../src/sync/syncService');

const MATERIAL = 'Huge new tariffs on China starting Monday';

function post(id, ts, text = 'Thank you Ohio') {
  return { id, text, date: '2026-05-30', timestamp: ts, source: 'truth_social', url: 'u', author: 'x' };
}
function rulesOf(p) {
  const materiality = /tariff/i.test(p.text) ? 3 : 0;
  return { postId: p.id, themes: [], materiality, engine: 'rules', perAsset: {} };
}
function deps(store, over = {}) {
  return Object.assign({
    store,
    fetchSince: async () => [],
    fetchBefore: async () => [],
    fetchLatest: async () => [],
    fetchStatus: async () => null,
    runRules: (p) => rulesOf(p),
    runLlm: async (p) => ({ ...rulesOf(p), engine: 'llm', perAsset: { es: { direction: 'bearish', magnitude: 2, confidence: 0.8, rationale: 'llm' } } }),
    classifyLlmError: () => 'post',
    threshold: 2,
    llmAvailable: true,
    floorTimestamp: 0,
    maxAttempts: 3,
  }, over);
}
function freshStore() { const s = createPostStore(':memory:'); s.init(); return s; }

test('pollNewest seeds from fetchLatest when empty, then dedups via since', async () => {
  const store = freshStore();
  const sync = createSyncService(deps(store, { fetchLatest: async () => [post('2', 200), post('1', 100)] }));
  await sync.pollNewest();
  assert.strictEqual(store.count(), 2);
  await sync.pollNewest();
  assert.strictEqual(store.count(), 2);
});

test('non-material post is marked llm skipped (complete)', async () => {
  const store = freshStore();
  const sync = createSyncService(deps(store, { fetchLatest: async () => [post('1', 100)] }));
  await sync.pollNewest();
  assert.strictEqual(store.findIncomplete(3, 10).length, 0);
});

test('material post runs llm and is marked done', async () => {
  const store = freshStore();
  const sync = createSyncService(deps(store, { fetchLatest: async () => [post('1', 100, MATERIAL)] }));
  await sync.pollNewest();
  const recent = store.getRecent(1, 0);
  assert.strictEqual(recent[0].impact.engine, 'llm');
});

test('transient LLM failure leaves pending without consuming a retry', async () => {
  const store = freshStore();
  const sync = createSyncService(deps(store, {
    fetchLatest: async () => [post('1', 100, MATERIAL)],
    runLlm: async () => { throw new Error('overloaded'); },
    classifyLlmError: () => 'transient',
  }));
  await sync.pollNewest();
  const inc = store.findIncomplete(3, 10);
  assert.strictEqual(inc.length, 1);
  assert.strictEqual(inc[0].llm_attempts, 0);
});

test('post-attributable LLM failure increments attempts; failed_permanent at max', async () => {
  const store = freshStore();
  const sync = createSyncService(deps(store, {
    fetchLatest: async () => [post('1', 100, MATERIAL)],
    runLlm: async () => { throw new Error('bad json'); },
    classifyLlmError: () => 'post',
    maxAttempts: 2,
  }));
  await sync.pollNewest();
  assert.strictEqual(store.findIncomplete(2, 10)[0].llm_attempts, 1);
  await sync.reanalyzeIncomplete();
  assert.strictEqual(store.findIncomplete(2, 10).length, 0);
});

test('backfillOlder fetches before oldest and stops at the floor', async () => {
  const store = freshStore();
  store.upsertPost(post('10', 1000));
  store.saveRulesImpact('10', rulesOf(post('10', 1000)), 'done');
  store.saveLlmImpact('10', null, 'skipped', 0);
  let calls = 0;
  const sync = createSyncService(deps(store, {
    floorTimestamp: 500,
    fetchBefore: async (beforeId) => {
      calls++;
      assert.strictEqual(beforeId, '10');
      return [post('9', 800), post('8', 400)];
    },
  }));
  const r = await sync.backfillOlder();
  assert.strictEqual(r.done, true);
  assert.strictEqual(store.hasPost('9'), true);
  assert.strictEqual(store.hasPost('8'), false);
});

test('backfillOlder reports done on an empty page', async () => {
  const store = freshStore();
  store.upsertPost(post('10', 1000));
  const sync = createSyncService(deps(store, { fetchBefore: async () => [] }));
  const r = await sync.backfillOlder();
  assert.strictEqual(r.done, true);
});

test('repairEmpty re-fetches empty-text posts, updates text and re-analyzes', async () => {
  const store = freshStore();
  store.upsertPost(post('1', 100, ''));         // empty text
  store.saveRulesImpact('1', rulesOf(post('1', 100, '')), 'done');
  store.saveLlmImpact('1', null, 'skipped', 0);
  const sync = createSyncService(deps(store, {
    fetchStatus: async (id) => ({ id, text: MATERIAL, date: '2026-05-30', timestamp: 100, source: 'truth_social', url: 'u', author: 'x' }),
  }));
  const r = await sync.repairEmpty();
  assert.strictEqual(r.repaired, 1);
  assert.strictEqual(r.remaining, 0);
  const recent = store.getRecent(1, 0);
  assert.strictEqual(recent[0].text, MATERIAL);
  assert.strictEqual(recent[0].impact.engine, 'llm'); // re-analyzed, now material -> llm
});

test('repairEmpty falls back to a placeholder when still no text (no infinite refetch)', async () => {
  const store = freshStore();
  store.upsertPost(post('1', 100, ''));
  const sync = createSyncService(deps(store, { fetchStatus: async () => null }));
  const r = await sync.repairEmpty();
  assert.strictEqual(store.findEmptyText(10).length, 0); // placeholder set, not re-selected
});

test('ingest treats a link-only post as no-text (hidden, no LLM)', async () => {
  const store = freshStore();
  const sync = createSyncService(deps(store, {
    fetchLatest: async () => [post('1', 100, 'https:// truthsocial.com/users/Someone/statuses/999')],
  }));
  await sync.pollNewest();
  assert.strictEqual(store.getRecent(10, 0).length, 0);      // hidden from feed
  assert.strictEqual(store.findIncomplete(3, 10).length, 0); // not pending LLM
  assert.strictEqual(store.count(), 1);                       // still archived
});

test('backfillOlder stops when a non-empty page does not advance the oldest', async () => {
  const store = freshStore();
  store.upsertPost(post('10', 1000));
  store.saveRulesImpact('10', rulesOf(post('10', 1000)), 'done');
  store.saveLlmImpact('10', null, 'skipped', 0);
  // API returns only the already-stored boundary post (no progress).
  const sync = createSyncService(deps(store, { floorTimestamp: 0, fetchBefore: async () => [post('10', 1000)] }));
  const r = await sync.backfillOlder();
  assert.strictEqual(r.done, true);
  assert.strictEqual(store.count(), 1); // nothing new added
});
