// From a shop's two colours, or a song's three, to everything on the wall:
//   ground   the wall
//   ink      what is written on it
//   pool     the pool, whose surface is the music
//   lip      the thin band along that surface
//   onPool   what is written on the pool
// A shop's own colour is used exactly as given wherever it can be, in the part it
// suits: a deep one is the pool, a light one is the wall.
import { rgbToOklch, tone } from '../../../renderer/palette.js';

const LIGHT = 0.6; // from this lightness on, a colour is a wall
const BRIGHTEST = 0.93; // a white wall would be a lamp
const MORNING = 6 * 60;

export const fromHex = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const luminance = (rgb) => {
  const [r, g, b] = rgb.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a, b) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

// The same colour at another lightness, with at most this much chroma.
const shade = (rgb, L, most, turn = 0) => tone(rgb, { L, C: Math.min(rgbToOklch(rgb)[1], most), turn });
const within = (rgb, low, high, most) => {
  const [L, C] = rgbToOklch(rgb);
  return L >= low && L <= high && C <= most ? rgb : shade(rgb, Math.min(high, Math.max(low, L)), most);
};

// The pool under a light wall: the wall's hue, deep. Yellows go toward red on the way
// down, as coffee does, or they would turn olive.
function deep(rgb) {
  const [, C, hue] = rgbToOklch(rgb);
  const turn = hue > 45 && hue < 115 ? 42 - hue : 0;
  return tone(rgb, { L: 0.34, C: C < 0.02 ? C : Math.min(0.095, Math.max(0.07, C)), turn });
}

function written({ ground, pool, lip }, evening) {
  const ink = evening ? shade(ground, 0.94, 0.014) : shade(ground, 0.16, 0.02);
  const paper = shade(ground, 0.97, 0.01);
  const onPool =
    contrast(ground, pool) >= 4.5 ? ground : [ground, paper, ink].sort((a, b) => contrast(b, pool) - contrast(a, pool))[0];
  return { ground, ink, pool, lip, onPool };
}

const night = (pool, lip) =>
  written({ ground: shade(pool, 0.24, 0.03), pool: within(pool, 0.45, 0.57, 0.13), lip: within(lip, 0.5, 0.78, 0.12) }, true);

export function shopShades(colour, accent, evening) {
  const [L] = rgbToOklch(colour);
  if (evening) return night(L < LIGHT ? colour : deep(colour), accent);
  if (L < LIGHT) return written({ ground: shade(colour, 0.875, 0.025), pool: colour, lip: accent }, false);
  return written({ ground: within(colour, 0, BRIGHTEST, 1), pool: deep(colour), lip: accent }, false);
}

// No purple in a coffee shop: those hues go to the nearer of dusty blue and rose.
const unpurpled = (rgb) => {
  const hue = rgbToOklch(rgb)[2];
  if (hue < 280 || hue > 345) return 0;
  return (hue < 312 ? 250 : 365) - hue;
};

export function songShades([first, second, third], evening) {
  const pool = shade(first, 0.42, 0.095, unpurpled(first));
  const lip = shade(third, 0.8, 0.1, unpurpled(third));
  if (evening) return night(pool, lip);
  return written({ ground: shade(second, 0.875, 0.032, unpurpled(second)), pool, lip }, false);
}

// Whether it is evening in the shop, from its settings and the time of day.
export function isEvening({ light, evening }, date) {
  if (light !== 'auto') return light === 'evening';
  const [h, m] = evening.split(':').map(Number);
  const from = h * 60 + m;
  const now = date.getHours() * 60 + date.getMinutes();
  // A shop that only opens at night can start its evening after midnight.
  return from >= MORNING ? now >= from || now < MORNING : now >= from && now < MORNING;
}
