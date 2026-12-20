import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBody, spring } from '../src/looks/styles/cat/body.js';
import { createEar } from '../src/looks/styles/cat/ear.js';
import { FACES, createFace } from '../src/looks/styles/cat/face.js';
import { createFeelings } from '../src/looks/styles/cat/feelings.js';
import { createRidge } from '../src/looks/styles/cat/ridge.js';
import { createRomp } from '../src/looks/styles/cat/romp.js';
import { INK, quiet, ridgeShades, together, wall } from '../src/looks/styles/cat/shades.js';
import beige from '../src/looks/colors/beige.js';
import blush from '../src/looks/colors/blush.js';
import sage from '../src/looks/colors/sage.js';
import { mixRgb } from '../src/renderer/motion.js';
import { rgbToOklch } from '../src/renderer/palette.js';

const BANDS = 48;
const DT = 1000 / 60;

// A few notes with air around them, and a beat under a full spectrum.
const nocturne = (t) => {
  const bands = new Float32Array(BANDS).fill(0.05);
  const note = 18 + (Math.floor(t / 1400) % 5);
  for (const i of [-1, 0, 1]) bands[note + i] += 0.3 * Math.min(1, (t % 1400) / 50) * Math.exp(-(t % 1400) / 500);
  return bands;
};
const techno = (t) => {
  const beat = Math.exp(-(t % 460) / 130);
  return new Float32Array(BANDS).map((_, i) => 0.2 + (i < 10 ? 0.6 : 0.3) * beat);
};
// The same with loud and soft hits, as a drummer plays.
const drums = (t) => {
  const hit = [1, 0.45, 0.75, 0.35][Math.floor(t / 460) % 4] * Math.exp(-(t % 460) / 130);
  return new Float32Array(BANDS).map((_, i) => 0.2 + (i < 10 ? 0.6 : 0.3) * hit);
};
const chord = () => new Float32Array(BANDS).fill(0.5);

function listen(ear, song, ms) {
  const spikes = [];
  for (let t = 0; t < ms; t += DT) {
    const spike = ear.hear(song(t), song(t), DT);
    if (spike) spikes.push(spike);
  }
  return spikes;
}

test('the ear hears every beat as one spike, and none in a held chord', () => {
  const beats = listen(createEar(), techno, 9200);
  assert.ok(Math.abs(beats.length - 20) <= 1, `${beats.length} spikes`);
  assert.ok(listen(createEar(), chord, 5000).length <= 1);
});

test('spikes are big under a beat and small in a nocturne, and so is the storm', () => {
  const loud = createEar();
  const soft = createEar();
  const size = (spikes) => spikes.reduce((sum, s) => sum + s.size, 0) / spikes.length;
  assert.ok(size(listen(loud, techno, 8000)) > 0.6);
  assert.ok(size(listen(soft, nocturne, 8000)) < 0.35);
  assert.ok(loud.storm > 0.15 && soft.storm < 0.05, `${loud.storm} ${soft.storm}`);
});

test('a spike is found where it is', () => {
  const ear = createEar();
  const quietly = new Float32Array(BANDS).fill(0.1);
  const high = quietly.map((v, i) => (i > 36 ? 0.9 : v));
  for (let t = 0; t < 1000; t += DT) ear.hear(quietly, quietly, DT);
  let spike = null;
  for (let t = 0; t < 200; t += DT) spike ??= ear.hear(quietly, high, DT);
  assert.ok(spike.x > 0.85, String(spike.x)); // the right channel's treble
});

// Feeds the cat a song, with the real curve under it. A window 10 cats wide.
const WIDTH = 10;
const HEIGHT = 8.9; // a window, in cats
const CEILING = 3.2;
function live(song, ms, { calm = false, romp = createRomp({ calm, random: seeded() }), playing = true, each = () => {} } = {}) {
  const ear = createEar();
  const ridge = createRidge();
  const moods = {};
  let throws = 0;
  let flying = false;
  const floor = (x) => ridge.at(x / WIDTH) * HEIGHT;
  for (let t = 0; t < ms; t += DT) {
    ridge.move({ left: song(t), right: song(t), dt: DT });
    const spike = ear.hear(song(t), song(t), DT);
    romp.step(DT, { playing, storm: ear.storm, spike, floor, width: WIDTH, ceiling: CEILING });
    ridge.cat = { x: romp.body.x / WIDTH, half: 1.2 / WIDTH, weight: romp.body.airborne ? 0 : 1, top: (CEILING - 0.2) / HEIGHT };
    if (romp.body.airborne && !flying) throws++;
    flying = romp.body.airborne;
    moods[romp.feelings.mood] = (moods[romp.feelings.mood] ?? 0) + DT;
    each(romp, floor);
  }
  return { romp, throws, moods };
}
function seeded(seed = 7) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

