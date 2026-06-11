// public/src/app.browser.js
const ARROW = { bullish: '▲', bearish: '▼', neutral: '–' };

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

function renderAssets(assets, highlight) {
  const el = document.getElementById('assets');
  el.innerHTML = '';
  for (const a of assets) {
    if (a.error) {
      el.insertAdjacentHTML('beforeend', `<div class="asset-card" data-key="${a.key}"><div class="label">${a.label}</div><div class="price">—</div><div class="impact-badge neutral">données indisponibles</div></div>`);
      continue;
    }
    const cp = a.currentPrice || {};
    const dirClass = cp.change > 0 ? 'up' : cp.change < 0 ? 'down' : '';
    const changeClass = cp.change >= 0 ? 'positive' : 'negative';
    const impact = highlight && highlight.perAsset && highlight.perAsset[a.key];
    const badge = impact && impact.direction !== 'neutral'
      ? `<div class="impact-badge ${impact.direction}">${ARROW[impact.direction]} attendu ${impact.direction} (m${impact.magnitude})</div>`
      : '';
    el.insertAdjacentHTML('beforeend', `
      <div class="asset-card ${dirClass}" data-key="${a.key}">
        <div class="label">${a.label}</div>
        <div class="price">${cp.price != null ? cp.price.toFixed(2) : '—'} <span class="change ${changeClass}">${cp.changePercent != null ? cp.changePercent.toFixed(2) + '%' : ''}</span></div>
        ${badge}
      </div>`);
  }
}

function analysisColumn(title, impact, labelOf) {
  const col = document.createElement('div');
  col.className = 'analysis-col';
  const h = document.createElement('h4');
  h.textContent = title;
  col.appendChild(h);
  const entries = impact && impact.perAsset ? Object.entries(impact.perAsset).filter(([, v]) => v && v.direction && v.direction !== 'neutral') : [];
  if (!entries.length) {
    const p = document.createElement('p');
    p.textContent = impact ? 'Aucun impact directionnel' : '— (non disponible)';
    col.appendChild(p);
    return col;
  }
  for (const [key, v] of entries) {
    const row = document.createElement('div');
    row.className = 'analysis-row';
    const head = document.createElement('div');
    head.className = 'analysis-head';
    const arrow = ARROW[v.direction] || '';
    head.textContent = `${labelOf(key)} ${arrow} m${v.magnitude} · conf ${Math.round((v.confidence || 0) * 100)}%`;
    const rat = document.createElement('div');
    rat.className = 'rationale';
    rat.textContent = v.rationale || '';
    row.append(head, rat);
    col.appendChild(row);
  }
  return col;
}

async function renderAnalysis(post, assets) {
  const el = document.getElementById('analysis');
  el.hidden = false;
  el.textContent = '';
  const close = document.createElement('button');
  close.className = 'analysis-close';
  close.textContent = '✕';
  close.setAttribute('aria-label', 'Fermer');
  close.addEventListener('click', () => { el.hidden = true; });
  el.appendChild(close);
  const labelOf = (k) => { const a = assets.find((x) => x.key === k); return a ? a.label : k; };
  let data;
  try {
    data = await fetchJSON(`/api/post/${encodeURIComponent(post.id)}/analysis`);
  } catch (err) {
    const p = document.createElement('p');
    p.textContent = 'Analyse indisponible';
    el.appendChild(p);
    return;
  }
  const title = document.createElement('h3');
  title.textContent = 'Analyse du post';
  el.appendChild(title);
  const cols = document.createElement('div');
  cols.className = 'analysis-cols';
  cols.appendChild(analysisColumn('Règles', data.rules, labelOf));
  cols.appendChild(analysisColumn(`LLM (${data.llm_status})`, data.llm, labelOf));
  el.appendChild(cols);
}

const MARKER_COLOR = { bullish: '#16a34a', bearish: '#dc2626' };

function priceAt(history, tsMs) {
  // history timestamps are UNIX SECONDS; tsMs is milliseconds.
  const tsec = tsMs / 1000;
  let best = null;
  let bestDist = Infinity;
  for (const h of history) {
    if (h.close == null) continue;
    const d = Math.abs(h.timestamp - tsec);
    if (d < bestDist) { bestDist = d; best = h.close; }
  }
  return best;
}

