// src/sources/index.js
const truthSocial = require('./truthSocial');
const twitter = require('./twitter');
const { AuthError } = require('../auth/errors');

function normalizeForDedup(text) {
  return (text || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, '')   // strip urls
    .replace(/[^a-z0-9\s]/g, '')       // strip punctuation
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);                    // first ~120 chars is enough to identify a post
}

// Default adapter set is wired from the enabled sources. `adapters` is injectable for tests.
function defaultAdapters() {
  const adapters = [truthSocial.fetchPosts];
  if (process.env.ENABLE_TWITTER === 'true') adapters.push(twitter.fetchPosts);
  return adapters;
}

async function collectPosts({ adapters = defaultAdapters() } = {}) {
  const seenIds = new Set();
  const seenContent = new Set();
  const all = [];

  for (const adapter of adapters) {
    let posts = [];
    try {
      posts = await adapter();
    } catch (err) {
      if (err instanceof AuthError) throw err; // let the polling loop purge the session
      console.error('Source adapter failed:', err.message);
      continue; // isolate non-auth failures
    }
    for (const post of posts) {
      const idKey = `${post.source}:${post.id}`;
      const contentKey = normalizeForDedup(post.text);
      if (seenIds.has(idKey) || (contentKey && seenContent.has(contentKey))) continue;
      seenIds.add(idKey);
      if (contentKey) seenContent.add(contentKey);
      all.push(post);
    }
  }

  return all.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
}

module.exports = { normalizeForDedup, collectPosts };
