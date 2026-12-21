import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { coverFolder, createReader, startWindowsPlayers } from '../src/main/windows/players.js';

const line = (extra = {}) => ({
  player: 'Spotify.exe', status: 'Playing', title: 'veil', artist: '須田景凪', album: 'Billow',
  artUrl: 'file:///C:/covers/a.png', lengthMs: 200_000, positionMs: 10_000, updatedMs: 1_000_000, ...extra,
});

test('the time counts on from when Windows last heard it', () => {
  const read = createReader();
  const state = read(line(), 1_004_000);
  assert.deepEqual(state, {
    player: 'Spotify.exe', status: 'Playing', title: 'veil', artist: '須田景凪', album: 'Billow',
    artUrl: 'file:///C:/covers/a.png', lengthUs: 200_000_000, positionUs: 14_000_000,
  });
  assert.equal(read(line({ status: 'Paused' }), 1_009_000).positionUs, 10_000_000); // paused: it stands still
  assert.equal(read(line(), 9_000_000).positionUs, 200_000_000); // never past the end
});

test("a new song doesn't start at the old one's time", () => {
  const read = createReader();
  read(line({ positionMs: 150_000 }), 1_000_000);
  assert.equal(read(line({ title: 'next', positionMs: 150_000 }), 1_002_000).positionUs, 0);
  // Its cover arrives; the time is still the old one.
  assert.equal(read(line({ title: 'next', positionMs: 150_000, artUrl: null }), 1_003_000).positionUs, 1_000_000);
  // Now Windows knows.
  assert.equal(read(line({ title: 'next', positionMs: 1500, updatedMs: 1_003_500 }), 1_003_500).positionUs, 1_500_000);
});

test('what a player leaves out is unknown, not empty', () => {
  const state = createReader()(line({ title: '', artist: '', album: '', artUrl: null, lengthMs: 0, positionMs: 0, updatedMs: -11644473600000 }), 1);
  assert.deepEqual([state.title, state.artist, state.album, state.artUrl, state.lengthUs, state.positionUs], Array(6).fill(null));
});

test('between two songs the player is still playing', () => {
  const read = createReader();
  read(line(), 1);
  assert.equal(read(line({ status: 'Changing' }), 2).status, 'Playing');
  assert.equal(read(line({ status: 'Closed' }), 3).status, 'Stopped');
});

// ── The process, against a stand-in for players.ps1 ─────────────────────────
const fake = fileURLToPath(new URL('./fixtures/fake-windows-players.js', import.meta.url));

function start(mode) {
  const seen = [];
  const exits = [];
  const source = startWindowsPlayers({
    command: process.execPath,
    commandArgs: [fake, mode],
    onState: (state) => seen.push(state),
    onExit: (err) => exits.push(err.message),
  });
  return { source, seen, exits };
}
async function until(predicate) {
  for (const started = Date.now(); !predicate(); ) {
    if (Date.now() - started > 3000) throw new Error('timed out');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

test('reports the active player, takes commands, and notices when the player goes', async () => {
  const { source, seen } = start('play');
  try {
    await until(() => seen.at(-1)?.title === '私以外私じゃないの');
    source.control('next'); // the stand-in answers with what it was told
    await until(() => seen.at(-1)?.title === 'next Some Player!App');
    source.control('previous'); // and to this one by closing the player
    await until(() => seen.at(-1) === null);
  } finally {
    source.stop();
  }
});

test('a helper that fails says why, and leaves nothing playing', async () => {
  const { source, seen, exits } = start('fail');
  try {
    await until(() => exits.length > 0);
    assert.match(exits[0], /scripts are not allowed here/);
    assert.equal(seen.at(-1), null);
  } finally {
    source.stop();
  }
});

test('covers of an aura that was killed are cleared up, those of a running one stay', () => {
  const root = mkdtempSync(join(tmpdir(), 'aura-test-'));
  try {
    const gone = spawnSync(process.execPath, ['-e', '']).pid;
    const folders = [`aura-covers-${gone}-a`, `aura-covers-${process.pid}-b`, 'someone-elses'].map((name) => join(root, name));
    folders.forEach((folder) => mkdirSync(folder));
    const mine = coverFolder(root);
    assert.deepEqual(folders.map((folder) => existsSync(folder)), [false, true, true]);
    assert.ok(existsSync(mine));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('players.ps1 is ASCII: PowerShell 5.1 would read anything else wrongly', () => {
  const text = readFileSync(new URL('../src/main/windows/players.ps1', import.meta.url), 'latin1');
  assert.doesNotMatch(text, /[^\x00-\x7f]/);
});

test('the real helper starts and lists the players', { skip: process.platform !== 'win32' }, async () => {
  const seen = [];
  const exits = [];
  const source = startWindowsPlayers({ onState: (state) => seen.push(state), onExit: (err) => exits.push(err.message) });
  try {
    for (let i = 0; i < 750 && !seen.length && !exits.length; i++) await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(exits, []);
    assert.ok(seen.length > 0, 'it said nothing for 15 seconds');
  } finally {
    source.stop();
  }
});
