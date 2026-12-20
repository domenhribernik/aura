// The tokyo scene: at the wheel of an 80s Japanese coupe on a wet expressway,
// with patrol cars in the mirror. The cover and title are on the display in the
// dashboard, and the visualizer is the city ahead.
//   cabin.js     where things are      drive.js   how the cars move
//   paint.js     pictures drawn flat   street.js  lights, signs and smoke
//   roadside.js  the buildings along it
//   *.glsl.js    the world outside, the car ahead and the cabin, as shaders
import { createCoverScene } from '../../../renderer/cover.js';
import { approach } from '../../../renderer/motion.js';
import { FALLBACK_PALETTE, dusk, tone } from '../../../renderer/palette.js';
import { HORIZON, cabin } from './cabin.js';
import skyline from './skyline.js';
import { COUPE_FRAGMENT, COUPE_VERTEX } from './coupe.glsl.js';
import { createDrive, lampsAhead, sweep } from './drive.js';
import { program, target, texture, upload } from '../../../renderer/gl.js';
import { BAKE_FRAGMENT, INK_FRAGMENT, LIGHT_FRAGMENT, SAMPLES } from './interior.glsl.js';
import { SIGN_TEXT, lightOf, loadFonts, paintCharm, paintDials, paintGantry, paintPicture, paintPictures, paintSky } from './paint.js';
import { BELOW, SPRITE_FRAGMENT, SPRITE_VERTEX, STREET_FRAGMENT } from './street.glsl.js';
import { createRoadside } from './roadside.js';
import { createStreet } from './street.js';

const MOST_PIXELS = 1920 * 1200; // drawn smaller and stretched beyond this
const RESIZE_MS = 150;
const LOST_MS = 900; // how long a new song takes to fill the display
const SIGN_FROM = 300; // metres ahead that the new song's sign appears
const DIALS_MS = 60;
const linear = (rgb) => rgb.map((v) => (v / 255) ** 2.2);

