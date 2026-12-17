import { test } from 'node:test';
import assert from 'node:assert/strict';
import { curvePoints, curveY } from '../src/renderer/curve.js';

test('curvePoints spans the width with 2n - 1 points', () => {
  const left = new Float32Array([0.9, 0.5, 0.2, 0.1]);
  const pts = curvePoints(left, left, 600);
  assert.equal(pts.length, 7);
  assert.equal(pts[0][0], 0);
  assert.equal(pts.at(-1)[0], 600);
});

test('curvePoints puts bass in the centre and treble at the edges', () => {
  const left = new Float32Array([0.9, 0.5, 0.2, 0.1]);
  const right = new Float32Array([0.7, 0.4, 0.3, 0.05]);
  const pts = curvePoints(left, right, 600);
  assert.ok(Math.abs(pts[3][1] - 0.8) < 1e-6, 'centre averages both bass bands');
  assert.ok(Math.abs(pts[0][1] - 0.1) < 1e-6, 'left edge is left treble');
  assert.ok(Math.abs(pts[6][1] - 0.05) < 1e-6, 'right edge is right treble');
  assert.ok(Math.abs(pts[2][1] - 0.5) < 1e-6);
  assert.ok(Math.abs(pts[4][1] - 0.4) < 1e-6);
});

test('curvePoints is symmetric when both channels match', () => {
  const left = new Float32Array([0.9, 0.5, 0.2, 0.1, 0.3]);
  const pts = curvePoints(left, left, 800);
  for (let i = 0; i < pts.length; i++) {
    const j = pts.length - 1 - i;
    assert.ok(Math.abs(pts[i][1] - pts[j][1]) < 1e-6);
    assert.ok(Math.abs(pts[i][0] - (800 - pts[j][0])) < 1e-6);
  }
});

test('curveY maps 0 to the baseline and 1 to the full height', () => {
  assert.equal(curveY(0, 800, 300), 800);
  assert.equal(curveY(1, 800, 300), 500);
  const mid = curveY(0.5, 800, 300);
  assert.ok(mid < 800 && mid > 500);
});
