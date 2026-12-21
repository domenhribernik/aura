import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPlatform, platformFile } from '../src/main/platforms/index.js';

test('Windows has its own way, everything else goes the way of Linux', () => {
  assert.equal(platformFile('win32'), './win32.js');
  for (const name of ['linux', 'freebsd', 'darwin', 'toString']) assert.equal(platformFile(name), './linux.js');
});

test('every system brings all that aura asks of it, and loads on any other', async () => {
  for (const name of ['win32', 'linux']) {
    const platform = await loadPlatform(name);
    assert.equal(typeof platform.startPlayers, 'function');
    assert.equal(typeof platform.takeTerminal, 'function');
    assert.ok(platform.startSound === null || typeof platform.startSound === 'function');
  }
  assert.equal((await loadPlatform('win32')).startSound, null);
  assert.equal(await (await loadPlatform('win32')).takeTerminal(1), false);
});
