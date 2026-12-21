// Shops send whatever logo they have, often a JPEG on white. It has to sit on the
// wall as if it were painted there, by day and by night.
import { rgbToOklch } from '../../../renderer/palette.js';

const ALIKE = 26; // how far apart two corners may be and still be one background
const CLEAR = 18; // this near the background is background
const SOLID = 90; // and this far from it is logo

const pixel = (rgba, i) => [rgba[i], rgba[i + 1], rgba[i + 2]];
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Takes a plain background away, in place. False when there is none.
export function cutOut(rgba, w, h) {
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].map((i) => i * 4);
  if (corners.some((i) => rgba[i + 3] < 250)) return false; // already cut out
  const paper = pixel(rgba, corners[0]);
  if (corners.some((i) => apart(pixel(rgba, i), paper) > ALIKE)) return false; // a photo, say
  for (let i = 0; i < w * h * 4; i += 4) {
    const alpha = Math.min(1, Math.max(0, (apart(pixel(rgba, i), paper) - CLEAR) / (SOLID - CLEAR)));
    rgba[i + 3] = Math.round(alpha * 255);
    // An edge pixel is part paper: take that part out, or it leaves a pale rim.
    if (alpha > 0) for (let c = 0; c < 3; c++) rgba[i + c] = (rgba[i + c] - paper[c] * (1 - alpha)) / alpha;
  }
  return true;
}

// The smallest box that holds every visible pixel, or null when there is none.
export function bounds(rgba, w, h) {
  let [left, top, right, bottom] = [w, h, -1, -1];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] < 12) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  return right < 0 ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

// The colour most of it has, by lightness: what has to stand out from the wall.
export function mainColour(rgba) {
  const steps = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255;
    if (a < 0.5) continue;
    const step = steps[Math.min(11, Math.floor(rgbToOklch(pixel(rgba, i))[0] * 12))];
    step[0] += rgba[i] * a;
    step[1] += rgba[i + 1] * a;
    step[2] += rgba[i + 2] * a;
    step[3] += a;
  }
  const [r, g, b, n] = steps.sort((x, y) => y[3] - x[3])[0];
  return n ? [r / n, g / n, b / n] : [0, 0, 0];
}

// Painted in one colour, for a wall its own colours don't show on. What differs
// strongly from the main colour, like white letters in a dark badge, becomes a gap.
export function inOneColour(rgba, colour) {
  const L = rgbToOklch(mainColour(rgba))[0];
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    const off = Math.abs(rgbToOklch(pixel(rgba, i))[0] - L);
    const keep = 1 - Math.min(1, Math.max(0, (off - 0.3) / 0.25));
    rgba[i + 3] = Math.round(rgba[i + 3] * keep);
    [rgba[i], rgba[i + 1], rgba[i + 2]] = colour;
  }
}
