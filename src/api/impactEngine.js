// src/api/impactEngine.js
const { analyzeWithRules } = require('./rulesEngine');
const { classifyImpact } = require('../llm/claudeClient');

const cache = new Map(); // postId -> impact result

function clearCache() {
  cache.clear();
}

// `classify` is injectable for tests; defaults to the real Claude classifier.
// `threshold` defaults to MATERIALITY_THRESHOLD env (or 2).
async function analyzePost(post, { classify = classifyImpact, threshold } = {}) {
  if (cache.has(post.id)) return cache.get(post.id);

  const rulesResult = analyzeWithRules(post);
  const minMateriality = threshold != null ? threshold : Number(process.env.MATERIALITY_THRESHOLD || 2);

  let result = rulesResult;
  const hasLlm = process.env.ANTHROPIC_API_KEY || classify !== classifyImpact;
  if (rulesResult.materiality >= minMateriality && hasLlm) {
    try {
      const perAsset = await classify(post, {});
      result = { ...rulesResult, engine: 'llm', perAsset };
    } catch (err) {
      console.error(`Impact LLM failed for post ${post.id}, falling back to rules:`, err.message);
      result = rulesResult;
    }
  }

  cache.set(post.id, result);
  return result;
}

module.exports = { analyzePost, clearCache };
