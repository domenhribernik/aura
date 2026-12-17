import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readWalColors } from '../src/main/wal.js';

const dir = mkdtempSync(join(tmpdir(), 'aura-wal-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const file = (name, text) => {
  writeFileSync(join(dir, name), text);
  return join(dir, name);
};

test('reads the six accents in order', () => {
  const colors = Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`color${i}`, `#0000${i.toString(16).padStart(2, '0')}`]));
  assert.deepEqual(readWalColors(file('ok.json', JSON.stringify({ colors }))), [
    '#000001', '#000002', '#000003', '#000004', '#000005', '#000006',
  ]);
});

test('says what is wrong when the palette is missing or broken', () => {
  assert.throws(() => readWalColors(join(dir, 'nope.json')), /no pywal colours at .*Run wal first/);
  assert.throws(() => readWalColors(file('bad.json', '{')), /could not read the pywal colours/);
  assert.throws(() => readWalColors(file('empty.json', '{}')), /could not read the pywal colours/);
});
