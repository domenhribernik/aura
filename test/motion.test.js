import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approach, gate, bassLevel, mixRgb, breathing } from '../src/renderer/motion.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('approach rises 63% of the gap in one attack time constant', () => {
  assert.ok(near(approach(0, 1, 35, 35, 180), 1 - Math.exp(-1)));
});

test('approach falls 63% of the gap in one release time constant', () => {
  assert.ok(near(approach(1, 0, 180, 35, 180), Math.exp(-1)));
});

test('approach is frame-rate independent', () => {
  const twoSteps = approach(approach(0.2, 0.9, 8, 35, 180), 0.9, 8, 35, 180);
  assert.ok(near(twoSteps, approach(0.2, 0.9, 16, 35, 180)));
});

test('gate silences everything at or below the floor', () => {
  const out = gate(new Float32Array([0, 0.02, 0.04]), 0.04);
  assert.deepEqual(Array.from(out), [0, 0, 0]);
});

test('gate rescales the rest to 0..1', () => {
  const out = gate(new Float32Array([1, 0.52]), 0.04);
  assert.ok(near(out[0], 1, 1e-6));
  assert.ok(near(out[1], 0.5, 1e-6));
});

test('bassLevel is the mean of the lowest bands of both channels', () => {
  const left = new Float32Array([1, 1, 0, 0, 0.9, 0.9]);
  const right = new Float32Array([0, 0, 1, 1, 0.9, 0.9]);
  assert.ok(near(bassLevel(left, right, 4), 0.5));
  assert.ok(near(bassLevel(left, right, 2), 0.5));
});

test('mixRgb returns the endpoints at t = 0 and t = 1', () => {
  assert.deepEqual(mixRgb([10, 20, 30], [200, 100, 50], 0), [10, 20, 30]);
  assert.deepEqual(mixRgb([10, 20, 30], [200, 100, 50], 1), [200, 100, 50]);
});

test('mixRgb blends in linear light (black/white midpoint is 188, not 128)', () => {
  assert.deepEqual(mixRgb([0, 0, 0], [255, 255, 255], 0.5), [188, 188, 188]);
});

test('breathing stays between 0.05 and 0.075 and moves over time', () => {
  const samples = [];
  for (let t = 0; t < 6000; t += 250) {
    for (let x = 0; x <= 1; x += 0.25) samples.push(breathing(t, x));
  }
  assert.ok(Math.min(...samples) >= 0.05 - 1e-9);
  assert.ok(Math.max(...samples) <= 0.075 + 1e-9);
  assert.notEqual(breathing(0, 0), breathing(1000, 0));
});
