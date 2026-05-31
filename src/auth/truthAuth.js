// src/auth/truthAuth.js
// Validates Truth Social credentials by performing a real login via the Python
// `login` subcommand and returns the auth token. Never stores the password.
const { runPython } = require('../python/runner');

// Default raw login: spawn the Python script's `login` mode with creds in env.
function pythonRawLogin(username, password) {
  return runPython(['login'], {
    TRUTHSOCIAL_USERNAME: username,
    TRUTHSOCIAL_PASSWORD: password,
  });
}

// `rawLogin` is injectable for tests; defaults to the Python login.
async function login(username, password, { rawLogin = pythonRawLogin } = {}) {
  let result;
  try {
    result = await rawLogin(username, password);
  } catch (err) {
    let msg = err.message;
    try {
      const parsed = JSON.parse(err.stdout || '');
      if (parsed && parsed.error) msg = parsed.error;
    } catch (_) { /* keep msg */ }
    throw new Error(msg);
  }
  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch (e) {
    throw new Error('Could not parse login output');
  }
  if (!parsed || !parsed.token) {
    throw new Error(parsed && parsed.error ? parsed.error : 'login returned no token');
  }
  return parsed.token;
}

module.exports = { login };
