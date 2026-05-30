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
  if (post.id == null) throw new Error('analyzePost: post.id is required');
  if (cache.has(post.id)) return cache.get(post.id);

  const rulesResult = analyzeWithRules(post);
  const minMateriality = threshold != null ? threshold : Number(process.env.MATERIALITY_THRESHOLD || 2);
  const hasLlm = process.env.ANTHROPIC_API_KEY || classify !== classifyImpact;

  if (rulesResult.materiality >= minMateriality && hasLlm) {
    try {
      const perAsset = await classify(post, {});
      const llmResult = { ...rulesResult, engine: 'llm', perAsset };
      cache.set(post.id, llmResult);
      return llmResult;
    } catch (err) {
      // Do NOT cache the fallback: a transient LLM outage should be retried next poll cycle.
      console.error(`Impact LLM failed for post ${post.id}, falling back to rules (not cached):`, err.message);
      return rulesResult;
    }
  }

  // Rules-only result is deterministic and safe to cache permanently.
  cache.set(post.id, rulesResult);
  return rulesResult;
}

module.exports = { analyzePost, clearCache };
