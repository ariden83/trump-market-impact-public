// src/api/successRates.js
const assetsConfig = require('../config/assets');
const { getAssetData: defaultGetAssetData } = require('./marketData');

const WINDOWS = [
  { label: '1h', offset: 3600 },
  { label: '2h', offset: 7200 },
  { label: '12h', offset: 43200 },
];
const TOLERANCE = 1800; // seconds — covers Yahoo candle irregularities without jumping a session

function findRefCandle(candles, postTsSec) {
  let ref = null;
  for (const c of candles) {
    if (c.timestamp <= postTsSec) ref = c;
    else break;
  }
  return ref;
}

function findWindowCandle(candles, targetTs) {
  let best = null;
  let bestDist = Infinity;
  for (const c of candles) {
    const d = Math.abs(c.timestamp - targetTs);
    if (d <= TOLERANCE && d < bestDist) { bestDist = d; best = c; }
  }
  return best;
}

async function computeSuccessRates({
  store,
  getAssetData = defaultGetAssetData,
  assets = assetsConfig,
  period = '1y',
  minMagnitude = 1,
}) {
  const days = { '1mo': 31, '6mo': 183, '1y': 366, '2y': 731 }[period] || 366;
  const to = Date.now();
  const from = to - days * 86400000;
  const posts = store.getByTimeRange(from, to);

  const assetResults = await Promise.all(assets.map(async (asset) => {
    const counts = {};
    for (const w of WINDOWS) counts[w.label] = { success: 0, total: 0 };

    let candles = [];
    try {
      const data = await getAssetData(asset, period);
      candles = (data && data.history) || [];
    } catch (_) { /* asset data unavailable — return empty rates */ }

    for (const p of posts) {
      const ai = p.impact && p.impact.perAsset && p.impact.perAsset[asset.key];
      if (!ai || !ai.direction || ai.direction === 'neutral') continue;
      if (ai.magnitude < minMagnitude) continue;

      const refCandle = findRefCandle(candles, p.timestamp / 1000);
      if (!refCandle) continue;

      for (const w of WINDOWS) {
        const wc = findWindowCandle(candles, refCandle.timestamp + w.offset);
        if (!wc || wc.timestamp === refCandle.timestamp) continue;

        counts[w.label].total++;
        const up = wc.close > refCandle.close;
        const dn = wc.close < refCandle.close;
        if (ai.direction === 'bullish' && up) counts[w.label].success++;
        if (ai.direction === 'bearish' && dn) counts[w.label].success++;
      }
    }

    const windows = {};
    for (const w of WINDOWS) {
      const { success, total } = counts[w.label];
      windows[w.label] = { success, total, rate: total > 0 ? success / total : null };
    }
    return { key: asset.key, label: asset.label, windows };
  }));

  return { period, assets: assetResults };
}

module.exports = { computeSuccessRates };
