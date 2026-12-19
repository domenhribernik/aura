// Ripple: the music as one line around the record, and on every beat a copy of it
// that spreads out over the table, smoothing into a circle as it fades.
import { mixRgb } from '../../../renderer/motion.js';
import { WHITE, css } from '../../../renderer/paint.js';

const POINTS = 120;
const LIFE_MS = 5200;
const CALM_MS = 1500; // until a ring has lost most of its shape
const SOONEST_MS = 280; // between two rings
const LATEST_MS = 1300; // without a beat to follow
const SOUNDING = 0.12;

const SMOOTHING = 9; // passes; fewer give the line corners

const smoothstep = (t) => t * t * (3 - 2 * t);

// The spectrum bent into a closed line, as POINTS values clockwise from the right.
// Bass sits at the two sides, left channel on the left, and treble meets at the
// top and the bottom: the line swells sideways, where the room is.
export function wrap(left, right) {
  const top = left.length - 1;
  const at = (bands, k) => {
    const i = Math.min(top - 1, Math.floor(k));
    return bands[i] + (bands[i + 1] - bands[i]) * (k - i);
  };
  let line = new Float32Array(POINTS);
  for (let i = 0; i < POINTS; i++) {
    const angle = (i / POINTS) * 2 * Math.PI;
    const c = Math.cos(angle);
    const k = (Math.asin(Math.min(1, Math.abs(Math.sin(angle)))) / (Math.PI / 2)) * top;
    const mix = smoothstep(Math.min(1, Math.max(0, 0.5 + c * 2))); // the channels meet softly
    line[i] = at(left, k) * (1 - mix) + at(right, k) * mix;
  }
  for (let pass = 0; pass < SMOOTHING; pass++) {
    line = line.map((v, i) => (line[(i + POINTS - 1) % POINTS] + 2 * v + line[(i + 1) % POINTS]) / 4);
  }
  return line;
}

let rings = []; // { line, age }, newest first
let since = Infinity;
let line = new Float32Array(POINTS);

// Where the rings start and how far they go, in device px.
const place = ({ focus: { x, y, r } }) => ({ x, y, from: r * 1.07, swell: r * 0.3, to: r * 2.9 });

function trace(ctx, { x, y }, radius, swell, values, s = 1) {
  const point = (i) => {
    const angle = (i / POINTS) * 2 * Math.PI;
    const r = radius + swell * values[i % POINTS];
    return [(x + r * Math.cos(angle)) * s, (y + r * Math.sin(angle)) * s];
  };
  ctx.beginPath();
  let [px, py] = point(0);
  const [lx, ly] = point(POINTS - 1);
  ctx.moveTo((lx + px) / 2, (ly + py) / 2);
  for (let i = 1; i <= POINTS; i++) {
    const [nx, ny] = point(i);
    ctx.quadraticCurveTo(px, py, (px + nx) / 2, (py + ny) / 2);
    [px, py] = [nx, ny];
  }
  ctx.closePath();
}

export default {
  bandsPerChannel: 24,

  draw(ctx, view) {
    const { left, right, w, h, dpr, colors, presence, dt, kick } = view;
    const spot = place(view);
    line = wrap(left, right);

    since += dt;
    const loudest = line.reduce((a, b) => Math.max(a, b), 0);
    if (loudest > SOUNDING && since > SOONEST_MS && (kick || since > LATEST_MS)) {
      rings.unshift({ line, age: 0 });
      since = 0;
    }
    for (const ring of rings) ring.age += dt;
    rings = rings.filter((ring) => ring.age < LIFE_MS);

    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = 'round';
    for (const ring of rings) {
      const t = ring.age / LIFE_MS;
      const shade = t < 0.5 ? mixRgb(colors[0], colors[1], t * 2) : mixRgb(colors[1], colors[2], t * 2 - 1);
      trace(ctx, spot, spot.from + (spot.to - spot.from) * t, spot.swell * Math.exp(-ring.age / CALM_MS), ring.line);
      ctx.lineWidth = 1.5 * dpr;
      ctx.strokeStyle = css(shade, 0.6 * (1 - t) ** 1.6 * presence);
      ctx.stroke();
    }
    trace(ctx, spot, spot.from, spot.swell, line);
    ctx.lineWidth = 2 * dpr;
    ctx.strokeStyle = css(mixRgb(colors[0], WHITE, 0.25), 0.9 * presence);
    ctx.stroke();
  },

  drawGlow(glow, view, gw) {
    const s = gw / view.w;
    const spot = place(view);
    trace(glow, spot, spot.from, spot.swell, line, s);
    glow.lineWidth = Math.max(2, spot.swell * 0.12 * s);
    glow.strokeStyle = css(view.colors[0], 0.6);
    glow.stroke();
  },
};
