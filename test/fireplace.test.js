import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync, readdirSync } from 'node:fs';
import lights, { curtain, height, soften, spread } from '../src/looks/styles/fireplace/lights.js';
import { CANDLE, CURTAIN, MANTEL, OPENING, PARTS, PICTURES, STRANDS, VIEW, bulbs, room } from '../src/looks/styles/fireplace/room.js';
import { BURN_MS, createTurn } from '../src/looks/styles/fireplace/turn.js';

const WINDOWS = [[1920, 1080], [1280, 800], [953, 1036], [480, 320], [600, 1000], [400, 1200], [3440, 1440]];

test('the hearth, the picture and a few wires a side fit any window', () => {
  for (const [w, h] of WINDOWS) {
    const name = `${w}x${h}`;
    const { half, tall, base, strands, picture, ceiling } = room(w, h);
    assert.ok(OPENING.half < half, name);
    assert.ok(PICTURES[picture].top < tall - base, `${name}: the picture is cut off`);
    assert.ok(base >= 0.235 - 1e-9, `${name}: no room for the words`);
    assert.ok(strands >= 6 && strands <= STRANDS, `${name}: ${strands} wires`);
    assert.ok(CURTAIN.first + (strands - 1) * CURTAIN.step < half, name);
    assert.ok(ceiling > CURTAIN.lowest + 0.2 && ceiling < tall - base, name);
  }
});

test('everything stands where there is a rendered room', () => {
  assert.ok(OPENING.crown < MANTEL && MANTEL < CURTAIN.lowest && CURTAIN.highest > VIEW.top);
  for (const { low, high, top, bottom } of Object.values(PICTURES)) {
    const part = PARTS.tall;
    assert.ok(Math.max(low, high) < part.right && top < part.top && bottom > part.bottom);
  }
  assert.ok(CANDLE.foot + CANDLE.burnt > CURTAIN.lowest, 'a burnt-down candle still shows over the garland');
  assert.ok(CANDLE.foot + CANDLE.long < CANDLE.top);
});

test('every wire has bulbs all the way up, none out of line', () => {
  const all = bulbs();
  for (let strand = 0; strand < 2 * STRANDS; strand++) {
    const mine = all.filter(([, , s]) => s === strand);
    assert.ok(mine.length > 25, `wire ${strand}: ${mine.length}`);
    const ys = mine.map(([, y]) => y).sort((a, b) => a - b);
    assert.ok(ys[0] < CURTAIN.lowest + 0.03 && ys.at(-1) > CURTAIN.highest - 0.04);
    const xs = mine.map(([x]) => x);
    assert.ok(Math.max(...xs) - Math.min(...xs) < CURTAIN.step / 2);
    assert.equal(xs.every((x) => x < 0), strand < STRANDS);
  }
});

const frame = (over) => lights.draw(null, { left: new Float32Array(STRANDS), right: new Float32Array(STRANDS), colors: [], presence: 1, dt: 16, ...over });

test('bass hangs beside the picture, the left channel on the left', () => {
  const left = new Float32Array(STRANDS);
  left[0] = 1;
  for (let i = 0; i < 30; i++) frame({ left });
  assert.equal(curtain.bands.indexOf(Math.max(...curtain.bands)), STRANDS - 1);
  assert.ok(curtain.bands[STRANDS + 3] < 0.05);
});

test('the curtain is quick to rise and slow to fall', () => {
  for (let i = 0; i < 300; i++) frame({});
  const loud = new Float32Array(STRANDS).fill(1);
  for (let i = 0; i < 6; i++) frame({ left: loud, right: loud });
  const risen = curtain.bands[STRANDS];
  assert.ok(risen > 0.9, String(risen));
  for (let i = 0; i < 6; i++) frame({});
  assert.ok(curtain.bands[STRANDS] > 0.6 * risen);
  for (let i = 0; i < 120; i++) frame({});
  assert.ok(curtain.bands[STRANDS] < 0.01);
});

test('one loud band makes a hill, not a spike', () => {
  const soft = soften(soften([0, 0, 0, 1, 0, 0, 0]));
  assert.ok(soft[3] < 0.5 && soft[2] > 0.2 && soft[1] > 0.05);
  assert.ok(Math.abs(soft.reduce((a, b) => a + b) - 1) < 1e-9);
  assert.equal(height(0), 0);
  assert.equal(height(1), 1);
  assert.ok(height(0.1) > 0.1);
});

test('a narrow window keeps every band, on fewer wires', () => {
  const bands = Float32Array.from({ length: 2 * STRANDS }, (_, i) => i);
  assert.deepEqual([...spread(bands, STRANDS)], [...bands]);
  const few = spread(bands, 8);
  assert.equal(few[STRANDS], STRANDS); // bass beside the picture
  assert.equal(few[STRANDS + 7], 2 * STRANDS - 1); // treble on the outermost you can see
  assert.equal(few[STRANDS - 8], 0);
  assert.equal(few.at(-1), 2 * STRANDS - 1);
  assert.ok(few.every((v, i) => i === 0 || v >= few[i - 1]));
});

const run = (turn, ms) => {
  const seen = [];
  for (let t = 0; t < ms; t += 16) {
    const next = turn.step(16);
    if (next) seen.push({ at: t, image: next.image });
  }
  return seen;
};

test('the first cover is simply there', () => {
  const turn = createTurn({ holdMs: 800 });
  turn.offer('a');
  assert.deepEqual(run(turn, 100), [{ at: 0, image: 'a' }]);
  assert.equal(turn.mix, 1);
});

test('a new cover waits for the embers, then burns in', () => {
  const turn = createTurn({ holdMs: 800 });
  turn.offer('a');
  run(turn, 100);
  turn.newSong();
  turn.offer('b');
  const [{ at, image }] = run(turn, 1000);
  assert.equal(image, 'b');
  assert.ok(at >= 750 && at <= 850, `${at} ms`);
  assert.ok(turn.mix > 0.05 && turn.mix < 0.3);
  run(turn, BURN_MS);
  assert.equal(turn.mix, 1);
});

test('a cover that loads late comes as soon as it is there, and only the newest is shown', () => {
  const turn = createTurn({ holdMs: 800 });
  turn.offer('a');
  run(turn, 100);
  turn.newSong();
  assert.deepEqual(run(turn, 2000), []);
  turn.offer('b');
  assert.deepEqual(run(turn, 300).map(({ image }) => image), ['b']);
  turn.newSong();
  turn.offer('c');
  turn.offer('d');
  assert.deepEqual(run(turn, 4000).map(({ image }) => image), ['d']);
});

test('reduced motion: no waiting', () => {
  const turn = createTurn({ holdMs: 800, calm: true });
  turn.offer('a');
  run(turn, 100);
  turn.newSong();
  turn.offer('b');
  assert.equal(run(turn, 100)[0].at, 0);
});

test('the rendered room is there, and small enough to ship', () => {
  const folder = new URL('../src/looks/styles/fireplace/room/', import.meta.url);
  for (const name of ['fireL', 'fireR', 'candles', 'fairy', 'night', 'mask', 'tall', 'wreath', 'candle']) {
    assert.ok(existsSync(new URL(`${name}.webp`, folder)), name);
  }
  const bytes = readdirSync(folder).reduce((sum, file) => sum + statSync(new URL(file, folder)).size, 0);
  assert.ok(bytes < 8 * 1024 * 1024, `${(bytes / 1024 / 1024).toFixed(1)} MB`);
});
