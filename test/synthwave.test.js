import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunSlits, sunlight } from '../src/looks/styles/synthwave/sun.js';
import { scatterStars } from '../src/looks/styles/synthwave/sky.js';
import neon from '../src/looks/colors/neon.js';
import { rgbToOklch, tone } from '../src/renderer/palette.js';
import { createKick } from '../src/renderer/motion.js';

const NEON_PALETTE = neon.palette();

test("the sun's stripes sit in its lower half, widen downwards and never touch", () => {
  for (const size of [200, 560, 1120]) {
    const slits = sunSlits(size);
    assert.ok(slits[0][0] > size / 2);
    slits.forEach(([y, height], i) => {
      const next = slits[i + 1];
      if (!next) return assert.ok(y + height < size);
      assert.ok(next[1] > height);
      assert.ok(y + height < next[0]);
    });
  }
});

test('tone keeps the hue, hits the lightness and stays a real colour', () => {
  for (const colour of NEON_PALETTE) {
    const dark = tone(colour, { L: 0.3, C: 0.1 });
    assert.ok(dark.every((v) => Number.isInteger(v) && v >= 0 && v <= 255), String(dark));
    const [L, , h] = rgbToOklch(dark);
    const apart = Math.abs(h - rgbToOklch(colour)[2]);
    assert.ok(Math.abs(L - 0.3) < 0.01);
    assert.ok(Math.min(apart, 360 - apart) < 4, `${colour} turned by ${apart}°`);
  }
});

test('neon sunlight runs from yellow through orange to pink', () => {
  const { bright, warm, hot } = sunlight(NEON_PALETTE);
  const hue = (c) => rgbToOklch(c)[2];
  assert.ok(hue(bright) > 80 && hue(bright) < 110, `bright ${hue(bright)}`);
  assert.ok(hue(warm) > 40 && hue(warm) < 75, `warm ${hue(warm)}`);
  assert.ok(hue(hot) < 20 || hue(hot) > 340, `hot ${hue(hot)}`);
});

test('stars stay inside the sky', () => {
  for (const { x, y } of scatterStars(190)) assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 0.9);
});

test('a kick fires once per hit, not for a sustained level or silence', () => {
  const kick = createKick();
  const count = (level, ms) => {
    let hits = 0;
    for (let t = 0; t < ms; t += 16) if (kick(level, 16)) hits++;
    return hits;
  };
  assert.equal(count(0, 1000), 0);
  assert.equal(count(0.8, 4000), 1);
  assert.equal(count(0.05, 600), 0);
  assert.equal(count(0.8, 100), 1);
  assert.equal(count(0.05, 600), 0);
  assert.equal(count(0.8, 100), 1);
});
