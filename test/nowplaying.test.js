import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNowPlaying } from '../src/main/nowplaying.js';

const track = (title, artUrl, extra = {}) => ({
  player: 'spotify',
  status: 'Playing',
  title,
  artist: 'ZUTOMAYO',
  album: 'Album',
  artUrl,
  lengthUs: 200_000_000,
  positionUs: 1_000_000,
  ...extra,
});

// A loader whose results we release by hand, to control ordering.
function manualLoader() {
  const pending = new Map();
  const calls = [];
  const load = (url) => {
    calls.push(url);
    return new Promise((resolve) => pending.set(url, resolve));
  };
  const release = async (url, dataUrl) => {
    pending.get(url)(dataUrl);
    await new Promise((r) => setImmediate(r));
  };
  return { load, release, calls };
}

function setup() {
  const sent = [];
  const loader = manualLoader();
  const clock = { t: 42 };
  const np = createNowPlaying({ loadArt: loader.load, send: (v) => sent.push(v), now: () => clock.t });
  return { np, sent, loader, clock };
}

test('a new track is sent at once with its art pending, then again with the art', async () => {
  const { np, sent, loader } = setup();
  np.set(track('A', 'https://art/a'));
  assert.equal(sent.at(-1).title, 'A');
  assert.equal(sent.at(-1).artPending, true);
  assert.equal(sent.at(-1).artDataUrl, null);
  assert.equal(sent.at(-1).receivedAtMs, 42);

  await loader.release('https://art/a', 'data:a');
  assert.equal(sent.at(-1).artPending, false);
  assert.equal(sent.at(-1).artDataUrl, 'data:a');
});

test('position ticks keep the art and do not reload it', async () => {
  const { np, sent, loader } = setup();
  np.set(track('A', 'https://art/a'));
  await loader.release('https://art/a', 'data:a');
  np.set(track('A', 'https://art/a', { positionUs: 2_000_000 }));
  assert.deepEqual(loader.calls, ['https://art/a']);
  assert.equal(np.current().artDataUrl, 'data:a');
  assert.equal(sent.at(-1).positionUs, 2_000_000);
});

test('a title that arrives before its art keeps the old cover until the new one loads', async () => {
  const { np, sent, loader } = setup();
  np.set(track('A', 'https://art/a'));
  await loader.release('https://art/a', 'data:a');

  np.set(track('B', 'https://art/a')); // Spotify: title first…
  assert.equal(sent.at(-1).title, 'B');
  assert.equal(np.current().artDataUrl, 'data:a');
  assert.equal(sent.at(-1).artPending, false);

  np.set(track('B', 'https://art/b')); // …art second
  assert.equal(sent.at(-1).artPending, true);
  await loader.release('https://art/b', 'data:b');
  assert.equal(sent.at(-1).artDataUrl, 'data:b');
});

test('an older art load that finishes late is ignored', async () => {
  const { np, sent, loader } = setup();
  np.set(track('A', 'https://art/a'));
  np.set(track('B', 'https://art/b'));
  await loader.release('https://art/b', 'data:b');
  await loader.release('https://art/a', 'data:a');
  assert.equal(sent.at(-1).title, 'B');
  assert.equal(sent.at(-1).artDataUrl, 'data:b');
  assert.ok(!sent.some((s) => s?.artDataUrl === 'data:a'));
});

test('art that fails to load ends pending with no art', async () => {
  const { np, sent, loader } = setup();
  np.set(track('A', 'https://art/a'));
  await loader.release('https://art/a', null);
  assert.equal(sent.at(-1).artPending, false);
  assert.equal(sent.at(-1).artDataUrl, null);
});

test('a track without art is sent with nothing pending', () => {
  const { np, sent, loader } = setup();
  np.set(track('Advertisement', null));
  assert.equal(sent.at(-1).artPending, false);
  assert.deepEqual(loader.calls, []);
});

test('nothing playing is sent once', () => {
  const { np, sent } = setup();
  np.set(track('A', null));
  np.set(null);
  np.set(null);
  assert.deepEqual(sent.slice(1), [null]);
  assert.equal(np.current(), null);
});

test('re-sending the same player state keeps its timestamp (no progress jump back)', () => {
  // playerctl re-reports the active player's stored state on prunes and on
  // other players' lines; its position is as old as its last line.
  const { np, sent, clock } = setup();
  const state = track('A', null);
  np.set(state);
  clock.t = 4700;
  np.set(state);
  assert.equal(sent.length, 1);
  assert.equal(np.current().receivedAtMs, 42);
});

test('a position tick does not re-send the cover', async () => {
  const { np, sent, loader } = setup();
  np.set(track('A', 'https://art/a'));
  await loader.release('https://art/a', 'data:a');
  assert.equal(sent.at(-1).artDataUrl, 'data:a');
  np.set(track('A', 'https://art/a', { positionUs: 2_000_000 }));
  assert.equal(sent.at(-1).artDataUrl, undefined, 'undefined means: keep the cover you have');
  assert.equal(np.current().artDataUrl, 'data:a');
});

test('the cover is sent again after nothing was playing', async () => {
  const { np, sent, loader } = setup();
  np.set(track('A', 'https://art/a'));
  await loader.release('https://art/a', 'data:a');
  np.set(null);
  np.set(track('A', 'https://art/a'));
  assert.equal(sent.at(-1).artPending, true);
  await loader.release('https://art/a', 'data:a');
  assert.equal(sent.at(-1).artDataUrl, 'data:a');
});
