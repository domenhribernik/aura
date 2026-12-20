// The visualizer: the smooth curve of the `full` style, in daylight colours, with
// something soft and heavy on it. Where the cat stands it gives way a little, so that
// the cat rests on it instead of on the tip of one band.
import { approach } from '../../../renderer/motion.js';
import { curvePoints, curveY } from '../../../renderer/curve.js';
import { mirroredGradient, trace } from '../../../renderer/paint.js';
import { ridgeShades } from './shades.js';

const TALLEST = 0.36; // of the window's height
const FOOT = 0.03; // the same: the curve never touches the bottom
const GIVES = 0.85; // how much the spikes flatten under the cat
const SOFT = [0.06, 0.12, 0.2, 0.24, 0.2, 0.12, 0.06];

export function createRidge() {
  let line = [[0, 0], [1, 0]]; // x from 0 to 1, height in parts of the window's

  const ridge = {
    bands: null, // { left, right } as last drawn
    cat: { x: 0.5, half: 0.1, weight: 0, top: 1 }, // x and half its width, 0 to 1; weight 0 in
    // the air; top: the highest it may be lifted, in parts of the window's height

    // One frame, without drawing. `tallest` in parts of the window's height.
    move({ left, right, dt = 16 }, tallest = TALLEST) {
      ridge.bands = { left, right };
      const raw = curvePoints(left, right, 1).map(([x, v]) => [x, FOOT - curveY(v, 0, tallest)]);
      const { x: at, half, weight, top = 1 } = ridge.cat;
      const settle = approach(0, 1, dt, 30, 30); // only under the cat: it damps what it sits on
      line = raw.map(([x, height], i) => {
        const under = weight * Math.exp(-(((x - at) / (half * 1.15)) ** 4));
        if (under < 0.01) return [x, height];
        let soft = 0;
        SOFT.forEach((k, j) => {
          soft += k * raw[Math.min(raw.length - 1, Math.max(0, i + (j - 3) * 2))][1];
        });
        const before = line.length === raw.length ? line[i][1] : soft;
        const damped = before + (soft - before) * settle;
        return [x, height + (Math.min(damped, top) - height) * GIVES * under];
      });
    },

    // The curve's height at x (0 to 1), in parts of the window's height.
    at(x) {
      const i = Math.min(line.length - 1, Math.max(0, x * (line.length - 1)));
      const low = Math.floor(i);
      const next = line[Math.min(line.length - 1, low + 1)][1];
      return line[low][1] + (next - line[low][1]) * (i - low);
    },

    visualizer: {
      bandsPerChannel: 48,

      draw(ctx, view) {
        const { w, h, maxH, dpr, colors, presence } = view;
        ridge.move(view, Math.min(TALLEST, maxH / h));
        const { fill, edge } = ridgeShades(colors);
        const points = line.map(([x, height]) => [x * w, h - height * h]);

        ctx.clearRect(0, 0, w, h);
        trace(ctx, points);
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fillStyle = mirroredGradient(ctx, w, fill);
        ctx.fill();
        ctx.globalCompositeOperation = 'destination-in';
        const fade = ctx.createLinearGradient(0, h - TALLEST * h, 0, h);
        fade.addColorStop(0, `rgb(0 0 0 / ${0.8 * presence})`);
        fade.addColorStop(1, `rgb(0 0 0 / ${0.3 * presence})`);
        ctx.fillStyle = fade;
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';

        trace(ctx, points);
        ctx.lineWidth = 2 * dpr;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = mirroredGradient(ctx, w, edge, 0.9 * presence);
        ctx.stroke();
      },

      drawGlow(glow, { w, h, colors }, gw, gh) {
        trace(glow, line.map(([x, height]) => [x * w, h - height * h]), gw / w);
        glow.lineTo(gw, gh);
        glow.lineTo(0, gh);
        glow.closePath();
        glow.fillStyle = mirroredGradient(glow, gw, ridgeShades(colors).fill, 0.6);
        glow.fill();
      },
    },
  };
  return ridge;
}
