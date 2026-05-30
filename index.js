// index.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const defaultService = require('./src/app');

// createApp accepts an injectable service for testing.
function createApp({ service = defaultService } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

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
    try {
      res.json(await service.getPosts());
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'posts failed' });
    }
  });

  app.get('/api/impact/latest', async (req, res) => {
    try {
      // NOTE (MVP): this re-invokes getPosts per request. Future optimization: have the
      // polling loop populate a shared in-memory latest-posts cache that routes read.
      const posts = await service.getPosts();
      res.json(posts[0] ? posts[0].impact : null);
    } catch (err) {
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
  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`Serveur démarré sur http://localhost:${port}`);
  });

  // Polling loop: refresh posts (and re-run impact analysis) on an interval.
  const interval = Number(process.env.POLL_INTERVAL_MS || 90000);
  const poll = async () => {
    try {
      const posts = await defaultService.getPosts();
      console.log(`${posts.length} posts analysés à ${new Date().toISOString()}`);
    } catch (err) {
      console.error('Polling error:', err.message);
    }
  };
  poll();
  setInterval(poll, interval);

  return server;
}

if (require.main === module) start();

module.exports = { createApp, start };
