// src/app.js
const fs = require('fs');
const path = require('path');
const moment = require('moment');
const { collectPosts } = require('./sources');
const { analyzePost } = require('./api/impactEngine');
const { getAllAssets, getAssetData } = require('./api/marketData');
const assets = require('./config/assets');

const POSTS_DIR = path.join(__dirname, '../posts-data');

function archivePosts(posts) {
  try {
    if (!fs.existsSync(POSTS_DIR)) fs.mkdirSync(POSTS_DIR, { recursive: true });
    const file = path.join(POSTS_DIR, `trump-posts-${moment().format('YYYY-MM-DD')}.json`);
    fs.writeFileSync(file, JSON.stringify(posts, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to archive posts:', err.message);
  }
}

async function analyzePosts(posts, opts = {}) {
  const analyzed = [];
  for (const post of posts) {
    const impact = await analyzePost(post, opts);
    analyzed.push({ ...post, impact });
  }
  return analyzed;
}

async function getPosts(opts = {}) {
  const posts = await collectPosts(opts);
  const analyzed = await analyzePosts(posts, opts);
  archivePosts(analyzed);
  return analyzed;
}

async function getAssets(period = '1d', opts = {}) {
  return getAllAssets(period, opts);
}

async function getAssetHistory(key, period = '1d', opts = {}) {
  const asset = assets.find(a => a.key === key);
  if (!asset) throw new Error(`Unknown asset: ${key}`);
  return getAssetData(asset, period, opts);
}

module.exports = { analyzePosts, getPosts, getAssets, getAssetHistory, archivePosts };
