const { test } = require('node:test');
const assert = require('node:assert');
const session = require('../src/auth/session');

test('session starts unauthenticated', () => {
  session.clear();
  assert.strictEqual(session.isAuthenticated(), false);
  assert.strictEqual(session.getToken(), null);
  assert.strictEqual(session.getUsername(), null);
});

test('session.set stores token and username', () => {
  session.set('tok-123', 'realDonaldTrump');
  assert.strictEqual(session.isAuthenticated(), true);
  assert.strictEqual(session.getToken(), 'tok-123');
  assert.strictEqual(session.getUsername(), 'realDonaldTrump');
});

test('session.clear wipes state', () => {
  session.set('tok-123', 'user');
  session.clear();
  assert.strictEqual(session.isAuthenticated(), false);
  assert.strictEqual(session.getToken(), null);
});
