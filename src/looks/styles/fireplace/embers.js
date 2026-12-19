// The sparks, as motion only: a few that always rise from the fire, and the great burst
// when the song changes. Places are in hearth units, with z from the fire toward you.

// From burst() until the embers are thickest in front of the picture.
export const SWAP_MS = 800;
export const MOST = 1000;
export const STRIDE = 8; // numbers a projected ember takes

const BURST = 860;
const CLOSE = 26; // of them pass right in front of the lens
const BURST_MS = 720; // how long the fire keeps throwing them
const GUSTS = [
  { x: -0.75, lean: -0.1 },
  { x: -0.3, lean: 0.12 },
  { x: 0.1, lean: -0.05 },
  { x: 0.4, lean: 0.2 },
  { x: 0.8, lean: -0.08 },
];
const EYE = 2.2; // from the fire to you
const LINTEL = 0.35; // what is still in the hearth above this has gone up the chimney
const SHUTTER = 0.015; // s; how far a spark smears
const LENS = 0.011; // how fast things blur out of focus
const FOCUS = 0.28; // the lens looks at the mantel
const LONGEST = 0.02; // s in one go

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// The same evening every time, so it can be tested.
function dice(seed) {
  let s = seed;
  return (from = 0, to = 1) => {
    s = (s + 0x6d2b79f5) | 0;
    let v = Math.imul(s ^ (s >>> 15), 1 | s);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return from + (to - from) * (((v ^ (v >>> 14)) >>> 0) / 4294967296);
  };
}

