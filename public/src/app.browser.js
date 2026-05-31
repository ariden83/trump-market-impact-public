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

function renderPosts(posts, onSelect) {
  const el = document.getElementById('posts');
  el.innerHTML = '';
  posts.forEach((p, i) => {
    const div = document.createElement('div');
    div.className = 'post' + (i === 0 ? ' active' : '');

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
      document.querySelectorAll('.post').forEach(n => n.classList.remove('active'));
      div.classList.add('active');
      onSelect(p);
    });
    el.appendChild(div);
  });
}

let pollTimer = null;

async function refresh() {
  try {
    const postsRes = await fetch('/api/posts');
    if (postsRes.status === 409) { showLogin(); return; }
    if (!postsRes.ok) throw new Error(`/api/posts -> ${postsRes.status}`);
    const posts = await postsRes.json();
    const assets = await fetchJSON('/api/assets');
    const selected = posts[0] ? posts[0].impact : null;
    renderAssets(assets, selected);
    renderPosts(posts, (p) => renderAssets(assets, p.impact));
  } catch (err) {
    console.error('refresh failed', err);
  }
}

function showLogin() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  document.getElementById('login').hidden = false;
  document.getElementById('dashboard').hidden = true;
}

function showDashboard() {
  document.getElementById('login').hidden = true;
  document.getElementById('dashboard').hidden = false;
  refresh();
  if (!pollTimer) pollTimer = setInterval(refresh, 90000);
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
