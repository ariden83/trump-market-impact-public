// src/api/impactEngine.js
const { analyzeWithRules } = require('./rulesEngine');
const { classifyImpact } = require('../llm/claudeClient');

function runRules(post) {
  if (post.id == null) throw new Error('runRules: post.id is required');
  return analyzeWithRules(post);
}

async function runLlm(post, { classify = classifyImpact } = {}) {
  if (post.id == null) throw new Error('runLlm: post.id is required');
  const base = analyzeWithRules(post); // themes + materiality
  const perAsset = await classify(post, {});
  if (!perAsset || typeof perAsset !== 'object' || Object.keys(perAsset).length === 0) {
    throw new Error('runLlm: classifier returned no per-asset data');
  }
  return { ...base, engine: 'llm', perAsset };
}

module.exports = { runRules, runLlm };
