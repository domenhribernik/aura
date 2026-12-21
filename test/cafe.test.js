import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFlood } from '../src/looks/styles/cafe/flood.js';
import { bounds, cutOut, inOneColour } from '../src/looks/styles/cafe/logo.js';
import { SPOTS } from '../src/looks/styles/cafe/index.js';
import { BAND, createPool, swells } from '../src/looks/styles/cafe/pool.js';
import settings from '../src/looks/styles/cafe/settings.js';
import { contrast, fromHex, isEvening, shopShades, songShades } from '../src/looks/styles/cafe/shades.js';
import { spoken } from '../src/looks/styles/cafe/words.js';
import { cleanSettings } from '../src/renderer/settings.js';
import { rgbToOklch } from '../src/renderer/palette.js';

const DT = 1000 / 60;

test('whatever colour a shop has, its words can be read by day and by night', () => {
  const steps = [0, 51, 102, 153, 204, 255];
  for (const r of steps) for (const g of steps) for (const b of steps) {
    for (const evening of [false, true]) {
      const { ground, ink, pool, onPool } = shopShades([r, g, b], [226, 181, 101], evening);
      const which = `${[r, g, b]} ${evening ? 'evening' : 'day'}`;
      assert.ok(contrast(ink, ground) >= 4.5, `ink on ${which}: ${contrast(ink, ground).toFixed(2)}`);
      assert.ok(contrast(onPool, pool) >= 3, `message on ${which}: ${contrast(onPool, pool).toFixed(2)}`);
      assert.ok(contrast(pool, ground) >= 2, `pool on ${which}: ${contrast(pool, ground).toFixed(2)}`);
    }
  }
});

test("a shop's own colour is used exactly as given by day", () => {
  for (const { set } of settings.colour.presets) {
    const colour = fromHex(set.colour);
    const { ground, pool, lip } = shopShades(colour, fromHex(set.accent), false);
    assert.ok([ground, pool].some((part) => String(part) === String(colour)), set.colour);
    assert.deepEqual(lip, fromHex(set.accent));
  }
});

test('no purple comes from a song, and a grey one stays grey', () => {
  for (const evening of [false, true]) {
    for (const part of Object.values(songShades([[138, 43, 226], [218, 112, 214], [160, 60, 200]], evening))) {
      const [, chroma, hue] = rgbToOklch(part);
      assert.ok(chroma < 0.02 || hue < 280 || hue > 345, `${part}: ${hue}`);
    }
    for (const [r, g, b] of Object.values(songShades([[235, 235, 235], [200, 200, 200], [160, 160, 160]], evening))) {
      assert.ok(Math.max(r, g, b) - Math.min(r, g, b) <= 1);
    }
  }
});

test('the evening starts when the shop says and ends in the morning', () => {
  const at = (light, evening, h, m = 0) => isEvening({ light, evening }, new Date(2026, 11, 20, h, m));
  assert.deepEqual([at('auto', '18:00', 17, 59), at('auto', '18:00', 18), at('auto', '18:00', 2), at('auto', '18:00', 6)], [false, true, true, false]);
  assert.deepEqual([at('auto', '00:30', 23), at('auto', '00:30', 1)], [false, true]);
  assert.deepEqual([at('day', '18:00', 23), at('evening', '18:00', 12)], [false, true]);
});

// Runs until it is at rest; returns the times it repainted and the highest it stood.
function run(flood, { ready = () => true, skipAt = [], ms = 12000 } = {}) {
  const turns = [];
  let highest = 0;
  let jump = 0;
  let before = flood.height;
  for (let t = 0; t < ms; t += DT) {
    if (skipAt.some((at) => t >= at && t < at + DT)) flood.start();
    if (flood.step(DT, ready(t))) {
      turns.push(t);
      assert.equal(flood.height, 1, 'only repaints when everything is covered');
    }
    highest = Math.max(highest, flood.height);
    jump = Math.max(jump, Math.abs(flood.height - before));
    before = flood.height;
  }
  return { turns, highest, jump, end: flood.height, phase: flood.phase };
}

test('a new song is uncovered once, behind a full flood', () => {
  const flood = createFlood();
  flood.start();
  const { turns, highest, end, phase } = run(flood);
  assert.deepEqual([turns.length, highest, end, phase], [1, 1, 0, 'rest']);
});

test('skipping never jumps: up again from where it stood', () => {
  const flood = createFlood();
  flood.start();
  const { turns, jump, phase } = run(flood, { skipAt: [400, 900, 2600, 3100] });
  assert.equal(phase, 'rest');
  assert.ok(turns.length >= 2);
  assert.ok(jump < 0.06, `jumped ${jump}`);
});

test('it waits for a slow cover, but not for ever', () => {
  const late = createFlood();
  late.start();
  const [turn] = run(late, { ready: (t) => t > 2400 }).turns;
  assert.ok(turn >= 2400 && turn < 2500);
  const never = createFlood();
  never.start();
  assert.equal(run(never, { ready: () => false }).turns.length, 1);
});

