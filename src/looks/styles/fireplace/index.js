// The fireplace scene: a brick hearth on a winter evening, the cover in a frame on the
// mantel, two candles that burn down with the song, and the music in a curtain of fairy
// lights on the wall.
//   room.js    where things are              turn.js    from one song to the next
//   lights.js  the music, wire by wire       words.js   the old words, until the new ones
//   fire.js    the fire and its embers       *.glsl.js  the room and the fire, as shaders
//   room/      the room, rendered once for every light in it (tools/fireplace)
import { createCoverScene } from '../../../renderer/cover.js';
import { program, texture, upload } from '../../../renderer/gl.js';
import { approach } from '../../../renderer/motion.js';
import { SWAP_MS, createFire } from './fire.js';
import lights, { curtain, spread } from './lights.js';
import { BULB_FRAGMENT, BULB_VERTEX, ROOM_FRAGMENT } from './room.glsl.js';
import { CANDLE, PARTS, PICTURES, VIEW, bulbs, clamp01, room } from './room.js';
import { createTurn } from './turn.js';
import { createWords } from './words.js';

const MOST_PIXELS = 1920 * 1200; // drawn smaller and stretched beyond this
const RESIZE_MS = 150;
const CATCH_MS = 120; // from when the old cover catches fire until you see it
const COVER = 640;
const CANDLE_MS = 900;
const SETTLE_MS = 900; // between playing and paused
const LAYERS = ['fireL', 'fireR', 'candles', 'fairy', 'night', 'mask'];
const HEAT = { banked: 0.5, quiet: 0.94, loud: 1.22 };
const LIGHTS = { candles: 0.75, curtain: 0.42, night: 0.8 };
const BULBS = { playing: { lit: 1, unlit: 0.035 }, paused: { lit: 0.42, unlit: 0.03 } };

const mix = (a, b, t) => a + (b - a) * t;

// As light, its strongest channel at 1, and never as hard as a screen's pure colours.
function lampColour(rgb) {
  const light = rgb.map((v) => (v / 255) ** 2.2);
  const most = Math.max(...light, 1e-3);
  return light.map((v) => mix(v / most, 1, 0.06));
}

async function load(name) {
  const image = new Image();
  image.src = new URL(`room/${name}.webp`, import.meta.url);
  await image.decode();
  return image;
}

