// Grid: a wireframe landscape rolling toward you. The spectrum rises at the
// horizon as mountains, left channel on the left, and every moment of it then
// travels to the front edge, so the last few seconds drive past.
import { mixRgb } from '../../renderer/motion.js';
import { dusk } from '../../renderer/palette.js';
import { WHITE, css } from '../../renderer/paint.js';

export const FAR = 13; // depth of the horizon row; the bottom edge is depth 1
const ROW_GAP = 0.5;
export const COLS = 44; // columns stored on each side of the road
const ROAD = 4; // columns on each side that stay flat
const SHOULDER = 5; // columns over which the land then rises
const CRUISE = 6.5; // rows per second while playing
const GLIDE = 0.9; // … and while paused
const SINK_MS = 1200; // how fast the land flattens when the music pauses
const PULSE_MS = 850;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => v * v * (3 - 2 * v);
// The same jagged pattern every time: how tall column k is for its band.
const jag = (k) => 0.5 + 0.5 * Math.abs((Math.sin(k * 127.1) * 43758.5453) % 1);

// One row of heights (0..1) across the land; index COLS is the middle of the road.
function heights(left, right, presence, cols) {
  const row = new Float32Array(2 * COLS + 1);
  const bands = left.length;
  const awake = clamp01((presence - 0.7) / 0.3);
  for (let k = ROAD + 1; k <= COLS; k++) {
    const rise = smooth(clamp01((k - ROAD) / SHOULDER));
    const across = clamp01((k - ROAD - 1) / Math.max(1, cols - ROAD - 1));
    const at = across * (bands - 1);
    const i = Math.min(bands - 2, Math.floor(at));
    // Treble is quieter than bass, so the land is levelled toward the edges.
    const gain = (0.8 + 0.5 * across) * rise;
    const hills = 0.07 * awake * rise;
    for (const [side, values] of [[-1, left], [1, right]]) {
      const v = values[i] + (values[i + 1] - values[i]) * (at - i);
      row[COLS + side * k] = clamp01(v * gain * 1.2 + hills) * jag(side * k);
    }
  }
  return row;
}

// The land's memory: rows ordered far → near, the live spectrum first.
export function createTerrain() {
  let rows = [];
  let pulses = [];
  return {
    step({ left, right, dt, presence, kick = false, calm = false, cols = COLS }) {
      const awake = clamp01((presence - 0.7) / 0.3);
      const speed = GLIDE + ((calm ? GLIDE : CRUISE) - GLIDE) * awake;
      const moved = ((dt * speed) / 1000) * ROW_GAP;
      const live = { z: FAR, heights: heights(left, right, presence, cols) };

      const sink = Math.exp((-dt * (1 - awake)) / SINK_MS);
      for (const row of rows) {
        row.z -= moved;
        if (sink < 1) row.heights = row.heights.map((v) => v * sink);
      }
      if (rows.length === 0) {
        // The first frame: flat land all the way to the front.
        for (let z = FAR - ROW_GAP; z > 1 - ROW_GAP; z -= ROW_GAP) {
          rows.push({ z, heights: new Float32Array(2 * COLS + 1) });
        }
      } else if (rows[0].z <= FAR - ROW_GAP) {
        rows.unshift({ z: rows[0].z + ROW_GAP, heights: live.heights });
      }
      // Keep one row past the bottom edge, so the land always reaches it.
      while (rows.length > 1 && rows[rows.length - 2].z <= 1) rows.pop();

      if (kick) pulses.push(0);
      pulses = pulses.map((age) => age + dt / PULSE_MS).filter((age) => age < 1);
      return { rows: [live, ...rows], pulses };
    },
  };
}

// Where the land sits on the canvas. x() and y() are in device px.
export function createCamera({ w, h, maxH, dpr, horizon }) {
  const line = horizon ?? h - maxH * 0.52;
  const floor = h - line;
  const peak = horizon === null ? maxH * 0.34 : h * 0.23;
  const gap = Math.max(w / 84, 13 * dpr); // between columns at the horizon
  return {
    line,
    peak,
    cols: Math.min(COLS, Math.ceil(w / 2 / gap)),
    x: (k, z) => w / 2 + k * gap * (FAR / z),
    // Nearer land looks bigger, but less than it really would: the mountains
    // settle as they arrive instead of filling the window.
    y: (height, z) => line + floor / z - height * peak * (FAR / z) ** 0.42,
    reach: (z) => Math.min(COLS, Math.ceil((w / 2 / gap) * (z / FAR)) + 1),
  };
}

