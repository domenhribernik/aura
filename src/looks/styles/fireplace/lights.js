// Lights: the music in a curtain of fairy lights on the chimney breast. Each wire is a
// band, bass beside the picture and treble at the ends, left channel on the left. It
// lights from the mantel up, so the lit tops draw one smooth wave across the wall.
// The shaders draw it (room.glsl.js); here is how high each wire is lit.
import { approach } from '../../../renderer/motion.js';
import { STRANDS } from './room.js';

const RISE_MS = 25; // on top of the engine's own smoothing
const FALL_MS = 260;
const LEVEL_MS = [220, 700];

export const curtain = {
  bands: new Float32Array(2 * STRANDS), // left treble … bass … right treble, 0..1
  colors: null,
  level: 0, // how loud the song is, slowly followed
  presence: 0.7,
};

// Neighbours pull each other along, so no wire stands out of the wave.
export function soften(bands) {
  return bands.map((v, i) => {
    const before = bands[Math.max(0, i - 1)];
    const after = bands[Math.min(bands.length - 1, i + 1)];
    return 0.25 * before + 0.5 * v + 0.25 * after;
  });
}

// Quiet passages still show, loud ones keep some wall above them.
export const height = (v) => Math.min(1, 1.3 * v) ** 0.7;

// How high every wire is lit, left to right, with only `strands` of them a side in the
// window: those share all the bands between them. Wires outside it copy the last.
export function spread(bands, strands) {
  const side = bands.length / 2;
  const at = (i, hand) => bands[hand < 0 ? side - 1 - i : side + i];
  return Float32Array.from({ length: bands.length }, (_, n) => {
    const hand = n < side ? -1 : 1;
    const wire = Math.min(strands - 1, hand < 0 ? side - 1 - n : n - side);
    const band = strands > 1 ? (wire * (side - 1)) / (strands - 1) : 0;
    const low = Math.floor(band);
    const t = band - low;
    return at(low, hand) * (1 - t) + at(Math.min(side - 1, low + 1), hand) * t;
  });
}

export default {
  bandsPerChannel: STRANDS,

  draw(ctx, { left, right, colors, presence, dt }) {
    const line = Float32Array.from([...left].reverse().concat([...right]), height);
    soften(soften(line)).forEach((v, i) => {
      curtain.bands[i] = approach(curtain.bands[i], v, dt, RISE_MS, FALL_MS);
    });
    const mean = line.reduce((a, b) => a + b, 0) / line.length;
    curtain.level = approach(curtain.level, Math.min(1, mean * 1.6), dt, ...LEVEL_MS);
    curtain.colors = colors;
    curtain.presence = presence;
  },

  drawGlow() {}, // the bulbs light the wall themselves
};
