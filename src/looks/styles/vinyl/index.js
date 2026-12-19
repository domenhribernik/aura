// The vinyl scene: the window is a tabletop seen from above, with one record
// turning on it. The cover is its label and the arm is the progress bar. Every
// song is a record of its own: the last one is carried off to the left, the
// next one set down. deck.js moves it, paint.js draws it, style.css places it.
import { crossfadeIn } from '../../../renderer/cover.js';
import { PIVOT, PLATTER, createDeck } from './deck.js';
import {
  ARM_BOX,
  paintArm,
  paintArmShadow,
  paintCap,
  paintLabel,
  paintPlatter,
  paintPost,
  paintShadow,
  paintTable,
  paintVinyl,
} from './paint.js';
import ripple from './ripple.js';

const REPAINT_AFTER_MS = 120;
const CARRIED = 0.07; // how much nearer, so larger, a record is while it is carried

const make = (tag, className) => Object.assign(document.createElement(tag), { className });

function createScene({ backdrop, cover, reducedMotion }) {
  const part = (className) => cover.appendChild(make('canvas', className));
  paintShadow(part('shadow'));
  const platter = part('platter');
  const post = part('post');
  const records = cover.appendChild(make('div', 'records'));
  const armShadow = part('arm arm-shadow');
  const arm = part('arm');
  const cap = part('cap');

  const deck = createDeck({ calm: reducedMotion });
  const shown = new Map(); // plate → { el, shadow, disc, vinyl, label }
  let image = null;
  let palette = null;
  let title; // undefined until the window says what is playing
  let last = null;
  let r = 0; // the record's radius, CSS px
  let scale = 0; // …and in device px
  let away = 0; // how far a record is carried to be out of sight

  // Sizes and places a canvas, in record radii: (x, y) is the point of it, given as
  // `origin` from its top left corner, that it turns around.
  function fit(canvas, width, { height = width, x = 0, y = 0, origin = [width / 2, height / 2] } = {}) {
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.style.width = `${width * r}px`;
    canvas.style.height = `${height * r}px`;
    canvas.style.left = `${(1 + x - origin[0]) * r}px`;
    canvas.style.top = `${(1 + y - origin[1]) * r}px`;
    canvas.style.transformOrigin = `${origin[0] * r}px ${origin[1] * r}px`;
    return canvas;
  }

  function measure() {
    r = cover.offsetWidth / 2;
    scale = r * (window.devicePixelRatio || 1);
    away = cover.offsetLeft + 2.4 * r;
  }

  function table() {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(innerWidth * (window.devicePixelRatio || 1));
    canvas.height = Math.round(innerHeight * (window.devicePixelRatio || 1));
    paintTable(canvas, palette);
    return canvas;
  }

  function paintHardware() {
    paintPlatter(fit(platter, 2 * PLATTER + 0.02), scale);
    paintPost(fit(post, 0.32, PIVOT), scale);
    paintCap(fit(cap, 0.14, PIVOT), scale);
    const at = { ...PIVOT, height: 2 * ARM_BOX.half, origin: [ARM_BOX.left, ARM_BOX.half] };
    paintArm(fit(arm, ARM_BOX.left + ARM_BOX.right, at), scale, palette);
    paintArmShadow(fit(armShadow, ARM_BOX.left + ARM_BOX.right, at), scale);
  }

  function paintRecord(record) {
    record.image = image;
    record.palette = palette;
    paintVinyl(fit(record.vinyl, 2), scale, palette);
    paintLabel(fit(record.label, 1), scale, image, palette);
  }

  function addRecord(plate) {
    const el = make('div', 'record');
    const record = {
      el,
      shadow: make('canvas', 'shadow'),
      disc: make('div', 'disc'),
      vinyl: make('canvas', 'vinyl'),
      label: make('canvas', 'label'),
    };
    paintShadow(record.shadow);
    record.disc.append(record.vinyl, record.label);
    el.append(record.shadow, record.disc);
    paintRecord(record);
    records.append(el);
    shown.set(plate, record);
    return record;
  }

  let repaint = null;
  addEventListener('resize', () => {
    measure();
    clearTimeout(repaint);
    repaint = setTimeout(() => {
      if (!palette) return;
      paintHardware();
      for (const record of shown.values()) {
        paintVinyl(fit(record.vinyl, 2), scale, record.palette);
        paintLabel(fit(record.label, 1), scale, record.image, record.palette);
      }
      crossfadeIn(backdrop, table());
    }, REPAINT_AFTER_MS);
  });
  measure();

  return {
    show(nextImage, nextPalette) {
      image = nextImage;
      palette = nextPalette;
      paintHardware();
      crossfadeIn(backdrop, table());
      // Usually the record is still on its way. A cover that comes late is put on
      // the one that is already there.
      const plate = deck.plates().find((p) => p.phase !== 'leaving');
      const record = shown.get(plate);
      if (!record) return;
      const before = record.label;
      record.label = make('canvas', 'label');
      paintRecord(record);
      before.after(record.label);
      record.label.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 }).finished.then(
        () => before.remove(),
        () => before.remove(),
      );
    },

    song(now) {
      deck.setPlaying(now.playing);
      deck.setReady(!now.artPending);
      const next = now.empty ? null : now.title;
      if (next === title) return;
      title = next;
      deck.change(next);
    },

    time(now) {
      deck.setDone(now?.done ?? 0);
    },

    // What the rings spread out from: the platter, in window px.
    focus: () => ({ x: cover.offsetLeft + r, y: cover.offsetTop + r, r: r * PLATTER }),

    frame(now) {
      const dt = last === null ? 16 : Math.min(100, now - last);
      last = now;
      if (!palette) return;
      deck.step(dt);

      const plates = deck.plates();
      for (const [plate, record] of shown) {
        if (plates.includes(plate)) continue;
        record.el.remove();
        shown.delete(plate);
      }
      for (const plate of plates) {
        if (plate.phase === 'waiting') continue;
        const { el, shadow, disc, label } = shown.get(plate) ?? addRecord(plate);
        const { x, lift, turn, alpha } = plate;
        el.style.transform = `translateX(${x * away}px)`;
        el.style.opacity = String(alpha);
        disc.style.transform = `scale(${1 + CARRIED * lift})`;
        label.style.transform = `rotate(${turn}rad)`;
        shadow.style.transform = `translate(${0.2 * lift * r}px, ${0.26 * lift * r}px) scale(${1 + 0.12 * lift})`;
        shadow.style.opacity = String(Math.min(1, lift * 4) * (1 - 0.35 * lift));
      }

      const { angle, lift } = deck.arm;
      const turned = `rotate(${angle}rad)`;
      arm.style.transform = `${turned} scale(${1 + 0.012 * lift})`;
      const drop = (0.018 + 0.04 * lift) * r;
      armShadow.style.transform = `translate(${drop * 0.8}px, ${drop}px) ${turned}`;
      armShadow.style.opacity = String(0.5 - 0.16 * lift);
    },
  };
}

export default {
  about: 'a record on a table, the arm showing how far the song is',
  visualizer: ripple,
  colors: 'cover',
  createScene,
};
