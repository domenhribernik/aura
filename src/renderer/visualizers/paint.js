// Drawing helpers shared by the visualizers.

export const WHITE = [255, 255, 255];
export const css = ([r, g, b], a = 1) => `rgb(${r} ${g} ${b} / ${a})`;

// Smooth path through the points: quadratic segments between midpoints.
// `join` continues the current path instead of starting a new one.
export function trace(ctx, pts, s = 1, join = false) {
  if (join) {
    ctx.lineTo(pts[0][0] * s, pts[0][1] * s);
  } else {
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * s, pts[0][1] * s);
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    ctx.quadraticCurveTo(x * s, y * s, ((x + nx) / 2) * s, ((y + ny) / 2) * s);
  }
  const [lx, ly] = pts[pts.length - 1];
  ctx.lineTo(lx * s, ly * s);
}

// Mirrored about the centre: colour 1 at the bass, 2 at 30 % out, 3 at the edges.
export function mirroredGradient(ctx, width, [c1, c2, c3], alpha = 1) {
  const g = ctx.createLinearGradient(0, 0, width, 0);
  g.addColorStop(0, css(c3, alpha));
  g.addColorStop(0.2, css(c2, alpha));
  g.addColorStop(0.5, css(c1, alpha));
  g.addColorStop(0.8, css(c2, alpha));
  g.addColorStop(1, css(c3, alpha));
  return g;
}
