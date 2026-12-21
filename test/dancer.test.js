import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { add, dot, framed, readBody, sub, turn } from '../src/looks/styles/dancer/bones.js';
import { createGroove } from '../src/looks/styles/dancer/groove.js';
import { HAIR, arrange, createBreath, toward, wardrobe } from '../src/looks/styles/dancer/index.js';
import { ARMS, STEPS, loop } from '../src/looks/styles/dancer/moves.js';
import { rgbToOklch, tone } from '../src/renderer/palette.js';
import { createPulse } from '../src/looks/styles/dancer/pulse.js';

const DT = 1000 / 60;
const BANDS = 48;

const load = (name) => {
  const file = readFileSync(new URL(`../src/looks/styles/dancer/her/${name}.bin`, import.meta.url));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
};
const body = readBody(load('body'));
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ── the ear ─────────────────────────────────────────────────────────────────

// A drum at a tempo, as cava shows it: up at once, down slowly. Strikes fall on t = 0, 1, 2 beats.
function listen(pulse, seconds, { bpm, loud = 0.7, from = 0 }, each = () => {}) {
  const noise = dice(5);
  for (let t = from; t < from + seconds; t += DT / 1000) {
    const beat = bpm ? (t * bpm) / 60 : 0;
    const hit = bpm ? Math.exp(-(beat % 1) * 5) : 0;
    const bands = Float32Array.from({ length: BANDS }, (_, i) => (bpm ? 0.1 + loud * hit * (i < 12 || i > 32 ? 1 : 0.4) : loud) + 0.01 * noise());
    pulse.hear(bands, bands, DT);
    each(t, beat);
  }
}

for (const bpm of [75, 96, 124, 150]) {
  test(`it finds a beat of ${bpm}, and falls in with it`, () => {
    const pulse = createPulse();
    const whole = Math.round((12 * bpm) / 60) * (60 / bpm); // about twelve seconds of beats
    listen(pulse, whole, { bpm });
    // Twice or half as fast is still in time.
    const octave = Math.log2(pulse.bpm / bpm);
    assert.ok(Math.abs(octave - Math.round(octave)) < 0.03 && Math.abs(octave) < 1.05, `heard ${pulse.bpm}`);
    assert.ok(pulse.sure > 0.6, `sure ${pulse.sure}`);
    const ratio = 2 ** Math.round(octave);
    let worst = 0;
    listen(pulse, 6, { bpm, from: whole }, (t, beat) => {
      // On every beat of hers that is one of the music's, the two are together.
      if (ratio > 1 ? beat % 1 > 0.02 : (beat * ratio) % 1 > 0.02) return;
      const off = pulse.count - Math.round(pulse.count);
      worst = Math.max(worst, (Math.abs(off) * 60) / pulse.bpm);
    });
    assert.ok(worst < 0.12, `${Math.round(worst * 1000)} ms off`);
  });
}

test('the count of beats never stops, jumps or runs back', () => {
  const pulse = createPulse();
  let last = 0;
  const watch = () => {
    const step = pulse.count - last;
    assert.ok(step > 0 && step < 0.12, `a step of ${step} beats`);
    last = pulse.count;
  };
  listen(pulse, 8, { bpm: 90 }, watch);
  pulse.forget();
  listen(pulse, 8, { bpm: 140 }, watch);
  listen(pulse, 3, { bpm: 0, loud: 0 }, watch);
});

test('a held note has no beat, little energy and is not silence', () => {
  const pulse = createPulse();
  listen(pulse, 10, { bpm: 0, loud: 0.3 });
  assert.ok(pulse.sure < 0.2 && pulse.energy < 0.35, `${pulse.sure} ${pulse.energy}`);
  assert.equal(pulse.silent, false);
  listen(pulse, 2, { bpm: 0, loud: 0 });
  assert.equal(pulse.silent, true);
});

test('loud music has more energy than soft music', () => {
  const energy = [0.05, 0.25, 0.8].map((loud) => {
    const pulse = createPulse();
    listen(pulse, 8, { bpm: 120, loud });
    return pulse.energy;
  });
  assert.ok(energy[0] < energy[1] && energy[1] < energy[2], energy.join(' '));
});

// ── her own beat ────────────────────────────────────────────────────────────

// Her tempo, in beats a minute, sampled while the music's jumps from one to another.
function reacting(from, to, seconds = 8) {
  const groove = createGroove();
  const pulse = { count: 0, bpm: from, energy: 0.5, sure: 1 };
  const heard = [];
  for (let i = -600; i < seconds * 60; i++) {
    if (i === 0) pulse.bpm = to;
    pulse.count += pulse.bpm / 3600;
    groove.step(pulse, 1 / 60);
    if (i >= 0) heard.push(groove.rate * 60);
  }
  return heard;
}

