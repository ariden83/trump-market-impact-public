const { test } = require('node:test');
const assert = require('node:assert');
const { login } = require('../src/auth/truthAuth');

test('login returns the token from a successful raw login', async () => {
  const rawLogin = async (username, password) => {
    assert.strictEqual(username, 'user');
    assert.strictEqual(password, 'pass');
    return { stdout: JSON.stringify({ token: 'tok-abc' }), stderr: '' };
  };
  const token = await login('user', 'pass', { rawLogin });
  assert.strictEqual(token, 'tok-abc');
});

test('login throws when the raw login fails', async () => {
  const rawLogin = async () => {
    const err = new Error('login failed: bad creds');
    err.code = 2;
    err.stdout = JSON.stringify({ error: 'bad creds' });
    err.stderr = 'login failed: bad creds';
    throw err;
  };
  await assert.rejects(() => login('user', 'wrong', { rawLogin }), /bad creds/);
});

test('login throws when the output has no token', async () => {
  const rawLogin = async () => ({ stdout: JSON.stringify({}), stderr: '' });
  await assert.rejects(() => login('user', 'pass', { rawLogin }), /no token/);
});
