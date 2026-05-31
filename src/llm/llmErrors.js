// src/llm/llmErrors.js
// Classify an LLM failure as 'transient' (the model was unreachable/overloaded —
// not the post's fault, do NOT consume a retry) or 'post' (a response came back
// but was unusable — attributable to this post, DO consume a retry).
function classifyLlmError(err) {
  if (!err) return 'post';
  const name = err.name || '';
  const status = err.status || err.statusCode;
  const transientNames = ['APIConnectionError', 'APIConnectionTimeoutError', 'RateLimitError', 'InternalServerError'];
  const transientCodes = ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN'];
  if (
    transientNames.includes(name) ||
    transientCodes.includes(err.code) ||
    status === 429 ||
    (typeof status === 'number' && status >= 500)
  ) {
    return 'transient';
  }
  return 'post';
}

module.exports = { classifyLlmError };
