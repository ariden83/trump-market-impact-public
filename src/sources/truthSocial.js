// src/sources/truthSocial.js
const moment = require('moment');
const { runPython, resolvePython } = require('../python/runner');
const session = require('../auth/session');
const { AuthError } = require('../auth/errors');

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

// Default raw fetch: spawn the Python `fetch` subcommand with the token in env.
async function pythonRawFetch(token, extraArgs = []) {
  const account = process.env.TRUTH_ACCOUNT || 'realDonaldTrump';
  try {
    const { stdout } = await runPython(['fetch', account, ...extraArgs], { TRUTHSOCIAL_TOKEN: token });
    return JSON.parse(stdout);
  } catch (err) {
    if (err.code === 2) {
      throw new AuthError(err.stderr ? err.stderr.trim() : 'authentication failed');
    }
    if (err instanceof SyntaxError) {
      throw new Error('Could not parse truthFetcher output');
    }
    throw new Error(err.stderr ? err.stderr.trim() : err.message);
  }
}

// `token`/`rawFetch` are injectable for tests. No fixtures fallback by design:
// errors propagate so the polling loop can decide (purge session on AuthError).
async function fetchPosts({ token = session.getToken(), rawFetch = pythonRawFetch } = {}) {
  if (!token) throw new AuthError('not authenticated');
  const raw = await rawFetch(token);
  if (!Array.isArray(raw)) throw new Error('truthFetcher returned a non-array');
  return raw.map(normalizeStatus);
}

async function fetchSince(sinceId, { token = session.getToken(), rawFetch = pythonRawFetch } = {}) {
  if (!token) throw new AuthError('not authenticated');
  const raw = await rawFetch(token, ['--since', String(sinceId)]);
  if (!Array.isArray(raw)) throw new Error('truthFetcher returned a non-array');
  return raw.map(normalizeStatus);
}

async function fetchBefore(beforeId, { token = session.getToken(), rawFetch = pythonRawFetch } = {}) {
  if (!token) throw new AuthError('not authenticated');
  const raw = await rawFetch(token, ['--before', String(beforeId)]);
  if (!Array.isArray(raw)) throw new Error('truthFetcher returned a non-array');
  return raw.map(normalizeStatus);
}

async function pythonRawStatus(token, id) {
  try {
    const { stdout } = await runPython(['status', String(id)], { TRUTHSOCIAL_TOKEN: token });
    return JSON.parse(stdout);
  } catch (err) {
    if (err.code === 2) throw new AuthError(err.stderr ? err.stderr.trim() : 'authentication failed');
    if (err instanceof SyntaxError) throw new Error('Could not parse truthFetcher output');
    throw new Error(err.stderr ? err.stderr.trim() : err.message);
  }
}

async function fetchStatus(id, { token = session.getToken(), rawFetch = pythonRawStatus } = {}) {
  if (!token) throw new AuthError('not authenticated');
  const raw = await rawFetch(token, id);
  if (!Array.isArray(raw) || !raw.length) return null;
  return normalizeStatus(raw[0]);
}

module.exports = { normalizeStatus, fetchPosts, fetchSince, fetchBefore, fetchStatus, stripHtml, resolvePython };