test('the surface is never jagged, and stays under the words', () => {
  const bands = new Float32Array(48).map((_, i) => (i % 2 ? 1 : 0));
  const broad = swells(bands);
  for (let i = 1; i < broad.length; i++) assert.ok(Math.abs(broad[i] - broad[i - 1]) < 0.15);

  const pool = createPool();
  pool.tint({ pool: [0, 0, 0], lip: [255, 255, 255] }, 0);
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  const loud = new Float32Array(48).fill(1);
  const view = { w: 1920, h: 1080, left: loud, right: loud, dt: DT, calm: false };
  for (let i = 0; i < 300; i++) pool.visualizer.draw(ctx, view);
  const top = Math.min(...pool.surface().map(([, y]) => y));
  assert.ok(top > pool.state.ceiling && top < pool.state.ceiling + 0.07, `top ${top}`);

  pool.state.flood = 1;
  pool.visualizer.draw(ctx, view);
  assert.ok(Math.max(...pool.surface().map(([, y]) => y)) < 0, 'a full flood covers the window');
});

test('the surface never leaves the band it is drawn in', () => {
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  for (const { start, end, closed, ceiling } of Object.values(SPOTS)) {
    for (const level of [start, end, closed]) {
      for (const loud of [0, 1]) {
        const pool = createPool();
        Object.assign(pool.state, { level, ceiling });
        const bands = new Float32Array(48).fill(loud);
        for (let i = 0; i < 4000; i++) pool.visualizer.draw(ctx, { w: 10, h: 10, left: bands, right: bands, dt: DT, calm: false });
        for (const [, y] of pool.surface()) assert.ok(y > BAND.top + 0.02 && y < BAND.top + BAND.height - 0.01, `${y} at ${level}`);
      }
    }
  }
});

// 8 × 8: a 4 × 4 mark in the middle of a plain background.
function picture(mark, paper) {
  const rgba = new Uint8ClampedArray(8 * 8 * 4);
  for (let i = 0; i < 64; i++) {
    const inside = i % 8 >= 2 && i % 8 < 6 && i >= 16 && i < 48;
    rgba.set(inside ? mark : paper, i * 4);
  }
  return rgba;
}

test('a logo loses its white background and its margins', () => {
  const rgba = picture([30, 90, 60, 255], [255, 255, 255, 255]);
  assert.equal(cutOut(rgba, 8, 8), true);
  assert.equal(rgba[3], 0);
  assert.deepEqual([...rgba.slice((3 * 8 + 3) * 4, (3 * 8 + 3) * 4 + 4)], [30, 90, 60, 255]);
  assert.deepEqual(bounds(rgba, 8, 8), { x: 2, y: 2, w: 4, h: 4 });
});

test('a logo that is cut out already is left alone', () => {
  const rgba = picture([30, 90, 60, 255], [0, 0, 0, 0]);
  const before = [...rgba];
  assert.equal(cutOut(rgba, 8, 8), false);
  assert.deepEqual([...rgba], before);
});

test('in one colour, white letters in a dark badge become gaps', () => {
  const rgba = picture([250, 250, 250, 255], [30, 30, 40, 255]);
  inOneColour(rgba, [200, 210, 220]);
  assert.deepEqual([...rgba.slice(0, 4)], [200, 210, 220, 255]);
  assert.equal(rgba[(3 * 8 + 3) * 4 + 3], 0);
});

test('a title loses its pressing, and nothing else', () => {
  for (const [title, said] of [
    ['Dreams - 2004 Remaster', 'Dreams'],
    ['Here Comes the Sun - Remastered 2009', 'Here Comes the Sun'],
    ['Heroes (2017 Remaster)', 'Heroes'],
    ['Song - Live - 2011 Remaster', 'Song - Live'],
    ['Layla [40th Anniversary Edition]', 'Layla'],
    ['Creep (Acoustic)', 'Creep (Acoustic)'],
    ['Wish You Were Here - Live', 'Wish You Were Here - Live'],
    ['Hurt (Live at the Hall, Remastered 2026)', 'Hurt (Live at the Hall, Remastered 2026)'],
    ['Remastered', 'Remastered'],
    ['(Remastered)', '(Remastered)'],
    ['私以外私じゃないの', '私以外私じゃないの'],
  ]) {
    assert.equal(spoken(title), said);
  }
});

test('the example shop is a settings file that works, with the logo beside it', () => {
  const read = (name) => readFileSync(new URL(`../examples/cafe/${name}`, import.meta.url), 'utf8');
  const shop = JSON.parse(read('norda.json'));
  const { values, refused } = cleanSettings(settings, shop);
  assert.deepEqual(refused, []);
  assert.deepEqual(values, shop);
  assert.equal(Buffer.from(shop.logo.split(',')[1], 'base64').toString(), read('norda-logo.svg'));
});