function markerDataset(label, history, markers, direction) {
  const minX = history.length ? history[0].timestamp * 1000 : -Infinity;
  const maxX = history.length ? history[history.length - 1].timestamp * 1000 : Infinity;
  const pts = markers
    .filter((m) => m.direction === direction && m.timestamp >= minX && m.timestamp <= maxX)
    .map((m) => ({ x: m.timestamp, y: priceAt(history, m.timestamp), m }))
    .filter((p) => p.y != null);
  return {
    type: 'scatter',
    label,
    data: pts,
    showLine: false,
    pointStyle: 'triangle',
    rotation: direction === 'bearish' ? 180 : 0,
    radius: (ctx) => 3 + (ctx.raw && ctx.raw.m ? ctx.raw.m.magnitude : 0) * 2,
    backgroundColor: MARKER_COLOR[direction],
    borderColor: MARKER_COLOR[direction],
  };
}

function buildChart(canvas, history, markers) {
  const priceData = history.map((h) => ({ x: h.timestamp * 1000, y: h.close }));
  const datasets = [
    { type: 'line', label: 'Cours', data: priceData, borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.1)', borderWidth: 1.5, pointRadius: 0, tension: 0.2, fill: false },
    markerDataset('Haussier', history, markers, 'bullish'),
    markerDataset('Baissier', history, markers, 'bearish'),
  ];
  const chart = new Chart(canvas.getContext('2d'), {
    data: { datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: {
        x: { type: 'linear', ticks: { maxTicksLimit: 6, callback: (v) => new Date(v).toISOString().slice(0, 10), color: '#9fb3c8' }, grid: { display: false } },
        y: { ticks: { color: '#9fb3c8' } },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (items) => (items[0] ? new Date(items[0].parsed.x).toISOString().slice(0, 16).replace('T', ' ') : ''),
            label: (item) => {
              const m = item.raw && item.raw.m;
              return m ? `${m.direction} m${m.magnitude}: ${m.text.slice(0, 80)}` : `Cours: ${item.parsed.y}`;
            },
          },
        },
        zoom: {
          zoom: {
            drag: { enabled: true, backgroundColor: 'rgba(59,130,246,0.25)' },
            wheel: { enabled: true },
            pinch: { enabled: true },
            mode: 'x',
            onZoom: ({ chart }) => {
              if (zoomSyncing) return;
              zoomSyncing = true;
              const { min, max } = chart.scales.x;
              for (const c of chartInstances) {
                if (c !== chart) c.zoomScale('x', { min, max }, 'none');
              }
              zoomSyncing = false;
            },
          },
          pan: {
            enabled: true,
            mode: 'x',
            onPan: ({ chart }) => {
              if (zoomSyncing) return;
              zoomSyncing = true;
              const { min, max } = chart.scales.x;
              for (const c of chartInstances) {
                if (c !== chart) c.zoomScale('x', { min, max }, 'none');
              }
              zoomSyncing = false;
            },
          },
        },
      },
    },
  });
  canvas.ondblclick = () => { for (const c of chartInstances) c.resetZoom(); };
  return chart;
}

async function loadAssetChartData(key, period, interval) {
  let history = [];
  let markers = [];
  const historyUrl = `/api/asset/${encodeURIComponent(key)}/history?period=${period}` + (interval ? `&interval=${interval}` : '');
  try {
    const d = await fetchJSON(historyUrl);
    history = (d.history || []).filter((h) => h.close != null);
  } catch (err) { console.error('history failed', key, err); }
  try {
    markers = await fetchJSON(`/api/asset/${encodeURIComponent(key)}/impacts?period=${period}`);
  } catch (err) { console.error('impacts failed', key, err); }
  return { history, markers };
}

async function loadSuccessRates(period, minMagnitude = 1) {
  try {
    return await fetchJSON(`/api/stats/success-rates?period=${period}&minMagnitude=${minMagnitude}`);
  } catch (err) {
    console.error('success rates failed', err);
    return null;
  }
}

function rateClass(rate) {
  if (rate === null) return 'rate-na';
  if (rate >= 0.6) return 'rate-good';
  if (rate >= 0.4) return 'rate-mid';
  return 'rate-bad';
}

