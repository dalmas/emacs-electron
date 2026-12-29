const assert = require('node:assert/strict');
const test = require('node:test');
const {
  registerWindowClose,
  stopPty,
} = require('../dist/pty-lifecycle.js');

test('stops a PTY by disposing its listener and killing the process once', () => {
  const calls = [];
  const state = {
    dataListener: { dispose: () => calls.push('dispose') },
    process: { kill: () => calls.push('kill') },
  };

  stopPty(state);
  assert.deepEqual(calls, ['dispose', 'kill']);
  assert.deepEqual(state, { dataListener: null, process: null });

  stopPty(state);
  assert.deepEqual(calls, ['dispose', 'kill']);
});

test('window close clears the window and shuts down the PTY', () => {
  const calls = [];
  const state = {
    dataListener: { dispose: () => calls.push('dispose') },
    process: { kill: () => calls.push('kill') },
  };
  let window = {};
  let closeHandler;

  registerWindowClose(
    (listener) => { closeHandler = listener; },
    () => {
      window = null;
      calls.push('clear-window');
    },
    () => stopPty(state),
  );

  closeHandler();

  assert.equal(window, null);
  assert.deepEqual(calls, ['clear-window', 'dispose', 'kill']);
});
