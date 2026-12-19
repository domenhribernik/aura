// The synthwave scene: the cover is a sun on the horizon, under a starry dusk
// and over wet ground. On a new song the old sun sets and the new one rises.
// Where everything sits is in style.css.
import { css } from '../../../renderer/paint.js';
import { crossfadeIn } from '../../../renderer/cover.js';
import { createStars, paintSky } from './sky.js';
import { paintReflection, paintSun, sunlight } from './sun.js';

const SET_MS = 800;
const RISE_MS = 1700;
const BELOW = 'translateY(105%)';
const REPAINT_AFTER_MS = 120;

const HORIZON = 0.6;

const make = (tag, className) => Object.assign(document.createElement(tag), { className });

function createScene({ backdrop, scene, cover, visualizer, reducedMotion }) {
  const starfield = make('canvas', 'stars');
  const reflections = make('div', 'reflection');
  scene.append(starfield, reflections);
  const stars = createStars(starfield);
  const halo = make('canvas', 'halo');
  const sun = make('div', 'sun');
  cover.append(halo, sun); // the cover's box is the sky's window: it clips at the horizon
  const floorLines = !visualizer.ground;

  let shown = null; // { image, palette, sky, disc, mirror }

  const px = (css) => Math.max(1, Math.round(css * (window.devicePixelRatio || 1)));

  function sizeTo(canvas, width, height) {
    canvas.width = px(width);
    canvas.height = px(height);
  }

  function paint({ image, palette, sky, disc, mirror }) {
    const size = sun.offsetWidth;
    sizeTo(sky, innerWidth, innerHeight);
    paintSky(sky, palette, {
      horizon: HORIZON,
      sun: { x: px(innerWidth / 2), y: px(sun.offsetTop + size / 2), r: px(size / 2) },
      dpr: window.devicePixelRatio || 1,
      floorLines,
    });
    sizeTo(disc, size, size);
    paintSun(disc, image, palette);
    sizeTo(mirror, reflections.offsetWidth, reflections.offsetHeight);
    paintReflection(mirror, disc, palette);

    halo.width = halo.height = 256;
    const ctx = halo.getContext('2d');
    const { warm, hot } = sunlight(palette);
    const g = ctx.createRadialGradient(128, 128, 50, 128, 128, 128);
    g.addColorStop(0, css(warm, 0.9));
    g.addColorStop(0.2, css(hot, 0.5));
    g.addColorStop(0.55, css(hot, 0.14));
    g.addColorStop(1, css(hot, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }

  const fade = (el, from, to, duration) =>
    el.animate([{ opacity: from }, { opacity: to }], { duration, easing: 'ease', fill: 'both' });

  function leave({ disc, mirror }, immediately) {
    const gone = (animation, el) => animation.finished.then(() => el.remove()).catch(() => {});
    gone(fade(mirror, getComputedStyle(mirror).opacity, 0, 500), mirror);
    if (immediately) {
      gone(fade(disc, getComputedStyle(disc).opacity, 0, 400), disc);
      return;
    }
    // From wherever it is: it may still be rising when a song is skipped.
    const from = getComputedStyle(disc).transform;
    gone(
      disc.animate([{ transform: from === 'none' ? 'translateY(0)' : from }, { transform: BELOW }], {
        duration: SET_MS,
        easing: 'cubic-bezier(0.5, 0, 0.85, 0.4)',
        fill: 'both',
      }),
      disc,
    );
  }

  let repaint = null;
  addEventListener('resize', () => {
    clearTimeout(repaint);
    repaint = setTimeout(() => shown && paint(shown), REPAINT_AFTER_MS);
  });

  return {
    show(image, palette) {
      const previous = shown;
      shown = {
        image,
        palette,
        sky: document.createElement('canvas'),
        disc: document.createElement('canvas'),
        mirror: document.createElement('canvas'),
      };
      paint(shown);
      crossfadeIn(backdrop, shown.sky);
      if (previous) leave(previous, reducedMotion);
      sun.append(shown.disc);
      reflections.append(shown.mirror);
      if (reducedMotion) {
        fade(shown.disc, 0, 1, 400);
        fade(shown.mirror, 0, 1, 400);
        return;
      }
      const delay = previous ? SET_MS * 0.75 : 0;
      shown.disc.animate([{ transform: BELOW }, { transform: 'translateY(0)' }], {
        duration: RISE_MS,
        delay,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        fill: 'backwards',
      });
      shown.mirror.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: RISE_MS * 0.6,
        delay: delay + 250,
        easing: 'ease-out',
        fill: 'backwards',
      });
    },

    frame(now, levels) {
      const { bass } = levels;
      stars.frame(now, levels);
      halo.style.opacity = String(0.45 + 0.55 * bass);
      reflections.style.opacity = String(0.55 + 0.45 * bass);
      if (reducedMotion) return;
      sun.style.transform = `scale(${1 + 0.035 * bass})`;
      halo.style.transform = `scale(${1 + 0.12 * bass})`;
    },
  };
}

export default {
  about: 'the cover as a setting sun',
  visualizer: 'grid',
  colors: 'neon',
  horizon: HORIZON,
  createScene,
};
