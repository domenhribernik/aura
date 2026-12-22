// Turns what an analyser hears into the bands a visualizer draws: two channels,
// bass → treble, 0..1. Used where the window listens for itself (see ears.js).

import { approach } from './motion.js';

const LOW_HZ = 40;
const HIGH_HZ = 16000;
// Music carries much less treble than bass. Lifting it by this power of the
// frequency gives every band something to do.
const TILT = 0.25;
// Every reading flickers a little; the bands rise with the sound and fall after it.
// The bass falls faster, so that one kick is over before the next.
const RISE_MS = 25;
const FALL_MS = 250;
const BASS_FALL_MS = 20;
const BASS_HZ = 110;
// The level that reaches the top follows the music: up at once, down slowly, so a
// quiet passage stays quiet but a player turned down low still fills the window.
const LEVEL_UP_MS = 45;
const LEVEL_DOWN_MS = 5000;
const SOFTER = 0.7; // below 1 the quieter bands stand taller beside the loudest
const HISS = 10 ** (-95 / 20); // what is left when nothing plays
const QUIETEST = 10 ** (-70 / 20); // below this it is not music to be lifted

export function bandEdges(bands) {
  return Float64Array.from({ length: bands + 1 }, (_, i) => LOW_HZ * (HIGH_HZ / LOW_HZ) ** (i / bands));
}

// Returns (left, right, dt) → { left, right }, taking getFloatFrequencyData()'s
// decibels and the ms since the last call.
export function createSpectrum({ bands, sampleRate, fftSize }) {
  const edges = bandEdges(bands);
  const toBin = fftSize / sampleRate;
  const plan = Array.from({ length: bands }, (_, i) => {
    const middle = Math.sqrt(edges[i] * edges[i + 1]);
    return {
      from: Math.ceil(edges[i] * toBin),
      to: Math.floor(edges[i + 1] * toBin),
      at: middle * toBin,
      lift: (middle / 1000) ** TILT,
      rise: middle < BASS_HZ ? 1 : RISE_MS,
      fall: middle < BASS_HZ ? BASS_FALL_MS : FALL_MS,
    };
  });
  let level = QUIETEST;
  let shown = { left: new Float32Array(bands), right: new Float32Array(bands) };

  const loudness = (db) =>
    plan.map(({ from, to, at, lift }) => {
      // The lowest bands are narrower than the analyser's steps: read between two.
      const below = Math.floor(at);
      const between = at - below;
      let peak = db[below] * (1 - between) + db[below + 1] * between;
      for (let bin = from; bin <= to; bin++) peak = Math.max(peak, db[bin]);
      return Number.isFinite(peak) ? Math.max(0, 10 ** (peak / 20) * lift - HISS) : 0;
    });

  return (leftDb, rightDb, dt) => {
    const left = loudness(leftDb);
    const right = loudness(rightDb);
    const top = Math.max(...left, ...right);
    level = Math.max(QUIETEST, approach(level, top, dt, LEVEL_UP_MS, LEVEL_DOWN_MS));
    const fit = (was, values) =>
      was.map((v, i) => approach(v, Math.min(1, (values[i] / level) ** SOFTER), dt, plan[i].rise, plan[i].fall));
    shown = { left: fit(shown.left, left), right: fit(shown.right, right) };
    return shown;
  };
}
