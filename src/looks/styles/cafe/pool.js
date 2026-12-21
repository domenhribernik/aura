// The pool at the foot of the wall. Its surface is the spectrum, bass in the middle,
// slowed until it swells rather than twitches. Flat colour: no glow, no gradient.
import { approach, mixRgb } from '../../../renderer/motion.js';
import { curvePoints } from '../../../renderer/curve.js';
import { css, trace } from '../../../renderer/paint.js';

const BANDS = 48;
const SWELLS = 12; // points a side
const PER_SWELL = BANDS / SWELLS;
const ATTACK_MS = 80;
const RELEASE_MS = 420;
const LIFT = 1.15;
const TREBLE_GAIN = 1.7; // treble is quieter than bass; the surface shouldn't show it
const LIP = 0.016; // of the window's height
const SPILL = 0.05; // how far over the top a full flood stands
// The part of the window the surface moves in when nothing floods. Only this is drawn
// anew each frame: a flood lifts it whole, with plain colour below, so that a 4K
// screen stays smooth. style.css gives the canvas the same place.
export const BAND = { top: 0.58, height: 0.4 };
const STILLER = 0.8; // how much of the wave is gone while it floods
const TAU = Math.PI * 2;

// 48 bands to 12 broad swells, evened out with their neighbours.
export function swells(bands) {
  let out = Array.from({ length: SWELLS }, (_, s) => {
    let sum = 0;
    for (let i = 0; i < PER_SWELL; i++) sum += bands[s * PER_SWELL + i];
    return (sum / PER_SWELL) * (1 + ((TREBLE_GAIN - 1) * s) / (SWELLS - 1));
  });
  for (let pass = 0; pass < 2; pass++) {
    out = out.map((v, i) => (out[Math.max(0, i - 1)] + 2 * v + out[Math.min(SWELLS - 1, i + 1)]) / 4);
  }
  // Averaging took the peaks down: lift them again, rounding off at the top.
  return out.map((v) => Math.tanh(v * LIFT));
}

export function createPool() {
  let left = new Array(SWELLS).fill(0);
  let right = new Array(SWELLS).fill(0);
  let time = 0;
  let surface = []; // in fractions of the window, before the flood lifts it
  let lift = 0; // how far up that is now
  let colours = null; // { pool, lip } as drawn now
  let blend = null; // { from, to, at, over }
  // Set by the scene: where the surface rests, the highest a swell may reach (both
  // from the top, 0..1) and how far a flood has risen (0..1).
  const state = { level: 0.84, ceiling: 0.64, flood: 0 };

  function advance({ left: l, right: r, dt, calm }) {
    time += dt;
    const ease = (now, next) => next.map((v, i) => approach(now[i], v, dt, ATTACK_MS, RELEASE_MS));
    left = ease(left, swells(l));
    right = ease(right, swells(r));
    if (blend) {
      blend.at += dt;
      const t = Math.min(1, blend.at / blend.over);
      colours = { pool: mixRgb(blend.from.pool, blend.to.pool, t), lip: mixRgb(blend.from.lip, blend.to.lip, t) };
      if (t === 1) blend = null;
    }
    const { level, ceiling, flood } = state;
    lift = (level + SPILL) * flood;
    const room = Math.max(0.04, level - ceiling) * (1 - STILLER * Math.min(1, flood * 3));
    const roll = calm ? 0 : 1;
    surface = curvePoints(left, right, 1).map(([x, v]) => {
      const drift =
        0.007 * Math.sin(TAU * (x * 1.1 - time / 23000)) + 0.0045 * Math.sin(TAU * (x * 1.9 + time / 37000) + 1);
      return [x, level - v ** 0.8 * room - drift * roll];
    });
  }

  return {
    state,

    // The surface under the lip, as [x, y] in fractions of the window.
    surface: () => surface.map(([x, y]) => [x, y + LIP - lift]),
    get lift() {
      return lift;
    },
    get colour() {
      return colours?.pool;
    },

    tint(next, over) {
      if (!colours || !over) {
        colours = next;
        blend = null;
      } else {
        blend = { from: colours, to: next, at: 0, over };
      }
    },

    visualizer: {
      bandsPerChannel: BANDS,

      draw(ctx, view) {
        const { w, h } = view;
        advance(view);
        ctx.clearRect(0, 0, w, h);
        if (!colours) return;
        for (const [colour, drop] of [
          [colours.lip, 0],
          [colours.pool, LIP],
        ]) {
          trace(ctx, surface.map(([x, y]) => [x * w, ((y + drop - BAND.top) / BAND.height) * h]));
          ctx.lineTo(w, h);
          ctx.lineTo(0, h);
          ctx.closePath();
          ctx.fillStyle = css(colour);
          ctx.fill();
        }
      },

      drawGlow() {}, // paint doesn't glow
    },
  };
}
