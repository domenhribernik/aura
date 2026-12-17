// Geometry of the mirrored spectrum: treble at both edges, bass meeting in
// the middle, values 0..1 mapped up from the bottom edge.

export function curvePoints(left, right, width) {
  const n = left.length;
  const last = 2 * n - 2;
  const x = (k) => (k / last) * width;
  const pts = [];
  for (let i = n - 1; i >= 1; i--) pts.push([x(n - 1 - i), left[i]]);
  pts.push([x(n - 1), (left[0] + right[0]) / 2]);
  for (let i = 1; i < n; i++) pts.push([x(n - 1 + i), right[i]]);
  return pts;
}

export function curveY(v, baseline, maxHeight) {
  return baseline - Math.max(0, Math.min(1, v)) ** 0.85 * maxHeight;
}
