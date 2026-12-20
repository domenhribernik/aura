// The buildings beside the expressway: one plot after another on both sides,
// each with a solid building and perhaps a sign. Numbers only; street.glsl.js
// draws them as boxes, so every wall you could see from the road is there.
// The road is an expressway on stilts: heights count from its surface, the
// street is far below, and the city, which is the visualizer, shows over the roofs.
import { SPOTS } from './paint.js';

export const PLOT = 17; // metres of road each building has to itself
export const PLOTS = 24; // on one side, from the one beside you to the haze
export const FLOOR = 3;
export const TALLEST = 15; // no roof, hut or sign is higher
const CLEAR = 17; // the nearest a wall comes to the middle of the road
const TALL_SHAPE = 164 / 624; // a sign's width / height, as painted
const WIDE_SHAPE = 490 / 180;

const hash = (n) => {
  const v = Math.sin(n * 91.7 + 4.1) * 43758.5453;
  return v - Math.floor(v);
};

// What stands on plot `n` (side -1 left, 1 right), or null for an empty one.
// x is metres from the middle of the road outward, z metres from the plot's start.
export function building(n, side) {
  const roll = (k) => hash(n * 2 + (side > 0 ? 1 : 0) + k * 0.137);
  if (roll(1) < 0.12) return null;
  const floors = roll(2) < 0.5 ? 1 : roll(2) < 0.9 ? 2 : 3; // above the road
  const height = floors * FLOOR + 0.9 + 1.2 * roll(3);
  const x0 = CLEAR + 2.5 * roll(4);
  const x1 = x0 + 9 + 6 * roll(5);
  const z0 = 0.4 + 3 * roll(6);
  const z1 = PLOT - 0.4 - 2 * roll(7);
  const hut = roll(8) > 0.55 ? 1.5 + 0.7 * roll(9) : 0; // stairs and tanks on the roof
  // Counted on from plot to plot, so no sign is next to its twin.
  const turn = n + (side > 0 ? 2 : 0);
  let sign = null;
  if (floors > 1 && roll(10) < 0.85) {
    // Upright, on brackets at the corner you see first.
    const high = Math.min(6, height - 1.8);
    const wide = high * TALL_SHAPE;
    sign = { kind: (turn * 3 + Math.floor(roll(11) * 2)) % SPOTS.tall.length, x: x0 - 0.2 - wide / 2, y: 1.2, wide, high };
  } else if (floors < 2 && roll(10) < 0.3) {
    // Lying, on legs at the edge of the roof.
    const wide = Math.min(5, x1 - x0 - 1);
    sign = { kind: SPOTS.tall.length + (turn % SPOTS.wide.length), x: x0 + 0.4 + wide / 2, y: height + 0.7, wide, high: wide / WIDE_SHAPE };
  }
  return { x0, x1, z0, z1, height, hut, sign, seed: roll(12) };
}

export function createRoadside() {
  // Left side first, nearest first; four numbers a plot in each.
  const place = new Float32Array(PLOTS * 8); // z0, z1, x0, x1, z from you; z1 = 0: empty
  const shape = new Float32Array(PLOTS * 8); // height, hut, seed, the sign's width
  const sign = new Float32Array(PLOTS * 8); // x, y, height, kind; kind -1: none
  let first = null;
  let plots = [];

  return function roadside(distance) {
    const now = Math.floor(distance / PLOT);
    if (now !== first) {
      first = now;
      plots = [-1, 1].flatMap((side) => Array.from({ length: PLOTS }, (_, i) => building(first + i, side)));
      plots.forEach((b, i) => {
        shape.set(b ? [b.height, b.hut, b.seed, b.sign?.wide ?? 0] : [0, 0, 0, 0], i * 4);
        sign.set(b?.sign ? [b.sign.x, b.sign.y, b.sign.high, b.sign.kind] : [0, 0, 0, -1], i * 4);
      });
    }
    plots.forEach((b, i) => {
      const z = (first + (i % PLOTS)) * PLOT - distance;
      place.set(b ? [z + b.z0, z + b.z1, b.x0, b.x1] : [0, 0, 0, 0], i * 4);
    });
    return { place, shape, sign };
  };
}
