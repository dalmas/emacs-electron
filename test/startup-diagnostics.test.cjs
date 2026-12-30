const assert = require('node:assert/strict');
const test = require('node:test');
const { formatStartupFailure } = require('../dist/startup-diagnostics.js');

test('diagnoses missing Emacs with development and packaged requirements', () => {
  const diagnostic = formatStartupFailure('missing-emacs', 'Emacs executable missing');

  assert.equal(diagnostic.title, 'GNU Emacs was not found');
  assert.match(diagnostic.message, /Emacs executable missing/);
  assert.match(diagnostic.message, /on PATH/);
  assert.match(diagnostic.message, /bundled Emacs executable/);
});

test('distinguishes PTY startup, Emacs exit, and renderer load failures', () => {
  const pty = formatStartupFailure('pty-spawn', 'spawn failed');
  const emacs = formatStartupFailure('emacs-exit', 'exit code 1');
  const renderer = formatStartupFailure('renderer-load', 'ERR_FILE_NOT_FOUND');

  assert.equal(pty.title, 'Could not start GNU Emacs');
  assert.match(pty.message, /pseudo-terminal/);
  assert.match(pty.message, /spawn failed/);
  assert.equal(emacs.title, 'GNU Emacs exited unexpectedly');
  assert.match(emacs.message, /exit code 1/);
  assert.equal(renderer.title, 'Could not load the app interface');
  assert.match(renderer.message, /ERR_FILE_NOT_FOUND/);
  assert.match(renderer.message, /npm run build/);
});