function createScene(stage) {
  const { scene, spectrum, spectrumGlow, reducedMotion: calm } = stage;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'drive' });
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl?.getExtension('EXT_color_buffer_float')) return createCoverScene(stage);
  document.body.classList.add('is-driving');
  scene.append(canvas);

  const drive = createDrive();
  const street = createStreet();
  const roadside = createRoadside();
  const art = Object.fromEntries(['sky', 'skyBefore', 'picture', 'dials', 'charm', 'pictures'].map((k) => [k, document.createElement('canvas')]));
  const song = { image: null, palette: null, title: '', meta: '', playing: false, empty: true, time: null };

  let kit = null; // everything that lives on the graphics card
  let shell = null; // the cabin's shape for the current window size
  let baking = null;
  let layout = null;
  let last = null;
  let lost = 1;
  let fade = 0;
  let wake = 0;
  let skyMix = 1;
  let gantry = null;
  let dialsAt = -Infinity;
  let dirty = { picture: false, gantry: false };
  let screenLight = [0.2, 0.2, 0.2];
  let colours = null; // what the light is mixed from, easing toward `aim`
  let aim = null;

  // ── The graphics card's side ──
  function build() {
    kit = {
      street: program(gl, 'street', STREET_FRAGMENT),
      coupe: program(gl, 'coupe', COUPE_FRAGMENT, COUPE_VERTEX),
      sprites: program(gl, 'sprites', SPRITE_FRAGMENT, SPRITE_VERTEX),
      bake: program(gl, 'bake', BAKE_FRAGMENT),
      ink: program(gl, 'ink', INK_FRAGMENT),
      light: program(gl, 'light', LIGHT_FRAGMENT),
      plain: gl.createVertexArray(),
      quads: gl.createVertexArray(),
      buffer: gl.createBuffer(),
      sky: texture(gl),
      skyBefore: texture(gl),
      city: texture(gl),
      cityGlow: texture(gl),
      picture: texture(gl, { mips: true }),
      dials: texture(gl, { mips: true }),
      charm: texture(gl, { mips: true }),
      pictures: texture(gl, { mips: true }),
      outside: null,
    };
    gl.bindVertexArray(kit.quads);
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, street.most * street.fields * 4, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
    for (const name of ['sky', 'skyBefore']) if (art[name].width > 1) upload(gl, kit[name], art[name]);
    for (const name of ['picture', 'dials', 'charm', 'pictures']) upload(gl, kit[name], art[name], { mips: true });
    shell = baking = null;
    resize();
  }

  function pass(to, shader, values, textures) {
    if (to) to.bind();
    else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    gl.bindVertexArray(kit.plain);
    shader.use(values, textures);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Quads number `from` to `to` of the street's list.
  function drawSprites(from, to, values) {
    if (to <= from) return;
    const stride = street.fields * 4;
    gl.bindVertexArray(kit.quads);
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.buffer);
    [[4, 0], [2, 4], [4, 6], [4, 10]].forEach(([size, at], i) =>
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, from * stride + at * 4),
    );
    kit.sprites.use(values, { uPictures: kit.pictures });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from);
  }

  const viewOf = ({ half, up, tall }) => [half, up, tall, up + BELOW];
  const places = ({ screen, gauge, mirror, wheel, fascia, controls, ...view }) => ({
    uView: viewOf(view),
    uFascia: [fascia.left, fascia.bottom, fascia.right, fascia.top],
    uControls: controls,
    uScreen: [screen.x, screen.y, screen.hw, screen.hh],
    uGauge: [gauge.x, gauge.y, gauge.hw, gauge.hh],
    uMirror: [mirror.x, mirror.y, mirror.hw, mirror.hh],
    uWheel: [wheel.x, wheel.y, wheel.r],
  });

  // Everything that depends on the window's shape and isn't baked.
  function fit() {
    layout = cabin(innerWidth, innerHeight);
    document.body.style.setProperty('--city', `${(layout.city / layout.tall) * 100}vh`);
    dirty.picture = true;
    if (song.palette) paintTheSky();
  }

  function paintTheSky() {
    const shape = (2.3 * layout.half * 0.92) / layout.up;
    const height = Math.round(Math.min(760, Math.sqrt(1_100_000 / shape)));
    paintSky(art.sky, song.palette, Math.round(height * shape), height);
    if (kit) upload(gl, kit.sky, art.sky);
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.min(dpr, Math.sqrt(MOST_PIXELS / (innerWidth * innerHeight)));
    const width = Math.max(2, Math.round(innerWidth * scale));
    const height = Math.max(2, Math.round(innerHeight * scale));
    baking?.sum.free();
    baking = { width, height, layout: cabin(width, height), done: 0, sum: target(gl, width, height, 3) };
    baking.sum.bind();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  // One sample per pixel per frame, so a resize never stalls the window. The old
  // cabin stays up, stretched, until the new one is ready.
  function bakeSome() {
    const { width, height, sum } = baking;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    pass(sum, kit.bake, { ...places(baking.layout), uPixels: [width, height], uPass: baking.done });
    gl.disable(gl.BLEND);
    baking.done++;
    if (baking.done < SAMPLES) return;
    const inked = target(gl, width, height, 3);
    const [uNormal, uSurface, uMore] = sum.textures;
    pass(inked, kit.ink, { uPass: SAMPLES, uLine: Math.max(1, Math.round(height / 1000)) }, { uNormal, uSurface, uMore });
    sum.free();
    shell?.free();
    kit.outside?.free();
    shell = inked;
    fit();
    canvas.width = width;
    canvas.height = height;
    kit.outside = target(gl, width, Math.max(2, Math.round((height * (layout.up + BELOW)) / layout.tall)), 1, { mips: true });
    baking = null;
  }

  // ── Pictures ──
  function repaintPicture() {
    dirty.picture = false;
    if (!song.palette) return;
    paintPicture(art.picture, song, layout.screen.hw / layout.screen.hh);
    screenLight = lightOf(art.picture);
    upload(gl, kit.picture, art.picture, { mips: true });
  }

  function paintSigns() {
    if (!song.palette) return;
    paintPictures(art.pictures, song.palette, song);
    upload(gl, kit.pictures, art.pictures, { mips: true });
  }

  const retune = () => {
    if (!calm) lost = 1;
  };

  paintCharm(art.charm);
  paintDials(art.dials, { speed: 0, revs: 0, clock: '', fuel: 0.4 });
  art.pictures.width = art.pictures.height = 4;
  fit();
  build();
  loadFonts(SIGN_TEXT).then(() => {
    paintCharm(art.charm);
    upload(gl, kit.charm, art.charm, { mips: true });
    paintSigns();
    dirty.picture = true;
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

  const api = {
    show(image, palette) {
      const before = song.palette;
      Object.assign(song, { image, palette });
      dirty.picture = true;
      retune();
      const [c1, c2, c3] = palette;
      aim = {
        haze: linear(tone(c1, { L: 0.5, C: 0.19, turn: 8 })),
        glow: linear(c2),
        tint: linear(dusk(c1, 0.5, 0.16)),
        under: linear(c3),
      };
      colours ??= structuredClone(aim);
      if (String(before) === String(palette)) return;
      [art.sky, art.skyBefore] = [art.skyBefore, art.sky];
      skyMix = before ? 0 : 1;
      paintPictures(art.pictures, palette, song);
      if (kit) [kit.sky, kit.skyBefore] = [kit.skyBefore, kit.sky];
      paintTheSky();
      if (!kit) return;
      upload(gl, kit.pictures, art.pictures, { mips: true });
    },

    // A new title, or the player paused or went on.
    song(now) {
      const isNew = now.title !== song.title;
      Object.assign(song, now);
      dirty.picture = true;
      if (!isNew) return;
      retune();
      dirty.gantry = true;
      loadFonts(now.title + now.meta).then(() => {
        dirty.picture = dirty.gantry = true;
      });
      if (!now.empty && !calm) gantry = SIGN_FROM;
    },

    time(now) {
      song.time = now;
      dirty.picture = true;
    },

    frame(now, { bass, treble, kick }) {
      const dt = last === null ? 16 : Math.min(100, now - last);
      last = now;
      if (!kit) return;
      if (baking) bakeSome();
      if (!shell || !colours) return;
      const t = now / 1000;

      drive.step({ dt, bass, kick, playing: song.playing, calm });
      fade = Math.min(1, fade + dt / 600);
      wake = Math.min(1, wake + dt / 1600);
      lost = Math.max(0, lost - dt / LOST_MS);
      skyMix = Math.min(1, skyMix + dt / 1200);
      for (const key of Object.keys(aim)) colours[key] = colours[key].map((v, i) => approach(v, aim[key][i], dt, 400, 400));
      if (gantry !== null) {
        gantry -= drive.speed * (dt / 1000);
        if (gantry < -5) gantry = null;
      }

      if (dirty.picture) repaintPicture();
      if (dirty.gantry && song.palette) {
        dirty.gantry = false;
        paintGantry(art.pictures.getContext('2d'), song);
        upload(gl, kit.pictures, art.pictures, { mips: true });
      }
      if (now - dialsAt > DIALS_MS) {
        dialsAt = now;
        const clock = new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', hour12: false });
        paintDials(art.dials, { speed: drive.speed * 3.6, revs: drive.revs, clock, fuel: 0.4 });
        upload(gl, kit.dials, art.dials, { mips: true });
      }
      upload(gl, kit.city, spectrum);
      upload(gl, kit.cityGlow, spectrumGlow);

      const view4 = viewOf(layout);
      const pixel = layout.tall / shell.height;
      const beacons = [sweep(drive.beacon), sweep(drive.beacon + 0.5), 0];
      // Light on the road and walls from the cars behind, and from one passed.
      const near = drive.patrol === null ? 0 : Math.max(0, 1 - Math.abs(drive.patrol - 10) / 45);
      const wash = 0.5 * drive.chase + 2.2 * near;
      const police = [wash * beacons[0], 0.04 * wash * (beacons[0] + beacons[1]), wash * 1.3 * beacons[1]];

      const { data, count, beyond, view, box } = street.frame({ drive, haze: colours.haze, bass, gantry, time: t, calm });
      const { place, shape, sign } = roadside(drive.distance);
      pass(
        kit.outside,
        kit.street,
        {
          uView: view4,
          uCityTall: layout.city,
          uCoupe: [drive.coupe.x, drive.coupe.z, drive.coupe.yaw, drive.coupe.lean],
          uUnder: colours.under,
          uCurve: drive.curve,
          uRoll: drive.roll,
          uZoom: view.zoom,
          uShift: [drive.curve * 160, view.shift],
          uTravel: drive.distance,
          uBass: bass,
          uTreble: treble,
          uPlace: place,
          uShape: shape,
          uSign: sign,
          uSkyMix: skyMix,
          uPixel: pixel,
          uHaze: colours.haze,
          uGlow: colours.glow,
          uTint: colours.tint,
          uPolice: police,
        },
        { uSky: kit.sky, uSkyBefore: kit.skyBefore, uCity: kit.city, uCityGlow: kit.cityGlow, uPictures: kit.pictures },
      );
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindBuffer(gl.ARRAY_BUFFER, kit.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * street.fields);
      const road = { uView: view4, uTravel: drive.distance, uCurve: drive.curve };
      drawSprites(0, beyond, road);
      gl.bindVertexArray(kit.plain);
      kit.coupe.use(
        {
          ...road,
          uBox: box,
          uCoupe: [drive.coupe.x, drive.coupe.z, drive.coupe.yaw, drive.coupe.lean],
          uRoll: drive.roll,
          uZoom: view.zoom,
          uShift: view.shift,
          uPixel: pixel,
          uBrake: bass,
          uHaze: colours.haze,
          uGlow: colours.glow,
          uTint: colours.tint,
          uUnder: colours.under,
          uPolice: police,
        },
        { uPictures: kit.pictures },
      );
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      drawSprites(beyond, count, road);
      gl.disable(gl.BLEND);
      gl.bindTexture(gl.TEXTURE_2D, kit.outside.textures[0]);
      gl.generateMipmap(gl.TEXTURE_2D);

      const lamps = new Float32Array(24);
      [-1, 1].forEach((side, k) =>
        lampsAhead(drive.distance, side, 3).forEach((z, i) => lamps.set([side * 4.9, 7.85, z, 1], (k * 3 + i) * 4)),
      );
      const [uNormal, uSurface, uMore] = shell.textures;
      pass(
        null,
        kit.light,
        {
          ...places(layout),
          uUnit: 1 / pixel,
          uTime: t % 3600,
          uTravel: drive.distance % 7600,
          uSteer: drive.steer,
          uSwing: drive.swing,
          uChase: drive.chase,
          uLost: lost,
          uFade: fade,
          uWake: wake,
          uRain: 0.55,
          uLamps: lamps,
          uHaze: colours.haze,
          uGlow: colours.glow,
          uTint: colours.tint,
          uScreenLight: screenLight.map((v) => v * wake),
          uBeacons: beacons,
        },
        { uNormal, uSurface, uMore, uStreet: kit.outside.textures[0], uPicture: kit.picture, uDials: kit.dials, uCharm: kit.charm },
      );
    },
  };
  // On the road at once; the first cover can take a moment to arrive.
  api.show(null, stage.palette ?? FALLBACK_PALETTE);
  return api;
}

export default {
  about: 'a night drive through Tokyo, with company behind',
  visualizer: skyline,
  colors: 'neon',
  horizon: HORIZON,
  createScene,
};
