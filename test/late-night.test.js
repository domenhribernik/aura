import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { filesFor, highlight, lengthOf } from '../src/looks/styles/late-night/code.js';
import { ROOMS, desk } from '../src/looks/styles/late-night/desk.js';
import { createSwell, reach } from '../src/looks/styles/late-night/swell.js';
import { GROW_MS, SCROLL_MS, SWEEP_MS, TYPE_MS, createTurn, leftOver } from '../src/looks/styles/late-night/turn.js';

const DT = 1000 / 60;
const WINDOWS = [[1920, 1080], [1280, 800], [953, 1036], [480, 320], [600, 1000], [640, 1080], [500, 1200], [3440, 1440]];

// ── the desk ────────────────────────────────────────────────────────────────

test('the whole screen is in any window, with desk below it', () => {
  for (const [w, h] of WINDOWS) {
    const name = `${w}x${h}`;
    const { screen, half, tall, base } = desk(w, h);
    assert.ok(screen.left > 0 && screen.left + screen.width < w, `${name}: cut off at the side`);
    assert.ok(screen.top > 0 && screen.top + screen.height < h * 0.9, `${name}: cut off`);
    assert.ok(screen.width * screen.height > 0.25 * w * h, `${name}: the screen is too small`);
    assert.ok(half > 0 && base < tall);
  }
});

test('a tall window has a screen that stands upright', () => {
  assert.equal(desk(640, 1080).name, 'tall');
  assert.ok(desk(640, 1080).screen.height > desk(640, 1080).screen.width);
  assert.equal(desk(953, 1036).name, 'wide');
});

test('ordinary windows show nothing that was not rendered', () => {
  for (const [w, h] of [[1920, 1080], [1280, 800], [953, 1036], [640, 1080], [600, 1000], [2560, 1080]]) {
    const { name, half, tall, base } = desk(w, h);
    const { view } = ROOMS[name];
    assert.ok(half <= view.right + 1e-9 && -base >= view.bottom && tall - base <= view.top, `${w}x${h}`);
  }
});

test('both rooms are there, in every light', () => {
  for (const room of Object.keys(ROOMS)) {
    for (const layer of ['scrL', 'scrC', 'scrR', 'lamp', 'night']) {
      assert.ok(existsSync(new URL(`../src/looks/styles/late-night/room/${room}-${layer}.webp`, import.meta.url)), `${room}-${layer}`);
    }
  }
});

// ── from one song to the next ───────────────────────────────────────────────

const covered = (parts) => parts.reduce((sum, [a, b]) => sum + b - a, 0);

test('sweeping round the screen clears all of it, either way, and only once', () => {
  for (const start of [0.1, 0.5, 0.93]) {
    for (const way of [1, -1]) {
      for (let run = 0; run <= 1; run += 0.05) {
        const parts = leftOver(start, way, run);
        assert.ok(Math.abs(covered(parts) - (1 - run)) < 1e-6, `${start} ${way} ${run}`);
        for (const [a, b] of parts) assert.ok(a >= 0 && b <= 1 && a < b);
      }
    }
  }
  assert.deepEqual(leftOver(0.5, 1, 0.25), [[0, 0.5], [0.75, 1]]);
  assert.deepEqual(leftOver(0.5, -1, 0.25), [[0, 0.25], [0.5, 1]]);
});

function change({ heard = 0.3, titles = ['one', 'two'], calm = false } = {}) {
  const turn = createTurn({ calm });
  for (const title of titles) {
    turn.heard(heard);
    const leaves = turn.next(title);
    if (title !== titles.at(-1)) for (let t = 0; leaves && t < 3000; t += DT) turn.step(DT);
  }
  return turn;
}

test('the first song is simply there', () => {
  const turn = createTurn();
  assert.equal(turn.next('one'), false);
  assert.equal(turn.phase, 'still');
  assert.equal(turn.here, 1);
});

test('when nothing was playing, or nothing is next, there is no song to sweep away', () => {
  assert.equal(change({ titles: [null, 'one'] }).kind, 'scroll');
  assert.equal(change({ titles: ['one', null] }).kind, 'scroll');
});

test('a skipped song is swept away, a finished one scrolls off', () => {
  assert.equal(change({ heard: 0.4 }).kind, 'sweep');
  assert.equal(change({ heard: 0.995 }).kind, 'scroll');
  assert.equal(change({ heard: 0.4, calm: true }).kind, 'fade');
});

test('back to the song before, it sweeps the other way', () => {
  assert.equal(change({ titles: ['one', 'two'] }).direction, 1);
  assert.equal(change({ titles: ['one', 'two', 'one'] }).direction, -1);
  assert.equal(change({ titles: ['one', 'two', 'one', 'two'] }).direction, 1);
});

