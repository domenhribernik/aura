// The late-night scene: a programmer's desk while the town sleeps. The song is on the screen,
// the music is in the code, and the screen lights the room.
//   desk.js    where things are           turn.js  from one song to the next
//   editor.js  the visualizer             code.js  which code that is
//   swell.js   the music in the lines     page.js  paints them
//   room.js    the room round the screen, rendered once for every light in it (tools/late-night)
import { approach } from '../../../renderer/motion.js';
import { css } from '../../../renderer/paint.js';
import { tone } from '../../../renderer/palette.js';
import { desk } from './desk.js';
import editor from './editor.js';
import { createRoom } from './room.js';
import { GROW_MS, createTurn, leftOver } from './turn.js';

const SETTLE_MS = 700; // between playing and paused
const SHINE_MS = 110; // the screen's light, so that it glows and never flickers
const BIT_MS = 700;
const BITS = '{}();=>[]<>/*&|!?+.';
const MOST_BITS = 140;
const SHRINK = 0.3; // of the time the new song takes to come
const NIGHT = { playing: 1.25, paused: 2.1 };
const LAMP = { playing: 0.3, paused: 0.22 };

const mix = (a, b, t) => a + (b - a) * t;
const mod1 = (v) => v - Math.floor(v);

// As light, its strongest channel at 1, and paler than a screen's pure colours.
function lightOf(rgb) {
  const light = rgb.map((v) => (v / 255) ** 2.2);
  const most = Math.max(...light, 1e-3);
  return light.map((v) => mix(v / most, 1, 0.12));
}

const mean = (bands, from, to) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += bands[i];
  return sum / (to - from);
};