for (const [from, to] of [[90, 140], [140, 90], [75, 100]]) {
  test(`when the tempo goes from ${from} to ${to} she needs a moment, then has it`, () => {
    const heard = reacting(from, to);
    const way = heard.map((v) => (v - from) / (to - from));
    assert.ok(way[Math.round(0.25 * 60)] < 0.06, 'nobody reacts at once');
    assert.ok(way[60] > 0.15 && way[60] < 0.75, `after a second ${way[60]}`);
    assert.ok(way[3 * 60] > 0.96, `after three seconds ${way[3 * 60]}`);
    for (let i = 1; i < way.length; i++) {
      const step = way[i] - way[i - 1];
      assert.ok(step > -1e-9 && step < 0.025, `a jump of ${step} at ${i}`);
    }
  });
}

for (const bpm of [64, 96, 128, 160, 174, 200]) {
  test(`she is on the beat at ${bpm}, wherever she came from`, () => {
    const groove = createGroove();
    const pulse = { count: 0.37, bpm: 105, energy: 0.6, sure: 1 };
    let worst = 0;
    let last = 0;
    for (let i = 0; i < 40 * 60; i++) {
      if (i > 300) pulse.bpm = bpm;
      pulse.count += pulse.bpm / 3600;
      groove.step(pulse, 1 / 60);
      assert.ok(groove.beat > last, 'her beat ran back');
      last = groove.beat;
      const off = pulse.count * groove.every - groove.beat;
      if (i > 25 * 60) worst = Math.max(worst, Math.abs(off - groove.every * Math.round(off / groove.every)) / groove.rate);
    }
    assert.ok(worst < 0.04, `${Math.round(worst * 1000)} ms off`);
    assert.ok(groove.rate * 60 < 170, 'she hurries');
  });
}

test('an ear that hops between a beat and its half, or loses it, does not trouble her', () => {
  const groove = createGroove();
  const pulse = { count: 0, bpm: 120, energy: 0.6, sure: 1 };
  for (let i = 0; i < 60 * 60; i++) {
    const t = i / 60;
    if (t > 10) pulse.bpm = Math.floor(t / 4) % 2 ? 60 : 120;
    if (t > 40) pulse.bpm = 120;
    if (t > 45 && t < 47) [pulse.bpm, pulse.sure] = [72, 0.05];
    else pulse.sure = 1;
    pulse.count += pulse.bpm / 3600;
    groove.step(pulse, 1 / 60);
    if (t > 8) assert.ok(Math.abs(groove.rate * 60 - 120) < 14, `she dances at ${groove.rate * 60} after ${t} s`);
  }
});

// ── what she knows ──────────────────────────────────────────────────────────

test('a loop goes through its keys and has no corner anywhere, nor where it closes', () => {
  const keys = [[0, 1], [2, -1], [1, 0.5], [-1, 3]];
  const curve = loop(keys, 4);
  const at = (beat) => {
    const out = [0, 0];
    curve.add(out, 0, beat, 1, 1);
    return out;
  };
  keys.forEach((k, i) => k.forEach((v, c) => assert.ok(Math.abs(at(i)[c] - v) < 1e-6 && Math.abs(at(i + 8)[c] - v) < 1e-6)));
  const h = 1e-3;
  const bend = (b) => (at(b + h)[0] - 2 * at(b)[0] + at(b - h)[0]) / h / h;
  for (let b = 0; b < 4; b += 0.01) assert.ok(Math.abs(bend(b + 0.01) - bend(b)) < 0.4, `a corner at ${b}`);
});

test('every move is whole: it fits the bar, one foot steps at a time, off the leg that rests', () => {
  assert.ok(STEPS.length >= 10 && ARMS.length >= 14);
  assert.equal(new Set([...STEPS, ...ARMS].map((m) => m.name)).size, STEPS.length + ARMS.length);
  for (const { name, beats, curves, feet, fit } of [...STEPS, ...ARMS]) {
    assert.equal(8 % beats, 0, name);
    assert.ok(fit[0] < fit[1], name);
    for (const curve of Object.values(curves)) {
      const out = new Array(4).fill(0);
      curve.add(out, 0, 1.3, 1, 1);
      assert.ok(out.every(Number.isFinite), name);
    }
    if (!feet) continue;
    assert.equal(beats % feet.length, 0, name);
    feet.forEach((now, i) => {
      const before = feet[(i + feet.length - 1) % feet.length];
      const [left, right] = [0, 2].map((k) => Math.hypot(now[k] - before[k], now[k + 1] - before[k + 1]));
      assert.ok(Math.min(left, right) < 0.045, `${name}: both feet at ${i}`);
      const load = [0];
      curves.load.add(load, 0, i - 1, 1, 1);
      if (left > 0.045) assert.ok(load[0] > 0.6, `${name}: a step off the leg she stands on, at ${i}`);
      if (right > 0.045) assert.ok(load[0] < 0.4, `${name}: a step off the leg she stands on, at ${i}`);
    });
  }
});

