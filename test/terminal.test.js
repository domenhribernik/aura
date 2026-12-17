import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ancestorPids, hideTerminal } from '../src/main/terminal.js';

const table = (rows) => (pid) => {
  if (!(pid in rows)) throw new Error('ENOENT');
  return rows[pid];
};

test('ancestorPids walks up to, but not including, init', () => {
  const stat = table({ 50: '50 (electron) S 40 1 1', 40: '40 (zsh) S 30 1 1', 30: '30 (kitty) S 1 1 1' });
  assert.deepEqual(ancestorPids(50, stat), [40, 30]);
});

test('ancestorPids survives process names with spaces and brackets', () => {
  const stat = table({ 50: '50 (tmux: (odd) name) S 40 1 1', 40: '40 (a) b) S 1 1 1' });
  assert.deepEqual(ancestorPids(50, stat), [40]);
});

test('ancestorPids stops quietly when a parent is gone', () => {
  assert.deepEqual(ancestorPids(50, table({ 50: '50 (x) S 40 1 1' })), [40]);
});

test('hideTerminal loads the script, then runs it', async () => {
  const calls = [];
  const call = async (...args) => {
    calls.push(args);
    return args[2] === 'loadScript' ? 'i 7\n' : '';
  };
  assert.equal(await hideTerminal({ auraPid: 50, ancestors: [40], call }), true);
  assert.equal(calls[0].at(-1), 'aura-swallow-50');
  assert.deepEqual(calls[1], ['/Scripting/Script7', 'org.kde.kwin.Script', 'run']);
});

test('without KWin nothing is hidden and nothing throws', async () => {
  const refuse = async () => { throw new Error('no such service'); };
  assert.equal(await hideTerminal({ auraPid: 50, ancestors: [], call: refuse }), false);
  assert.equal(await hideTerminal({ auraPid: 50, ancestors: [], call: async () => 'i -1\n' }), false);
});
