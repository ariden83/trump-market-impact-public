// src/auth/session.js
// In-memory Truth Social auth state. No disk persistence by design — the token
// lives only for the lifetime of the server process.
let token = null;
let username = null;

function set(newToken, newUsername) {
  token = newToken;
  username = newUsername;
}

function clear() {
  token = null;
  username = null;
}

function isAuthenticated() {
  return Boolean(token);
}

function getToken() {
  return token;
}

function getUsername() {
  return username;
}

module.exports = { set, clear, isAuthenticated, getToken, getUsername };
