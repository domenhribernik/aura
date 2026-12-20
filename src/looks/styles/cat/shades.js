// The soft daylight around the cat, made from the song's three colours: the same
// hues, lighter and much quieter. The cat's own colours never change.
import { rgbToOklch, tone } from '../../../renderer/palette.js';

export const INK = '#4a3a30';

// Nothing here is purple (the owner's wish): the bluer ones go to a dusty blue, the
// redder ones to a light pink.
const PURPLE = [272, 350];
function unpurpled(hue) {
  if (hue < PURPLE[0] || hue > PURPLE[1]) return hue;
  return hue < 312 ? 250 : 12;
}

export function quiet(rgb, L, mostChroma) {
  const [, chroma, hue] = rgbToOklch(rgb);
  return tone(rgb, { L, C: Math.min(chroma, mostChroma), turn: unpurpled(hue) - hue });
}

const hueOf = (rgb) => rgbToOklch(rgb)[2];
const pinkish = (hue) => hue < 60 || hue > 330;
const bluish = (hue) => hue > 200 && hue < 290;

// Pink beside blue mixes to lilac, so only the first of them stays and the other
// becomes sand.
const SAND = [0xd9, 0xc6, 0xa4];
export function together(colors) {
  const first = colors.map((c) => unpurpled(hueOf(c))).find((hue) => pinkish(hue) || bluish(hue));
  return colors.map((c) => {
    const hue = unpurpled(hueOf(c));
    const clashes = first !== undefined && (pinkish(first) ? bluish(hue) : pinkish(hue));
    return clashes ? SAND : c;
  });
}

// The wall, and the two pools of colour on it.
export function wall(palette) {
  const [a, , c] = together(palette);
  return { base: quiet(a, 0.945, 0.018), pools: [quiet(a, 0.89, 0.042), quiet(c, 0.89, 0.042)] };
}

let last = null;
let made = null;
export function ridgeShades(colors) {
  if (colors === last) return made;
  last = colors;
  const three = together(colors);
  made = { fill: three.map((c) => quiet(c, 0.76, 0.07)), edge: three.map((c) => quiet(c, 0.62, 0.07)) };
  return made;
}
