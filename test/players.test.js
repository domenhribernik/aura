import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIELD_SEP,
  PLAYERCTL_FORMAT,
  parsePlayerLine,
  PlayerTable,
  nowPlayingEqual,
} from '../src/main/players.js';

const line = (...fields) => fields.join(FIELD_SEP);

const state = (player, status, title = 'Song') => ({
  player,
  status,
  title,
  artist: null,
  album: null,
  artUrl: null,
  lengthUs: null,
  positionUs: null,
});

test('PLAYERCTL_FORMAT asks for the 8 fields in order, separated by FIELD_SEP', () => {
  assert.equal(
    PLAYERCTL_FORMAT,
    [
      '{{playerInstance}}',
      '{{status}}',
      '{{title}}',
      '{{artist}}',
      '{{album}}',
      '{{mpris:artUrl}}',
      '{{mpris:length}}',
      '{{position}}',
    ].join(FIELD_SEP),
  );
});

test('parsePlayerLine reads a full Spotify line', () => {
  const s = parsePlayerLine(
    line(
      'spotify',
      'Playing',
      'Mabushii DNA Dake',
      'ZUTOMAYO',
      'Hisohiso Banashi',
      'https://i.scdn.co/image/ab67616d0000b273af453722d0dbae47ca0e5ebe',
      '216376000',
      '26701041',
    ),
  );
  assert.deepEqual(s, {
    player: 'spotify',
    status: 'Playing',
    title: 'Mabushii DNA Dake',
    artist: 'ZUTOMAYO',
    album: 'Hisohiso Banashi',
    artUrl: 'https://i.scdn.co/image/ab67616d0000b273af453722d0dbae47ca0e5ebe',
    lengthUs: 216376000,
    positionUs: 26701041,
  });
});

test('parsePlayerLine turns empty fields and zero length into null (ads, podcasts)', () => {
  const s = parsePlayerLine(line('spotify', 'Playing', 'Advertisement', '', '', '', '0', ''));
  assert.equal(s.title, 'Advertisement');
  assert.equal(s.artist, null);
  assert.equal(s.album, null);
  assert.equal(s.artUrl, null);
  assert.equal(s.lengthUs, null);
  assert.equal(s.positionUs, null);
});

test('parsePlayerLine keeps a position of zero (track start, paused at 0:00)', () => {
  const s = parsePlayerLine(line('spotify', 'Paused', 'veil', '', '', '', '201386000', '0'));
  assert.equal(s.positionUs, 0);
  assert.equal(s.lengthUs, 201386000);
});

test('parsePlayerLine keeps pipes, quotes, emoji and CJK in titles intact', () => {
  const title = `Ain't | "Quoted" 須田景凪 🎧`;
  const s = parsePlayerLine(line('spotify', 'Playing', title, '須田景凪', 'Billow', '', '', ''));
  assert.equal(s.title, title);
  assert.equal(s.artist, '須田景凪');
});

test('parsePlayerLine rejects empty lines, short lines and unknown statuses', () => {
  assert.equal(parsePlayerLine(''), null);
  assert.equal(parsePlayerLine(line('spotify', 'Playing')), null);
  assert.equal(parsePlayerLine(line('spotify', 'Dancing', '', '', '', '', '', '')), null);
});

test('PlayerTable follows the player that most recently started playing', () => {
  const t = new PlayerTable();
  t.update(state('firefox', 'Paused'), 1);
  t.update(state('spotify', 'Playing'), 2);
  assert.equal(t.active().player, 'spotify');

  t.update(state('firefox', 'Playing'), 3);
  assert.equal(t.active().player, 'firefox');

  // firefox pauses; spotify is still playing → back to spotify
  t.update(state('firefox', 'Paused'), 4);
  assert.equal(t.active().player, 'spotify');
});

test('PlayerTable position ticks do not count as starting to play', () => {
  const t = new PlayerTable();
  t.update(state('spotify', 'Playing'), 1);
  t.update(state('firefox', 'Playing'), 2);
  t.update({ ...state('spotify', 'Playing'), positionUs: 5_000_000 }, 3);
  assert.equal(t.active().player, 'firefox');
});

test('PlayerTable falls back to the most recently updated paused player', () => {
  const t = new PlayerTable();
  t.update(state('spotify', 'Paused'), 1);
  t.update(state('mpv', 'Paused'), 2);
  t.update(state('vlc', 'Stopped'), 3);
  assert.equal(t.active().player, 'mpv');
});

test('PlayerTable retain() drops players that went away', () => {
  const t = new PlayerTable();
  t.update(state('spotify', 'Playing'), 1);
  t.update(state('mpv', 'Paused'), 2);
  t.retain(['mpv']);
  assert.equal(t.active().player, 'mpv');
  t.retain([]);
  assert.equal(t.active(), null);
});

test('nowPlayingEqual ignores position but not anything else', () => {
  const a = { ...state('spotify', 'Playing'), positionUs: 1 };
  assert.equal(nowPlayingEqual(a, { ...a, positionUs: 2 }), true);
  assert.equal(nowPlayingEqual(a, { ...a, status: 'Paused' }), false);
  assert.equal(nowPlayingEqual(a, { ...a, title: 'Other' }), false);
  assert.equal(nowPlayingEqual(null, null), true);
  assert.equal(nowPlayingEqual(a, null), false);
});

// ── startPlayerctl, against a fake playerctl ────────────────────────────────
import { startPlayerctl } from '../src/main/playerctl.js';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const fakePlayerctl = fileURLToPath(new URL('./fixtures/fake-playerctl.js', import.meta.url));
const spotifyLine = line('spotify', 'Playing', 'veil', '須田景凪', 'Billow', '', '201386000', '1000');

function withFake(env, run) {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  const source = startPlayerctl({
    command: process.execPath,
    commandArgs: [fakePlayerctl],
    onState: (s) => run.onState(s, source),
  });
  return () => {
    source.stop();
    process.env = saved;
  };
}

function waitFor(predicate, ms = 3000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (predicate()) return resolve();
      if (Date.now() - started > ms) return reject(new Error('timed out'));
      setTimeout(tick, 20);
    };
    tick();
  });
}

test('startPlayerctl reports the active player from the follow stream', async () => {
  const seen = [];
  const done = withFake(
    { FAKE_LINES: JSON.stringify([spotifyLine]), FAKE_PLAYERS: 'spotify\n' },
    { onState: (s) => seen.push(s) },
  );
  try {
    await waitFor(() => seen.some((s) => s?.title === 'veil'));
    assert.equal(seen.at(-1).player, 'spotify');
  } finally {
    done();
  }
});

test('startPlayerctl reports nothing playing once the player has gone', async () => {
  const seen = [];
  const done = withFake(
    { FAKE_LINES: JSON.stringify([spotifyLine, '']), FAKE_PLAYERS: '' },
    { onState: (s) => seen.push(s) },
  );
  try {
    await waitFor(() => seen.length >= 2 && seen.at(-1) === null);
  } finally {
    done();
  }
});

test('control() sends the action to the active player', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'aura-test-'));
  const log = join(dir, 'log');
  const seen = [];
  const done = withFake(
    { FAKE_LINES: JSON.stringify([spotifyLine]), FAKE_PLAYERS: 'spotify\n', FAKE_LOG: log },
    {
      onState: (s, source) => {
        seen.push(s);
        if (seen.length === 1) source.control('next');
      },
    },
  );
  try {
    await waitFor(() => existsSync(log) && readFileSync(log, 'utf8').includes('next'));
    assert.equal(readFileSync(log, 'utf8').trim(), '-p spotify next');
  } finally {
    done();
  }
});
