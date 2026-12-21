// The dancer scene: a woman on a dark stage who dances to whatever is playing. The music is a
// wall of light behind her, and that is what she is lit by.
//   pulse.js   the ear: beat, tempo, energy        groove.js  her own beat, a moment behind it
//   moves.js   the moves she knows                 dance.js   how they flow into each other
//   poise.js   the pose on her bones: legs that reach her feet, arms that go round her, the ponytail
//   dress.js   the skirt                           stage.js   draws it all
//   her/       her body, made by tools/dancer from open data
import { approach } from '../../../renderer/motion.js';
import { curvePoints } from '../../../renderer/curve.js';
import { css } from '../../../renderer/paint.js';
import { rgbToOklch, tone } from '../../../renderer/palette.js';
import { createCoverScene } from '../../../renderer/cover.js';
import ridge from '../full/ridge.js';
import { readBody } from './bones.js';
import { createDance } from './dance.js';
import { createDress } from './dress.js';
import { createPoise } from './poise.js';
import { createPulse } from './pulse.js';
import { WAVE, createStage } from './stage.js';

const EYE = 1.0; // metres above the floor
const AWAY = 6.2;
const DYE_MS = 700;

const mix = (a, b, t) => a + (b - a) * t;
const linear = (rgb) => rgb.map((v) => (v / 255) ** 2.2);
const mean = (bands, from, to) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += bands[i];
  return sum / (to - from);
};

// What the engine hears and shows, for the scene to draw: the canvases stay empty.
let view = null;
let plain = false; // no WebGL 2: the words over the cover's colours, with the usual curve
const visualizer = {
  bandsPerChannel: 48,
  draw(ctx, now) {
    view = now;
    if (plain) ridge.draw(ctx, now);
  },
  drawGlow(...glow) {
    if (plain) ridge.drawGlow(...glow);
  },
};

// Her hair, from its shadows to where it shines. Blonde is how it was painted (tools/dancer/body.py).
export const HAIR = {
  blonde: [[150, 98, 52], [214, 160, 92], [243, 206, 138], [255, 236, 186]],
  brown: [[56, 32, 22], [96, 59, 39], [134, 88, 58], [176, 126, 88]],
  red: [[104, 34, 20], [162, 60, 30], [202, 92, 48], [236, 144, 88]],
};
// Which of them goes with a dress, by its hue, up to the hue named. Never the one it is like.
const SUITS = [
  [10, 'brown'], // pink
  [95, 'blonde'], // red, orange: brown is too like an orange dress
  [120, 'brown'], // yellow
  [215, 'red'], // green, teal
  [335, 'blonde'], // blue, violet
  [360, 'brown'], // pink
];

// What she wears to a song: a dress of its first colour, and the hair that suits it. 0 to 1.
export function wardrobe(rgb) {
  const dress = tone(rgb, { L: 0.53, C: 0.15 });
  const [, chroma, hue] = rgbToOklch(dress);
  const name = chroma < 0.03 ? 'red' : SUITS.find(([to]) => hue <= to)[1]; // to grey, some colour
  const part = (c) => c.map((v) => v / 255);
  return { name, dress: part(dress), hair: HAIR[name].map(part) };
}

// One colour on its way to another, mixed as light. Not in whole steps: it would stop before the end.
export const toward = (from, to, t) => from.map((v, k) => (v ** 2.2 + (to[k] ** 2.2 - v ** 2.2) * t) ** (1 / 2.2));

// Where she stands in the window, and the words beside or below her.
export function arrange(width, height) {
  const aspect = width / height;
  const beside = aspect > 1.2;
  // How much of the stage is seen, in metres from the bottom edge to the top one.
  let tall = beside ? 2.3 : 2.95;
  const across = beside ? 1.5 : 1.75; // at least this much is there for her
  const room = beside ? aspect * 0.56 : aspect;
  tall = Math.max(tall, across / room);
  const lens = [2 / (tall * aspect), 2 / tall, 0, 0];
  lens[2] = beside ? 0.34 : 0;
  // Her feet stand a little above the window's edge, or above the words.
  const foot = beside ? 0.105 : 0.29;
  lens[3] = foot * 2 - 1 + EYE * lens[1];
  return { beside, view: { eye: [0, EYE, AWAY], lens }, tall };
}