const terrain = createTerrain();

export default {
  about: 'a wireframe landscape rolling toward you',
  ground: true,
  bandsPerChannel: 48,

  draw(ctx, view) {
    const { w, h, dpr, colors, presence } = view;
    const [c1, c2, c3] = colors;
    const cam = createCamera(view);
    const { rows, pulses } = terrain.step({ ...view, cols: cam.cols });
    ctx.clearRect(0, 0, w, h);

    // One vertical gradient each for the land and its lines: colour 3 on the
    // peaks, colour 1 on the floor.
    const top = cam.line - cam.peak * 1.2;
    const land = ctx.createLinearGradient(0, top, 0, h);
    const at = (y) => clamp01((y - top) / (h - top));
    land.addColorStop(0, css(dusk(c1, 0.34, 0.15)));
    land.addColorStop(at(cam.line), css(dusk(c1, 0.19, 0.09)));
    land.addColorStop(1, css(dusk(c1, 0.1, 0.04)));
    const lines = ctx.createLinearGradient(0, top, 0, h);
    lines.addColorStop(0, css(mixRgb(c3, WHITE, 0.35)));
    lines.addColorStop(at(cam.line - cam.peak * 0.35), css(c3));
    lines.addColorStop(at(cam.line + (h - cam.line) * 0.12), css(mixRgb(c1, c2, 0.5)));
    lines.addColorStop(at(cam.line + (h - cam.line) * 0.3), css(c1));
    lines.addColorStop(1, css(c1));

    ctx.fillStyle = land;
    ctx.fillRect(0, Math.floor(cam.line), w, h);
    ctx.lineJoin = 'round';

    // Flat ground from the last row to the horizon, where the lines converge.
    ctx.beginPath();
    for (const z of [16, 21, 32]) {
      ctx.moveTo(0, cam.y(0, z));
      ctx.lineTo(w, cam.y(0, z));
    }
    for (let k = -cam.cols; k <= cam.cols; k++) {
      ctx.moveTo(cam.x(k, FAR), cam.y(0, FAR));
      ctx.lineTo(cam.x(k, 60), cam.y(0, 60));
    }
    ctx.strokeStyle = lines;
    ctx.lineWidth = 0.8 * dpr;
    ctx.globalAlpha = 0.4 * presence;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Far to near, so each strip of land hides what is behind it.
    for (let r = 0; r < rows.length - 1; r++) {
      const far = rows[r];
      const near = rows[r + 1];
      const n = cam.reach(far.z);
      const point = (row, k) => [cam.x(k, row.z), cam.y(row.heights[COLS + k], row.z)];

      ctx.beginPath();
      for (let k = -n; k <= n; k++) ctx.lineTo(...point(far, k));
      // Down to where the next row meets the ground. Closing along that row's own
      // peaks would fold the shape over itself and leave holes.
      const foot = cam.y(0, near.z);
      ctx.lineTo(cam.x(n, far.z), foot);
      ctx.lineTo(cam.x(-n, far.z), foot);
      ctx.closePath();
      ctx.fillStyle = land;
      ctx.fill();

      ctx.beginPath();
      for (let k = -n; k <= n; k++) {
        const [x, y] = point(far, k);
        if (k === -n) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let k = -n; k <= n; k++) {
        ctx.moveTo(...point(far, k));
        ctx.lineTo(...point(near, k));
      }
      const closeness = 1 - far.z / FAR;
      ctx.strokeStyle = lines;
      ctx.lineWidth = (0.8 + 1.1 * closeness) * dpr;
      ctx.globalAlpha = (0.5 + 0.4 * closeness) * presence;
      ctx.stroke();

      // A kick sends a band of light down the land.
      let lit = 0;
      for (const age of pulses) {
        const z = FAR * (1 - age) ** 1.6;
        lit = Math.max(lit, Math.exp(-(((far.z - z) / 0.8) ** 2)) * (1 - 0.5 * age));
      }
      if (lit > 0.04) {
        ctx.strokeStyle = css(mixRgb(c1, WHITE, 0.6));
        ctx.globalAlpha = lit * (0.25 + 0.55 * closeness);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  },

  // The land is opaque, so its glow is simply itself, blurred, laid on top.
  drawGlow(glow, view, gw, gh) {
    glow.drawImage(view.canvas, 0, 0, gw, gh);
  },
};
