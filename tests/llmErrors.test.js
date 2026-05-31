const { test } = require('node:test');
const assert = require('node:assert');
const { classifyLlmError } = require('../src/llm/llmErrors');

test('network/timeout/429/5xx are transient', () => {
  assert.strictEqual(classifyLlmError({ name: 'APIConnectionError' }), 'transient');
  assert.strictEqual(classifyLlmError({ name: 'APIConnectionTimeoutError' }), 'transient');
  assert.strictEqual(classifyLlmError({ name: 'RateLimitError', status: 429 }), 'transient');
  assert.strictEqual(classifyLlmError({ status: 503 }), 'transient');
  assert.strictEqual(classifyLlmError({ code: 'ECONNRESET' }), 'transient');
});

test('non-JSON / schema / 400 errors are post-attributable', () => {
  assert.strictEqual(classifyLlmError(new Error('LLM returned non-JSON content: x')), 'post');
  assert.strictEqual(classifyLlmError({ name: 'BadRequestError', status: 400 }), 'post');
  assert.strictEqual(classifyLlmError(null), 'post');
});
