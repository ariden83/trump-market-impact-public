const { test } = require('node:test');
const assert = require('node:assert');
const { buildImpactSchema, parseImpactResponse, classifyImpact } = require('../src/llm/claudeClient');

test('buildImpactSchema requires one property per asset key', () => {
  const schema = buildImpactSchema();
  assert.ok('es' in schema.properties && 'btc' in schema.properties);
  assert.strictEqual(schema.additionalProperties, false);
});

test('parseImpactResponse normalizes a structured-output text block', () => {
  const fakeResponse = {
    content: [{
      type: 'text',
      text: JSON.stringify({
        es: { direction: 'bearish', magnitude: 2, confidence: 0.8, rationale: 'tariffs hit equities' },
      }),
    }],
  };
  const perAsset = parseImpactResponse(fakeResponse);
  assert.strictEqual(perAsset.es.direction, 'bearish');
  assert.strictEqual(perAsset.btc.direction, 'neutral'); // missing assets filled neutral
});

test('classifyImpact calls the injected client and returns per-asset impacts', async () => {
  let receivedParams = null;
  const fakeClient = {
    messages: {
      create: async (params) => {
        receivedParams = params;
        return { content: [{ type: 'text', text: JSON.stringify({ gold: { direction: 'bullish', magnitude: 3, confidence: 0.9, rationale: 'safe haven' } }) }] };
      },
    },
  };
  const post = { id: 'p9', text: 'War with Iran is imminent' };
  const perAsset = await classifyImpact(post, { client: fakeClient, model: 'claude-opus-4-8' });
  assert.strictEqual(perAsset.gold.direction, 'bullish');
  assert.strictEqual(receivedParams.model, 'claude-opus-4-8');
  assert.ok(Array.isArray(receivedParams.system));
  assert.deepStrictEqual(receivedParams.system[0].cache_control, { type: 'ephemeral' });
});
