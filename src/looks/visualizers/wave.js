// Wave: the spectrum mirrored around a horizontal line, like a ribbon that
// swells with the music and settles into a thread.
import { mixRgb } from '../../renderer/motion.js';
import { curvePoints, curveY } from '../../renderer/curve.js';
import { WHITE, css, mirroredGradient, trace } from '../../renderer/paint.js';

// The upper and lower edge of the ribbon, the lower one right to left.
function edges({ left, right, w, h, maxH }) {
  const middle = h - maxH / 2;
  const upper = curvePoints(left, right, w).map(([x, v]) => [x, curveY(v, middle, maxH / 2)]);
  const lower = upper.map(([x, y]) => [x, 2 * middle - y]).reverse();
  return { upper, lower };
}

export default {
  about: 'a ribbon mirrored around the middle',
  bandsPerChannel: 48,

  draw(ctx, view) {
    const { w, h, maxH, dpr, colors, presence } = view;
    const { upper, lower } = edges(view);
    ctx.clearRect(0, 0, w, h);

    trace(ctx, upper);
    trace(ctx, lower, 1, true);
    ctx.closePath();
    ctx.fillStyle = mirroredGradient(ctx, w, colors, 0.35 * presence);
    ctx.fill();

    ctx.lineWidth = 2 * dpr;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = mirroredGradient(
      ctx,
      w,
      colors.map((c) => mixRgb(c, WHITE, 0.25)),
      0.95 * presence,
    );
    trace(ctx, upper);
    ctx.stroke();
    trace(ctx, lower);
    ctx.stroke();

    // The thread it swells from.
    ctx.fillStyle = css(WHITE, 0.25 * presence);
    ctx.fillRect(0, Math.round(h - maxH / 2 - dpr / 2), w, Math.max(1, Math.round(dpr)));
  },

  drawGlow(glow, view, gw) {
    const { upper, lower } = edges(view);
    const s = gw / view.w;
    trace(glow, upper, s);
    trace(glow, lower, s, true);
    glow.closePath();
    glow.fillStyle = mirroredGradient(glow, gw, view.colors, 0.6);
    glow.fill();
  },
};
