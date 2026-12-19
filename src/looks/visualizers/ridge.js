// The ridge: a smooth, mirrored spectrum rising from the bottom edge.
import { mixRgb } from '../../renderer/motion.js';
import { curvePoints, curveY } from '../../renderer/curve.js';
import { WHITE, mirroredGradient, trace } from '../../renderer/paint.js';

const points = ({ left, right, w, h, maxH }) =>
  curvePoints(left, right, w).map(([x, v]) => [x, curveY(v, h, maxH)]);

export default {
  about: 'a smooth, glowing curve',
  bandsPerChannel: 48,

  draw(ctx, view) {
    const { w, h, maxH, dpr, colors, presence } = view;
    const pts = points(view);

    // Fill: the cover's colours, fading toward the bottom edge.
    ctx.clearRect(0, 0, w, h);
    trace(ctx, pts);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = mirroredGradient(ctx, w, colors);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createLinearGradient(0, h - maxH, 0, h);
    fade.addColorStop(0, `rgb(0 0 0 / ${0.55 * presence})`);
    fade.addColorStop(1, `rgb(0 0 0 / ${0.1 * presence})`);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';

    // Edge: the same colours lifted toward white.
    trace(ctx, pts);
    ctx.lineWidth = 2 * dpr;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = mirroredGradient(
      ctx,
      w,
      colors.map((c) => mixRgb(c, WHITE, 0.25)),
      0.95 * presence,
    );
    ctx.stroke();
  },

  drawGlow(glow, view, gw, gh) {
    trace(glow, points(view), gw / view.w);
    glow.lineTo(gw, gh);
    glow.lineTo(0, gh);
    glow.closePath();
    glow.fillStyle = mirroredGradient(glow, gw, view.colors, 0.6);
    glow.fill();
  },
};