function createScene(stage) {
  const { scene, reducedMotion: calm } = stage;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'room' });
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl?.getExtension('EXT_color_buffer_float')) return createCoverScene(stage);
  document.body.classList.add('is-home');
  scene.append(canvas);

  const words = createWords(scene, { swapMs: calm ? 0 : SWAP_MS });
  const turn = createTurn({ holdMs: SWAP_MS - CATCH_MS, calm });
  const points = new Float32Array(bulbs().flat());
  const cover = Object.assign(document.createElement('canvas'), { width: COVER, height: COVER });

  let pictures = null; // the rendered room, once it has loaded
  let kit = null; // everything that lives on the graphics card
  let place = room(innerWidth, innerHeight);
  let hangs = 0; // 1 a cover, 0 the wreath
  let hung = 0; // and what hung there before
  let last = { image: null, before: null }; // to put back after the card was reset
  let title;
  let playing = false;
  let awake = 0; // 0 paused … 1 playing
  let left = 1; // of the song
  let candle = 1;
  let time = 0;
  let then = null;

  function paintCover(to, image) {
    if (!image) return;
    const size = Math.min(image.naturalWidth, image.naturalHeight);
    const ctx = cover.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, (image.naturalWidth - size) / 2, (image.naturalHeight - size) / 2, size, size, 0, 0, COVER, COVER);
    upload(gl, to, cover, { mips: true });
  }

  function build() {
    kit = {
      fire: createFire(gl, { calm }),
      room: program(gl, 'room', ROOM_FRAGMENT),
      bulbs: program(gl, 'bulbs', BULB_FRAGMENT, BULB_VERTEX),
      plain: gl.createVertexArray(),
      points: gl.createVertexArray(),
      layers: Object.fromEntries([...LAYERS, 'wreath', 'candle'].map((name) => [name, texture(gl, { mips: true })])),
      stands: texture(gl, { mips: true }),
      stood: texture(gl, { mips: true }),
      picture: null,
    };
    gl.bindVertexArray(kit.points);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    paintCover(kit.stands, last.image);
    paintCover(kit.stood, last.before);
    furnish();
    resize();
  }

  // Puts the rendered room on the card, with the larger frame where there is height for it.
  function furnish() {
    if (!kit || !pictures || kit.picture === place.picture) return;
    if (!kit.picture) {
      for (const name of ['wreath', 'candle']) upload(gl, kit.layers[name], pictures[name], { mips: true });
    }
    kit.picture = place.picture;
    const cell = document.createElement('canvas');
    cell.width = pictures.tall.naturalWidth / 3;
    cell.height = pictures.tall.naturalHeight / 2;
    const ctx = cell.getContext('2d');
    LAYERS.forEach((name, i) => {
      const t = kit.layers[name];
      upload(gl, t, pictures[name]);
      if (place.picture === 'tall') {
        const scale = pictures[name].naturalWidth / (VIEW.right - VIEW.left);
        ctx.drawImage(pictures.tall, -(i % 3) * cell.width, -Math.floor(i / 3) * cell.height);
        const x = Math.round((PARTS.tall.left - VIEW.left) * scale);
        const y = Math.round((VIEW.top - PARTS.tall.top) * scale);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, cell);
      }
      gl.generateMipmap(gl.TEXTURE_2D);
    });
  }

  function resize() {
    place = room(innerWidth, innerHeight);
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.min(dpr, Math.sqrt(MOST_PIXELS / (innerWidth * innerHeight)));
    canvas.width = Math.max(2, Math.round(innerWidth * scale));
    canvas.height = Math.max(2, Math.round(innerHeight * scale));
    const { style } = document.body;
    style.setProperty('--unit', `${place.unit}px`);
    style.setProperty('--floor', `${place.base * place.unit}px`);
    style.setProperty('--words', `${place.words * place.unit}px`);
    furnish();
    kit?.fire.resize(canvas.height / place.tall);
  }

  build();
  Promise.all([...LAYERS, 'tall', 'wreath', 'candle'].map(async (name) => [name, await load(name)])).then((all) => {
    pictures = Object.fromEntries(all);
    furnish();
    canvas.classList.add('is-lit');
  });

  let resizing = null;
  addEventListener('resize', () => {
    clearTimeout(resizing);
    resizing = setTimeout(() => !gl.isContextLost() && resize(), RESIZE_MS);
  });
  // The card may be reset, for example after sleep: put everything back on it.
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    kit = null;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    gl.getExtension('EXT_color_buffer_float');
    build();
  });

  function swap({ image }) {
    hung = hangs;
    hangs = image ? 1 : 0;
    last = { image, before: last.image };
    [kit.stands, kit.stood] = [kit.stood, kit.stands];
    paintCover(kit.stands, image);
  }

  return {
    show(image) {
      turn.offer(image);
    },

    song(now) {
      playing = now.playing;
      const next = now.empty ? null : now.title;
      const turned = next !== title && title !== undefined && next !== null;
      words.say(now, turned);
      if (turned) {
        turn.newSong();
        kit?.fire.burst();
      }
      title = next;
    },

    time(now) {
      left = 1 - clamp01(now?.done ?? 0);
    },

    frame(now) {
      const dt = then === null ? 16 : Math.min(100, now - then);
      then = now;
      if (!kit || !pictures || !curtain.colors) return;
      time += (dt / 1000) * (calm ? 0.4 : 1);
      awake = approach(awake, playing ? 1 : 0, dt, SETTLE_MS, SETTLE_MS);
      candle = approach(candle, left, dt, CANDLE_MS, CANDLE_MS);
      const next = turn.step(dt);
      if (next) swap(next);

      const { fire, layers } = kit;
      fire.step(dt, { heat: mix(HEAT.banked, mix(HEAT.quiet, HEAT.loud, curtain.level), awake) });

      const view = [place.half, place.tall, place.base];
      const lit = mix(BULBS.paused.lit, BULBS.playing.lit, awake);
      const unlit = mix(BULBS.paused.unlit, BULBS.playing.unlit, awake);
      const tall = mix(CANDLE.burnt, CANDLE.long, candle);
      const colours = curtain.colors.map(lampColour);
      const music = {
        uView: view,
        uBands: spread(curtain.bands, place.strands),
        uCurtain: [place.ceiling, lit, unlit, place.strands],
        'uColors[0]': colours[0],
        'uColors[1]': colours[1],
        'uColors[2]': colours[2],
      };
      const { low, high, bottom, top } = PICTURES[place.picture];
      const { region } = fire;

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindVertexArray(kit.plain);
      kit.room.use(
        {
          ...music,
          uFlames: [region.left, region.bottom, region.right - region.left, region.top - region.bottom],
          uFire: [fire.light.left, fire.light.right],
          uLights: [LIGHTS.candles, LIGHTS.curtain, LIGHTS.night, (fire.light.left + fire.light.right) / 2],
          uPrint: [bottom, top, low, high],
          uBurn: [turn.mix, calm ? 1 : 0, hangs, hung],
          uLeft: [tall, 1],
          uTime: time,
        },
        {
          uFireL: layers.fireL,
          uFireR: layers.fireR,
          uCandles: layers.candles,
          uFairy: layers.fairy,
          uNight: layers.night,
          uMask: layers.mask,
          uWreath: layers.wreath,
          uWax: layers.candle,
          uBlaze: fire.texture,
          uNew: kit.stands,
          uOld: kit.stood,
        },
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindVertexArray(kit.points);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      kit.bulbs.use({ ...music, uUnit: canvas.height / place.tall, uTop: CANDLE.foot + tall }, { uMask: layers.mask });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, points.length / 3);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);

      fire.drawEmbers({ half: place.half, tall: place.tall, base: place.base, width: canvas.width, height: canvas.height });
    },
  };
}

export default {
  about: 'a brick hearth at Christmas, the music in a curtain of fairy lights',
  visualizer: lights,
  colors: 'christmas',
  createScene,
};
