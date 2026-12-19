import test from 'node:test';
import assert from 'node:assert/strict';
import { MOST, STRIDE, SWAP_MS, createEmbers } from '../src/looks/styles/fireplace/embers.js';
import { BURNERS, createBreath } from '../src/looks/styles/fireplace/fire-breath.js';

const FRAME = 1000 / 60;
const VIEW = { tall: 1, base: 0.235 };

// What each frame does to one side's light, over some seconds.
function watch(breath, seconds, heatAt, at = {}) {
  const left = [];
  for (let i = 0; i < seconds * 60; i++) {
    if (i === at.flare) breath.flare();
    breath.step(FRAME, heatAt(i));
    left.push(breath.light.left);
  }
  return left;
}

// How many times a second a line turns round by more than `least`.
function turns(line, least) {
  let count = 0;
  let way = 0;
  let edge = line[0];
  for (const v of line) {
    if (way >= 0 && v < edge - least) (way = -1), (edge = v), count++;
    else if (way <= 0 && v > edge + least) (way = 1), (edge = v), count++;
    else if (way > 0 ? v > edge : v < edge) edge = v;
  }
  return count / (line.length / 60);
}

test('the fire lights the room without ever jumping or flashing', () => {
  const loud = (i) => (Math.floor(i / 6) % 2 ? 1.3 : 0.5); // music that slams five times a second
  const line = watch(createBreath(), 40, loud, { flare: 600 });
  for (let i = 1; i < line.length; i++) assert.ok(Math.abs(line[i] - line[i - 1]) < 0.04);
  assert.ok(turns(line, 0.1) < 3 * 2); // a flash is two turns
  assert.ok(Math.min(...line) > 0.2 && Math.max(...line) <= 1.5);
});

test('a banked fire is dimmer but never out', () => {
  const mean = (heat) => {
    const line = watch(createBreath(), 20, () => heat);
    return line.reduce((a, b) => a + b) / line.length;
  };
  assert.ok(mean(0.5) < 0.65 * mean(1));
  assert.ok(mean(0.5) > 0.25);
});

test('the four sheets have three burners each, from the back of the hearth to the front', () => {
  assert.equal(BURNERS.length, 12);
  const line = [0, 1, 2, 3].map((s) => BURNERS.slice(s * 3, s * 3 + 3).reduce((sum, b) => sum + b.y / 3, 0));
  assert.deepEqual(line, [...line].sort((a, b) => b - a));
});

// How much light there is in front of the picture.
function inFront(embers, out) {
  const n = embers.project(out, VIEW);
  let sum = 0;
  for (let i = 0; i < n * STRIDE; i += STRIDE) {
    if (Math.abs(out[i]) < 0.17 && out[i + 1] > 0.46 && out[i + 1] < 0.76) sum += Math.min(1, out[i + 6]);
  }
  return sum;
}

test('the burst is thickest in front of the picture at SWAP_MS, and gone soon after', () => {
  const embers = createEmbers();
  const out = new Float32Array(MOST * STRIDE);
  for (let i = 0; i < 120; i++) embers.step(FRAME, { heat: 1 });
  const before = embers.count;
  embers.burst();
  const seen = [];
  for (let ms = FRAME; ms < 4200; ms += FRAME) {
    embers.step(FRAME, { heat: 1 });
    seen.push(inFront(embers, out));
  }
  const peak = Math.max(...seen);
  const swap = seen[Math.round(SWAP_MS / FRAME) - 1];
  assert.ok(peak > 40, `peak ${peak}`);
  assert.ok(swap > 0.8 * peak, `${swap} of ${peak}`);
  assert.ok(Math.abs((seen.indexOf(peak) + 1) * FRAME - SWAP_MS) < 250);
  assert.ok(embers.count < before + 30);
});

test('embers stay few enough and finite, whatever the frames do', () => {
  const embers = createEmbers();
  const out = new Float32Array(MOST * STRIDE);
  [1, 100, 16, 100, 100, 7, 33].forEach((dt, round) => {
    for (let i = 0; i < 40; i++) {
      if (i % 10 === round % 10) embers.burst(); // skipping through songs
      embers.step(dt, { heat: 1.3 });
      const n = embers.project(out, VIEW);
      assert.ok(n <= MOST);
      assert.ok(out.subarray(0, n * STRIDE).every(Number.isFinite));
    }
  });
});

test('calm: no burst, no flare, only a few slow sparks', () => {
  const embers = createEmbers({ calm: true });
  embers.burst();
  for (let i = 0; i < 180; i++) {
    embers.step(FRAME, { heat: 1 });
    assert.ok(embers.count < 12);
  }
  const [still, flared] = [createBreath({ calm: true }), createBreath({ calm: true })];
  assert.deepEqual(watch(flared, 3, () => 1, { flare: 30 }), watch(still, 3, () => 1));
});
