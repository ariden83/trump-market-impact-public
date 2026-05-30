const { test } = require('node:test');
const assert = require('node:assert');
const { fetchPosts } = require('../src/sources/twitter');

test('twitter adapter returns [] when disabled', async () => {
  const posts = await fetchPosts({ enabled: false });
  assert.deepStrictEqual(posts, []);
});

test('twitter adapter returns [] (not wired) even when enabled', async () => {
  const posts = await fetchPosts({ enabled: true });
  assert.deepStrictEqual(posts, []);
});
