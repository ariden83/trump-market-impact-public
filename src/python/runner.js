// src/python/runner.js
// Single place that knows how to invoke the Python truthFetcher script.
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

const SCRIPT = path.join(__dirname, 'truthFetcher.py');
const VENV_PYTHON = path.join(__dirname, '../../.venv/bin/python3');

// Pick the interpreter that can see truthbrush. The app shells out to a bare
// `python3` by default, which on PEP 668 systems is NOT the project venv.
// Precedence: explicit PYTHON_BIN env > project .venv > system python3.
function resolvePython() {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  if (fs.existsSync(VENV_PYTHON)) return VENV_PYTHON;
  return 'python3';
}

// Runs truthFetcher.py with args and extra env vars. Resolves { stdout, stderr }.
// On non-zero exit, rejects with the execFile error: error.code holds the exit
// code, and we attach stdout/stderr for the caller to inspect.
function runPython(args, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    execFile(resolvePython(), [SCRIPT, ...args], {
      env: { ...process.env, ...extraEnv },
      maxBuffer: 10 * 1024 * 1024,
    }, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout;
        error.stderr = stderr;
        return reject(error);
      }
      resolve({ stdout, stderr });
    });
  });
}

module.exports = { SCRIPT, resolvePython, runPython };
