import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOCAL, cabin } from '../src/looks/styles/tokyo/cabin.js';
import { LAMP_GAP, createDrive, lampsAhead, sweep } from '../src/looks/styles/tokyo/drive.js';
import { wrap } from '../src/looks/styles/tokyo/paint.js';
import { createStreet } from '../src/looks/styles/tokyo/street.js';
import { PLOT, PLOTS, TALLEST, building, createRoadside } from '../src/looks/styles/tokyo/roadside.js';
import { EYE, ROADSIDE } from '../src/looks/styles/tokyo/street.glsl.js';
import { buildings, roofline } from '../src/looks/styles/tokyo/skyline.js';

const SIZES = [[480, 320], [480, 1080], [540, 1080], [600, 1036], [960, 1080], [953, 516], [953, 1036], [1280, 800], [1920, 1080], [3440, 1440]];
const drivenFor = (seconds, input, drive = createDrive(() => 0.5)) => {
  for (let t = 0; t < seconds * 1000; t += 16) drive.step({ dt: 16, bass: 0.5, kick: t % 480 < 16, playing: true, calm: false, ...input });
  return drive;
};

test('in every window the display is whole, readable and clear of the wheel', () => {
  for (const [w, h] of SIZES) {
    const { half, up, below, tall, screen, wheel, gauge, mirror, controls, stacked } = cabin(w, h);
    const name = `${w}x${h}`;
    assert.ok(Math.abs(up + below - tall) < 1e-9 && Math.abs((2 * half) / tall - w / h) < 1e-9, `${name}: not stretched`);
    assert.ok(Math.abs(screen.x) + screen.hw < half, name);
    assert.ok(screen.y - screen.hh > controls && controls > -below && screen.y + screen.hh < 0, name);
    assert.ok(screen.x + screen.hw < wheel.x - wheel.r, name);
    assert.ok(Math.abs(mirror.x) + mirror.hw < half && mirror.y + mirror.hh < up, name);
    // Wide windows give it a fifth of their width; narrow ones nearly all of it.
    assert.ok(screen.hw / half > (w > h ? 0.19 : 0.85), `${name}: ${screen.hw / half}`);
    // The dials are either behind the wheel or whole on the console.
    if (stacked) {
      assert.ok(Math.abs(gauge.x) + gauge.hw < half && gauge.y + gauge.hh < screen.y - screen.hh, name);
      assert.ok(gauge.y - gauge.hh > controls && wheel.x - wheel.r > half, name);
    } else assert.equal(gauge.x, wheel.x);
  }
});

test('nothing jumps while a window is dragged narrower', () => {
  let before = cabin(1600, 1000);
  for (let w = 1598; w > 640; w -= 2) {
    const now = cabin(w, 1000);
    for (const key of ['half', 'tall', 'up']) assert.ok(Math.abs(now[key] - before[key]) < 0.01, `${key} at ${w}`);
    for (const key of ['x', 'y', 'hw', 'hh']) assert.ok(Math.abs(now.screen[key] - before.screen[key]) < 0.01, `screen ${key} at ${w}`);
    before = now;
  }
});

test('a title breaks into lines that fit, and only loses what has no room', () => {
  const measure = (s) => [...s].length;
  assert.deepEqual(wrap('veil', 10, 2, measure), ['veil']);
  for (const title of ['私以外私じゃないの、それでも愛してくれるなら', 'One more time for the people in the back', 'Donaudampfschifffahrtsgesellschaft']) {
    for (const width of [5, 9, 14]) {
      const all = wrap(title, width, 99, measure);
      assert.ok(all.every((line) => measure(line) <= width), `${title} at ${width}`);
      assert.equal(all.join('').replaceAll(' ', ''), title.replaceAll(' ', ''));
      const two = wrap(title, width, 2, measure);
      assert.ok(two.length <= 2 && two.every((line) => measure(line) <= width));
      if (all.length > 2) assert.ok(two[1].endsWith('…'));
    }
  }
  assert.deepEqual(wrap('Tokyo Drift (Fast & Furious)', 13, 3, measure), ['Tokyo Drift', '(Fast &', 'Furious)']);
  assert.deepEqual(wrap('', 10, 2, measure), []);
});