export function createEmbers({ calm = false, seed = 7 } = {}) {
  const roll = dice(seed);
  const all = [];
  let t = 0;
  let due = 0; // steady sparks owed
  let pop = 2; // s until the next crackle
  let since = Infinity; // s since the burst began
  let thrown = BURST;

  function add(p) {
    if (all.length < MOST) all.push({ age: 0, seed: roll(0, 100), bright: 1, ...p });
  }

  function spark(x = roll(-0.15, 0.15), eager = 1) {
    const out = roll() < 0.4; // into the room rather than up the chimney
    add({
      x,
      y: roll(0.07, 0.12),
      z: 0.01,
      vx: roll(-0.16, 0.16) * eager,
      vy: roll(0.35, 0.95) * eager,
      vz: out ? roll(0.3, 0.75) : 0,
      size: roll(0.0007, 0.0015),
      life: out ? roll(1.3, 2.9) : roll(0.5, 1.3),
      loose: roll(0.6, 1.3),
      lift: roll(0.25, 0.6),
      wild: 0,
    });
  }

  function throwOne(close) {
    // They leave in gusts from a few places, so they fly in wisps.
    const g = Math.floor(roll(0, GUSTS.length));
    const gust = GUSTS[g];
    const x = gust.x + (roll() + roll() - 1) * 0.3;
    const push = 0.55 + 0.75 * Math.abs(Math.sin(since * 11 + g * 1.9));
    add({
      x: 0.17 * x,
      y: roll(0.06, 0.14),
      z: roll(0.02, 0.06),
      vx: gust.lean + 0.12 * x + roll(-0.1, 0.1),
      vy: push * roll(0.75, 1.5),
      vz: close ? roll(2.6, 4.4) : roll(0.7, 1.5),
      size: close ? roll(0.0014, 0.0026) : 0.0005 + 0.0019 * roll() ** 4,
      life: close ? roll(1.3, 2.3) : 0.8 + 2.7 * roll() ** 1.6,
      loose: roll(0.7, 1.5),
      lift: roll(0.12, 0.7),
      bright: 0.2 + 1.1 * roll() ** 2.2,
      wild: g % 2 ? 1 : -1, // which way round its gust turns
    });
  }

  function move(p, dt) {
    // Air that swirls without piling up anywhere: three whirls of different sizes.
    const a = p.x * 9 + t * 1.1 + p.seed * 0.05;
    const b = p.y * 8 - t * 1.7;
    const c = p.x * 21 - t * 2.3 + p.z * 9;
    const d = p.y * 19 - t * 3.1 + p.seed * 0.1;
    const e = p.seed + t * 7;
    let wx = 0.34 * Math.sin(a) * Math.cos(b) + 0.24 * Math.sin(c + 1) * Math.cos(d) + 0.05 * Math.sin(e);
    let wy = -0.36 * Math.cos(a) * Math.sin(b) - 0.26 * Math.cos(c + 1) * Math.sin(d) + 0.05 * Math.cos(e * 1.3);
    let wz = 0.1 * Math.sin(b * 0.8 + p.seed) * Math.cos(a * 0.7);
    // Warm air rises fastest over the fire, and the burst takes a gust of it along.
    const near = Math.exp(-((p.x / 0.32) ** 2));
    const gust = Math.abs(p.wild) * Math.exp(-since / 1.3);
    wy += p.lift * (0.35 + 0.65 * near) * (1 - 0.85 * smooth(0.45, 0.8, p.y)) + 0.25 * gust * near;
    // The gust turns about itself, so paths wind round each other.
    wx += 3 * p.wild * gust * (p.z - 0.33);
    wz -= 3 * p.wild * gust * (p.x - 0.12 * p.wild);
    const drag = 1 - Math.exp(-dt * 3.4 * p.loose);
    p.vx += (wx * p.loose - p.vx) * drag;
    p.vy += (wy - p.vy) * drag;
    p.vz += (wz - p.vz) * drag;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (p.vz !== 0 && p.y > 0.3 && p.z > 0.04) p.z = Math.max(p.z, 0.13); // clear of the mantel
    p.age += dt;
  }

  return {
    get count() {
      return all.length;
    },
    get all() {
      return all;
    },
    burst() {
      if (calm) return;
      since = 0;
      thrown = 0;
    },
    step(dtMs, { heat }) {
      const steps = Math.max(1, Math.ceil(dtMs / 1000 / LONGEST));
      const dt = dtMs / 1000 / steps;
      for (let i = 0; i < steps; i++) {
        t += dt;
        since += dt;
        due += dt * (calm ? 1.2 : 5.5 * heat * heat);
        for (; due >= 1; due--) spark();
        pop -= dt;
        if (pop < 0 && !calm) {
          const x = roll(-0.14, 0.14);
          for (let n = roll(4, 11) * heat; n > 0; n--) spark(x + roll(-0.01, 0.01), roll(1, 1.7));
          pop = roll(3, 9) / heat;
        }
        // Most at the start, then fewer.
        const want = BURST * (1 - (1 - clamp01((since * 1000) / BURST_MS)) ** 1.7);
        for (; thrown < want; thrown++) throwOne(thrown % Math.round(BURST / CLOSE) === 5);
        for (let n = all.length - 1; n >= 0; n--) {
          const p = all[n];
          move(p, dt);
          if (p.age < p.life && p.y < 1.6 && p.y > 0 && p.z < EYE - 0.35) continue;
          all[n] = all[all.length - 1];
          all.pop();
        }
      }
    },
    // Writes what the lens sees: x, y, smear x, smear y, radius, blur, light, heat.
    project(out, { tall, base }) {
      const eye = tall / 2 - base;
      all.forEach((p, n) => {
        const s = EYE / (EYE - p.z);
        const x = p.x * s;
        const y = eye + (p.y - eye) * s;
        const pull = s / (EYE - p.z); // coming closer moves it outward
        const left = 1 - p.age / p.life;
        const hidden = smooth(LINTEL - 0.05, LINTEL, p.y) * (1 - smooth(0.02, 0.06, p.z));
        const flicker = 0.72 + 0.28 * Math.sin(p.seed * 9 + p.age * (17 + (p.seed % 7) * 4));
        const i = n * STRIDE;
        out[i] = x;
        out[i + 1] = y;
        out[i + 2] = (p.vx * s + p.x * pull * p.vz) * SHUTTER;
        out[i + 3] = (p.vy * s + (p.y - eye) * pull * p.vz) * SHUTTER;
        out[i + 4] = p.size * s;
        out[i + 5] = (LENS * Math.max(0, Math.abs(p.z - FOCUS) - 0.12)) / (EYE - p.z);
        out[i + 6] = smooth(0, 0.05, p.age) * smooth(0, 0.35, left) * (1 - hidden) * flicker * p.bright;
        out[i + 7] = clamp01(left * 1.15);
      });
      return all.length;
    },
  };
}
