const { test } = require('node:test');
const assert = require('node:assert');
const { createPostStore } = require('../src/store/postStore');

function freshStore() {
  const s = createPostStore(':memory:');
  s.init();
  return s;
}

const rulesImpact = { postId: '1', themes: [], materiality: 0, engine: 'rules', perAsset: { es: { direction: 'neutral', magnitude: 0, confidence: 0.45, rationale: '' } } };

function samplePost(id, ts) {
  return { id, text: `post ${id}`, date: '2026-05-30', timestamp: ts, source: 'truth_social', url: 'u', author: 'x' };
}

test('upsertPost is idempotent and hasPost reflects it', () => {
  const s = freshStore();
  assert.strictEqual(s.hasPost('1'), false);
  s.upsertPost(samplePost('1', 100));
  s.upsertPost(samplePost('1', 100)); // duplicate ignored
  assert.strictEqual(s.hasPost('1'), true);
  assert.strictEqual(s.count(), 1);
});

test('getRecent returns posts newest-first with the displayed impact', () => {
  const s = freshStore();
  s.upsertPost(samplePost('1', 100));
  s.upsertPost(samplePost('2', 200));
  s.saveRulesImpact('1', rulesImpact, 'done');
  s.saveLlmImpact('1', null, 'skipped', 0);
  s.saveRulesImpact('2', rulesImpact, 'done');
  s.saveLlmImpact('2', { ...rulesImpact, engine: 'llm' }, 'done', 0);
  const recent = s.getRecent(10, 0);
  assert.strictEqual(recent[0].id, '2');
  assert.strictEqual(recent[0].impact.engine, 'llm');
  assert.strictEqual(recent[1].impact.engine, 'rules');
});

test('getNewestId/getOldestId/getOldestTimestamp order by timestamp', () => {
  const s = freshStore();
  s.upsertPost(samplePost('a', 300));
  s.upsertPost(samplePost('b', 100));
  s.upsertPost(samplePost('c', 200));
  assert.strictEqual(s.getNewestId(), 'a');
  assert.strictEqual(s.getOldestId(), 'b');
  assert.strictEqual(s.getOldestTimestamp(), 100);
});

test('findIncomplete returns only pending under maxAttempts, with attempts', () => {
  const s = freshStore();
  s.upsertPost(samplePost('1', 100));
  s.upsertPost(samplePost('2', 200));
  s.upsertPost(samplePost('3', 300));
  s.saveLlmImpact('1', null, 'pending', 1);
  s.saveLlmImpact('2', null, 'pending', 3);
  s.saveLlmImpact('3', null, 'done', 0);
  const inc = s.findIncomplete(3, 10);
  assert.strictEqual(inc.length, 1);
  assert.strictEqual(inc[0].id, '1');
  assert.strictEqual(inc[0].llm_attempts, 1);
});

test('findEmptyText finds blank/null text rows; updateText fixes them', () => {
  const s = freshStore();
  s.upsertPost({ id: '1', text: '', date: '2026-05-30', timestamp: 100, source: 'truth_social', url: 'u', author: 'x' });
  s.upsertPost({ id: '2', text: 'has text', date: '2026-05-30', timestamp: 200, source: 'truth_social', url: 'u', author: 'x' });
  assert.strictEqual(s.findEmptyText(10).length, 1);
  assert.strictEqual(s.findEmptyText(10)[0].id, '1');
  s.updateText('1', 'now filled');
  assert.strictEqual(s.findEmptyText(10).length, 0);
});

test('getAnalysis returns both rules and llm impacts', () => {
  const s = freshStore();
  s.upsertPost({ id: '1', text: 'hi', date: '2026-05-30', timestamp: 100, source: 'truth_social', url: 'u', author: 'x' });
  s.saveRulesImpact('1', { postId: '1', themes: [], materiality: 3, engine: 'rules', perAsset: { es: { direction: 'bearish', magnitude: 2, confidence: 0.45, rationale: 'r' } } }, 'done');
  s.saveLlmImpact('1', { postId: '1', themes: [], materiality: 3, engine: 'llm', perAsset: { es: { direction: 'bearish', magnitude: 3, confidence: 0.9, rationale: 'l' } } }, 'done', 0);
  const a = s.getAnalysis('1');
  assert.strictEqual(a.rules.perAsset.es.rationale, 'r');
  assert.strictEqual(a.llm.perAsset.es.rationale, 'l');
  assert.strictEqual(a.llm_status, 'done');
  assert.strictEqual(s.getAnalysis('nope'), null);
});

test('getRecent and countVisible exclude text-less / media-only posts', () => {
  const s = freshStore();
  s.upsertPost({ id: '1', text: 'real text', date: '2026-05-30', timestamp: 300, source: 'truth_social', url: 'u', author: 'x' });
  s.upsertPost({ id: '2', text: '', date: '2026-05-30', timestamp: 200, source: 'truth_social', url: 'u', author: 'x' });
  s.upsertPost({ id: '3', text: '[média sans texte]', date: '2026-05-30', timestamp: 100, source: 'truth_social', url: 'u', author: 'x' });
  const recent = s.getRecent(10, 0);
  assert.strictEqual(recent.length, 1);
  assert.strictEqual(recent[0].id, '1');
  assert.strictEqual(s.countVisible(), 1);
  assert.strictEqual(s.count(), 3); // count() still counts everything
});

test('summary reports total and time bounds', () => {
  const s = freshStore();
  s.upsertPost(samplePost('1', 100));
  s.upsertPost(samplePost('2', 300));
  const sum = s.summary();
  assert.strictEqual(sum.total, 2);
  assert.strictEqual(sum.oldestTimestamp, 100);
  assert.strictEqual(sum.newestTimestamp, 300);
});

test('getByTimeRange returns visible posts within [from,to] ascending', () => {
  const s = freshStore();
  s.upsertPost({ id: '1', text: 'old', date: '2026-05-01', timestamp: 1000, source: 'truth_social', url: 'u', author: 'x' });
  s.upsertPost({ id: '2', text: 'mid', date: '2026-05-02', timestamp: 2000, source: 'truth_social', url: 'u', author: 'x' });
  s.upsertPost({ id: '3', text: 'new', date: '2026-05-03', timestamp: 3000, source: 'truth_social', url: 'u', author: 'x' });
  s.upsertPost({ id: '4', text: '[média sans texte]', date: '2026-05-02', timestamp: 2500, source: 'truth_social', url: 'u', author: 'x' });
  const rows = s.getByTimeRange(1500, 3000);
  assert.deepStrictEqual(rows.map((r) => r.id), ['2', '3']); // ascending; excludes out-of-range '1' and text-less '4'
});
