// The cover as a sun: clear at the top, melting into warm light and cut by
// widening stripes toward the bottom. Painted once per song.
import { meanLuminance, tone } from '../../../renderer/palette.js';
import { css } from '../../../renderer/paint.js';

const STRIPES = 7;
const STRIPES_FROM = 0.57;

// The gaps in a sun `size` px across, as [y, height] from top to bottom.
export function sunSlits(size) {
  const pitch = (1 - STRIPES_FROM) / STRIPES;
  return Array.from({ length: STRIPES }, (_, i) => [
    (STRIPES_FROM + i * pitch) * size,
    pitch * (0.14 + (0.5 * i) / (STRIPES - 1)) * size,
  ]);
}

// The sun's own light, for any palette: colour 1 and its warmer neighbours.
export const sunlight = ([c1]) => ({
  bright: tone(c1, { L: 0.9, C: 0.15, turn: 85 }),
  warm: tone(c1, { L: 0.78, C: 0.18, turn: 50 }),
  hot: tone(c1, { L: 0.67, C: 0.25 }),
});

function darkness(image) {
  const ctx = new OffscreenCanvas(32, 32).getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, 32, 32);
  return Math.min(1, Math.max(0, (0.3 - meanLuminance(ctx.getImageData(0, 0, 32, 32).data)) / 0.3));
}

export function paintSun(canvas, image, palette) {
  const s = canvas.width;
  const ctx = canvas.getContext('2d');
  const { bright, warm, hot } = sunlight(palette);
  const down = (stops) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    for (const [at, colour] of stops) g.addColorStop(at, colour);
    return g;
  };
  const fill = (style, { alpha = 1, mode = 'source-atop' } = {}) => {
    ctx.globalCompositeOperation = mode;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = style;
    ctx.fillRect(0, 0, s, s);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };
  const light = down([[0, css(bright)], [0.5, css(warm)], [0.9, css(hot)]]);

  ctx.clearRect(0, 0, s, s);
  ctx.save();
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 1, 0, 2 * Math.PI);
  ctx.clip();
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      s,
      s,
    );
    // A dark cover would be a hole in the sky: light it, more the darker it is.
    fill(light, { alpha: 0.12 + 0.5 * darkness(image), mode: 'screen' });
    fill(
      down([
        [0.34, css(warm, 0)],
        [0.6, css(warm, 0.5)],
        [0.82, css(hot, 0.93)],
        [1, css(hot)],
      ]),
    );
  } else {
    fill(light, { mode: 'source-over' });
  }
  // A lit rim.
  const rim = ctx.createRadialGradient(s / 2, s / 2, s * 0.4, s / 2, s / 2, s / 2);
  rim.addColorStop(0, css(warm, 0));
  rim.addColorStop(0.8, css(warm, 0.18));
  rim.addColorStop(1, css(bright, 0.75));
  fill(rim, { mode: 'screen' });
  ctx.restore();

  for (const [y, height] of sunSlits(s)) ctx.clearRect(0, y, s, height);
}

// The sun on wet ground: flipped, broken into ripples that grow toward you.
export function paintReflection(canvas, sun, palette) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.filter = `blur(${Math.max(1, w / 160)}px)`;
  const ripples = 22;
  for (let i = 0; i < ripples; i++) {
    const from = (i / ripples) ** 1.5;
    const to = ((i + 1) / ripples) ** 1.5;
    const sway = Math.sin(i * 2.4) * w * 0.018 * (0.4 + from);
    const wide = w * (0.62 + 0.3 * from);
    ctx.globalAlpha = (1 - from) ** 0.8;
    ctx.drawImage(
      sun,
      0,
      sun.height * (0.86 - 0.8 * to),
      sun.width,
      Math.max(1, sun.height * 0.8 * (to - from)),
      (w - wide) / 2 + sway,
      from * h,
      wide,
      (to - from) * h * 0.62,
    );
  }
  ctx.filter = 'none';
  // Wet ground keeps the light more than the picture.
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = 0.6;
  const { warm, hot } = sunlight(palette);
  const tint = ctx.createLinearGradient(0, 0, 0, h);
  tint.addColorStop(0, css(hot));
  tint.addColorStop(1, css(warm));
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}