test('a gentle song bothers the cat: it lies there and is never thrown', () => {
  const { throws, moods, romp } = live(nocturne, 20000);
  assert.equal(throws, 0);
  assert.ok(moods.bothered > 12000, JSON.stringify(moods));
  assert.ok(romp.body.lying > 0.9);
});

test('a beat frightens it, throws it and costs it its temper', () => {
  const { throws, moods } = live(drums, 40000, {
    each: ({ body }) => {
      assert.ok(body.x >= 1.4 && body.x <= WIDTH - 1.4, `left the window at ${body.x}`);
      assert.ok(body.y <= CEILING + 0.1, `flew into the words at ${body.y}`);
    },
  });
  assert.ok(throws >= 12 && throws <= 45, `${throws} throws`);
  for (const mood of ['scared', 'cross', 'hit']) assert.ok(moods[mood] > 400, `${mood} ${moods[mood]}`);
});

test('it gets used to an even beat that leaves it alone: wary, then startled and scared by big ones', () => {
  const feelings = createFeelings();
  const beats = (size, count) => {
    for (let i = 0; i < count; i++) {
      feelings.spike(size);
      for (let t = 0; t < 460; t += DT) feelings.step(DT, { playing: true, storm: 0.2, flying: null });
    }
    return feelings.mood;
  };
  assert.equal(beats(0.4, 25), 'watchful');
  assert.equal(beats(1, 1), 'startled');
  assert.equal(beats(1, 5), 'scared');
});

test('after the storm it is relieved, then bothered again', () => {
  const { romp } = live(techno, 15000);
  const { moods, throws } = live(nocturne, 25000, { romp });
  assert.ok(moods.relieved > 2000, JSON.stringify(moods));
  assert.ok(romp.feelings.mood === 'bothered' || romp.feelings.mood === 'dozing', romp.feelings.mood);
  assert.ok(throws <= 2);
});

test('it runs from where it was thrown', () => {
  let apart = 0;
  let count = 0;
  let from = null;
  let before = false;
  live(techno, 40000, {
    each: ({ body }) => {
      if (body.airborne && !before) from = body.x;
      if (!body.airborne && from !== null && body.standing > 0.6) {
        apart += Math.abs(body.x - from);
        count++;
        from = null;
      }
      before = body.airborne;
    },
  });
  assert.ok(apart / count > 0.8, `${apart / count} cats away`);
});

test('a pause puts it to sleep, and a spike far bigger than the others startles it', () => {
  const { romp } = live(chord, 4000, { playing: false });
  assert.equal(romp.feelings.mood, 'asleep');
  const feelings = createFeelings();
  const step = (ms) => {
    for (let t = 0; t < ms; t += DT) feelings.step(DT, { playing: true, storm: 0.03, flying: null });
    return feelings.mood;
  };
  step(1000);
  feelings.spike(0.15);
  assert.equal(step(100), 'bothered');
  feelings.spike(0.9);
  assert.equal(step(100), 'startled');
  assert.equal(step(1500), 'bothered');
});

test('its feet do not slide: one that stands stays where it is', () => {
  const body = createBody();
  const want = { floor: () => 1, width: WIDTH, lie: 0, look: { x: 0, y: 0 }, ears: 0, tail: { raise: 0, swing: 0, beat: 1 } };
  let before = null;
  let steps = 0;
  for (let t = 0; t < 4000; t += DT) {
    body.step(DT, { ...want, pace: 0.8 });
    body.feet.forEach((foot, i) => {
      if (before && before[i].t >= 1 && foot.t >= 1) assert.ok(Math.abs(foot.x - before[i].x) < 0.06);
      if (before && before[i].t >= 1 && foot.t < 1) steps++;
    });
    const up = body.feet.filter((foot) => foot.t < 0.7).length;
    assert.ok(up <= 2, `${up} feet in the air`);
    before = body.feet.map((foot) => ({ ...foot }));
  }
  assert.ok(steps > 20, `${steps} steps`);
  assert.ok(body.x > WIDTH / 2 + 2);
});

