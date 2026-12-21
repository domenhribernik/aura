// The skirt. It is not a cloth that swings by itself: its shape follows from her pose, so when
// she stands still it does too. It falls from her waist, wide enough for her legs, and opens
// when she turns.
import { approach } from '../../../renderer/motion.js';

const ROUND = 96; // points round
const DOWN = 22; // and from the waist to the hem
const LONG = 0.53;
const LEVELS = 14; // heights at which her legs are looked at
const WAYS = 48; // and directions
const FLARE = 0.4; // metres wider for every metre down
const FOLDS = 11;
const BESIDE = 5; // columns to either side that a leg lifts too
const EASY = 0.62; // how steeply it comes out over her hips and knees
const SLOPE = Math.hypot(1, EASY);
const SLANT = EASY / SLOPE;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;

export function createDress(body, poise) {
  const { points, joints, weights, kinds, waist: WAIST } = body; // its height, standing
  // The waist: points of her body there, each with the bones that carry it.
  const ring = Array.from({ length: ROUND }, (_, i) => {
    const angle = (i / ROUND) * 2 * Math.PI;
    const [sx, sz] = [Math.sin(angle), Math.cos(angle)];
    let best = { off: Infinity };
    for (let v = 0; v < body.count; v++) {
      if (kinds(v) !== 0) continue;
      const [x, y, z] = [points[v * 3], points[v * 3 + 1], points[v * 3 + 2]];
      if (Math.abs(y - WAIST) > 0.025 || Math.abs(x) > 0.2) continue;
      const far = x * sx + z * sz;
      const off = Math.abs(x * sz - z * sx) + Math.abs(y - WAIST);
      if (far > 0 && off < best.off) best = { off, v, far };
    }
    return { v: best.v, far: best.far };
  });
  // Evened out, so that the belt is a smooth line.
  const even = ring.map((_, i) => {
    let sum = 0;
    for (let k = -3; k <= 3; k++) sum += ring[(i + k + ROUND) % ROUND].far;
    return sum / 7 + 0.005;
  });
  const belt = ring.map((_, i) => {
    const angle = (i / ROUND) * 2 * Math.PI;
    // Carried as its neighbours are: else the belt would have steps when she bends.
    const share = new Map();
    for (let near = -8; near <= 8; near++) {
      const { v } = ring[(i + near + ROUND) % ROUND];
      for (let k = 0; k < 4; k++) share.set(joints[v * 4 + k], (share.get(joints[v * 4 + k]) ?? 0) + weights[v * 4 + k] * (9 - Math.abs(near)));
    }
    return {
      at: [Math.sin(angle) * even[i], WAIST, Math.cos(angle) * even[i]],
      by: [...share].filter(([, w]) => w > 0),
    };
  });
  const waist = new Float32Array(ROUND * 3);
  function carry() {
    belt.forEach(({ at, by }, i) => {
      let all = 0;
      const p = [0, 0, 0];
      for (const [b, w] of by) {
        all += w;
        for (let r = 0; r < 3; r++) {
          const o = b * 12 + r * 4;
          p[r] += w * (poise.skin[o] * at[0] + poise.skin[o + 1] * at[1] + poise.skin[o + 2] * at[2] + poise.skin[o + 3]);
        }
      }
      for (let k = 0; k < 3; k++) waist[i * 3 + k] = p[k] / all;
    });
  }

  // Her legs as balls: [middle, radius], the skirt goes round them all.
  const LEGS = [['thigh', 'shin', 0.07, 0.056, 6], ['shin', 'foot', 0.054, 0.04, 5]];
  const balls = [];
  function legs() {
    balls.length = 0;
    for (const s of ['L', 'R']) {
      for (const [from, to, ra, rb, count] of LEGS) {
        const a = poise.at[poise.id[`${from}.${s}`]];
        const b = poise.at[poise.id[`${to}.${s}`]];
        for (let i = 0; i < count; i++) {
          const t = (i + 0.7) / count;
          balls.push([mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), mix(ra, rb, t) + 0.014]);
        }
      }
    }
  }

  const ways = Array.from({ length: WAYS }, (_, k) => [Math.sin((k / WAYS) * 2 * Math.PI), Math.cos((k / WAYS) * 2 * Math.PI)]);
  const hull = new Float32Array(LEVELS * WAYS); // how far her legs reach each way
  const most = new Float32Array(ROUND);
  const need = new Float32Array(LEVELS * ROUND); // and how far out that puts every column
  const wide = new Float32Array(LEVELS * ROUND); // the same, eased in time
  let fresh = true;
  let turning = 0;
  let before = null;
  const level = LONG / (LEVELS - 1);

  let snug = 0.1; // half as wide as her waist
  const opened = () => FLARE + 0.5 * Math.min(1, Math.abs(turning) / 7);
  const loose = (down) => 0.9 * snug + 0.97 * opened() * down * (1 - (0.25 * down) / LONG);

  function room(cx, cy, cz, dt) {
    for (let j = 0; j < LEVELS; j++) {
      const y = cy - j * level;
      for (let k = 0; k < WAYS; k++) {
        let far = -1;
        for (const [x, by, z, r] of balls) {
          // Above a leg the cloth comes down to it in a slant, not in a step.
          const off = y - by;
          const here = off > SLANT * r ? SLOPE * r - EASY * off : off > -r ? Math.sqrt(r * r - off * off) : -1;
          const reach = (x - cx) * ways[k][0] + (z - cz) * ways[k][1] + here;
          if (reach > far) far = reach;
        }
        // Below what holds it out, cloth falls nearly straight.
        const over = j ? hull[(j - 1) * WAYS + k] - 0.35 * level : 0;
        hull[j * WAYS + k] = Math.max(far, over);
      }
    }
    for (let i = 0; i < ROUND; i++) {
      const [ox, oz] = out[i];
      for (let j = 0; j < LEVELS; j++) {
        // The cloth is tight round both legs: no further out than any straight side of them.
        let far = Infinity;
        for (let k = 0; k < WAYS; k++) {
          const c = ways[k][0] * ox + ways[k][1] * oz;
          if (c > 0.25) far = Math.min(far, Math.max(0, hull[j * WAYS + k]) / c);
        }
        const o = j * ROUND + i;
        need[o] = far;
      }
    }
    // Over a knee the cloth makes a round, not a corner: every column goes as far out as those
    // beside it, and then the mean of those. That is never less than its leg needs.
    for (let j = 0; j < LEVELS; j++) {
      const row = j * ROUND;
      for (let i = 0; i < ROUND; i++) {
        most[i] = 0;
        for (let k = -BESIDE; k <= BESIDE; k++) most[i] = Math.max(most[i], need[row + ((i + k + ROUND) % ROUND)]);
      }
      for (let i = 0; i < ROUND; i++) {
        let sum = 0;
        for (let k = -BESIDE; k <= BESIDE; k++) sum += most[(i + k + ROUND) % ROUND];
        const far = sum / (2 * BESIDE + 1);
        wide[row + i] = fresh ? far : approach(wide[row + i], far, dt * 1000, 8, 170);
      }
    }
    fresh = false;
  }

  const out = Array.from({ length: ROUND }, () => [0, 1]);
  const across = ROUND + 1;
  const place = new Float32Array(across * DOWN * 3);
  const grid = new Float32Array(across * DOWN * 6);
  const folds = Array.from({ length: ROUND }, (_, i) => {
    const a = (i / ROUND) * 2 * Math.PI;
    return Math.cos(FOLDS * a + 0.6 * Math.sin(2 * a)) * (0.75 + 0.25 * Math.sin(3 * a + 1));
  });

  function hang() {
    const seg = LONG / (DOWN - 1);
    const slope = opened();
    for (let i = 0; i < ROUND; i++) {
      const base = Math.hypot(waist[i * 3] - middle[0], waist[i * 3 + 2] - middle[2]);
      let far = base;
      let y = waist[i * 3 + 1];
      const top = y;
      for (let j = 0; j < DOWN; j++) {
        const t = j / (DOWN - 1);
        if (j) {
          const deep = clamp((top - y + seg) / level, 0, LEVELS - 1.001);
          const l = Math.floor(deep);
          const legsAt = mix(wide[l * ROUND + i], wide[(l + 1) * ROUND + i], deep - l);
          const free = base + slope * (top - y + seg) * (1 - 0.25 * t) + folds[i] * 0.03 * t;
          // The two meet softly, and folds never go into her legs.
          const d = free - legsAt;
          const want = Math.max(free, legsAt) + 0.02 * Math.max(0, 1 - Math.abs(d) / 0.05) ** 2 + 0.007 * t * (1 + folds[i]);
          const step = clamp(want - far, -0.5 * seg, 0.94 * seg);
          far += step;
          y -= Math.sqrt(seg * seg - step * step);
        }
        // The hem comes a little after her when she turns.
        const lag = -turning * 0.035 * t * t;
        const [c, s] = [Math.cos(lag), Math.sin(lag)];
        const [ox, oz] = out[i];
        const o = (j * across + i) * 3;
        place[o] = middle[0] + (ox * c + oz * s) * far;
        place[o + 1] = y;
        place[o + 2] = middle[2] + (oz * c - ox * s) * far;
      }
    }
    for (let j = 0; j < DOWN; j++) for (let k = 0; k < 3; k++) place[(j * across + ROUND) * 3 + k] = place[j * across * 3 + k];
  }

  function finish() {
    for (let j = 0; j < DOWN; j++) {
      const row = j * across;
      const over = Math.max(0, j - 1) * across;
      const under = Math.min(DOWN - 1, j + 1) * across;
      for (let i = 0; i < across; i++) {
        const here = i % ROUND;
        const l = (row + ((i + ROUND - 1) % ROUND)) * 3;
        const r = (row + ((i + 1) % ROUND)) * 3;
        const u = (over + here) * 3;
        const d = (under + here) * 3;
        const [ax, ay, az] = [place[r] - place[l], place[r + 1] - place[l + 1], place[r + 2] - place[l + 2]];
        const [bx, by, bz] = [place[d] - place[u], place[d + 1] - place[u + 1], place[d + 2] - place[u + 2]];
        const [nx, ny, nz] = [by * az - bz * ay, bz * ax - bx * az, bx * ay - by * ax];
        const long = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        const o = (row + i) * 6;
        const p = (row + i) * 3;
        grid[o] = place[p];
        grid[o + 1] = place[p + 1];
        grid[o + 2] = place[p + 2];
        grid[o + 3] = nx / long;
        grid[o + 4] = ny / long;
        grid[o + 5] = nz / long;
      }
    }
  }

  const triangles = [];
  for (let j = 0; j < DOWN - 1; j++) {
    for (let i = 0; i < ROUND; i++) {
      const a = j * across + i;
      const b = a + across;
      triangles.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const middle = [0, 0, 0];
  return {
    grid,
    triangles: Uint16Array.from(triangles),
    wide: across,
    down: DOWN,
    // Puts the skirt on her as she is now.
    move(dt) {
      carry();
      middle.fill(0);
      for (let i = 0; i < ROUND; i++) for (let k = 0; k < 3; k++) middle[k] += waist[i * 3 + k] / ROUND;
      for (let i = 0; i < ROUND; i++) {
        const [x, z] = [waist[i * 3] - middle[0], waist[i * 3 + 2] - middle[2]];
        const long = Math.hypot(x, z) || 1;
        out[i] = [x / long, z / long];
        snug = i ? snug + long / ROUND : long / ROUND;
      }
      const facing = Math.atan2(out[0][0], out[0][1]);
      const turned = before === null ? 0 : Math.atan2(Math.sin(facing - before), Math.cos(facing - before));
      before = facing;
      turning = approach(turning, clamp(turned / Math.max(dt, 0.004), -9, 9), dt * 1000, 160, 260);
      legs();
      room(...middle, dt);
      hang();
      finish();
      return grid;
    },
  };
}
