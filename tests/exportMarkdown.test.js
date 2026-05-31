const { test } = require('node:test');
const assert = require('node:assert');
const { buildMarkdown, priceAt, escapeCell } = require('../src/export/exportMarkdown');

test('priceAt finds the nearest close (seconds vs ms)', () => {
  const history = [{ timestamp: 1000, close: 10 }, { timestamp: 2000, close: 20 }];
  assert.strictEqual(priceAt(history, 1100 * 1000), 10);
  assert.strictEqual(priceAt(history, 1900 * 1000), 20);
  assert.strictEqual(priceAt([], 1000), null);
});

test('escapeCell neutralizes pipes and newlines', () => {
  assert.strictEqual(escapeCell('a | b\nc'), 'a \\| b c');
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
