// The cafe scene, made for a screen on a coffee shop's wall: a wall in the shop's
// colour with its name on it, the song in large letters, and a pool at the foot whose
// surface is the music. The pool fills as the song goes on. At the next song it
// floods the window and drains off a repainted wall. With nothing playing the sign
// has the wall to itself. flood.js times it, pool.js draws it, shades.js colours it.
import { css } from '../../../renderer/paint.js';
import { createFlood } from './flood.js';
import { createPool } from './pool.js';
import settings from './settings.js';
import { fromHex, isEvening, shopShades, songShades } from './shades.js';
import { createSign } from './sign.js';
import { spoken } from './words.js';

// Where the pool's surface rests as a song starts and ends, with nothing playing, and
// the highest a swell may reach. From the top of the window, 0 to 1.
export const SPOTS = {
  wide: { start: 0.86, end: 0.77, closed: 0.84, ceiling: 0.625 },
  tall: { start: 0.91, end: 0.84, closed: 0.88, ceiling: 0.76 },
};
const SETTLE_MS = 1800;

// Players go quiet for a moment between songs, and people pause for a phone call.
const GONE_AFTER_MS = 4000;
const PAUSED_AFTER_MS = 120_000;
const CLOSED = 'closed';

// Title sizes to try, in the units of style.css, and the lines each may take.
const TITLES = [
  [10, 2],
  [8.4, 2],
  [7, 3],
  [5.8, 3],
];
const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/;

// Nothing that stands still all day may stand on the same pixels all day.
const NUDGE_EVERY_MS = 45_000;
const NUDGES = 16;

const pool = createPool();

const make = (tag, className, ...children) => {
  const el = Object.assign(document.createElement(tag), { className });
  el.append(...children);
  return el;
};