test('the new song is put up once, when the old one is gone', () => {
  for (const [heard, ms] of [[0.4, GROW_MS + SWEEP_MS], [1, SCROLL_MS]]) {
    const turn = change({ heard });
    const swaps = [];
    let most = 0;
    for (let t = DT; t < 4000; t += DT) {
      if (turn.step(DT)) swaps.push(t);
      assert.ok(turn.gone >= most || turn.phase === 'still');
      most = turn.phase === 'still' ? 0 : turn.gone;
      if (t > ms + TYPE_MS + 2 * DT) assert.equal(turn.phase, 'still');
    }
    assert.equal(swaps.length, 1);
    assert.ok(Math.abs(swaps[0] - ms) < 2 * DT, String(swaps[0]));
  }
});

test('skipping again on the way does not start it over', () => {
  const turn = change();
  for (let t = 0; t < 500; t += DT) turn.step(DT);
  const { gone } = turn;
  turn.next('three');
  assert.equal(turn.gone, gone);
});

// ── the music in the lines ──────────────────────────────────────────────────

const ROWS = 16;
const bands = (v) => new Float32Array(48).fill(v);
const highest = (heights, row, across) => Math.max(...heights.subarray(row * across, (row + 1) * across));

function played(...parts) {
  const swell = createSwell();
  for (const [ms, v] of parts) for (let t = 0; t < ms; t += DT) swell.step(DT, bands(v), bands(v));
  return swell;
}

test('in silence the code lies flat', () => {
  assert.ok(played([1000, 0.075]).rows(ROWS).every((v) => v === 0));
});

test('a beat starts at the lowest lines and rolls up the page', () => {
  const swell = played([1500, 0], [100, 1]);
  const soon = swell.rows(ROWS);
  assert.ok(highest(soon, 2, swell.across) > 0.5, 'it does not wait');
  assert.equal(highest(soon, ROWS - 1, swell.across), 0);
  for (let t = 0; t < 500; t += DT) swell.step(DT, bands(0), bands(0));
  const later = swell.rows(ROWS);
  assert.equal(highest(later, 2, swell.across), 0, 'the lowest lie flat again');
  assert.ok(highest(later, ROWS - 1, swell.across) > 0.2, 'and the highest have it');
});

test('the line being typed stays nearly where it is, and none rises higher than it may', () => {
  const heights = played([2000, 1]).rows(ROWS);
  const across = heights.length / ROWS;
  assert.ok(highest(heights, 0, across) < 0.2);
  for (let r = 0; r < ROWS; r++) {
    assert.ok(reach(r, ROWS) <= 1);
    assert.ok(highest(heights, r, across) <= reach(r, ROWS) + 1e-6);
  }
});

test('with reduced motion nothing rolls: the lines move together', () => {
  const swell = played([1500, 0], [100, 1]);
  assert.ok(highest(swell.rows(ROWS, { still: true }), ROWS - 1, swell.across) > 0.2);
});

test('the sweep lifts the code where it is, and only there', () => {
  const swell = played([1000, 0]);
  const heights = swell.rows(ROWS, { push: { x: 0.25, wide: 0.045, high: 0.5 } });
  assert.ok(swell.at(heights, 4, 0.25) > 0.3);
  assert.ok(swell.at(heights, 4, 0.7) < 1e-6);
});

// ── the code ────────────────────────────────────────────────────────────────

test('highlighting changes no letter of the code', () => {
  const source = "// a 'note'\nconst a = `x ${1}\n  y`; /* two\nlines */ if (a) go(0.5, 'it\\'s');\n";
  const lines = highlight(source);
  assert.equal(lines.map((line) => line.map(([, text]) => text).join('')).join('\n'), source);
  const kinds = Object.fromEntries(lines.flat().map(([kind, text]) => [text.trim(), kind]));
  assert.equal(kinds["// a 'note'"], 'comment');
  assert.equal(kinds.const, 'keyword');
  assert.equal(kinds.go, 'call');
  assert.equal(kinds['0.5'], 'number');
  assert.equal(kinds["'it\\'s'"], 'string');
});

test('a song always opens the same files, side by side, and they are aura itself', () => {
  for (const title of ['veil', '私以外私じゃないの', '', null]) {
    const files = filesFor(title, 3);
    assert.equal(new Set(files.map((f) => f.name)).size, 3);
    assert.deepEqual(files, filesFor(title, 3));
    for (const { lines } of files) assert.ok(lines.length > 20 && lines.some((line) => lengthOf(line) > 20));
  }
  const all = new Set(Array.from({ length: 200 }, (_, i) => filesFor(`song ${i}`, 1)[0].name));
  assert.ok(all.size >= 8, [...all].join());
});
