// Bars: dense and upright like cava, coloured from the bottom up.
import { css } from '../../renderer/paint.js';
import { curveY } from '../../renderer/curve.js';

// Bars as [x, width] on whole device pixels, so every edge stays crisp. The
// gap goes away when bars get too thin to afford one.
export function barSlots(count, width) {
  const step = width / count;
  const gap = step < 2 ? 0 : Math.max(1, Math.round(step * 0.3));
  return Array.from({ length: count }, (_, i) => {
    const x = Math.round(i * step);
    return [x, Math.max(1, Math.round((i + 1) * step) - x - gap)];
  });
}

// Left treble … left bass, right bass … right treble.
const mirrored = (left, right) => [...left].reverse().concat(...right);

function path(ctx, view, s) {
  const values = mirrored(view.left, view.right);
  const slots = barSlots(values.length, view.w);
  ctx.beginPath();
  values.forEach((v, i) => {
    const y = Math.round(curveY(v, view.h, view.maxH));
    ctx.rect(slots[i][0] * s, y * s, slots[i][1] * s, (view.h - y) * s);
  });
}

function rising(ctx, bottom, top, [c1, c2, c3], alpha) {
  const g = ctx.createLinearGradient(0, bottom, 0, top);
  g.addColorStop(0, css(c1, alpha));
  g.addColorStop(0.45, css(c2, alpha));
  g.addColorStop(1, css(c3, alpha));
  return g;
}

export default {
  about: 'dense bars, like cava',
  bandsPerChannel: 160,

  draw(ctx, view) {
    const { w, h, maxH, colors, presence } = view;
    ctx.clearRect(0, 0, w, h);
    path(ctx, view, 1);
    ctx.fillStyle = rising(ctx, h, h - maxH, colors, 0.92 * presence);
    ctx.fill();
  },

  drawGlow(glow, view, gw, gh) {
    const s = gw / view.w;
    path(glow, view, s);
    glow.fillStyle = rising(glow, gh, gh - view.maxH * s, view.colors, 0.45);
    glow.fill();
  },
};
