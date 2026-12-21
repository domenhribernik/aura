// The music as it runs through the code. It comes in at the lowest lines, where the typing is,
// and rolls up the page from line to line, lower the further it gets.
// Nothing here draws.
import { curvePoints, curveY } from '../../../renderer/curve.js';

const ROW_MS = 46; // from one line to the next
const AT_ONCE = 3; // the lines that move with the beat itself
const KEPT_MS = 2400;
const REST = 0.112; // as high as the engine lets a silent curve breathe; the code lies flat then
const SOFT = [0.25, 0.5, 0.25];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);

// How far a line may rise, 0..1. The one being typed stays nearly where it is.
export const reach = (row, rows) => (0.16 + 0.84 * smooth(clamp01(row / AT_ONCE))) * (1 - 0.5 * clamp01(row / rows));

// The curve through three neighbours, at t (-0.5..0.5) from the middle one, as page.glsl.js has it.
const between = (a, b, c, t) => a * 0.5 * (0.5 - t) ** 2 + b * (0.75 - t * t) + c * 0.5 * (0.5 + t) ** 2;

export function createSwell() {
  let past = []; // the newest first, each { age, line }
  let across = 0;

  // A line's height at each of the points, `age` ms ago.
  function ago(age, i) {
    let k = 0;
    while (k < past.length - 1 && past[k + 1].age <= age) k++;
    const here = past[k];
    const next = past[k + 1];
    if (!next || age <= here.age) return here.line[i];
    return here.line[i] + ((next.line[i] - here.line[i]) * (age - here.age)) / (next.age - here.age);
  }

  const swell = {
    // Points across the page.
    get across() {
      return across;
    },

    step(dt, left, right, loud = 1) {
      const raw = curvePoints(left, right, 1).map(([, v]) => clamp01((-curveY(v, 0, 1) - REST) / (1 - REST)) * loud);
      if (raw.length !== across) past = [];
      across = raw.length;
      const at = (i) => raw[Math.min(across - 1, Math.max(0, i))];
      const line = Float32Array.from(raw, (_, i) => SOFT.reduce((sum, k, j) => sum + k * at(i + j - 1), 0));
      for (const frame of past) frame.age += dt;
      past.unshift({ age: 0, line });
      while (past.at(-1).age > KEPT_MS) past.pop();
    },

    // How high every point of `rows` lines stands, 0..1, the lowest line first. `up` is how far
    // the lines are from their places, in lines; push, { x, wide, high }, lifts them all at x.
    rows(rows, { up = 0, push = null, still = false } = {}) {
      const out = new Float32Array(rows * across);
      for (let r = 0; r < rows; r++) {
        const row = Math.max(0, r + up);
        const most = reach(row, rows);
        const age = still ? 0 : Math.max(0, row - AT_ONCE) * ROW_MS;
        for (let i = 0; i < across; i++) {
          let high = ago(age, i);
          if (push) high = Math.max(high, push.high * Math.exp(-(((i / (across - 1) - push.x) / push.wide) ** 2)));
          out[r * across + i] = high * most;
        }
      }
      return out;
    },

    // The height of one of those lines at x, 0..1 across.
    at(heights, row, x) {
      const u = clamp01(x) * (across - 1);
      const i = Math.round(u);
      const of = (k) => heights[row * across + Math.min(across - 1, Math.max(0, k))];
      return between(of(i - 1), of(i), of(i + 1), u - i);
    },
  };
  return swell;
}
