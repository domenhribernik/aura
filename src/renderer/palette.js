// The cover's colours, ready to light the curve: OKLCH hue voting, then each
// pick lifted bright enough to read on aura's deepened backdrop (DESIGN.md).

export const FALLBACK_PALETTE = [
  [0x41, 0x69, 0xe1], // owner's cava royal blue
  [0x8a, 0x2b, 0xe2], // blue violet
  [0xda, 0x70, 0xd6], // orchid
];

const LIGHTNESS_FLOOR = 0.72;
const LIGHTNESS_CEILING = 0.9;
const CHROMA_MIN = 0.08;
const CHROMA_MAX = 0.2;
// What counts as a colourful pixel, and how many a cover needs (as a share).
const VIVID = { chroma: 0.06, lightest: 0.92, share: 0.01 };
// For covers with no strong colour, such as a drawing on white paper: fainter
// tints count too, but there must be more of them.
const FAINT = { chroma: 0.015, lightest: 0.98, share: 0.05 };
// A black and white cover: from silver to grey, as OKLCH lightness.
const SILVER = 0.92;
const GREY = 0.72;
// Below this chroma a colour is a grey, and its hue means nothing.
const HUELESS = 0.005;
const BUCKETS = 24;
const MIN_HUE_GAP = 30;
const DERIVED_HUE_STEP = 28;

const toLinear = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const toByte = (x) => {
  const v = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, v)) * 255);
};

export function rgbToOklch([r, g, b]) {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return [L, Math.hypot(A, B), (h + 360) % 360];
}

function oklchToLinear(L, C, h) {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb) => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

// Keeps L and h, reduces chroma until the colour fits in sRGB.
function oklchToRgb(L, C, h) {
  let lo = 0;
  let hi = C;
  if (!inGamut(oklchToLinear(L, hi, h))) {
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear(L, mid, h))) lo = mid;
      else hi = mid;
    }
    hi = lo;
  }
  return oklchToLinear(L, hi, h).map(toByte);
}

// The same hue at another lightness and chroma, optionally turned by degrees:
// how the synthwave scene gets a whole sky out of three colours.
// A grey stays grey.
export function tone(rgb, { L, C, turn = 0 }) {
  const [, chroma, hue] = rgbToOklch(rgb);
  return oklchToRgb(L, chroma < HUELESS ? 0 : C, (hue + turn + 360) % 360);
}

// A colour's evening version: its hue turned toward blue-violet, by 70° at most.
// Keeps night skies and distant hills from going brown or maroon.
const NIGHT_HUE = 285;
export function dusk(rgb, L, C) {
  const away = ((NIGHT_HUE - rgbToOklch(rgb)[2] + 540) % 360) - 180;
  return tone(rgb, { L, C, turn: Math.max(-70, Math.min(70, away)) });
}

// Mean luminance of RGBA pixels, 0..1.
export function meanLuminance(rgba) {
  let sum = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    sum += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
  }
  return sum / (rgba.length / 4) / 255;
}

const hueDistance = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

export function extractPalette(rgba, width, height) {
  const vivid = paletteOf(rgba, width, height, VIVID);
  if (!vivid.fallback) return vivid;
  const faint = paletteOf(rgba, width, height, FAINT);
  if (!faint.fallback) return faint;
  const greys = greysOf(rgba);
  return greys ? { colors: greys, fallback: false, grey: true, share: faint.share } : faint;
}

// Silver, a middle grey and a dim one. The middle sits where the cover's own
// middle tone lies between its shadows and its highlights. Null when there is
// nothing to see.
function greysOf(rgba) {
  const tones = [];
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] >= 128) tones.push(rgbToOklch([rgba[i], rgba[i + 1], rgba[i + 2]])[0]);
  }
  if (tones.length === 0) return null;
  tones.sort((a, b) => a - b);
  const [shadow, middle, highlight] = [0.1, 0.5, 0.9].map((p) => tones[Math.floor(p * (tones.length - 1))]);
  const range = highlight - shadow;
  const at = range > 0 ? (middle - shadow) / range : 0.5;
  return [1, at, 0].map((t) => oklchToRgb(GREY + (SILVER - GREY) * t, 0, 0));
}

function paletteOf(rgba, width, height, least) {
  const weight = new Float64Array(BUCKETS);
  const hueX = new Float64Array(BUCKETS);
  const hueY = new Float64Array(BUCKETS);
  const lightness = new Float64Array(BUCKETS);
  const chroma = new Float64Array(BUCKETS);
  let counted = 0;
  let colourful = 0;

  for (let i = 0; i < width * height; i++) {
    if (rgba[i * 4 + 3] < 128) continue;
    counted++;
    const [L, C, h] = rgbToOklch([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]);
    if (C < least.chroma || L < 0.25 || L > least.lightest) continue;
    colourful++;
    const k = Math.floor(h / (360 / BUCKETS)) % BUCKETS;
    const rad = (h * Math.PI) / 180;
    weight[k] += C;
    hueX[k] += Math.cos(rad) * C;
    hueY[k] += Math.sin(rad) * C;
    lightness[k] += L * C;
    chroma[k] += C * C;
  }

  const share = counted === 0 ? 0 : colourful / counted;
  if (share < least.share) {
    return { colors: FALLBACK_PALETTE.map((c) => [...c]), fallback: true, share };
  }

  const ranked = [...weight.keys()].filter((k) => weight[k] > 0).sort((a, b) => weight[b] - weight[a]);
  const picks = [];
  for (const k of ranked) {
    const hue = ((Math.atan2(hueY[k], hueX[k]) * 180) / Math.PI + 360) % 360;
    if (picks.some((p) => hueDistance(p.h, hue) < MIN_HUE_GAP)) continue;
    picks.push({ L: lightness[k] / weight[k], C: chroma[k] / weight[k], h: hue });
    if (picks.length === 3) break;
  }
  for (let n = 1; picks.length < 3; n++) {
    const sign = n % 2 === 1 ? 1 : -1;
    const base = picks[0];
    picks.push({ ...base, h: (base.h + sign * DERIVED_HUE_STEP * Math.ceil(n / 2) + 360) % 360 });
  }

  const colors = picks.map(({ L, C, h }) =>
    oklchToRgb(
      Math.min(LIGHTNESS_CEILING, Math.max(LIGHTNESS_FLOOR, L)),
      Math.min(CHROMA_MAX, Math.max(CHROMA_MIN, C)),
      h,
    ),
  );
  return { colors, fallback: false, share };
}

// A fixed palette from "#rrggbb" colours (pywal), lifted like a cover's so it
// glows on the dark backdrop.
export function paletteFromHex(hexes) {
  const rgba = hexes.flatMap((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(255));
  return extractPalette(rgba, hexes.length, 1).colors;
}
