// src/store/postStore.js
// Cumulative, deduplicated post archive backed by SQLite. Single source of truth
// for posts + their two-level (rules/llm) analysis.
const Database = require('better-sqlite3');

const { NO_TEXT: MEDIA_SENTINEL } = require('../sync/postText');

function createPostStore(dbPath) {
  const db = new Database(dbPath);

  function init() {
    db.exec(`
      CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY,
        text TEXT, date TEXT, timestamp INTEGER, source TEXT, url TEXT, author TEXT,
        rules_impact TEXT, rules_status TEXT,
        llm_impact TEXT, llm_status TEXT, llm_attempts INTEGER DEFAULT 0,
        created_at INTEGER, updated_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_posts_timestamp ON posts(timestamp);
      CREATE INDEX IF NOT EXISTS idx_posts_llm_status ON posts(llm_status);
    `);
    return api;
  }

  function hasPost(id) {
    return !!db.prepare('SELECT 1 FROM posts WHERE id = ?').get(String(id));
  }

  function upsertPost(post) {
    const now = Date.now();
    db.prepare(`
      INSERT OR IGNORE INTO posts
        (id, text, date, timestamp, source, url, author, llm_attempts, created_at, updated_at)
      VALUES (@id, @text, @date, @timestamp, @source, @url, @author, 0, @now, @now)
    `).run({
      id: String(post.id), text: post.text, date: post.date, timestamp: post.timestamp,
      source: post.source, url: post.url, author: post.author, now,
    });
  }

  function saveRulesImpact(id, impact, status) {
    db.prepare('UPDATE posts SET rules_impact = ?, rules_status = ?, updated_at = ? WHERE id = ?')
      .run(impact ? JSON.stringify(impact) : null, status, Date.now(), String(id));
  }

  function saveLlmImpact(id, impact, status, attemptsDelta = 0) {
    db.prepare('UPDATE posts SET llm_impact = ?, llm_status = ?, llm_attempts = llm_attempts + ?, updated_at = ? WHERE id = ?')
      .run(impact ? JSON.stringify(impact) : null, status, attemptsDelta, Date.now(), String(id));
  }

  function displayedImpact(row) {
    if (row.llm_status === 'done' && row.llm_impact) return JSON.parse(row.llm_impact);
    return row.rules_impact ? JSON.parse(row.rules_impact) : null;
  }

  function rowToPost(row) {
    return {
      id: row.id, text: row.text, date: row.date, timestamp: row.timestamp,
      source: row.source, url: row.url, author: row.author, impact: displayedImpact(row),
    };
  }

  function getByTimeRange(fromTs, toTs) {
    return db.prepare(
      "SELECT * FROM posts WHERE timestamp >= ? AND timestamp <= ? AND text IS NOT NULL AND text != '' AND text != ? ORDER BY timestamp ASC"
    ).all(fromTs, toTs, MEDIA_SENTINEL).map(rowToPost);
  }

  function getRecent(limit = 50, offset = 0) {
    return db.prepare(
      "SELECT * FROM posts WHERE text IS NOT NULL AND text != '' AND text != ? ORDER BY timestamp DESC LIMIT ? OFFSET ?"
    ).all(MEDIA_SENTINEL, limit, offset).map(rowToPost);
  }

  function countVisible() {
    return db.prepare(
      "SELECT COUNT(*) AS c FROM posts WHERE text IS NOT NULL AND text != '' AND text != ?"
    ).get(MEDIA_SENTINEL).c;
  }

  function count() {
    return db.prepare('SELECT COUNT(*) AS c FROM posts').get().c;
  }

  function getNewestId() {
    const r = db.prepare('SELECT id FROM posts ORDER BY timestamp DESC LIMIT 1').get();
    return r ? r.id : null;
  }

  function getOldestId() {
    const r = db.prepare('SELECT id FROM posts ORDER BY timestamp ASC LIMIT 1').get();
    return r ? r.id : null;
  }

  function getOldestTimestamp() {
    const r = db.prepare('SELECT timestamp FROM posts ORDER BY timestamp ASC LIMIT 1').get();
    return r ? r.timestamp : null;
  }

  function findIncomplete(maxAttempts, limit = 20) {
    return db.prepare(
      "SELECT * FROM posts WHERE llm_status = 'pending' AND llm_attempts < ? ORDER BY timestamp ASC LIMIT ?"
    ).all(maxAttempts, limit).map(row => ({ ...rowToPost(row), llm_attempts: row.llm_attempts }));
  }

  function findEmptyText(limit = 20) {
    return db.prepare("SELECT id FROM posts WHERE text IS NULL OR text = '' ORDER BY timestamp DESC LIMIT ?").all(limit);
  }

  function updateText(id, text) {
    db.prepare('UPDATE posts SET text = ?, updated_at = ? WHERE id = ?').run(text, Date.now(), String(id));
  }

  function getAnalysis(id) {
    const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(String(id));
    if (!row) return null;
    return {
      id: row.id,
      text: row.text,
      date: row.date,
      rules: row.rules_impact ? JSON.parse(row.rules_impact) : null,
      llm: row.llm_impact ? JSON.parse(row.llm_impact) : null,
      llm_status: row.llm_status,
      llm_attempts: row.llm_attempts,
    };
  }

  function summary() {
    const r = db.prepare('SELECT COUNT(*) AS total, MIN(timestamp) AS oldestTimestamp, MAX(timestamp) AS newestTimestamp FROM posts').get();
    return { total: r.total, oldestTimestamp: r.oldestTimestamp, newestTimestamp: r.newestTimestamp };
  }

  const api = {
    init, hasPost, upsertPost, saveRulesImpact, saveLlmImpact,
    getRecent, getByTimeRange, count, countVisible, getNewestId, getOldestId, getOldestTimestamp, findIncomplete,
    findEmptyText, updateText, getAnalysis, summary,
  };
  return api;
}

module.exports = { createPostStore };