test('music is a chase; a pause lets it go', () => {
  const drive = drivenFor(12, {});
  assert.ok(drive.speed > 40 && drive.chase > 0.95, `${drive.speed} ${drive.chase}`);
  drivenFor(15, { playing: false, bass: 0, kick: false }, drive);
  assert.ok(drive.speed < 8 && drive.chase < 0.02, `${drive.speed} ${drive.chase}`);
});

test('the charm swings but never wildly, even after a long stall', () => {
  const drive = createDrive(() => 0.5);
  let widest = 0;
  for (let i = 0; i < 20_000; i++) {
    drive.step({ dt: i % 500 === 0 ? 100 : 16, bass: 0.8, kick: i % 29 === 0, playing: true, calm: false });
    widest = Math.max(widest, Math.abs(drive.swing));
  }
  assert.ok(widest > 0.05 && widest < 0.6, `${widest}`);
});

test('the car ahead slides with the bends and stays on the road', () => {
  const drive = createDrive(() => 0.5);
  let widest = 0;
  for (let t = 0; t < 120_000; t += 16) {
    drive.step({ dt: 16, bass: 0.6, kick: false, playing: true, calm: false });
    const { x, z, yaw } = drive.coupe;
    widest = Math.max(widest, Math.abs(yaw));
    assert.ok(Math.abs(x) < 4 && z > 7 && z < 12, `${x} ${z}`);
  }
  assert.ok(widest > 0.25 && widest <= 0.5, `${widest}`);
});

test('beacons turn slowly enough never to strobe', () => {
  // Three flashes a second is the limit for photosensitive viewers.
  const drive = createDrive(() => 0.5);
  let flashes = 0;
  let lit = false;
  for (let t = 0; t < 10_000; t += 16) {
    drive.step({ dt: 16, bass: 1, kick: false, playing: true, calm: false });
    for (const turns of [drive.beacon]) {
      const on = sweep(turns) > 0.5;
      if (on && !lit) flashes++;
      lit = on;
    }
  }
  assert.ok(flashes * 2 < 30, `${flashes} red flashes in 10 s`);
});

test('reduced motion: no bumps, no patrol car at the roadside, an unhurried road', () => {
  const drive = drivenFor(60, { calm: true, bass: 1 });
  assert.equal(drive.patrol, null);
  assert.equal(drive.bounce, 0);
  assert.ok(drive.speed < 15);
});

test('lamps come evenly and from both sides in turn', () => {
  const left = lampsAhead(1000, -1, 5);
  left.slice(1).forEach((z, i) => assert.ok(Math.abs(z - left[i] - LAMP_GAP) < 1e-9));
  assert.ok(left[0] <= 0 && left[1] > 0);
  const apart = Math.abs(lampsAhead(1000, 1, 5)[0] - left[0]);
  assert.ok(Math.abs(apart - LAMP_GAP / 2) < 1e-9);
});

test('everything in the street fits its buffer and is a real number', () => {
  const street = createStreet();
  const drive = createDrive(() => 0);
  for (let i = 0; i < 4000; i++) {
    drive.step({ dt: 16, bass: 0.7, kick: i % 30 === 0, playing: true, calm: false });
    if (i % 7) continue;
    const gantry = 300 - (i % 300);
    const { data, count, beyond, box } = street.frame({ drive, haze: [0.5, 0.1, 0.4], bass: 1, gantry, time: i / 60, calm: false });
    assert.ok(count > 20 && count < street.most && beyond <= count, `${count}`);
    assert.ok(box[0] < box[2] && box[1] < box[3]);
    assert.ok(data.subarray(0, count * street.fields).every(Number.isFinite), `frame ${i}`);
  }
});

test('the skyline fills the width without one building over another', () => {
  for (const w of [480, 953, 1920]) {
    const city = buildings(w, 40);
    for (const side of [-1, 1]) {
      const row = city.filter((b) => b.side === side).sort((a, b) => a.x - b.x);
      row.slice(1).forEach((b, i) => assert.ok(b.x >= row[i].x + row[i].width - 1, `${w}: ${i}`));
    }
    assert.ok(Math.min(...city.map((b) => b.x)) <= 0);
    assert.ok(Math.max(...city.map((b) => b.x + b.width)) >= w);
    assert.ok(city.every((b) => b.height > 0.1 && b.height < 1));
  }
});

