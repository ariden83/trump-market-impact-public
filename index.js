// index.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const defaultService = require('./src/app');
const defaultSession = require('./src/auth/session');
const defaultAuth = require('./src/auth/truthAuth');
const { AuthError } = require('./src/auth/errors');

// createApp accepts an injectable service for testing.
function createApp({
  service = defaultService,
  session = defaultSession,
  auth = defaultAuth,
  onAuthenticated = async () => {},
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
      res.json(await service.getAssetHistory(req.params.key, req.query.period || '1d'));
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'history failed' });
    }
  });

  app.get('/api/posts', async (req, res) => {
    if (!session.isAuthenticated()) return res.status(409).json({ error: 'auth_required' });
    try {
      res.json(await service.getPosts());
    } catch (err) {
      if (err instanceof AuthError) {
        session.clear();
        return res.status(409).json({ error: 'auth_required' });
      }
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

  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  return app;
}

function start() {
  const port = process.env.PORT || 3002;

  // Polling loop: refresh posts (and re-run impact analysis) on an interval.
  const interval = Number(process.env.POLL_INTERVAL_MS || 90000);
  const poll = async () => {
    if (!defaultSession.isAuthenticated()) return; // no fetch until logged in
    try {
      const posts = await defaultService.getPosts();
      console.log(`${posts.length} posts analysés à ${new Date().toISOString()}`);
    } catch (err) {
      if (err instanceof AuthError) {
        console.error('Authentification expirée, identifiants requis:', err.message);
        defaultSession.clear();
      } else {
        console.error('Polling error:', err.message);
      }
    }
  };
  const app = createApp({ onAuthenticated: poll });
  const server = app.listen(port, () => {
    console.log(`Serveur démarré sur http://localhost:${port}`);
  });
  poll();
  setInterval(poll, interval);
  return server;
}

if (require.main === module) start();

module.exports = { createApp, start };