function createScene({ scene, backdrop, cover, reducedMotion: calm }) {
  const { style } = document.body;
  const pictures = createCoverScene({ backdrop, cover, reducedMotion: calm });
  const text = document.querySelector('.now .text');
  const pulse = createPulse();
  let parts = null; // she, once she has been loaded
  let place = arrange(innerWidth, innerHeight);
  let playing = false;
  let song = null;
  let colors = null; // of the song, and what is shown of them on the way there
  let shown = null;
  let wears = null;
  let awake = 0;
  let follow = 0;
  let time = 0;
  const breath = createBreath();
  let last = null;
  const lamps = [0, 0, 0];
  const wave = new Float32Array(WAVE * 4);

  function resize() {
    place = arrange(innerWidth, innerHeight);
    document.body.classList.toggle('is-below', !place.beside);
    parts?.stage.resize(place.view);
  }
  resize();
  addEventListener('resize', resize);

  async function enter() {
    const body = readBody(await (await fetch(new URL('her/body.bin', import.meta.url))).arrayBuffer());
    const poise = createPoise(body);
    const dress = createDress(body, poise);
    const stage = await createStage(scene, body, dress);
    if (!stage) {
      plain = true;
      document.body.classList.add('is-plain');
      return;
    }
    parts = { stage, poise, dress, dance: createDance({ calm }) };
    stage.resize(place.view);
    stage.canvas.classList.add('is-lit');
  }
  enter().catch((err) => console.error(`the dancer could not come: ${err.message}`));

  // Her eyes shut for an instant, every few seconds.
  let shut = 2;
  function blink(seconds) {
    shut -= seconds;
    if (shut < -0.17) shut = 1.8 + 4 * Math.random();
    return shut < 0 ? Math.sin((Math.PI * -shut) / 0.17) ** 0.7 : 0;
  }

  // The curve of the `full` style, as light: bass behind her, treble at the window's edges.
  function shape(dt) {
    let pts = curvePoints(view.left, view.right, 1).map(([, v]) => v);
    // No corners: every band leans on its neighbours.
    for (let round = 0; round < 2; round++) pts = pts.map((v, i) => ((pts[i - 1] ?? v) + 2 * v + (pts[i + 1] ?? v)) / 4);
    const last = pts.length - 1;
    for (let i = 0; i < WAVE; i++) {
      const x = (i / (WAVE - 1)) * last;
      const k = Math.min(last - 1, Math.floor(x));
      const f = x - k;
      const at = (j) => pts[Math.min(last, Math.max(0, j))];
      const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
      const v = ((1 - f) ** 3 * a + (3 * f ** 3 - 6 * f ** 2 + 4) * b + (-3 * f ** 3 + 3 * f ** 2 + 3 * f + 1) * c + f ** 3 * d) / 6;
      wave[i * 4] = approach(wave[i * 4], Math.max(0, v) ** 0.85, dt, 25, 60);
    }
    // The texture runs across the window; the bass has to be where she is.
    const mid = 0.5 + place.view.lens[2] / 2;
    const out = new Float32Array(WAVE * 4);
    for (let i = 0; i < WAVE; i++) {
      const x = i / (WAVE - 1);
      const u = (x < mid ? (0.5 * x) / mid : 0.5 + (0.5 * (x - mid)) / (1 - mid)) * (WAVE - 1);
      const k = Math.min(WAVE - 2, Math.floor(u));
      out[i * 4] = mix(wave[k * 4], wave[k * 4 + 4], u - k);
    }
    return out;
  }

  function quiet() {
    const words = text.getBoundingClientRect();
    const picture = cover.childElementCount ? cover.getBoundingClientRect() : words;
    const [l, r] = [Math.min(words.left, picture.left), Math.max(words.right, picture.right)];
    const [t, b] = [Math.min(words.top, picture.top), Math.max(words.bottom, picture.bottom)];
    return [l / innerWidth, 1 - b / innerHeight, r / innerWidth, 1 - t / innerHeight];
  }

  return {
    show(image, palette) {
      pictures.show(image, palette);
      colors = palette;
      shown ??= palette;
      style.setProperty('--accent', css(palette[0]));
    },

    song(now) {
      playing = now.playing;
      const title = now.empty ? null : `${now.title}\n${now.meta}`;
      if (title === song) return;
      if (song !== null && title !== null) parts?.dance.spin();
      song = title;
      pulse.forget();
    },

    frame(now) {
      const dt = last === null ? 16 : Math.min(100, now - last);
      last = now;
      if (!parts || !view || !shown) return;
      const seconds = dt / 1000;
      time += seconds;
      const { left, right } = view;
      pulse.hear(left, right, dt);
      const dancing = playing && !(pulse.silent && awake < 0.5);
      awake = approach(awake, dancing ? 1 : 0, dt, 600, 900);
      const dyed = 1 - Math.exp(-dt / DYE_MS);
      shown = shown.map((c, i) => toward(c, colors[i], dyed));
      const next = wardrobe(colors[0]);
      wears = [next.dress, ...next.hair].map((c, i) => (wears ? toward(wears[i], c, dyed) : c));

      const { stage, poise, dress, dance } = parts;
      const pose = dance.step(pulse, dancing, seconds);

      poise.place(pose, { breath: breath(seconds, awake * pulse.energy), time }, seconds);

      const hips = poise.at[0];
      follow = approach(follow, hips[0], dt, 700, 700);
      const cloth = dress.move(seconds);

      // The wall is brightest where the music is, and so are her edges.
      const levels = [mean(left, 10, 40), (mean(left, 0, 10) + mean(right, 0, 10)) / 2, mean(right, 10, 40)];
      levels.forEach((v, i) => (lamps[i] = approach(lamps[i], v, dt, 45, 260)));
      const tint = shown.map(linear);
      const back = [tint[1], tint[0], tint[2]].map((c, i) => c.map((v) => mix(v, 0.6, 0.15) * (mix(0.5, 0.85, awake) + (i === 1 ? 2.2 : 3.2) * lamps[i]) * (i === 1 ? 0.9 : 1.9)));
      const warm = [1, 0.9, 0.8];
      const brightest = Math.max(...tint[0], 1e-3);
      const view3 = { eye: [follow * 0.75, EYE, AWAY], lens: place.view.lens };
      stage.draw({
        view: view3,
        bones: poise.skin,
        cloth,
        blink: blink(seconds),
        wave: shape(dt),
        light: {
          key: warm.map((v) => v * mix(0.75, 1.2, awake)),
          keyAt: [hips[0] - 1.9, 3.3, hips[2] + 3.0],
          back,
          // The room's colour lies on hers, a little; without music she stands in less light.
          mood: tint[0].map((v) => mix(1, 0.75 + 0.5 * (v / brightest), 0.22) * mix(0.72, 0.98, awake)),
          wall: 3.4,
          tall: place.beside ? 0.52 : 0.36,
          glow: mix(0.55, 1, awake),
          pool: mix(0.5, 1, awake),
        },
        she: [hips[0], 0, hips[2]],
        tint,
        dye: wears[0],
        hair: wears.slice(1),
        quiet: quiet(),
        time,
      });
    },
  };
}

// In and out, -1 to 1: slowly at rest, quicker the more she does. It adds up, so that a new pace
// changes how she breathes on, never where in a breath she is.
export function createBreath() {
  let turned = 0;
  return (seconds, effort) => {
    turned = (turned + seconds / mix(4.4, 2.6, effort)) % 1;
    return Math.sin(turned * 2 * Math.PI);
  };
}

export default {
  about: 'a woman who dances to your music, lit by it',
  visualizer,
  colors: 'cover',
  createScene,
};
