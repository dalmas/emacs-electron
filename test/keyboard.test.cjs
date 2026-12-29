const assert = require('node:assert/strict');
const test = require('node:test');
const { encodeKeyPassthrough } = require('../dist/keyboard.js');

const key = (overrides) => ({
  key: '',
  code: '',
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...overrides,
});

test('translates control characters and Alt prefixes', () => {
  assert.equal(encodeKeyPassthrough(key({ key: 'g', ctrlKey: true })), '\x07');
  assert.equal(encodeKeyPassthrough(key({ key: ' ', ctrlKey: true })), '\x00');
  assert.equal(encodeKeyPassthrough(key({ key: '?', ctrlKey: true })), '\x7f');
  assert.equal(encodeKeyPassthrough(key({ key: 'x', altKey: true })), '\x1bx');
});

test('translates special keys and their modifiers', () => {
  assert.equal(encodeKeyPassthrough(key({ key: 'Tab', shiftKey: true })), '\x1b[Z');
  assert.equal(encodeKeyPassthrough(key({ key: 'ArrowUp', altKey: true, shiftKey: true })), '\x1b[1;4A');
  assert.equal(encodeKeyPassthrough(key({ key: 'F5' })), '\x1b[15;1~');
  assert.equal(encodeKeyPassthrough(key({ key: 'Enter', altKey: true })), '\x1b\r');
});

test('returns undefined for unsupported keys', () => {
  assert.equal(encodeKeyPassthrough(key({ key: 'CapsLock' })), undefined);
});
