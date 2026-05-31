// src/sync/syncService.js
// Orchestrates the cumulative archive: pollNewest (since_id), backfillOlder
// (max_id, until a floor), reanalyzeIncomplete (retry pending LLM). All
// persistence goes through the injected store; all fetching/analysis is injected
// so the service is testable without network, Python, or an API key.
const { displayableText } = require('./postText');

function createSyncService({
  store, fetchSince, fetchBefore, fetchLatest, fetchStatus,
  runRules, runLlm, classifyLlmError,
  threshold, llmAvailable, floorTimestamp, maxAttempts,
}) {
  async function attemptLlm(post, currentAttempts) {
    try {
      const llm = await runLlm(post);
      store.saveLlmImpact(post.id, llm, 'done', 0);
    } catch (err) {
      if (classifyLlmError(err) === 'transient') return; // stay pending, no retry consumed
      const next = currentAttempts + 1;
      store.saveLlmImpact(post.id, null, next >= maxAttempts ? 'failed_permanent' : 'pending', 1);
    }
  }

  async function analyze(post) {
    let rules;
    try {
      rules = runRules(post);
      store.saveRulesImpact(post.id, rules, 'done');
    } catch (err) {
      store.saveRulesImpact(post.id, null, 'failed');
      return;
    }
    if (rules.materiality < threshold || !llmAvailable) {
      store.saveLlmImpact(post.id, null, 'skipped', 0);
      return;
    }
    store.saveLlmImpact(post.id, null, 'pending', 0);
    await attemptLlm(post, 0);
  }

  async function ingest(post) {
    if (store.hasPost(post.id)) return;
    const clean = { ...post, text: displayableText(post.text) };
    store.upsertPost(clean);
    await analyze(clean);
  }

  async function repairEmpty() {
    const empties = store.findEmptyText(20);
    let repaired = 0;
    for (const e of empties) {
      let fresh;
      try {
        fresh = await fetchStatus(e.id);
      } catch (err) {
        if (err && err.name === 'AuthError') throw err; // let the caller purge the session
        continue; // skip this id on a transient/other error
      }
      const text = displayableText(fresh && fresh.text);
      const repaired_post = fresh ? { ...fresh, text } : null;
      // updateText with a non-empty value so this row is never re-selected by findEmptyText
      store.updateText(e.id, text);
      if (repaired_post) await analyze(repaired_post);
      repaired++;
    }
    return { repaired, remaining: store.findEmptyText(1).length };
  }

  async function ingestAllOldestFirst(posts) {
    const ordered = [...posts].sort((a, b) => a.timestamp - b.timestamp);
    for (const p of ordered) await ingest(p);
    return ordered.length;
  }

  async function pollNewest() {
    const sinceId = store.getNewestId();
    const posts = sinceId ? await fetchSince(sinceId) : await fetchLatest();
    const ingested = await ingestAllOldestFirst(posts);
    return { ingested };
  }

  async function backfillOlder() {
    const oldestTs = store.getOldestTimestamp();
    if (oldestTs != null && oldestTs <= floorTimestamp) return { done: true };
    const oldestId = store.getOldestId();
    if (!oldestId) return { done: true }; // empty DB: pollNewest seeds first
    const posts = await fetchBefore(oldestId);
    if (!posts.length) return { done: true };
    let reachedFloor = false;
    const ordered = [...posts].sort((a, b) => a.timestamp - b.timestamp);
    for (const p of ordered) {
      if (p.timestamp <= floorTimestamp) { reachedFloor = true; continue; }
      await ingest(p);
    }
    const newOldestTs = store.getOldestTimestamp();
    const advanced = oldestTs == null || (newOldestTs != null && newOldestTs < oldestTs);
    return { done: reachedFloor || !advanced };
  }

  async function reanalyzeIncomplete() {
    const pending = store.findIncomplete(maxAttempts, 20);
    for (const p of pending) await attemptLlm(p, p.llm_attempts);
    return { retried: pending.length };
  }

  return { ingest, analyze, pollNewest, backfillOlder, reanalyzeIncomplete, repairEmpty };
}

module.exports = { createSyncService };
