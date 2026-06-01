// src/export/exportMarkdown.js
// Builds a Markdown export of per-asset expected-impact markers (for hand-off to
// Claude). Pure / no I/O so it's unit-testable.
const ARROW = { bullish: '▲', bearish: '▼', neutral: '–' };

const STAGNANT_THRESHOLD = 0.003; // ±0,3 % → considéré « stagnant »

function evolution(candle) {
  if (!candle || candle.open == null || candle.close == null || candle.open === 0) return null;
  const pct = Math.round(((candle.close - candle.open) / candle.open) * 1e6) / 1e6;
  let direction = 'stagnant';
  if (pct > STAGNANT_THRESHOLD) direction = 'monté';
  else if (pct < -STAGNANT_THRESHOLD) direction = 'descendu';
  return { pct, direction };
}

function reactionCandle(history, postTsMs) {
  // Assumes history is sorted ascending by date (as marketData.js guarantees).
  if (!history || !history.length) return null;
  // Post's calendar day (UTC). Tolerance of ~1 day vs the candle's local date is
  // acceptable at daily resolution.
  const postDate = new Date(postTsMs).toISOString().slice(0, 10); // 'YYYY-MM-DD'
  for (const c of history) {
    if (c && c.date && c.date >= postDate) return c; // ISO date string compare
  }
  return null;
}

function priceAt(history, tsMs) {
  // history timestamps are UNIX SECONDS; tsMs is milliseconds.
  const tsec = tsMs / 1000;
  let best = null;
  let bestDist = Infinity;
  for (const h of history || []) {
    if (h.close == null) continue;
    const d = Math.abs(h.timestamp - tsec);
    if (d < bestDist) { bestDist = d; best = h.close; }
  }
  return best;
}

function escapeCell(s) {
  return String(s == null ? '' : s).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
}

const EVO_ARROW = { 'monté': '▲', 'descendu': '▼', 'stagnant': '≈' };

function formatEvolution(evo) {
  if (!evo) return '—';
  const pctVal = evo.pct * 100;
  const sign = pctVal > 0 ? '+' : ''; // negatives already carry '-'
  const num = pctVal.toFixed(1).replace('.', ','); // French decimal comma
  const body = `${sign}${num} %`;
  if (evo.direction === 'stagnant') return `≈ stable (${body})`;
  return `${EVO_ARROW[evo.direction] || ''} ${body}`;
}

function buildMarkdown({ period, generatedAt, sections }) {
  const lines = [];
  lines.push(`# Trump Market Impact — export (période ${period}, généré le ${generatedAt})`);
  lines.push('');
  lines.push("Impact attendu par actif des posts de Donald Trump (moteur hybride règles + LLM). Direction = sens attendu, Magnitude 0–3. « Évolution » = mouvement Open→Close de la séance de bourse qui suit le post.");
  lines.push('');
  lines.push("**Analyse demandée :** pour chaque actif, le mouvement réel va-t-il dans le sens de l'impact attendu (Direction) ? Son ampleur est-elle cohérente avec la Magnitude (0–3) ? Signale les contre-exemples notables.");
  for (const s of sections) {
    lines.push('');
    lines.push(`## ${s.label} (${s.markers.length} posts)`);
    if (!s.markers.length) {
      lines.push('_Aucun post à impact directionnel sur la période._');
      continue;
    }
    lines.push('| Date | Direction | Magnitude | Évolution | Post |');
    lines.push('|---|---|---|---|---|');
    for (const m of s.markers) {
      const dir = `${ARROW[m.direction] || ''} ${m.direction}`.trim();
      lines.push(`| ${m.date} | ${dir} | ${m.magnitude} | ${formatEvolution(m.evolution)} | ${escapeCell(m.text)} |`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

module.exports = { buildMarkdown, priceAt, escapeCell, reactionCandle, evolution };