test('the body rides smoothly over a jittery curve, and settles', () => {
  const body = createBody();
  const want = { width: WIDTH, lie: 0, pace: 0, look: { x: 0, y: 0 }, ears: 0, tail: { raise: 0, swing: 0, beat: 1 } };
  let jitter = 0;
  for (let t = 0; t < 3000; t += DT) {
    const shake = Math.round(t / DT) % 2 ? 0.2 : -0.2;
    const y = body.y;
    body.step(DT, { ...want, floor: () => 1 + shake });
    if (t > 500) jitter = Math.max(jitter, Math.abs(body.y - y));
  }
  assert.ok(jitter < 0.05, String(jitter));
  const swing = spring(1);
  for (let i = 0; i < 400; i++) swing.step(0, 1 / 120, 3, 0.6);
  assert.ok(Math.abs(swing.value) < 0.001);
});

test('reduced motion: it is never thrown, tilted or ducked', () => {
  const { throws } = live(techno, 15000, { calm: true, each: ({ body }) => assert.ok(Math.abs(body.tilt) < 1e-6) });
  assert.equal(throws, 0);
});

test('the curve is the bands, and gives way only under the cat', () => {
  const ridge = createRidge();
  const bands = new Float32Array(BANDS).map((_, i) => (i % 8 === 0 ? 0.9 : 0.2));
  const peaks = (from, to) => {
    let most = 0;
    for (let x = from; x < to; x += 0.002) most = Math.max(most, ridge.at(x));
    return most;
  };
  ridge.cat = { x: 0.3, half: 0.1, weight: 0 };
  ridge.move({ left: bands, right: bands, dt: DT });
  const free = [peaks(0.22, 0.38), peaks(0.6, 0.9)];
  ridge.cat.weight = 1;
  for (let i = 0; i < 60; i++) ridge.move({ left: bands, right: bands, dt: DT });
  assert.ok(peaks(0.22, 0.38) < free[0] * 0.75);
  assert.equal(peaks(0.6, 0.9), free[1]);
  ridge.move({ left: bands.map(() => 0), right: bands.map(() => 0), dt: DT });
  assert.ok(ridge.at(0.8) < 0.04); // at once, as in `full`
});

test('one face turns into another instead of jumping', () => {
  const face = createFace();
  let before = face.step('content', 400, () => 1);
  for (let i = 0; i < 10; i++) {
    const now = face.step('bothered', DT, () => 1);
    assert.ok(Math.abs(now.smile - before.smile) < 0.35);
    before = now;
  }
  assert.ok(before.smile < 0.3 && before.smile > FACES.bothered.smile);
});

const COLOURS = [...beige.palette(), ...blush.palette(), ...sage.palette(), [255, 46, 147], [157, 92, 255], [45, 226, 255], [65, 105, 225], [138, 43, 226], [218, 112, 214], [128, 128, 128], [255, 240, 80]];

test('no colour is purple or loud, whatever the song or flag brings', () => {
  for (const colour of COLOURS) {
    const { fill, edge } = ridgeShades([colour, colour, colour]);
    const { base, pools } = wall([colour, colour, colour]);
    for (const shade of [fill[0], edge[0], base, pools[0]]) {
      const [, chroma, hue] = rgbToOklch(shade);
      assert.ok(chroma < 0.09, `${colour} → ${shade}`);
      if (chroma > 0.012) assert.ok(hue < 275 || hue > 350, `${colour} → ${shade}, hue ${hue}`);
    }
  }
  assert.deepEqual(quiet([128, 128, 128], 0.7, 0.1).every((v, _, all) => v === all[0]), true);
});

test('nor is any blend of two of them', () => {
  for (const a of COLOURS) {
    for (const b of COLOURS) {
      const { fill } = ridgeShades([a, b, b]);
      const [, chroma, hue] = rgbToOklch(mixRgb(fill[0], fill[1], 0.5));
      if (chroma > 0.02) assert.ok(hue < 285 || hue > 345, `${a} with ${b}: hue ${hue}`);
    }
  }
  assert.deepEqual(together([[230, 120, 120], [120, 200, 120]])[1], [120, 200, 120]);
});

test('the words are legible on every wall', () => {
  const light = (rgb) =>
    rgb
      .map((c) => c / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ink = [1, 3, 5].map((i) => parseInt(INK.slice(i, i + 2), 16));
  for (const colour of COLOURS) {
    for (const back of wall([colour, colour, colour]).pools) {
      const soft = ink.map((c, i) => c * 0.85 + back[i] * 0.15); // the artist and the times
      assert.ok((light(back) + 0.05) / (light(soft) + 0.05) > 4.5, String(colour));
    }
  }
});
