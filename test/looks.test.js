import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VISUALIZERS } from '../src/shared/looks.js';
import { visualizers } from '../src/renderer/visualizers/index.js';
import { barSlots } from '../src/renderer/visualizers/bars.js';
import { FALLBACK_PALETTE, paletteFromHex } from '../src/renderer/palette.js';

test('every visualizer on the command line is implemented', () => {
  assert.deepEqual(Object.keys(visualizers), Object.keys(VISUALIZERS));
  for (const [name, v] of Object.entries(visualizers)) {
    assert.ok(v.bandsPerChannel > 0 && v.draw && v.drawGlow, name);
  }
});

test('bars never overlap or leave the canvas, at any width', () => {
  for (const width of [480, 600, 953, 1280, 1920, 3840]) {
    const slots = barSlots(320, width);
    slots.forEach(([x, w], i) => {
      assert.ok(Number.isInteger(x) && Number.isInteger(w) && w >= 1, `bar ${i} at ${width}`);
      assert.ok(x + w <= (slots[i + 1]?.[0] ?? width), `bar ${i} at ${width}`);
    });
  }
});

test('dark pywal colours are lifted until they glow', () => {
  const palette = paletteFromHex(['#044773', '#412087', '#054D90', '#0D5C9D', '#045BA9', '#0968B4']);
  assert.equal(palette.length, 3);
  for (const rgb of palette) assert.ok(Math.max(...rgb) > 170, String(rgb));
});

test('an all-grey pywal palette falls back to the gradient', () => {
  assert.deepEqual(paletteFromHex(Array(6).fill('#777777')), FALLBACK_PALETTE);
});
