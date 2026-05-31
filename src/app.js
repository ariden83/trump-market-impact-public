// src/app.js
const path = require('path');
const fs = require('fs');
const { createPostStore } = require('./store/postStore');
const { getAllAssets, getAssetData } = require('./api/marketData');
const assets = require('./config/assets');

let store;
function getStore() {
  if (!store) {
    const dbPath = process.env.POSTS_DB || path.join(__dirname, '../posts-data/trump-posts.db');
    if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    store = createPostStore(dbPath);
    store.init();
  }
  return store;
}

async function getPosts({ limit = 50, offset = 0 } = {}) {
  return getStore().getRecent(limit, offset);
}

async function getAssets(period = '1d', opts = {}) {
  return getAllAssets(period, opts);
}

async function getAssetHistory(key, period = '1d', opts = {}) {
  const asset = assets.find(a => a.key === key);
  if (!asset) throw new Error(`Unknown asset: ${key}`);
  return getAssetData(asset, period, opts);
}

module.exports = { getPosts, getAssets, getAssetHistory, getStore };
