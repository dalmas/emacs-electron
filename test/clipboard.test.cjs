const assert = require('node:assert/strict');
const test = require('node:test');
const {
  handleClipboardShortcut,
  handleOsc52Clipboard,
} = require('../dist/clipboard.js');

test('copies a non-empty terminal selection and ignores an empty one', async () => {
  const writes = [];
  const bridge = {
    readClipboard: async () => '',
    writeClipboard: (text) => writes.push(text),
  };
  const terminal = { getSelection: () => 'copied text', paste() {} };

  await handleClipboardShortcut('c', terminal, bridge, assert.fail);
  terminal.getSelection = () => '';
  await handleClipboardShortcut('c', terminal, bridge, assert.fail);

  assert.deepEqual(writes, ['copied text']);
});

test('pastes clipboard contents and reports read failures', async () => {
  const pasted = [];
  const terminal = { getSelection: () => '', paste: (text) => pasted.push(text) };
  const bridge = { readClipboard: async () => 'paste text', writeClipboard() {} };

  await handleClipboardShortcut('v', terminal, bridge, assert.fail);
  assert.deepEqual(pasted, ['paste text']);

  const failure = new Error('clipboard unavailable');
  const errors = [];
  await handleClipboardShortcut(
    'v',
    terminal,
    { ...bridge, readClipboard: async () => { throw failure; } },
    (error) => errors.push(error),
  );
  assert.deepEqual(errors, [failure]);
  assert.deepEqual(pasted, ['paste text']);
});

test('decodes supported OSC 52 payloads and handles queries without writing', () => {
  const writes = [];
  const writeClipboard = (text) => writes.push(text);

  assert.equal(handleOsc52Clipboard('c;aGVsbG8=', writeClipboard, assert.fail), true);
  assert.equal(handleOsc52Clipboard('p;?', writeClipboard, assert.fail), true);
  assert.deepEqual(writes, ['hello']);
});

test('rejects malformed or unsupported OSC 52 payloads', () => {
  const writes = [];
  const errors = [];
  const writeClipboard = (text) => writes.push(text);
  const onDecodeError = (error) => errors.push(error);

  assert.equal(handleOsc52Clipboard('malformed', writeClipboard, onDecodeError), false);
  assert.equal(handleOsc52Clipboard('x;aGVsbG8=', writeClipboard, onDecodeError), false);
  assert.equal(handleOsc52Clipboard('c;/w==', writeClipboard, onDecodeError), false);
  assert.equal(writes.length, 0);
  assert.equal(errors.length, 1);
});
