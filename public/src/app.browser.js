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
    const themes = (p.impact && p.impact.themes || []).map(t => `<span>${t}</span>`).join('');
    const engine = p.impact ? p.impact.engine : '';
    const div = document.createElement('div');
    div.className = 'post' + (i === 0 ? ' active' : '');
    div.innerHTML = `<div class="meta">${p.date} · ${p.source} <span class="engine">${engine}</span></div><div class="text">${p.text}</div><div class="themes">${themes}</div>`;
    div.addEventListener('click', () => {
      document.querySelectorAll('.post').forEach(n => n.classList.remove('active'));
      div.classList.add('active');
      onSelect(p);
    });
    el.appendChild(div);
  });
}

async function refresh() {
  try {
    const [assets, posts] = await Promise.all([
      fetchJSON('/api/assets'),
      fetchJSON('/api/posts'),
    ]);
    const selected = posts[0] ? posts[0].impact : null;
    renderAssets(assets, selected);
    renderPosts(posts, (p) => renderAssets(assets, p.impact));
  } catch (err) {
    console.error('refresh failed', err);
  }
}

refresh();
setInterval(refresh, 90000);
