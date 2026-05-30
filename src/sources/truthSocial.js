// src/sources/truthSocial.js
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const moment = require('moment');

const SCRIPT = path.join(__dirname, '../python/truthFetcher.py');
const FIXTURES = path.join(__dirname, '../seeds/sample-posts.json');

function stripHtml(html) {
  return (html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeStatus(raw) {
  return {
    id: String(raw.id),
    text: stripHtml(raw.content),
    date: moment(raw.created_at).format('YYYY-MM-DD'),
    timestamp: moment(raw.created_at).valueOf(),
    source: 'truth_social',
    url: raw.url,
    author: (raw.account && raw.account.username) || 'realDonaldTrump',
  };
}

// Default raw fetch: shell out to the Python truthbrush script, which prints a JSON array.
function pythonRawFetch() {
  return new Promise((resolve, reject) => {
    const account = process.env.TRUTH_ACCOUNT || 'realDonaldTrump';
    execFile('python3', [SCRIPT, account], { maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) return reject(new Error(stderr || error.message));
      try {
        resolve(JSON.parse(stdout));
      } catch (e) {
        reject(new Error('Could not parse truthFetcher output'));
      }
    });
  });
}

function loadFixtures() {
  return JSON.parse(fs.readFileSync(FIXTURES, 'utf8'));
}

// `rawFetch` is injectable for tests; defaults to the Python fetch.
async function fetchPosts({ rawFetch = pythonRawFetch } = {}) {
  try {
    const raw = await rawFetch();
    if (!Array.isArray(raw) || raw.length === 0) throw new Error('empty fetch');
    return raw.map(normalizeStatus);
  } catch (err) {
    console.error('Truth Social fetch failed, using fixtures:', err.message);
    return loadFixtures();
  }
}

module.exports = { normalizeStatus, fetchPosts, stripHtml };