function renderSuccessRates(data, tbodyId) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  tbody.textContent = '';
  if (!data || !data.assets) return;
  for (const asset of data.assets) {
    const tr = document.createElement('tr');
    const tdLabel = document.createElement('td');
    tdLabel.textContent = asset.label;
    tr.appendChild(tdLabel);
    for (const w of ['1h', '2h', '12h']) {
      const td = document.createElement('td');
      const win = asset.windows && asset.windows[w];
      if (!win || win.total === 0) {
        td.className = 'rate-na';
        td.textContent = '—';
      } else {
        td.className = rateClass(win.rate);
        td.textContent = `${Math.round((win.rate || 0) * 100)}% (${win.success}/${win.total})`;
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
}

async function renderCharts() {
  if (!assetsCache.length) return;
  const period = document.getElementById('chart-period').value;
  const container = document.getElementById('charts');
  chartInstances.forEach((c) => c.destroy());
  chartInstances = [];
  chartScoreInstances.forEach((c) => c.destroy());
  chartScoreInstances = [];
  container.textContent = '';
  document.getElementById('charts-score').textContent = '';
  const focusing = chartViewMode === 'one' && chartFocusKey;
  container.classList.toggle('focused', !!focusing);
  document.getElementById('chart-back').hidden = !focusing;
  document.getElementById('chart-title').textContent = focusing
    ? ((assetsCache.find((a) => a.key === chartFocusKey) || {}).label || chartFocusKey)
    : 'Graphiques par actif';
  const keys = focusing ? [chartFocusKey] : assetsCache.map((a) => a.key);
  const cards = keys.map((key) => {
    const asset = assetsCache.find((a) => a.key === key);
    const card = document.createElement('div');
    card.className = 'chart-card';
    card.dataset.key = key;
    const title = document.createElement('div');
    title.className = 'chart-card-title';
    title.textContent = asset ? asset.label : key;
    const wrap = document.createElement('div');
    wrap.className = 'chart-canvas-wrap';
    const canvas = document.createElement('canvas');
    wrap.appendChild(canvas);
    card.append(title, wrap);
    if (!focusing) card.addEventListener('click', () => { chartFocusKey = key; chartViewMode = 'one'; renderCharts(); });
    container.appendChild(card);
    return { key, canvas };
  });
  const datas = await Promise.all(keys.map((k) => loadAssetChartData(k, period)));
  cards.forEach((c, i) => chartInstances.push(buildChart(c.canvas, datas[i].history, datas[i].markers)));

  if (!focusing) {
    chartDatas = keys.map((k, i) => ({ key: k, history: datas[i].history, markers: datas[i].markers }));
    chartScoreDatas = []; // invalide le cache score lors d'un changement de période
    if (chartDisplayType === 'score') renderScoreCharts();
    Promise.all([
      loadSuccessRates(period, 1),
      loadSuccessRates(period, 2),
      loadSuccessRates(period, 3),
    ]).then(([all, mag2, mag3]) => {
      renderSuccessRates(all,  'rates-all-body');
      renderSuccessRates(mag2, 'rates-mag2-body');
      renderSuccessRates(mag3, 'rates-mag3-body');
    });
  }
}

let pollTimer = null;
let postsOffset = 0;
let allLoaded = false;
let loadingMore = false;
let assetsCache = [];
let zoomSyncing = false;
let latestImpact = null;
const shownIds = new Set();
let scrollObserver = null;
let chartInstances = [];
let chartScoreInstances = [];
let chartDatas = []; // [{key, history, markers}] — vue cours (1h)
let chartScoreDatas = []; // [{key, history, markers}] — vue score (1d)
let chartViewMode = 'all'; // 'all' | 'one'
let chartFocusKey = null;
let chartDisplayType = 'price'; // 'price' | 'score'

function buildPostElement(p) {
  const div = document.createElement('div');
  div.className = 'post';
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = `${p.date} · ${p.source} `;
  const engine = document.createElement('span');
  engine.className = 'engine';
  engine.textContent = p.impact ? p.impact.engine : '';
  meta.appendChild(engine);
  const text = document.createElement('div');
  text.className = 'text';
  text.textContent = p.text;
  const themes = document.createElement('div');
  themes.className = 'themes';
  for (const t of (p.impact && p.impact.themes) || []) {
    const span = document.createElement('span');
    span.textContent = t;
    themes.appendChild(span);
  }
  div.append(meta, text, themes);
  div.addEventListener('click', () => {
    document.querySelectorAll('.post').forEach((n) => n.classList.remove('active'));
    div.classList.add('active');
    renderAssets(assetsCache, p.impact);
    renderAnalysis(p, assetsCache);
  });
  return div;
}

async function loadMorePosts() {
  if (loadingMore || allLoaded) return;
  loadingMore = true;
  try {
    const res = await fetch(`/api/posts?limit=50&offset=${postsOffset}`);
    if (res.status === 409) { showLogin(); return; }
    if (!res.ok) throw new Error(`/api/posts -> ${res.status}`);
    const posts = await res.json();
    const container = document.getElementById('posts');
    for (const p of posts) {
      if (shownIds.has(p.id)) continue;
      shownIds.add(p.id);
      container.appendChild(buildPostElement(p));
    }
    if (postsOffset === 0 && posts.length) {
      latestImpact = posts[0].impact;
      renderAssets(assetsCache, latestImpact);
    }
    postsOffset += posts.length;
    if (posts.length < 50) allLoaded = true;
  } catch (err) {
    console.error('loadMorePosts failed', err);
  } finally {
    loadingMore = false;
  }
}

async function prependNewPosts() {
  try {
    const res = await fetch('/api/posts?limit=50&offset=0');
    if (res.status === 409) { showLogin(); return; }
    if (!res.ok) return;
    const posts = await res.json(); // newest first
    const container = document.getElementById('posts');
    const fresh = posts.filter((p) => !shownIds.has(p.id));
    for (const p of fresh.slice().reverse()) { // oldest-of-new first so newest lands on top
      shownIds.add(p.id);
      container.insertBefore(buildPostElement(p), container.firstChild);
      postsOffset += 1;
    }
    if (fresh.length) {
      latestImpact = posts[0].impact;
      renderAssets(assetsCache, latestImpact);
    }
  } catch (err) {
    console.error('prependNewPosts failed', err);
  }
}

async function refreshAssetsAndStatus() {
  try {
    assetsCache = await fetchJSON('/api/assets');
    renderAssets(assetsCache, latestImpact);
    if (!chartInstances.length) renderCharts();
  } catch (err) {
    console.error('assets refresh failed', err);
  }
  try {
    const s = await fetchJSON('/api/sync/status');
    const el = document.getElementById('sync-status');
    if (el) el.textContent = `· ${s.total} archivés${s.backfilling ? ' · backfill…' : ''}`;
  } catch (err) {
    /* ignore status errors */
  }
}

function setupInfiniteScroll() {
  const sentinel = document.getElementById('scroll-sentinel');
  if (!sentinel) return;
  if (scrollObserver) scrollObserver.disconnect();
  scrollObserver = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) loadMorePosts();
  });
  scrollObserver.observe(sentinel);
}