test('one pair of directions is turned onto another, whichever they are', () => {
  const noise = dice(9);
  const pair = () => {
    const a = [noise() - 0.5, noise() - 0.5, noise() - 0.5];
    const b = [noise() - 0.5, noise() - 0.5, noise() - 0.5];
    const long = Math.hypot(...a);
    const one = a.map((v) => v / long);
    const rest = add(b, one, -dot(b, one));
    return [one, rest.map((v) => v / Math.hypot(...rest))];
  };
  for (let i = 0; i < 300; i++) {
    const [[a, b], [c, d]] = [pair(), pair()];
    const q = framed(a, b, c, d);
    assert.ok(Math.hypot(...sub(turn.apply(q, 0, a), c)) < 1e-6 && Math.hypot(...sub(turn.apply(q, 0, b), d)) < 1e-6);
  }
});

test('her breath never jumps, however long she has danced and however the music changes', () => {
  const breath = createBreath();
  const noise = dice(8);
  let last = null;
  for (let i = 0; i < 60 * 3600; i++) {
    const now = breath(1 / 60, noise());
    if (last !== null) assert.ok(Math.abs(now - last) < 0.045, `a jump of ${now - last} after ${i / 60} s`);
    last = now;
  }
});

// ── her looks ───────────────────────────────────────────────────────────────

test('her hair is brown, blonde or red, whichever suits the dress, and never like it', () => {
  const had = new Set();
  for (let hue = 0; hue < 360; hue += 3) {
    const { name, dress, hair } = wardrobe(tone([200, 60, 60], { L: 0.6, C: 0.12, turn: hue }));
    had.add(name);
    assert.deepEqual(hair, HAIR[name].map((c) => c.map((v) => v / 255)));
    const [cloth, strand] = [dress, hair[2]].map((c) => rgbToOklch(c.map((v) => v * 255)));
    const apart = Math.abs(((strand[2] - cloth[2] + 540) % 360) - 180);
    assert.ok(apart > 40 || Math.abs(strand[0] - cloth[0]) > 0.2 || cloth[1] - strand[1] > 0.045, `${name} is like the dress at ${cloth[2]}`);
  }
  assert.deepEqual([...had].sort(), ['blonde', 'brown', 'red']);
  assert.ok(wardrobe([120, 120, 120]).name in HAIR);
});

test('a colour gets all the way to the next one', () => {
  let c = [0.2, 0.4, 0.9];
  for (let i = 0; i < 60 * 8; i++) c = toward(c, [0.25, 0.41, 0], 1 / 42);
  [0.25, 0.41, 0].forEach((v, k) => assert.ok(Math.abs(c[k] - v) < 0.01, `${c}`));
});

test('she has shoes, hair to tie, and a face that can blink', () => {
  const kinds = new Set(Array.from({ length: body.count }, (_, i) => body.kinds(i)));
  assert.deepEqual([...kinds].sort(), [0, 1, 2, 3, 4, 5]);
  assert.ok(body.bones.filter((b) => b.name.startsWith('tail')).length > 2);
  assert.ok(body.blinks.some((v, i) => i % 4 < 3 && Math.abs(v) > 1000));
});

// ── the window ──────────────────────────────────────────────────────────────

test('she is whole in any window, and beside or above the words', () => {
  for (const [w, h] of [[1920, 1080], [3440, 1440], [1280, 800], [640, 360], [960, 1080], [700, 1000], [480, 900]]) {
    const { beside, view } = arrange(w, h);
    const name = `${w}x${h}`;
    const { eye, lens } = view;
    const across = (x) => (x * lens[0] + lens[2] + 1) / 2;
    const upward = (y) => ((y - eye[1]) * lens[1] + lens[3] + 1) / 2;
    assert.ok(upward(0) > 0.05 && upward(1.62) < 0.95, `${name}: ${upward(0)} ${upward(1.62)}`);
    assert.ok(across(0.7) < 1 && across(-0.7) > 0, `${name}: cut off`);
    // The words end 7 + 34 % across (style.css), or stand below her feet.
    if (beside) assert.ok(across(-0.45) > 0.41, `${name}: over the words`);
    else assert.ok(upward(0) > 0.22, `${name}: over the words`);
  }
});
