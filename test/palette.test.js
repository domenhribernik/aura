import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractPalette, FALLBACK_PALETTE, rgbToOklch } from '../src/renderer/palette.js';

const LIGHTNESS_FLOOR = 0.72; // DESIGN.md

// Builds an RGBA buffer from a per-pixel colour function.
function image(w, h, colorAt) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = colorAt(x, y);
      data.set([r, g, b, 255], (y * w + x) * 4);
    }
  }
  return data;
}

const hueDistance = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

test('rgbToOklch matches the reference value for pure red', () => {
  const [L, C, h] = rgbToOklch([255, 0, 0]);
  assert.ok(Math.abs(L - 0.628) < 0.002, `L ${L}`);
  assert.ok(Math.abs(C - 0.2577) < 0.002, `C ${C}`);
  assert.ok(Math.abs(h - 29.23) < 0.5, `h ${h}`);
});

test('a red and blue cover yields a red and a blue', () => {
  const { colors, fallback } = extractPalette(
    image(64, 64, (x) => (x < 32 ? [200, 30, 40] : [30, 60, 210])),
    64,
    64,
  );
  assert.equal(fallback, false);
  const hues = colors.map((c) => rgbToOklch(c)[2]);
  assert.ok(hues.some((h) => hueDistance(h, rgbToOklch([200, 30, 40])[2]) < 20), `hues ${hues}`);
  assert.ok(hues.some((h) => hueDistance(h, rgbToOklch([30, 60, 210])[2]) < 20), `hues ${hues}`);
});

test('the dominant colour comes first', () => {
  const { colors } = extractPalette(
    image(64, 64, (x) => (x < 48 ? [30, 160, 90] : [220, 120, 20])),
    64,
    64,
  );
  assert.ok(hueDistance(rgbToOklch(colors[0])[2], rgbToOklch([30, 160, 90])[2]) < 20);
});

test('a single-hue cover still yields three distinct colours', () => {
  const { colors, fallback } = extractPalette(image(32, 32, () => [180, 40, 60]), 32, 32);
  assert.equal(fallback, false);
  assert.equal(colors.length, 3);
  assert.equal(new Set(colors.map((c) => c.join(','))).size, 3);
});

test('a greyscale cover falls back to the owner palette', () => {
  const result = extractPalette(image(32, 32, (x, y) => [x * 8, x * 8, x * 8]), 32, 32);
  assert.equal(result.fallback, true);
  assert.deepEqual(result.colors, FALLBACK_PALETTE);
});

test('a cover with under 1% colourful pixels falls back', () => {
  const result = extractPalette(
    image(200, 100, (x) => (x < 1 ? [220, 20, 20] : [128, 128, 128])),
    200,
    100,
  );
  assert.equal(result.fallback, true);
});

test('a thin gold outline on black (Justice "Cross", ~2.7% colourful) gives gold', () => {
  const gold = [200, 150, 60];
  const { colors, fallback } = extractPalette(
    image(100, 100, (x, y) => (x < 3 && y < 90 ? gold : [8, 6, 10])),
    100,
    100,
  );
  assert.equal(fallback, false);
  assert.ok(hueDistance(rgbToOklch(colors[0])[2], rgbToOklch(gold)[2]) < 20);
});

test('every extracted colour meets the lightness floor and is a valid rgb triple', () => {
  // Dark but still colourful (OKLCH L ≈ 0.33–0.38): must be lifted, not dropped.
  const dark = extractPalette(
    image(64, 64, (x) => (x < 32 ? [110, 20, 40] : [20, 40, 130])),
    64,
    64,
  );
  assert.equal(dark.fallback, false);
  for (const c of dark.colors) {
    assert.equal(c.length, 3);
    for (const v of c) assert.ok(Number.isInteger(v) && v >= 0 && v <= 255, `channel ${v}`);
    assert.ok(rgbToOklch(c)[0] >= LIGHTNESS_FLOOR - 0.01, `L ${rgbToOklch(c)[0]} for ${c}`);
  }
});

test('FALLBACK_PALETTE is the owner cava gradient', () => {
  assert.deepEqual(FALLBACK_PALETTE, [
    [0x41, 0x69, 0xe1],
    [0x8a, 0x2b, 0xe2],
    [0xda, 0x70, 0xd6],
  ]);
});

test('a pale cover lends its faint tints instead of falling back', () => {
  // Like a drawing on white paper: 9 % terracotta and mint washes, no strong colour.
  const { colors, fallback } = extractPalette(
    image(40, 40, (x, y) => (y < 2 ? [236, 214, 204] : y < 4 && x < 32 ? [214, 232, 226] : [252, 252, 252])),
    40,
    40,
  );
  assert.equal(fallback, false);
  const [first, second] = colors.map((c) => rgbToOklch(c)[2]);
  assert.ok(first > 25 && first < 65, `terracotta, got ${first}`);
  assert.ok(second > 150 && second < 190, `mint, got ${second}`);
});

test('a black and white cover still falls back, even slightly off-grey', () => {
  const offGrey = image(40, 40, (x, y) => ((x + y) % 2 ? [128, 127, 125] : [30, 30, 31]));
  assert.equal(extractPalette(offGrey, 40, 40).fallback, true);
});
