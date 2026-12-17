import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatTime, metaLine } from '../src/renderer/format.js';

test('formatTime shows minutes and seconds', () => {
  assert.equal(formatTime(201386000), '3:21');
  assert.equal(formatTime(5_000_000), '0:05');
  assert.equal(formatTime(0), '0:00');
});

test('formatTime shows hours when needed', () => {
  assert.equal(formatTime(3723000000), '1:02:03');
});

test('formatTime is empty for an unknown time', () => {
  assert.equal(formatTime(null), '');
  assert.equal(formatTime(undefined), '');
  assert.equal(formatTime(-5), '');
});

test('metaLine joins artist and album with a middle dot', () => {
  assert.equal(metaLine('須田景凪', 'Billow'), '須田景凪 · Billow');
});

test('metaLine skips what is missing (ads, podcasts)', () => {
  assert.equal(metaLine(null, 'Billow'), 'Billow');
  assert.equal(metaLine('ZUTOMAYO', ''), 'ZUTOMAYO');
  assert.equal(metaLine('', ''), '');
  assert.equal(metaLine(null, null), '');
});
