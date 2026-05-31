const { test } = require('node:test');
const assert = require('node:assert');
const { isLinkOnly, displayableText, NO_TEXT } = require('../src/sync/postText');

test('isLinkOnly detects empty, whitespace and URL-only text', () => {
  assert.strictEqual(isLinkOnly(''), true);
  assert.strictEqual(isLinkOnly('   '), true);
  assert.strictEqual(isLinkOnly(null), true);
  assert.strictEqual(isLinkOnly('https://truthsocial.com/users/X/statuses/123'), true);
  assert.strictEqual(isLinkOnly('https:// truthsocial.com/users/X/statuses/123'), true); // mastodon span split
  assert.strictEqual(isLinkOnly('https://a.co https://b.co'), true);
  // Mastodon splits long URLs across spans -> spaces mid-URL (incl. inside the path)
  assert.strictEqual(isLinkOnly('https:// truthsocial.com/users/Spiritua lStreetfighter/statuses/116635950751637260'), true);
});

test('isLinkOnly keeps real text (even with a link)', () => {
  assert.strictEqual(isLinkOnly('Big tariffs coming'), false);
  assert.strictEqual(isLinkOnly('Read this https://x.com now'), false);
});

test('isLinkOnly treats "RT: <link>" (no text) as no-text', () => {
  assert.strictEqual(isLinkOnly('RT: https://truthsocial.com/users/realDonaldTrump/statuses/116661706730496718'), true);
  assert.strictEqual(isLinkOnly('RT https://truthsocial.com/users/X/statuses/1'), true);
  assert.strictEqual(isLinkOnly('RT: https:// truthsocial.com/users/X/statuses/1'), true); // span split
});

test('isLinkOnly keeps a ReTruth that has inline text', () => {
  assert.strictEqual(isLinkOnly('RT @realDonaldTrump See, they have a Ballroom'), false);
  assert.strictEqual(isLinkOnly('RT @NewtGingrich After spending this week reviewing'), false);
  assert.strictEqual(isLinkOnly('RT: https://x.com and my own comment'), false);
});

test('displayableText returns the sentinel for no-text, original otherwise', () => {
  assert.strictEqual(displayableText('https://t.co/x'), NO_TEXT);
  assert.strictEqual(displayableText(''), NO_TEXT);
  assert.strictEqual(displayableText('Real post'), 'Real post');
  assert.strictEqual(displayableText('RT: https://truthsocial.com/users/x/statuses/1'), NO_TEXT);
  assert.strictEqual(displayableText('RT @user real reblogged content'), 'RT @user real reblogged content');
});
