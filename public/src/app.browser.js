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
      el.insertAdjacentHTML('beforeend', `<div class="asset-card"><div class="label">${a.label}</div><div class="price">—</div><div class="impact-badge neutral">données indisponibles</div></div>`);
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
      <div class="asset-card ${dirClass}">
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

let pollTimer = null;
let postsOffset = 0;
let allLoaded = false;
let loadingMore = false;
let assetsCache = [];
let latestImpact = null;
const shownIds = new Set();
let scrollObserver = null;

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

checkAuth();
