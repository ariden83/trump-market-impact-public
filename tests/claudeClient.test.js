const { test } = require('node:test');
const assert = require('node:assert');
const { buildImpactSchema, parseImpactResponse, classifyImpact } = require('../src/llm/claudeClient');

test('buildImpactSchema requires one property per asset key', () => {
  const schema = buildImpactSchema();
  const keys = Object.keys(schema.properties);
  assert.strictEqual(keys.length, 10);
  assert.ok(keys.includes('es') && keys.includes('btc') && keys.includes('usdcnh'));
  assert.deepStrictEqual([...schema.required].sort(), [...keys].sort());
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

test('classifyImpact calls the injected beta client and returns per-asset impacts', async () => {
  let receivedParams = null;
  const fakeClient = {
    beta: {
      messages: {
        create: async (params) => {
          receivedParams = params;
          return { content: [{ type: 'text', text: JSON.stringify({ gold: { direction: 'bullish', magnitude: 3, confidence: 0.9, rationale: 'safe haven' } }) }] };
        },
      },
    },
  };
  const post = { id: 'p9', text: 'War with Iran is imminent' };
  const perAsset = await classifyImpact(post, { client: fakeClient, model: 'claude-opus-4-8' });
  assert.strictEqual(perAsset.gold.direction, 'bullish');
  assert.strictEqual(receivedParams.model, 'claude-opus-4-8');
  assert.ok(Array.isArray(receivedParams.system));
  assert.deepStrictEqual(receivedParams.system[0].cache_control, { type: 'ephemeral' });
  assert.strictEqual(receivedParams.output_format.type, 'json_schema');
});

test('parseImpactResponse clamps confidence and rejects partial objects', () => {
  const resp = { content: [{ type: 'text', text: JSON.stringify({
    es: { direction: 'bearish', magnitude: 2, confidence: 1.5, rationale: 'x' },
    nq: { direction: 'bearish' }, // partial -> neutral
  }) }] };
  const perAsset = parseImpactResponse(resp);
  assert.strictEqual(perAsset.es.confidence, 1); // clamped
  assert.strictEqual(perAsset.nq.direction, 'neutral'); // partial rejected
});

test('parseImpactResponse throws a contextual error on malformed JSON', () => {
  const resp = { content: [{ type: 'text', text: 'not json{' }] };
  assert.throws(() => parseImpactResponse(resp), /non-JSON/);
});
