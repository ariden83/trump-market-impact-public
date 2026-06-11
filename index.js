// index.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const defaultService = require('./src/app');
const defaultSession = require('./src/auth/session');
const defaultAuth = require('./src/auth/truthAuth');
const { AuthError } = require('./src/auth/errors');
const truthSocial = require('./src/sources/truthSocial');
const { createSyncService } = require('./src/sync/syncService');
const { runRules, runLlm } = require('./src/api/impactEngine');
const { classifyLlmError } = require('./src/llm/llmErrors');
const assetsConfig = require('./src/config/assets');
const { buildMarkdown, reactionCandle, evolution } = require('./src/export/exportMarkdown');
const { computeSuccessRates } = require('./src/api/successRates');

// createApp accepts an injectable service for testing.
function createApp({
  service = defaultService,
  session = defaultSession,
  auth = defaultAuth,
  onAuthenticated = async () => {},
  getBackfilling = () => false,
  computeSuccessRatesFn = computeSuccessRates,
} = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  app.get('/api/auth/status', (req, res) => {
    res.json({ authenticated: session.isAuthenticated(), username: session.getUsername() });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ authenticated: false, error: 'username and password required' });
    }
    try {
      const token = await auth.login(username, password);
      session.set(token, username);
      // Warm the cache immediately; don't block the response on it.
      Promise.resolve(onAuthenticated()).catch((e) => console.error('post-login poll failed:', e.message));
      res.json({ authenticated: true, username });
    } catch (err) {
      console.error('Login failed:', err.message);
      res.status(401).json({ authenticated: false, error: 'Identifiants invalides' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    session.clear();
    res.json({ authenticated: false });
  });

  app.get('/api/assets', async (req, res) => {
    try {
      res.json(await service.getAssets(req.query.period || '1d'));
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'assets failed' });
    }
  });

  app.get('/api/asset/:key/history', async (req, res) => {
    try {
      const opts = req.query.interval ? { interval: req.query.interval } : {};
    res.json(await service.getAssetHistory(req.params.key, req.query.period || '1d', opts));
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'history failed' });
    }
  });

  app.get('/api/posts', async (req, res) => {
    if (!session.isAuthenticated()) return res.status(409).json({ error: 'auth_required' });
    try {
      const limit = Math.min(Number(req.query.limit) || 50, 200);
      const offset = Number(req.query.offset) || 0;
      res.json(await service.getPosts({ limit, offset }));
    } catch (err) {
      if (err instanceof AuthError) { session.clear(); return res.status(409).json({ error: 'auth_required' }); }
      console.error(err);
      res.status(500).json({ error: 'posts failed' });
    }
  });

  app.get('/api/impact/latest', async (req, res) => {
    if (!session.isAuthenticated()) return res.status(409).json({ error: 'auth_required' });
    try {
      // NOTE (MVP): this re-invokes getPosts per request. Future optimization: have the
      // polling loop populate a shared in-memory latest-posts cache that routes read.
      const posts = await service.getPosts();
      res.json(posts[0] ? posts[0].impact : null);
    } catch (err) {
      if (err instanceof AuthError) {
        session.clear();
        return res.status(409).json({ error: 'auth_required' });
      }
      console.error(err);
      res.status(500).json({ error: 'impact failed' });
    }
  });

  app.get('/api/sync/status', (req, res) => {
    if (!session.isAuthenticated()) return res.status(409).json({ error: 'auth_required' });
    try {
      const s = service.getStore().summary();
      const toDate = (ts) => (ts ? new Date(ts).toISOString().slice(0, 10) : null);
      res.json({
        total: s.total,
        backfilling: getBackfilling(),
        oldestDate: toDate(s.oldestTimestamp),
        newestDate: toDate(s.newestTimestamp),
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'sync status failed' });
    }
  });

  app.get('/api/post/:id/analysis', (req, res) => {
    if (!session.isAuthenticated()) return res.status(409).json({ error: 'auth_required' });
    try {
      const analysis = service.getStore().getAnalysis(req.params.id);
      if (!analysis) return res.status(404).json({ error: 'not found' });
      res.json(analysis);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'analysis failed' });
    }
  });

  app.get('/api/asset/:key/impacts', (req, res) => {
    if (!session.isAuthenticated()) return res.status(409).json({ error: 'auth_required' });
    try {
      const key = req.params.key;
      const period = req.query.period || '1y';
      const days = { '1mo': 31, '6mo': 183, '1y': 366, '2y': 731 }[period] || 366;
      const to = Date.now();
      const from = to - days * 86400000;
      const markers = [];
      for (const p of service.getStore().getByTimeRange(from, to)) {
        const a = p.impact && p.impact.perAsset && p.impact.perAsset[key];
        if (a && a.direction && a.direction !== 'neutral') {
          markers.push({
            timestamp: p.timestamp, date: p.date,
            direction: a.direction, magnitude: a.magnitude,
            confidence: a.confidence, rationale: a.rationale, text: p.text,
          });
        }
      }
      res.json(markers);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'impacts failed' });
    }
  });

  app.get('/api/export', async (req, res) => {
    if (!session.isAuthenticated()) return res.status(409).json({ error: 'auth_required' });
    try {
      const period = req.query.period || '1y';
      const days = { '1mo': 31, '6mo': 183, '1y': 366, '2y': 731 }[period] || 366;
      const to = Date.now();
      const from = to - days * 86400000;
      const posts = service.getStore().getByTimeRange(from, to);
      const sections = [];
      for (const asset of assetsConfig) {
        let history = [];
        try { const d = await service.getAssetHistory(asset.key, period); history = (d && d.history) || []; }
        catch (err) { console.error('export history failed', asset.key, err.message); }
        const markers = [];
        for (const p of posts) {
          const a = p.impact && p.impact.perAsset && p.impact.perAsset[asset.key];
          if (a && a.direction && a.direction !== 'neutral') {
            const candle = reactionCandle(history, p.timestamp);
            markers.push({ date: p.date, direction: a.direction, magnitude: a.magnitude, evolution: evolution(candle), text: p.text });
          }
        }
        sections.push({ label: asset.label, markers });
      }
      const md = buildMarkdown({ period, generatedAt: new Date().toISOString().slice(0, 10), sections });
      res.set('Content-Type', 'text/markdown; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename="trump-market-impact-${period}.md"`);
      res.send(md);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'export failed' });
    }
  });

  // no auth required — aggregate stats, no raw post content exposed
  app.get('/api/stats/success-rates', async (req, res) => {
    try {
      const period = ['1mo', '6mo', '1y', '2y'].includes(req.query.period) ? req.query.period : '1y';
      const minMagnitude = Math.min(3, Math.max(1, parseInt(req.query.minMagnitude, 10) || 1));
      res.json(await computeSuccessRatesFn({ store: service.getStore(), period, minMagnitude }));
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'success rates failed' });
    }
  });

  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  return app;
}

