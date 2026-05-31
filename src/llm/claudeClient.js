// src/llm/claudeClient.js
const Anthropic = require('@anthropic-ai/sdk');
const assets = require('../config/assets');

const ASSET_KEYS = assets.map(a => a.key);

const SYSTEM_PROMPT = [
  'You are a macro markets analyst. Given a single social-media post from a political figure,',
  'estimate the immediate directional impact on each listed asset over the next 15 minutes to a few hours.',
  'Assets:',
  ...assets.map(a => `- ${a.key}: ${a.label}`),
  '',
  'For each asset return: direction ("bullish" | "bearish" | "neutral"),',
  'magnitude (0=none, 1=small, 2=moderate, 3=large), confidence (0..1),',
  'and a one-sentence rationale. If the post has no plausible effect on an asset, use "neutral", magnitude 0.',
  'Base your reasoning on macro causality (tariffs, rates, geopolitics, energy, crypto policy), not vibes.',
].join('\n');

function buildImpactSchema() {
  const assetSchema = {
    type: 'object',
    properties: {
      direction: { type: 'string', enum: ['bullish', 'bearish', 'neutral'] },
      magnitude: { type: 'integer', enum: [0, 1, 2, 3] },
      confidence: { type: 'number' },
      rationale: { type: 'string' },
    },
    required: ['direction', 'magnitude', 'confidence', 'rationale'],
    additionalProperties: false,
  };
  const properties = {};
  for (const key of ASSET_KEYS) properties[key] = assetSchema;
  return { type: 'object', properties, required: ASSET_KEYS, additionalProperties: false };
}

const IMPACT_SCHEMA = buildImpactSchema();

function neutralImpact(rationale = '') {
  return { direction: 'neutral', magnitude: 0, confidence: 0, rationale };
}

function clampConfidence(c) {
  if (typeof c !== 'number' || Number.isNaN(c)) return 0;
  return Math.max(0, Math.min(1, c));
}

function isValidImpact(entry) {
  return entry
    && ['bullish', 'bearish', 'neutral'].includes(entry.direction)
    && typeof entry.magnitude === 'number'
    && typeof entry.confidence === 'number'
    && typeof entry.rationale === 'string';
}

function parseImpactResponse(response) {
  const block = (response.content || []).find(b => b.type === 'text');
  let raw;
  try {
    raw = block ? JSON.parse(block.text) : {};
  } catch (err) {
    throw new Error(`LLM returned non-JSON content: ${err.message}`);
  }
  const perAsset = {};
  for (const key of ASSET_KEYS) {
    const entry = raw[key];
    perAsset[key] = isValidImpact(entry)
      ? { ...entry, confidence: clampConfidence(entry.confidence) }
      : neutralImpact();
  }
  return perAsset;
}

// `client` is injectable for tests. In production it defaults to a real Anthropic client
// constructed from ANTHROPIC_API_KEY in the environment.
async function classifyImpact(post, { client, model } = {}) {
  if (!post || !post.text) throw new Error('classifyImpact: post.text is required');
  const anthropic = client || new Anthropic();
  // Structured output via output_config.format (verified live against the API:
  // the older `output_format` shape is rejected as deprecated). SDK 0.69 doesn't
  // type `output_config` but forwards the body param; the API enforces the schema.
  const response = await anthropic.messages.create({
    model: model || process.env.IMPACT_MODEL || 'claude-sonnet-4-6',
    max_tokens: 2048,
    system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    output_config: { format: { type: 'json_schema', schema: IMPACT_SCHEMA } },
    messages: [{ role: 'user', content: `Post by Donald Trump:\n"""${post.text}"""` }],
  });
  return parseImpactResponse(response);
}

module.exports = { buildImpactSchema, parseImpactResponse, classifyImpact, SYSTEM_PROMPT };