function showLogin() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  if (scrollObserver) { scrollObserver.disconnect(); scrollObserver = null; }
  document.getElementById('login').hidden = false;
  document.getElementById('dashboard').hidden = true;
}

async function showDashboard() {
  document.getElementById('login').hidden = true;
  document.getElementById('dashboard').hidden = false;
  postsOffset = 0;
  allLoaded = false;
  latestImpact = null;
  shownIds.clear();
  document.getElementById('posts').textContent = '';
  document.getElementById('analysis').hidden = true;
  await refreshAssetsAndStatus();
  await loadMorePosts();
  setupInfiniteScroll();
  if (!pollTimer) {
    pollTimer = setInterval(async () => {
      await refreshAssetsAndStatus();
      await prependNewPosts();
    }, 90000);
  }
}

async function checkAuth() {
  try {
    const { authenticated } = await fetchJSON('/api/auth/status');
    if (authenticated) showDashboard(); else showLogin();
  } catch (err) {
    showLogin();
  }
}

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('login-username').value;
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');
  errEl.textContent = '';
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const body = await res.json();
    if (res.ok && body.authenticated) {
      document.getElementById('login-password').value = '';
      showDashboard();
    } else {
      errEl.textContent = body.error || 'Identifiants invalides';
    }
  } catch (err) {
    errEl.textContent = 'Erreur réseau';
  }
});

document.getElementById('chart-period').addEventListener('change', renderCharts);
document.getElementById('chart-back').addEventListener('click', () => {
  chartViewMode = 'all';
  chartFocusKey = null;
  if (chartDisplayType === 'score') renderScoreCharts(); else renderCharts();
});
document.getElementById('assets').addEventListener('click', (e) => {
  const card = e.target.closest('.asset-card');
  if (!card || !card.dataset.key) return;
  chartFocusKey = card.dataset.key;
  chartViewMode = 'one';
  renderCharts();
});

