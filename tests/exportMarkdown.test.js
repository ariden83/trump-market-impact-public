const { test } = require('node:test');
const assert = require('node:assert');
const { buildMarkdown, priceAt, escapeCell, reactionCandle, evolution } = require('../src/export/exportMarkdown');

test('priceAt finds the nearest close (seconds vs ms)', () => {
  const history = [{ timestamp: 1000, close: 10 }, { timestamp: 2000, close: 20 }];
  assert.strictEqual(priceAt(history, 1100 * 1000), 10);
  assert.strictEqual(priceAt(history, 1900 * 1000), 20);
  assert.strictEqual(priceAt([], 1000), null);
});

test('escapeCell neutralizes pipes and newlines', () => {
  assert.strictEqual(escapeCell('a | b\nc'), 'a \\| b c');
});

test('reactionCandle returns the first candle on/after the post calendar day', () => {
  const history = [
    { date: '2026-05-18', open: 1, close: 2 },
    { date: '2026-05-19', open: 3, close: 4 },
    { date: '2026-05-22', open: 5, close: 6 },
  ];
  const ts19 = Date.parse('2026-05-19T14:00:00Z');
  assert.strictEqual(reactionCandle(history, ts19).date, '2026-05-19');
  const ts20 = Date.parse('2026-05-20T14:00:00Z');
  assert.strictEqual(reactionCandle(history, ts20).date, '2026-05-22');
});

test('reactionCandle returns null when no candle is on/after the post', () => {
  const history = [{ date: '2026-05-18', open: 1, close: 2 }];
  assert.strictEqual(reactionCandle(history, Date.parse('2026-05-25T00:00:00Z')), null);
  assert.strictEqual(reactionCandle([], Date.parse('2026-05-19T00:00:00Z')), null);
});

test('evolution computes Open→Close pct and direction with ±0.3% dead band', () => {
  assert.deepStrictEqual(evolution({ open: 100, close: 101.8 }), { pct: 0.018, direction: 'monté' });
  assert.deepStrictEqual(evolution({ open: 100, close: 99.1 }), { pct: -0.009, direction: 'descendu' });
  assert.strictEqual(evolution({ open: 100, close: 100.1 }).direction, 'stagnant');
  assert.strictEqual(evolution({ open: 100, close: 99.8 }).direction, 'stagnant');
  assert.strictEqual(evolution({ open: 100, close: 100.3 }).direction, 'stagnant');
});

test('evolution returns null on missing/zero data', () => {
  assert.strictEqual(evolution(null), null);
  assert.strictEqual(evolution({ open: null, close: 10 }), null);
  assert.strictEqual(evolution({ open: 10, close: null }), null);
  assert.strictEqual(evolution({ open: 0, close: 10 }), null);
});

test('buildMarkdown renders a table per asset and a message for empty ones', () => {
  const md = buildMarkdown({
    period: '1y', generatedAt: '2026-05-31',
    sections: [
      { label: 'S&P', markers: [{ date: '2026-05-20', direction: 'bearish', magnitude: 2, price: 5012.5, text: 'Tariffs | now' }] },
      { label: 'Gold', markers: [] },
    ],
  });
  assert.match(md, /# Trump Market Impact/);
  assert.match(md, /## S&P \(1 posts\)/);
  assert.match(md, /\| 2026-05-20 \| ▼ bearish \| 2 \| 5012.5 \| Tariffs \\\| now \|/);
  assert.match(md, /## Gold \(0 posts\)/);
  assert.match(md, /Aucun post à impact directionnel/);
});