function createScene({ scene, cover, spectrum, reducedMotion: calm }) {
  const { style } = document.body;
  const room = createRoom(scene);
  const panel = Object.assign(document.createElement('div'), { className: 'panel' });
  scene.append(panel);
  const ctx = spectrum.getContext('2d');
  const text = document.querySelector('.now .text');
  const title = document.getElementById('title');

  // The words change the moment a song does; a copy of the old ones stays until they are gone.
  const before = Object.assign(document.createElement('div'), { className: 'text before' });
  const oldTitle = Object.assign(document.createElement('p'), { className: 'title' });
  const oldMeta = Object.assign(document.createElement('p'), { className: 'meta' });
  before.append(oldTitle, oldMeta);
  before.ariaHidden = 'true';
  text.after(before);

  // The new title is typed: what has not been typed yet is there, but not to be seen.
  const untyped = new Highlight();
  CSS.highlights.set('untyped', untyped);

  const turn = createTurn({ calm });
  let place;
  let shine = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  let playing = false;
  let awake = 0;
  let said = null; // the words on the screen
  let song = null; // the newest ones
  let offered = null; // the newest cover, as { image, palette }
  let hung = null; // the one on the screen
  let bits = [];
  let from = 0.5; // where the sweep began, 0..1 across
  let grown = 0;
  let swept = 0; // as far as the code has been cleared: it was painted before this frame's step
  let time = 0;
  let last = null;
  let typed = -1;
  let ratio = 1; // canvas pixels in a window pixel

  function resize() {
    place = desk(innerWidth, innerHeight);
    const { left, top, width, height } = place.screen;
    style.setProperty('--left', `${left}px`);
    style.setProperty('--top', `${top}px`);
    style.setProperty('--wide', `${width}px`);
    style.setProperty('--high', `${height}px`);
    document.body.classList.toggle('is-upright', place.name === 'tall');
    room?.resize(place);
  }
  resize();
  addEventListener('resize', resize);
  document.fonts.load('500 16px "M PLUS 1 Code Variable"').then(editor.fontReady, () => {});

  function hang() {
    if (!offered) return;
    const { image, palette } = offered;
    offered = null;
    hung = { image, palette };
    cover.replaceChildren(...(image ? [image] : []));
    if (image) {
      // It loads from the top, a few rows at a time.
      image.animate(calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], {
        duration: calm ? 400 : 620,
        easing: calm ? 'ease' : 'steps(12)',
      });
    }
    paint(palette);
  }

  function paint(palette) {
    style.setProperty('--panel', css(tone(palette[0], { L: 0.165, C: 0.022 })));
    style.setProperty('--accent', css(palette[0]));
    editor.open(song?.title, palette);
  }

  function typeTitle(part) {
    const node = title.firstChild;
    const all = node?.length ?? 0;
    const n = part >= 1 ? all : Math.floor(part * all);
    if (n === typed) return;
    typed = n;
    untyped.clear();
    if (node && n < all) {
      const rest = new Range();
      rest.setStart(node, n);
      rest.setEnd(node, all);
      untyped.add(rest);
    }
  }

  function begin() {
    if (!said) return;
    oldTitle.textContent = said.title;
    oldTitle.lang = title.lang;
    oldMeta.textContent = said.meta;
    // The bar still says how far the old song came: the app moves it after this.
    const bar = text.querySelector('.progress').cloneNode(true);
    for (const el of [bar, ...bar.querySelectorAll('[id]')]) el.removeAttribute('id');
    before.replaceChildren(oldTitle, oldMeta, bar);
    document.body.classList.add('is-leaving');
    editor.leave();
    from = Math.min(1, Math.max(0, editor.cursor.x / spectrum.width));
    grown = swept = 0;
    editor.left = [[0, 1]];
  }

  function clearWords() {
    if (turn.phase !== 'leaving') return;
    const parts = editor.left;
    let mask = '';
    if (turn.kind === 'sweep') {
      const { left, width } = place.screen;
      const stops = [];
      let at = 0;
      for (const [a, b] of parts) {
        stops.push(`transparent ${at}px ${a * width}px`, `#000 ${a * width}px ${b * width}px`);
        at = b * width;
      }
      stops.push(`transparent ${at}px 100%`);
      for (const el of [cover, before]) {
        const x = el.getBoundingClientRect().left - left;
        mask = `linear-gradient(90deg, ${stops.join(', ')})`;
        el.style.maskImage = mask;
        el.style.maskSize = `${width}px 100%`;
        el.style.maskPosition = `${-x}px 0`;
        el.style.maskRepeat = 'no-repeat';
      }
    } else {
      for (const el of [cover, before]) {
        if (turn.kind === 'scroll') el.style.translate = `0 ${-turn.gone * place.screen.height * 0.75}px`;
        else el.style.opacity = 1 - turn.gone;
      }
    }
  }

  function arrive() {
    for (const el of [cover, before]) el.style.maskImage = el.style.translate = el.style.opacity = '';
    document.body.classList.remove('is-leaving');
    said = song;
    editor.gone();
    typed = -1;
    if (offered) hang();
    else if (song?.artPending || !hung) {
      cover.replaceChildren(); // it is still loading, and hangs itself when it has
      if (hung) paint(hung.palette);
    } else {
      offered = hung; // the same cover as before
      hang();
    }
  }

  function scatter(x, y, way, colours, count, force = 1) {
    if (calm) return;
    for (let i = 0; i < count && bits.length < MOST_BITS; i++) {
      bits.push({
        x,
        y: Array.isArray(y) ? mix(y[0], y[1], Math.random()) : y,
        vx: (way * (0.10 + 0.5 * Math.random()) + 0.16 * (Math.random() - 0.5)) * force,
        vy: -(0.05 + 0.32 * Math.random()) * force,
        letter: BITS[Math.floor(Math.random() * BITS.length)],
        colour: colours[Math.floor(Math.random() * colours.length)],
        age: 0,
      });
    }
  }

  function paintBits(dt) {
    const { size, foot } = editor.box;
    ctx.font = `500 ${size}px "M PLUS 1 Code Variable", monospace`;
    ctx.textBaseline = 'middle';
    bits = bits.filter((bit) => (bit.age += dt) < BIT_MS && bit.y < foot);
    for (const bit of bits) {
      bit.vy += 0.0009 * dt;
      bit.x += bit.vx * dt * ratio;
      bit.y += bit.vy * dt * ratio;
      ctx.fillStyle = css(bit.colour, 0.95 * (1 - bit.age / BIT_MS));
      ctx.fillText(bit.letter, bit.x, bit.y);
    }
  }

  // The cursor clears the old song: as tall as the screen, once round it, and small again.
  function sweep(dt) {
    const { phase, kind, direction, here } = turn;
    if (kind !== 'sweep' || phase === 'still') return;
    const { cursor, box, colors } = editor;
    const { width: w, height: h } = spectrum;
    if (phase === 'leaving') grown = Math.min(1, grown + dt / GROW_MS);
    const full = phase === 'leaving' ? 1 - (1 - grown) ** 3 : Math.max(0, 1 - here / SHRINK) ** 3;
    if (phase === 'coming' && full <= 0) return;
    const at = phase === 'leaving' ? mod1(from + direction * swept) : mix(cursor.x / w, from, full);
    const x = at * w;
    const wide = mix(cursor.w, Math.max(2, 3 * ratio), full);
    const top = mix(cursor.y, 0, full);
    const foot = mix(cursor.y + cursor.h, h, full);
    if (phase === 'leaving' && !turn.growing) {
      // What it passes goes out in a stretch of light behind it, also over the edge.
      const long = w * 0.16;
      for (const shift of [0, direction * w]) {
        const end = x + shift;
        const trail = ctx.createLinearGradient(end - direction * long, 0, end, 0);
        trail.addColorStop(0, css(colors[0], 0));
        trail.addColorStop(1, css(colors[0], 0.3));
        ctx.fillStyle = trail;
        ctx.fillRect(Math.min(end, end - direction * long), 0, long, h);
      }
      scatter(x, [h * 0.06, box.foot], direction, colors, 5);
    }
    ctx.fillStyle = 'rgb(255 255 255 / 0.95)';
    ctx.fillRect(Math.round(x), Math.round(top), Math.round(wide), Math.round(foot - top));
  }

  // How bright each third of the screen is: the words, the wave, and what has been cleared.
  function light(dt) {
    const { left, right } = editor.bands;
    const colours = (editor.colors ?? []).map(lightOf);
    if (colours.length < 3) return;
    const wave = [mean(left, 14, 40), (mean(left, 0, 14) + mean(right, 0, 14)) / 2, mean(right, 14, 40)];
    const pale = [1, 0.97, 0.93];
    const hues = [colours[1].map((v, i) => mix(v, colours[2][i], 0.15)), colours[0], colours[2].map((v, i) => mix(v, colours[1][i], 0.15))];
    const words = [0.34, 0.24, 0.12]; // the cover and the title are on the left
    for (let k = 0; k < 3; k++) {
      let full = turn.phase === 'coming' ? 0.3 + 0.7 * turn.here : 1;
      if (turn.phase === 'leaving' && turn.kind === 'sweep') {
        full = editor.left.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, (k + 1) / 3) - Math.max(a, k / 3)), 0) * 3;
      } else if (turn.phase === 'leaving') full = 1 - 0.8 * turn.gone;
      const bright = mix(0.22, 1, awake) * (0.12 + 0.88 * full);
      for (let i = 0; i < 3; i++) {
        const to = bright * (hues[k][i] * (0.62 + 2.4 * wave[k]) + pale[i] * words[k]);
        shine[k][i] = approach(shine[k][i], to, dt, SHINE_MS, SHINE_MS * 1.6);
      }
    }
  }

  return {
    show(image, palette) {
      offered = { image, palette };
      if (turn.phase !== 'leaving') hang();
    },

    song(now) {
      playing = now.playing;
      const next = now.empty ? null : now.title;
      const changed = next !== (song?.empty ? null : song?.title);
      const first = song === null;
      song = now;
      if (!first && !changed) {
        if (turn.phase !== 'leaving') said = now;
        return;
      }
      const leaving = turn.phase === 'leaving';
      if (turn.next(next) && !leaving) begin();
      else if (!leaving) said = now;
    },

    time(now) {
      if (now) turn.heard(now.done);
    },

    frame(now) {
      const dt = last === null ? 16 : Math.min(100, now - last);
      last = now;
      time += dt / 1000;
      ratio = spectrum.width / Math.max(1, place.screen.width);
      awake = approach(awake, playing ? 1 : 0, dt, SETTLE_MS, SETTLE_MS);

      const swap = turn.step(dt);
      if (swap) arrive();
      const { phase, kind, gone } = turn;
      const leaving = phase === 'leaving';
      editor.awake = awake;
      editor.here = turn.here;
      editor.scrolled = leaving && kind === 'scroll' ? gone : 0;
      editor.swell = approach(editor.swell, leaving ? 0.12 : 1, dt, 300, 90);
      clearWords();
      sweep(dt);
      paintBits(dt);
      swept = gone;
      editor.push = leaving && kind === 'sweep' ? { x: mod1(from + turn.direction * gone), wide: 0.045, high: 0.55 * grown } : null;
      if (leaving) editor.left = kind === 'sweep' ? leftOver(from, turn.direction, gone) : [[0, 1]];
      typeTitle(phase === 'coming' && !calm ? turn.here * 1.15 : 1);
      const foot = Math.max(text.getBoundingClientRect().bottom, cover.childElementCount ? cover.getBoundingClientRect().bottom : 0);
      editor.words = foot - place.screen.top + place.screen.height * 0.025;

      light(dt);
      room?.draw({
        shine,
        lamp: mix(LAMP.paused, LAMP.playing, awake),
        night: mix(NIGHT.paused, NIGHT.playing, awake),
        time,
      });
    },
  };
}

export default {
  about: "a programmer's desk while the town sleeps, the music rolling through the code",
  visualizer: editor.visualizer,
  colors: 'cover',
  createScene,
};
