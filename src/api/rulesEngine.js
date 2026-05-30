// src/api/rulesEngine.js
const assets = require('../config/assets');
const taxonomy = require('../config/macroTaxonomy');

const RULES_CONFIDENCE = 0.45; // fixed: rules are a coarse prior, less certain than the LLM

function matchesTheme(text, theme) {
  const lower = text.toLowerCase();
  if (theme.requireAll) {
    return theme.requireAll.every(stem => lower.includes(stem));
  }
  return theme.keywords.some(k => lower.includes(k));
}

function detectThemes(text) {
  if (typeof text !== 'string' || !text) return [];
  return taxonomy.filter(t => matchesTheme(text, t)).map(t => t.theme);
}

function neutralPerAsset() {
  const perAsset = {};
  for (const a of assets) {
    perAsset[a.key] = { direction: 'neutral', magnitude: 0, confidence: RULES_CONFIDENCE, rationale: '' };
  }
  return perAsset;
}

function scoreImpact(themeKeys) {
  const net = {};
  const reasons = {};
  let materiality = 0;

  for (const key of themeKeys) {
    const theme = taxonomy.find(t => t.theme === key);
    if (!theme) continue;
    materiality += theme.weight;
    for (const [assetKey, dir] of Object.entries(theme.impacts)) {
      net[assetKey] = (net[assetKey] || 0) + (dir === 'up' ? theme.weight : -theme.weight);
      (reasons[assetKey] = reasons[assetKey] || []).push(theme.theme);
    }
  }

  const perAsset = neutralPerAsset();
  for (const a of assets) {
    const value = net[a.key] || 0;
    const magnitude = Math.min(3, Math.abs(value));
    perAsset[a.key] = {
      direction: value > 0 ? 'bullish' : value < 0 ? 'bearish' : 'neutral',
      magnitude,
      confidence: RULES_CONFIDENCE,
      rationale: reasons[a.key] ? `Règles: ${reasons[a.key].join(', ')}` : '',
    };
  }
  return { perAsset, materiality };
}

function analyzeWithRules(post) {
  const themes = detectThemes(post.text);
  const { perAsset, materiality } = scoreImpact(themes);
  return { postId: post.id, themes, materiality, engine: 'rules', perAsset };
}

module.exports = { detectThemes, scoreImpact, analyzeWithRules };