document.getElementById('chart-export').addEventListener('click', () => {
  const period = document.getElementById('chart-period').value;
  window.location.href = `/api/export?period=${encodeURIComponent(period)}`;
});

document.getElementById('chart-score-toggle').addEventListener('click', () => {
  chartDisplayType = chartDisplayType === 'price' ? 'score' : 'price';
  const isScore = chartDisplayType === 'score';
  document.getElementById('charts').hidden = isScore;
  document.getElementById('charts-score').hidden = !isScore;
  document.getElementById('chart-score-toggle').textContent = isScore ? '← Vue Cours' : '↕ Vue Score';
  if (isScore && !chartScoreInstances.length) renderScoreCharts();
});

function buildScoreChart(canvas, history, markers) {
  // Ligne de variation journalière (x = ms, y = %)
  const dailyChangeData = history.map((h, i) => ({
    x: h.timestamp * 1000,
    y: i === 0 || history[i - 1].close == null || h.close == null ? null
      : parseFloat(((h.close - history[i - 1].close) / history[i - 1].close * 100).toFixed(2)),
  }));

  // Score line : somme algébrique des impacts par tranche de 1h
  // (posts à 11h11 et 11h49 → même bucket 11h00 ; addition des haussiers, soustraction des baissiers)
  // Ancres à y=0 en début et fin de période pour que la courbe parte et revienne à zéro
  const BUCKET_MS = 60 * 60 * 1000;
  const anchorStart = history.length ? history[0].timestamp * 1000 : null;
  const anchorEnd = history.length ? history[history.length - 1].timestamp * 1000 : null;
  const minX = history.length ? history[0].timestamp * 1000 : -Infinity;
  const maxX = history.length ? history[history.length - 1].timestamp * 1000 : Infinity;
  const valueByBucket = {};
  for (const m of markers) {
    if (m.timestamp < minX || m.timestamp > maxX) continue;
    const val = m.direction === 'bullish' ? m.magnitude : m.direction === 'bearish' ? -m.magnitude : 0;
    if (val === 0) continue;
    const bucket = Math.floor(m.timestamp / BUCKET_MS) * BUCKET_MS;
    valueByBucket[bucket] = (valueByBucket[bucket] || 0) + val;
  }
  const scoreLine = [];
  if (anchorStart !== null) scoreLine.push({ x: anchorStart, y: 0 });
  for (const [ts, val] of Object.entries(valueByBucket).sort((a, b) => Number(a[0]) - Number(b[0]))) {
    scoreLine.push({ x: Number(ts), y: val });
  }
  if (anchorEnd !== null && (!scoreLine.length || scoreLine[scoreLine.length - 1].x !== anchorEnd)) {
    scoreLine.push({ x: anchorEnd, y: 0 });
  }

  // Tous les markers individuels (comme buildChart)
  const inRange = markers.filter((m) => m.timestamp >= minX && m.timestamp <= maxX);
  const bullishPts = inRange.filter((m) => m.direction === 'bullish').map((m) => ({ x: m.timestamp, y: m.magnitude, m }));
  const bearishPts = inRange.filter((m) => m.direction === 'bearish').map((m) => ({ x: m.timestamp, y: -m.magnitude, m }));

  const chart = new Chart(canvas.getContext('2d'), {
    data: {
      datasets: [
        {
          type: 'line',
          label: 'Score impact Trump',
          data: scoreLine,
          borderWidth: 2,
          tension: 0.4,
          fill: false,
          pointRadius: 0,
          segment: {
            borderColor: (ctx) => {
              const y0 = ctx.p0.parsed.y, y1 = ctx.p1.parsed.y;
              if (y0 >= 0 && y1 >= 0) return '#16a34a';
              if (y0 <= 0 && y1 <= 0) return '#dc2626';
              return '#6b7280';
            },
          },
        },
        {
          type: 'scatter',
          label: 'Haussier',
          data: bullishPts,
          showLine: false,
          pointStyle: 'triangle',
          rotation: 0,
          radius: (ctx) => 3 + (ctx.raw?.m?.magnitude || 0) * 2,
          backgroundColor: '#16a34a',
          borderColor: '#16a34a',
        },
        {
          type: 'scatter',
          label: 'Baissier',
          data: bearishPts,
          showLine: false,
          pointStyle: 'triangle',
          rotation: 180,
          radius: (ctx) => 3 + (ctx.raw?.m?.magnitude || 0) * 2,
          backgroundColor: '#dc2626',
          borderColor: '#dc2626',
        },
        {
          type: 'line',
          label: 'Variation (%)',
          data: dailyChangeData,
          borderColor: '#3b82f6',
          borderWidth: 1.5,
          tension: 0.2,
          fill: false,
          pointRadius: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: {
        x: { type: 'linear', ticks: { maxTicksLimit: 6, callback: (v) => new Date(v).toISOString().slice(0, 10), color: '#9fb3c8' }, grid: { display: false } },
        y: { ticks: { color: '#9fb3c8' } },
      },
      plugins: {
        legend: { display: true },
        tooltip: {
          callbacks: {
            title: (items) => items[0] ? new Date(items[0].parsed.x).toISOString().slice(0, 16).replace('T', ' ') : '',
            label: (item) => {
              const m = item.raw?.m;
              if (m) return `${m.direction} m${m.magnitude}: ${m.text.slice(0, 80)}`;
              if (item.datasetIndex === 3) return `Variation: ${item.raw?.y != null ? Number(item.raw.y).toFixed(2) + '%' : '—'}`;
              return `Score: ${item.raw?.y ?? 0}`;
            },
          },
        },
        zoom: {
          zoom: {
            drag: { enabled: true, backgroundColor: 'rgba(59,130,246,0.25)' },
            wheel: { enabled: true },
            pinch: { enabled: true },
            mode: 'x',
            onZoom: ({ chart }) => {
              if (zoomSyncing) return;
              zoomSyncing = true;
              const { min, max } = chart.scales.x;
              for (const c of chartScoreInstances) {
                if (c !== chart) c.zoomScale('x', { min, max }, 'none');
              }
              zoomSyncing = false;
            },
          },
          pan: {
            enabled: true,
            mode: 'x',
            onPan: ({ chart }) => {
              if (zoomSyncing) return;
              zoomSyncing = true;
              const { min, max } = chart.scales.x;
              for (const c of chartScoreInstances) {
                if (c !== chart) c.zoomScale('x', { min, max }, 'none');
              }
              zoomSyncing = false;
            },
          },
        },
      },
    },
  });
  canvas.ondblclick = () => { for (const c of chartScoreInstances) c.resetZoom(); };
  return chart;
}

async function renderScoreCharts() {
  const container = document.getElementById('charts-score');
  chartScoreInstances.forEach((c) => c.destroy());
  chartScoreInstances = [];
  container.textContent = '';

  const focusing = chartViewMode === 'one' && chartFocusKey;
  container.classList.toggle('focused', !!focusing);
  document.getElementById('chart-back').hidden = !focusing;
  document.getElementById('chart-title').textContent = focusing
    ? ((assetsCache.find((a) => a.key === chartFocusKey) || {}).label || chartFocusKey)
    : 'Score par actif';

  // Charge les données en 1d si pas encore en cache pour la période courante
  if (!chartScoreDatas.length) {
    const period = document.getElementById('chart-period').value;
    const keys = assetsCache.map((a) => a.key);
    const datas = await Promise.all(keys.map((k) => loadAssetChartData(k, period, '1d')));
    chartScoreDatas = keys.map((k, i) => ({ key: k, history: datas[i].history, markers: datas[i].markers }));
  }

  const data = focusing ? chartScoreDatas.filter((d) => d.key === chartFocusKey) : chartScoreDatas;
  for (const { key, history, markers } of data) {
    if (!history.length) continue;
    const asset = assetsCache.find((a) => a.key === key);
    const card = document.createElement('div');
    card.className = 'chart-card';
    if (!focusing) card.addEventListener('click', () => { chartFocusKey = key; chartViewMode = 'one'; renderScoreCharts(); });
    const title = document.createElement('div');
    title.className = 'chart-card-title';
    title.textContent = asset ? asset.label : key;
    const wrap = document.createElement('div');
    wrap.className = 'chart-canvas-wrap';
    const canvas = document.createElement('canvas');
    wrap.appendChild(canvas);
    card.append(title, wrap);
    container.appendChild(card);
    chartScoreInstances.push(buildScoreChart(canvas, history, markers));
  }
}

checkAuth();
