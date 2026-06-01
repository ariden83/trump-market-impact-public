const { test } = require('node:test');
const assert = require('node:assert');
const { buildMarkdown, escapeCell, reactionCandle, evolution } = require('../src/export/exportMarkdown');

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
  assert.strictEqual(evolution({ open: 100, close: 99.7 }).direction, 'stagnant');
});

test('evolution returns null on missing/zero data', () => {
  assert.strictEqual(evolution(null), null);
  assert.strictEqual(evolution({ open: null, close: 10 }), null);
  assert.strictEqual(evolution({ open: 10, close: null }), null);
  assert.strictEqual(evolution({ open: 0, close: 10 }), null);
});

test('buildMarkdown renders the Évolution column, the analysis header and empty sections', () => {
  const md = buildMarkdown({
    period: '1y', generatedAt: '2026-05-31',
    sections: [
      { label: 'S&P', markers: [
        { date: '2026-05-20', direction: 'bearish', magnitude: 2, evolution: { pct: -0.009, direction: 'descendu' }, text: 'Tariffs | now' },
        { date: '2026-05-21', direction: 'bullish', magnitude: 1, evolution: { pct: 0.018, direction: 'monté' }, text: 'Great deal' },
        { date: '2026-05-22', direction: 'bullish', magnitude: 1, evolution: { pct: 0.001, direction: 'stagnant' }, text: 'meh' },
        { date: '2026-05-23', direction: 'bearish', magnitude: 3, evolution: null, text: 'no data' },
      ] },
      { label: 'Gold', markers: [] },
    ],
  });
  assert.match(md, /# Trump Market Impact/);
  assert.match(md, /mouvement réel va-t-il dans le sens de l'impact attendu/);
  assert.match(md, /\| Date \| Direction \| Magnitude \| Évolution \| Post \|/);
  assert.match(md, /\| 2026-05-20 \| ▼ bearish \| 2 \| ▼ -0,9 % \| Tariffs \\\| now \|/);
  assert.match(md, /\| 2026-05-21 \| ▲ bullish \| 1 \| ▲ \+1,8 % \| Great deal \|/);
  assert.match(md, /\| 2026-05-22 \| ▲ bullish \| 1 \| ≈ stable \(\+0,1 %\) \| meh \|/);
  assert.match(md, /\| 2026-05-23 \| ▼ bearish \| 3 \| — \| no data \|/);
  assert.match(md, /## Gold \(0 posts\)/);
  assert.match(md, /Aucun post à impact directionnel/);
});

test('buildMarkdown normalizes negative-zero evolution (no -0,0 %)', () => {
  const md = buildMarkdown({
    period: '1y', generatedAt: '2026-05-31',
    sections: [{ label: 'S&P', markers: [
      { date: '2026-05-20', direction: 'bullish', magnitude: 1, evolution: { pct: -0.0004, direction: 'stagnant' }, text: 'x' },
    ] }],
  });
  assert.match(md, /≈ stable \(0,0 %\)/);
  assert.doesNotMatch(md, /-0,0 %/);
});
