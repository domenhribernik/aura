import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLS, FAR, createCamera, createTerrain } from '../src/looks/visualizers/grid.js';

const loud = new Float32Array(48).fill(0.8);
const quiet = new Float32Array(48);
const tallest = (row) => Math.max(...row.heights);
const playing = { left: loud, right: loud, dt: 16, presence: 1 };
const silent = { left: quiet, right: quiet, dt: 16, presence: 0.7 };

test('rows run far to near and always reach past the bottom edge', () => {
  const terrain = createTerrain();
  for (let i = 0; i < 2000; i++) {
    const { rows } = terrain.step({ ...playing, dt: i % 7 === 0 ? 100 : 16 });
    assert.equal(rows[0].z, FAR);
    rows.slice(1).forEach((row, r) => assert.ok(row.z <= rows[r].z && row.z > 0, `frame ${i} row ${r}`));
    assert.ok(rows.at(-1).z <= 1, `frame ${i}: the land stops short at ${rows.at(-1).z}`);
    assert.ok(rows.length < 30, `frame ${i}: ${rows.length} rows`);
  }
});

test('the road stays flat however loud it gets', () => {
  const { rows } = createTerrain().step(playing);
  for (let k = -4; k <= 4; k++) assert.equal(rows[0].heights[COLS + k], 0);
  assert.ok(tallest(rows[0]) > 0.5);
});

test('a burst of sound travels toward the viewer', () => {
  const terrain = createTerrain();
  for (let i = 0; i < 20; i++) terrain.step(playing);
  const burst = () => terrain.step({ ...silent, presence: 1 }).rows.find((row) => tallest(row) > 0.5)?.z;
  const start = burst();
  for (let i = 0; i < 60; i++) burst();
  assert.ok(burst() < start - 2, `${start} → ${burst()}`);
});

test('left and right stay on their own sides', () => {
  const { rows } = createTerrain().step({ ...playing, right: quiet });
  assert.ok(rows[0].heights[COLS - 20] > 3 * rows[0].heights[COLS + 20]);
});

test('the land flattens within five seconds of a pause', () => {
  const terrain = createTerrain();
  for (let i = 0; i < 100; i++) terrain.step(playing);
  let rows;
  for (let i = 0; i < 5000 / 16; i++) ({ rows } = terrain.step(silent));
  assert.ok(rows.every((row) => tallest(row) < 0.02));
});

test('nothing on the ground rises above the horizon line, at any size', () => {
  for (const [w, h] of [[480, 320], [953, 1036], [1920, 1080], [3840, 2160]]) {
    const cam = createCamera({ w, h, maxH: h * 0.95, dpr: 1, horizon: h * 0.6 });
    for (let z = FAR; z > 0.5; z -= 0.5) {
      assert.ok(cam.y(0, z) > cam.line);
      const edge = Math.abs(cam.x(cam.reach(z), z) - w / 2);
      assert.ok(edge >= w / 2, `${w}x${h}: land at depth ${z} ends ${edge} px from the centre`);
    }
  }
});
