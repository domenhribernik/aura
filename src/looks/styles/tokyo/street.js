// The lights, signs and cars outside, as a list of quads for street.glsl.js.
// Works out where each is this frame and how it looks through the windscreen.
import { FOCAL } from './cabin.js';
import { MIDDLE } from './coupe.glsl.js';
import { EYE } from './street.glsl.js';
import { lampsAhead, sweep } from './drive.js';
import { SPOTS } from './paint.js';

const LIGHT = 0;
const REFLECTION = 1;
const SOLID = 2;
const PICTURE = 3;
const SMOKE = 4;
const FIELDS = 14;
const MOST = 420;

const AMBER = [1, 0.5, 0.15];
const RED = [1, 0.035, 0.03];
const BLUE = [0.05, 0.18, 1];
const POLE = [0.008, 0.007, 0.014];
const LAMP_HIGH = 9;
const SIGN_GAP = 14;

const hash = (n) => {
  const v = Math.sin(n * 91.7 + 4.1) * 43758.5453;
  return v - Math.floor(v);
};

export function createStreet() {
  const data = new Float32Array(MOST * FIELDS);
  let items = [];

  // view: { curve, roll, zoom, shift } as the street shader has them.
  function frame({ drive, haze, bass, treble, gantry, time, calm }) {
    items = [];
    const view = { zoom: 1 - 0.012 * drive.bounce, shift: 0.0028 * drive.bounce + (calm ? 0 : 0.0012 * Math.sin(time * 9)) };
    const [cr, sr] = [Math.cos(drive.roll), Math.sin(drive.roll)];
    const project = (x, y, z) => {
      const sx = ((x + drive.curve * z * z) / z) * FOCAL;
      const sy = ((y - EYE) / z) * FOCAL - view.shift;
      // The shader turns the window into the street; this is the way back.
      return [(cr * sx - sr * sy) / view.zoom, (sr * sx + cr * sy) / view.zoom];
    };
    const add = (z, a, b, radius, kind, colour, alpha = 1, uv = [0, 0, 0, 0]) => {
      if (items.length < MOST) items.push([z, [...a, ...b, radius, kind, ...colour, alpha, ...uv]]);
    };
    const times = (colour, k) => colour.map((c) => c * k);
    const smear = calm ? 0 : drive.speed * 0.016;
    const fog = (z) => Math.exp(-z / 210);

    const light = (x, y, z, size, colour, strength, streak = true) => {
      if (z < 1.2) return;
      const a = project(x, y, z);
      const b = project(x, y, z + (streak ? Math.min(smear, z * 0.5) : 0));
      const r = (size / z) * FOCAL;
      add(z, a, b, r, LIGHT, times(colour, strength * fog(z)));
    };
    const reflection = (x, y, z, width, colour, strength, contact = 0) => {
      if (z < 3) return;
      const [sx, sy] = project(x, -y, z);
      const tall = Math.max(0.012, Math.abs(sy) * 0.55);
      const top = contact ? project(x, 0, z)[1] : Math.min(-0.005, sy + tall);
      add(z, [sx, top], [sx, sy - tall], Math.max(0.004, (width / z) * FOCAL), REFLECTION, times(colour, strength * fog(z)));
    };
    const picture = (z, x, y, wide, high, uv, shade = [1, 1, 1], alpha = 1) => {
      if (z < 1.5) return;
      const low = project(x, y, z);
      const top = project(x, y + high, z);
      add(z, low, top, ((wide / 2) / z) * FOCAL, PICTURE, shade, alpha, uv);
    };

    // Lamps on both sides, staggered.
    for (const side of [-1, 1]) {
      for (const z of lampsAhead(drive.distance, side, 9)) {
        if (z < 2) continue;
        const post = side * 6.7;
        const solid = (a, b, wide) => add(z, project(...a), project(...b), Math.max(0.0012, (wide / z) * FOCAL), SOLID, POLE, Math.min(1, fog(z) * 1.2));
        solid([post, 0, z], [post, LAMP_HIGH - 0.9, z], 0.1);
        solid([post, LAMP_HIGH - 0.95, z], [side * 5.1, LAMP_HIGH + 0.05, z], 0.08);
        light(side * 4.9, LAMP_HIGH, z, 2.7, AMBER, 2.5);
        reflection(side * 4.9, LAMP_HIGH, z, 0.75, AMBER, 1.1);
      }
    }

    // Signs on the rooftops.
    const first = Math.ceil(drive.distance / SIGN_GAP);
    for (let i = 0; i < 18; i++) {
      const n = first + i;
      const z = n * SIGN_GAP - drive.distance;
      const side = n % 2 ? 1 : -1;
      const h = hash(n);
      if (h < 0.16 || z < 8) continue;
      const tall = hash(n + 50) < 0.66;
      const x = side * (10.5 + 6 * hash(n + 9));
      const strength = 2.1 * fog(z) * (0.8 + 0.5 * treble * h);
      const shade = [strength, strength, strength];
      if (tall) {
        const uv = SPOTS.tall[Math.floor(hash(n + 3) * SPOTS.tall.length)];
        picture(z, x, 2.2 + 2.6 * h, 1.75, 6.6, uv, shade);
      } else {
        const uv = SPOTS.wide[Math.floor(hash(n + 3) * SPOTS.wide.length)];
        picture(z, x, 5 + 3 * h, 6.6, 2.4, uv, shade);
      }
    }

    // The sign for the song that has just begun.
    if (gantry !== null && gantry > 2) {
      const z = gantry;
      const beam = (a, b, wide) => add(z + 0.4, project(...a), project(...b), (wide / z) * FOCAL, SOLID, [0.02, 0.02, 0.03], fog(z));
      for (const side of [-7, 7]) beam([side, 0, z], [side, 8.3, z], 0.16);
      beam([-7, 8.3, z], [7, 8.3, z], 0.13);
      beam([-7, 7.6, z], [7, 7.6, z], 0.1);
      const bright = 0.35 + 0.75 * Math.min(1, 60 / z);
      picture(z, 0, 4.75, 10.6, 3.18, SPOTS.gantry, [bright, bright, bright], Math.min(1, (320 - z) / 60));
    }

    // The car you are following (coupe.glsl.js draws the car; this is its light).
    const { x, z, yaw, smoke } = drive.coupe;
    const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
    const onCar = (side, ahead) => [x + cy * side + sy * (ahead - MIDDLE), z + MIDDLE - sy * side + cy * (ahead - MIDDLE)];
    const brake = 0.25 + 0.75 * bass;
    for (const side of [-0.585, -0.405, 0.405, 0.585]) {
      const [lx, lz] = onCar(side, 0);
      light(lx, 0.665, Math.min(lz, z - 0.02), 0.55, RED, 0.16 + 0.5 * brake, false);
      reflection(lx, 0.6, Math.max(lz, z + 0.05), 0.16, RED, 0.8 + 2.2 * brake, 1);
    }
    if (smoke > 0.01) {
      for (const side of [-0.8, 0.8]) {
        for (let i = 0; i < 6; i++) {
          const age = (time * 1.5 + i / 6 + (side > 0 ? 0.08 : 0)) % 1;
          const [sx, sz] = onCar(side * (1 + 0.5 * age), 0.75 - 3.4 * age);
          if (sz < 3) continue;
          const at = project(sx, 0.15 + 0.55 * age, sz);
          const tone = haze.map((v, k) => 0.35 * v + 0.05 + RED[k] * 0.16 * brake * (1 - age));
          add(sz, at, at, ((0.22 + 0.85 * age) / sz) * FOCAL, SMOKE, tone, 0.5 * Math.min(1, smoke) * (1 - age) ** 1.5 * Math.min(1, age * 8), [hash(i), hash(i + 9), hash(i), hash(i + 9)]);
        }
      }
    }
    // The part of the window the car is in.
    const corners = [-1, 1].flatMap((side) => [0, 4.3].flatMap((ahead) => {
      const [bx, bz] = onCar(side * 1.06, ahead - 0.1);
      return [project(bx, -0.05, bz), project(bx, 1.42, bz)];
    }));
    const [xs, ys] = [corners.map((c) => c[0]), corners.map((c) => c[1])];
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];

    // Now and then a patrol car on the shoulder, lights turning.
    if (drive.patrol !== null && drive.patrol > 2) {
      const p = drive.patrol;
      const [red, blue] = [sweep(drive.beacon), sweep(drive.beacon + 0.5)];
      const lit = 0.5 + 0.7 * Math.max(red, blue);
      picture(p, -4.4, 0, 1.85, 1.36, SPOTS.patrol, [lit * (0.6 + red), lit * 0.6, lit * (0.6 + blue)]);
      light(-4.73, 1.28, p - 0.05, 4.2, RED, 0.5 + 3.4 * red);
      light(-4.07, 1.28, p - 0.05, 4.2, BLUE, 0.8 + 5 * blue);
      for (const dx of [-0.58, 0.58]) light(-4.4 + dx, 0.45, p - 0.05, 1.5, [1, 0.94, 0.8], 1.3);
      reflection(-4.73, 1.3, p, 0.5, RED, 0.4 + 2 * red);
      reflection(-4.07, 1.3, p, 0.5, BLUE, 0.6 + 3 * blue);
    }

    items.sort((a, b) => b[0] - a[0]);
    let n = 0;
    let beyond = 0; // how many are farther away than the car ahead
    for (const [far, fields] of items) {
      data.set(fields, n++ * FIELDS);
      if (far > z) beyond = n;
    }
    return { data, count: n, beyond, view, box };
  }

  return { frame, fields: FIELDS, most: MOST };
}
