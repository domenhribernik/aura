// How the fire behaves, without drawing it: where it burns, how strongly each place
// burns right now, and how much light that throws to each side of the room.
import { approach } from '../../../renderer/motion.js';

// Where gas leaves the wood, in hearth units, three places for each of the four sheets
// of flame, from the back one to the front one.
export const BURNERS = [
  { x: -0.13, y: 0.098, wide: 0.07, strong: 0.95 },
  { x: 0.0, y: 0.106, wide: 0.07, strong: 0.95 },
  { x: 0.13, y: 0.1, wide: 0.07, strong: 0.95 },
  { x: -0.155, y: 0.085, wide: 0.055, strong: 0.95 },
  { x: -0.045, y: 0.09, wide: 0.07, strong: 1 },
  { x: 0.08, y: 0.088, wide: 0.07, strong: 0.92 },
  { x: -0.09, y: 0.074, wide: 0.06, strong: 0.86 },
  { x: 0.04, y: 0.072, wide: 0.065, strong: 0.95 },
  { x: 0.155, y: 0.078, wide: 0.055, strong: 0.95 },
  { x: -0.12, y: 0.056, wide: 0.045, strong: 0.5 },
  { x: -0.02, y: 0.054, wide: 0.05, strong: 0.62 },
  { x: 0.1, y: 0.056, wide: 0.045, strong: 0.5 },
];
const HEAT_MS = { rise: 500, fall: 900 };
const FLARE_MS = 1500;
const LIGHT_MS = 170; // nothing quicker than this reaches the room

// A slow wander between -1 and 1 that never repeats in an evening.
const wander = (t, seed) =>
  0.5 * Math.sin(t * 1.9 + seed * 2.4) + 0.3 * Math.sin(t * 3.7 + seed * 5.1) + 0.2 * Math.sin(t * 7.3 + seed * 1.7);

export function createBreath({ calm = false } = {}) {
  let t = 40;
  let heat = null;
  let flare = Infinity;
  const strength = BURNERS.map(() => 0);
  const light = { left: 0, right: 0 };

  function step(dtMs, target) {
    t += dtMs / 1000;
    heat = heat === null ? target : approach(heat, target, dtMs, HEAT_MS.rise, HEAT_MS.fall);
    flare += dtMs;
    const s = flare / FLARE_MS;
    const lift = s < 1 ? Math.sin(Math.PI * Math.min(1, s * 2.2) / 2) * (1 - s) ** 1.2 : 0;
    const depth = calm ? 0.12 : 0.3;
    const sides = { left: 0, right: 0 };
    let all = 0;
    BURNERS.forEach((b, i) => {
      strength[i] = b.strong * heat ** 0.75 * (1 + depth * wander(t * (calm ? 0.5 : 1), i * 1.3)) * (1 + 0.5 * lift);
      const share = 0.5 + b.x * 2.2;
      sides.left += strength[i] * (1 - share);
      sides.right += strength[i] * share;
      all += b.strong;
    });
    for (const side of ['left', 'right']) {
      const now = Math.min(1.5, (2 * sides[side]) / all);
      light[side] = light[side] ? approach(light[side], now, dtMs, LIGHT_MS, LIGHT_MS) : now;
    }
  }

  return {
    light,
    strength,
    step,
    get heat() {
      return heat ?? 0;
    },
    flare() {
      if (!calm) flare = 0;
    },
  };
}