const everyBuilding = [-1, 1].flatMap((side) => Array.from({ length: 2000 }, (_, n) => building(n, side)));

test('roadside buildings are solid, on their own plot and clear of the road', () => {
  const standing = everyBuilding.filter(Boolean);
  assert.ok(standing.length > 3300 && standing.length < 3700, `${standing.length}`);
  for (const { x0, x1, z0, z1, height, hut } of standing) {
    assert.ok(x1 - x0 >= 9 && z1 - z0 >= 9, 'as deep as it is wide');
    assert.ok(z0 > 0 && z1 < PLOT, 'a gap to the next one');
    assert.ok(x0 > ROADSIDE + 8 && height > 3 && height + hut <= TALLEST);
  }
});

test('every roadside sign hangs on a building or stands on its roof', () => {
  const signed = everyBuilding.filter((b) => b?.sign);
  assert.ok(signed.length > 1000, `${signed.length}`);
  const kinds = new Set();
  for (const { x0, x1, height, sign } of signed) {
    kinds.add(sign.kind);
    const [left, right] = [sign.x - sign.wide / 2, sign.x + sign.wide / 2];
    if (sign.kind < 8) {
      assert.ok(right < x0 && x0 - right < 0.3 && left > ROADSIDE + 2, 'at the corner');
      assert.ok(sign.y > 1 && sign.y + sign.high < height, 'no higher than the wall');
    } else {
      assert.ok(left >= x0 && right <= x1 && sign.y > height && sign.y < height + 1, 'on the roof');
    }
    assert.ok(sign.y + sign.high <= TALLEST);
  }
  assert.equal(kinds.size, 12);
  everyBuilding.slice(1).forEach((b, i) => {
    if (b?.sign && everyBuilding[i]?.sign) assert.notEqual(b.sign.kind, everyBuilding[i].sign.kind, `${i}: twins`);
  });
});

test('a building keeps its place and looks as you drive up to it', () => {
  const roadside = createRoadside();
  const copy = ({ place, shape, sign }) => [place, shape, sign].map((a) => [...a]);
  const before = copy(roadside(PLOT * 900 + 1));
  const after = copy(roadside(PLOT * 901 + 3));
  for (const side of [0, PLOTS]) {
    for (let i = 1; i < PLOTS; i++) {
      const [was, is] = [(side + i) * 4, (side + i - 1) * 4];
      assert.deepEqual(after[1].slice(is, is + 4), before[1].slice(was, was + 4));
      assert.deepEqual(after[2].slice(is, is + 4), before[2].slice(was, was + 4));
      if (before[0][was + 1] === 0) continue;
      assert.ok(Math.abs(before[0][was] - after[0][is] - PLOT - 2) < 1e-3);
    }
  }
});

test('the skyline can be seen over the roadside roofs', () => {
  // A straight road: how much of the city's width has its music above the roofs?
  const [w, h] = [1920, 1080];
  const maxH = h * 0.4 * 0.95;
  let moving = 0;
  let all = 0;
  for (let distance = 0; distance < 3000; distance += 41) {
    const first = Math.floor(distance / PLOT);
    for (const b of buildings(w, maxH * 0.115)) {
      const a = Math.abs(b.x + b.width / 2 - w / 2) / h / FOCAL;
      if (a * FOCAL > 0.8) continue; // behind the pillars
      let roof = 0;
      for (let i = 0; i < PLOTS; i++) {
        const p = building(first + i, b.side);
        const z = (first + i) * PLOT - distance;
        if (!p || a * (z + p.z1) < p.x0 || a * (z + p.z0) > p.x1) continue;
        roof = Math.max(roof, ((p.height - EYE) / Math.max(1, z + p.z0, p.x0 / a)) * FOCAL * h);
      }
      const from = roofline(w, b, maxH);
      all += b.width;
      if (from + 0.6 * (b.height * maxH - from) > roof + 8) moving += b.width;
    }
  }
  assert.ok(moving / all > 0.75, `${moving / all}`);
});