function createScene({ scene, spectrum, palette: typedPalette, ownColors, reducedMotion, settings: shop }) {
  const { body } = document;
  const title = make('p', 'song-title');
  const artist = make('p', 'song-artist');
  const art = make('div', 'song-cover');
  const song = make('div', 'song', make('div', 'song-words', title, artist), art);
  const onWall = make('div', 'sign');
  const onPool = make('div', 'sign');
  const message = make('p', 'message');
  const overPool = make('div', 'over-pool', onPool, message);
  const depth = make('div', 'depth'); // the pool below its surface
  scene.append(make('div', 'wall'), onWall, song, depth, overPool);

  const sign = createSign(onWall, onPool);
  const flood = createFlood({ calm: reducedMotion });
  let now = null; // what is playing, as the window last said
  let cover = { image: null, palette: null }; // …and the newest cover
  let target = CLOSED; // what the flood is going to uncover
  let shown = CLOSED; // what is on the wall
  let quietMs = 0; // how long nothing has played
  let done = null; // how much of the song has gone, 0..1
  let last = null;
  let nudgedAt = 0;
  let flooded = null; // whether the pool stood anywhere but at rest in the last frame
  let poured = null; // the colour the depth has
  let evening = isEvening(shop, new Date());

  const spot = () => (innerWidth > innerHeight ? SPOTS.wide : SPOTS.tall);

  function wanted() {
    if (!now || now.empty) return quietMs >= GONE_AFTER_MS ? CLOSED : target;
    if (!now.playing && quietMs >= PAUSED_AFTER_MS) return CLOSED;
    return JSON.stringify([now.title, now.artist]);
  }

  function shades() {
    const fromSong = !ownColors || (shop.colours === 'song' && cover.image && target !== CLOSED);
    return fromSong && cover.palette
      ? songShades(typedPalette ?? cover.palette, evening)
      : shopShades(fromHex(shop.colour), fromHex(shop.accent), evening);
  }

  function shade(over) {
    const next = shades();
    for (const part of ['ground', 'ink', 'pool', 'onPool']) {
      body.style.setProperty(`--cafe-${part.toLowerCase()}`, css(next[part]));
    }
    pool.tint(next, over);
    sign.shade(next);
  }

  // The largest title that fits, then the sign: the same, but by measuring it.
  function fit() {
    for (const [size, lines] of TITLES) {
      title.style.setProperty('--size', size);
      title.style.setProperty('--lines', lines);
      // Half a line of slack: tall letters reach out of their line.
      const tooTall = title.scrollHeight > (lines + 0.5) * parseFloat(getComputedStyle(title).lineHeight);
      if (!tooTall && title.scrollWidth <= title.clientWidth + 1) break;
    }
    const unit = parseFloat(getComputedStyle(onWall).getPropertyValue('font-size')) / 6;
    const room = innerWidth > innerHeight ? 0.5 : 0.86;
    const width = onWall.offsetWidth || 1;
    const height = onWall.offsetHeight || 1;
    const most = onWall.classList.contains('is-logo') ? (26 * unit) / height : 2.9;
    body.style.setProperty('--sign-small', Math.min(1, (innerWidth * room) / width));
    body.style.setProperty('--sign-large', Math.min(most, (innerWidth * 0.84) / width));
  }

  function hang(image, fade) {
    const before = [...art.children];
    body.classList.toggle('is-bare-song', !image);
    if (image) {
      art.append(image);
      if (fade && before.length) image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
    }
    setTimeout(() => before.forEach((el) => el !== image && el.remove()), fade ? 500 : 0);
  }

  // Everything is under water: repaint the wall.
  function repaint() {
    shown = target;
    evening = isEvening(shop, new Date());
    body.classList.toggle('is-closed', shown === CLOSED);
    if (shown !== CLOSED) {
      title.textContent = spoken(now.title);
      title.lang = JAPANESE.test(now.title) ? 'ja' : '';
      artist.textContent = now.artist ?? '';
      artist.lang = JAPANESE.test(now.artist ?? '') ? 'ja' : '';
      hang(cover.image, false);
    }
    shade(0);
    fit();
    pool.state.level = level();
  }

  function level() {
    const { start, end, closed } = spot();
    if (shown === CLOSED) return closed;
    return done === null ? (start + end) / 2 : start + (end - start) * done;
  }

  function write() {
    message.textContent = shop.message;
    message.lang = JAPANESE.test(shop.message) ? 'ja' : '';
    for (const letters of Object.keys(settings.letters.of)) {
      body.classList.toggle(`letters-${letters}`, shop.letters === letters);
    }
    sign.write(shop.name, shop.logo).then(fit);
  }

  body.classList.add('is-closed');
  shade(0);
  write();
  addEventListener('resize', fit);
  document.fonts.addEventListener('loadingdone', fit);

  return {
    show(image, palette) {
      cover = { image, palette };
      if (target !== shown || wanted() !== shown) {
        // Its song is still on its way: the flood already comes in its colours.
        if (target === wanted() && flood.phase === 'rising') shade(900);
        return;
      }
      if (shown === CLOSED) return;
      hang(image, true); // a cover that came late
      shade(600);
      fit();
    },

    song(next) {
      if (next.playing && !next.empty) quietMs = 0;
      now = next;
    },

    time(next) {
      done = next?.done ?? null;
    },

    // The shop changed something in the panel: show it at once.
    settings(next) {
      const before = evening;
      shop = next;
      evening = isEvening(shop, new Date());
      write();
      shade(before === evening ? 250 : 600);
    },

    frame(time) {
      const dt = last === null ? 16 : Math.min(100, time - last);
      last = time;
      if (!now || now.empty || !now.playing) quietMs += dt;

      const want = wanted();
      if (want !== target) {
        target = want;
        flood.start();
      } else if (shown === CLOSED && flood.phase === 'rest' && isEvening(shop, new Date()) !== evening) {
        flood.start(); // songs bring the evening with them; with none, it comes by itself
      }
      if (flood.step(dt, !now?.artPending)) repaint();

      const { state } = pool;
      state.ceiling = spot().ceiling;
      if (target === shown) state.level += (level() - state.level) * (1 - Math.exp(-dt / SETTLE_MS));
      if (reducedMotion) {
        song.style.opacity = onWall.style.opacity = String(1 - flood.height);
      } else {
        state.flood = flood.height;
      }

      if (pool.colour !== poured) {
        poured = pool.colour;
        depth.style.background = css(poured);
      }
      // The second sign shows where the pool has reached it.
      const floods = pool.lift > 0;
      if (floods) {
        const line = pool.surface().map(([x, y]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`);
        overPool.style.clipPath = `polygon(${line.join(',')},100% 100%,0% 100%)`;
      } else if (flooded !== floods) {
        overPool.style.clipPath = 'inset(90% 0 0 0)'; // only the message
      }
      if (floods || flooded !== floods) {
        spectrum.style.transform = depth.style.transform = `translateY(${(-100 * pool.lift).toFixed(3)}vh)`;
      }
      flooded = floods;

      if (time - nudgedAt > NUDGE_EVERY_MS) {
        nudgedAt = time;
        const turn = ((Math.round(time / NUDGE_EVERY_MS) % NUDGES) / NUDGES) * Math.PI * 2;
        body.style.setProperty('--nudge-x', Math.sin(turn).toFixed(3));
        body.style.setProperty('--nudge-y', Math.sin(turn * 2).toFixed(3));
      }
    },
  };
}

export default {
  about: 'for a coffee shop’s screen: its name, its colours, a calm pool',
  visualizer: pool.visualizer,
  colors: 'cover',
  settings,
  createScene,
};
