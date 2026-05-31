// src/auth/errors.js
// Thrown when Truth Social credentials/token are missing or rejected.
// The polling loop catches this to purge the session and force re-login.
class AuthError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AuthError';
  }
}

module.exports = { AuthError };
