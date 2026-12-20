// The cat scene: the `full` style in soft daylight, with a brown cat on its curve.
// ear.js finds the spikes, feelings.js what they do to the cat, romp.js what it does
// about them, body.js how it moves. ridge.js is the curve, face.js and paint.js draw.
import { createCoverScene, crossfadeIn } from '../../../renderer/cover.js';
import { approach } from '../../../renderer/motion.js';
import { css } from '../../../renderer/paint.js';
import { LEG } from './body.js';
import { createEar } from './ear.js';
import { createFace } from './face.js';
import { paintCat, paintZ } from './paint.js';
import { createRidge } from './ridge.js';
import { createRomp } from './romp.js';
import { wall } from './shades.js';

const SIZE = { high: 0.122, wide: 0.13 }; // half a cat, in parts of the window
const TALL = 1.85; // from its belly to its ears, in cats
const PUFF = { startled: 0.8, hit: 0.8, cross: 1, scared: 0.45 }; // its tail
const RAISE = { asleep: 0, dozing: 0, bothered: 0.1, content: 0.6, relieved: 0.5, watchful: 0.4, startled: 1, scared: 0.45, cross: 0.9, hit: 0.8 };
const Z_MS = 3400;
const WALL = 64;

const ridge = createRidge();

// The wall: two pools of soft colour, stretched from a tiny canvas like the covers'.
function paintWall(palette) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = WALL;
  const ctx = canvas.getContext('2d');
  const { base, pools } = wall(palette);
  ctx.fillStyle = css(base);
  ctx.fillRect(0, 0, WALL, WALL);
  for (const [colour, x, y] of [[pools[0], 0.15, 0.2], [pools[1], 0.88, 0.8]]) {
    const g = ctx.createRadialGradient(x * WALL, y * WALL, 0, x * WALL, y * WALL, WALL * 0.75);
    g.addColorStop(0, css(colour));
    g.addColorStop(1, css(colour, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WALL, WALL);
  }
  return canvas;
}

function createScene(stage) {
  const { backdrop, spectrum, reducedMotion } = stage;
  // The cover comes into focus as in `full`; its dark backdrop is not wanted here.
  const covers = createCoverScene({ ...stage, backdrop: document.createElement('div') });
  const ctx = spectrum.getContext('2d');
  const text = document.querySelector('.text');
  const ear = createEar();
  const romp = createRomp({ calm: reducedMotion });
  const { body, feelings, look } = romp;
  const face = createFace();
  let zs = [];
  let nextZ = 0;
  let playing = false;
  let title;
  let last = null;
  let raise = 0;
  let puff = 0;

  return {
    show(image, palette) {
      covers.show(image, palette);
      crossfadeIn(backdrop, paintWall(palette));
    },

    song(now) {
      playing = now.playing;
      const next = now.empty ? null : now.title;
      if (next === title) return;
      if (title !== undefined && playing) romp.startle();
      title = next;
      ear.forget();
    },

    frame(now, sound) {
      const dt = last === null ? 16 : Math.min(100, now - last);
      last = now;
      covers.frame(now, sound);
      const { width: w, height: h } = spectrum;
      const s = Math.min(SIZE.high * h, SIZE.wide * w);
      const spike = ear.hear(ridge.bands.left, ridge.bands.right, dt);
      const words = (text.getBoundingClientRect().bottom / innerHeight) * h;

      const ceiling = (h - words) / s - TALL; // it stays below the words

      romp.step(dt, {
        playing,
        storm: ear.storm,
        spike,
        floor: (x) => (ridge.at((x * s) / w) * h) / s,
        width: w / s,
        ceiling,
      });
      ridge.cat.x = (body.x * s) / w;
      ridge.cat.half = (1.2 * s) / w;
      ridge.cat.top = ((ceiling - LEG) * s) / h;
      ridge.cat.weight = approach(ridge.cat.weight, body.airborne ? 0 : 1, dt, 60, 90);

      const { mood } = feelings;
      raise = approach(raise, RAISE[mood], dt, 180, 420);
      puff = approach(puff, PUFF[mood] ?? 0, dt, 70, 700);
      const toX = (x) => x * s;
      const toY = (y) => h - y * s;
      const asleep = mood === 'asleep';
      paintCat(ctx, {
        body,
        face: face.step(mood, dt),
        look,
        breath: asleep ? 0.02 * Math.sin(now / 850) : 0.009 * Math.sin(now / (560 - 260 * feelings.nerves)),
        raise,
        puff,
        s,
        toX,
        toY,
      });

      if (asleep && now > nextZ) {
        zs.push({ born: now, x: body.x + body.facing * 0.95, y: body.y + 1.45 });
        nextZ = now + 1900;
      }
      zs = zs.filter((z) => now - z.born < Z_MS);
      for (const z of zs) {
        const age = (now - z.born) / Z_MS;
        paintZ(ctx, toX(z.x + body.facing * 0.3 * age + 0.06 * Math.sin(age * 6)), toY(z.y + 0.75 * age), (0.06 + 0.06 * age) * s, age);
      }
    },
  };
}

export default {
  about: 'a brown cat on the curve, its mood set by the spikes',
  visualizer: ridge.visualizer,
  colors: 'beige',
  createScene,
};