function start() {
  const port = process.env.PORT || 3002;
  const store = defaultService.getStore();
  const threshold = Number(process.env.MATERIALITY_THRESHOLD || 2);
  const maxAttempts = Number(process.env.MAX_ANALYSIS_ATTEMPTS || 3);
  const floorTimestamp = Date.now() - Number(process.env.TRUTH_BACKFILL_MAX_AGE_DAYS || 730) * 86400000;
  const llmAvailable = !!process.env.ANTHROPIC_API_KEY;

  const sync = createSyncService({
    store,
    fetchSince: (id) => truthSocial.fetchSince(id),
    fetchBefore: (id) => truthSocial.fetchBefore(id),
    fetchLatest: () => truthSocial.fetchPosts(),
    fetchStatus: (id) => truthSocial.fetchStatus(id),
    runRules, runLlm, classifyLlmError,
    threshold, llmAvailable, floorTimestamp, maxAttempts,
  });

  let backfillDone = false;
  const guard = (fn, label) => async () => {
    if (!defaultSession.isAuthenticated()) return;
    try { await fn(); }
    catch (err) {
      if (err instanceof AuthError) { console.error('Authentification expirée, identifiants requis:', err.message); defaultSession.clear(); }
      else console.error(`${label} error:`, err.message);
    }
  };

  // Poll for NEW posts only (since_id). Stay quiet when there is nothing new.
  const pollNewest = guard(async () => {
    const r = await sync.pollNewest();
    if (r.ingested > 0) console.log(`${r.ingested} nouveau(x) post(s) à ${new Date().toISOString()} (total ${store.count()})`);
  }, 'poll');

  // Backfill older posts until the 2-year floor, then STOP the timer for good
  // (no more polling of the history once it's complete).
  let backfillTimer;
  const backfill = guard(async () => {
    const r = await sync.backfillOlder();
    if (r && r.done) { backfillDone = true; clearInterval(backfillTimer); console.log(`Backfill terminé (total ${store.count()})`); }
  }, 'backfill');

  const reanalyze = guard(() => sync.reanalyzeIncomplete(), 'reanalyze');

  // One-shot repair of empty/link/media text; stop the timer once drained.
  let repairTimer;
  const repair = guard(async () => {
    const r = await sync.repairEmpty();
    if (r && r.remaining === 0) { clearInterval(repairTimer); console.log('Repair des textes vides terminé'); }
  }, 'repair');

  const app = createApp({ onAuthenticated: pollNewest, getBackfilling: () => !backfillDone });
  const server = app.listen(port, () => console.log(`Serveur démarré sur http://localhost:${port}`));

  pollNewest();
  setInterval(pollNewest, Number(process.env.POLL_INTERVAL_MS || 90000));
  backfillTimer = setInterval(backfill, Number(process.env.BACKFILL_INTERVAL_MS || 5000));
  setInterval(reanalyze, Number(process.env.REANALYZE_INTERVAL_MS || 3600000));
  repairTimer = setInterval(repair, Number(process.env.REPAIR_INTERVAL_MS || 5000));
  return server;
}

if (require.main === module) start();

module.exports = { createApp, start };
