// src/config/macroTaxonomy.js
// Each theme: keywords that signal it (lowercase; a theme matches if ANY keyword
// or keyword-phrase appears in the post text), a weight (contribution to
// materiality), and per-asset directional impacts ('up' | 'down').
// Assets not listed in `impacts` are unaffected by that theme.
module.exports = [
  {
    theme: 'tariffs_china',
    keywords: ['tariff', 'tariffs', 'china'], // unused for this theme: matching is gated by requireAll below
    requireAll: ['china', 'tariff'], // matches only if BOTH word-stems appear
    weight: 3,
    impacts: { es: 'down', nq: 'down', vix: 'up', usdcnh: 'up', gold: 'up', btc: 'down' },
  },
  {
    theme: 'tariffs_general',
    keywords: ['tariff', 'tariffs', 'trade war', 'levy', 'duties'],
    weight: 2,
    impacts: { es: 'down', nq: 'down', vix: 'up', dxy: 'up', gold: 'up' },
  },
  {
    theme: 'oil_supply',
    keywords: ['drill', 'oil production', 'opec', 'gas prices', 'energy', 'crude'],
    weight: 2,
    impacts: { brent: 'down', wti: 'down' },
  },
  {
    theme: 'iran_conflict',
    keywords: ['iran', 'strait of hormuz', 'tehran'],
    weight: 3,
    impacts: { brent: 'up', wti: 'up', gold: 'up', vix: 'up', es: 'down' },
  },
  {
    theme: 'russia_ukraine',
    keywords: ['russia', 'ukraine', 'putin', 'moscow'],
    weight: 2,
    impacts: { brent: 'up', wti: 'up', gold: 'up', vix: 'up' },
  },
  {
    theme: 'fed_dovish',
    keywords: ['cut rates', 'lower rates', 'rate cut', 'powell must cut', 'easing'],
    weight: 2,
    impacts: { es: 'up', nq: 'up', us10y: 'down', dxy: 'down', gold: 'up', btc: 'up' },
  },
  {
    theme: 'fed_hawkish',
    keywords: ['raise rates', 'higher rates', 'rate hike', 'tighten'],
    weight: 2,
    impacts: { es: 'down', nq: 'down', us10y: 'up', dxy: 'up' },
  },
  {
    theme: 'crypto_positive',
    keywords: ['bitcoin', 'crypto', 'btc', 'digital asset', 'strategic reserve'],
    weight: 1,
    impacts: { btc: 'up' },
  },
];
