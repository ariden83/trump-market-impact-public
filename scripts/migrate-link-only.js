// scripts/migrate-link-only.js
// One-off: reclassify already-stored posts whose text is empty or link-only to
// the NO_TEXT sentinel so they're hidden from the feed. Run with the server
// STOPPED: `node scripts/migrate-link-only.js`
const path = require('path');
const Database = require('better-sqlite3');
const { displayableText, NO_TEXT } = require('../src/sync/postText');

const dbPath = process.env.POSTS_DB || path.join(__dirname, '../posts-data/trump-posts.db');
const db = new Database(dbPath);
const rows = db.prepare('SELECT id, text FROM posts').all();
const upd = db.prepare('UPDATE posts SET text = ?, updated_at = ? WHERE id = ?');
const now = Date.now();
let changed = 0;
const apply = db.transaction(() => {
  for (const r of rows) {
    const dt = displayableText(r.text);
    if (dt !== r.text) { upd.run(dt, now, r.id); changed++; }
  }
});
apply();
console.log(`Reclassified ${changed}/${rows.length} posts to "${NO_TEXT}"`);
