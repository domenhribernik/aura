// Where everything in the room is, in hearth units: 1 is the window's height, or less in
// a narrow window, so the fireplace always fits. x runs from the middle, y up from the
// floor of the hearth. The same numbers are in tools/fireplace/scene.py, which rendered
// the room. Nothing here draws.

const LEAST_WIDTH = 0.92; // units a window always shows across
const MOST_HEIGHT = 1.9; // and at most from top to bottom; beyond it the sides are cut
const BASE = 0.235; // of floor, below the hearth

export const VIEW = { left: -1.25, bottom: -0.5, right: 1.25, top: 1.2 }; // what was rendered
export const OPENING = { half: 0.3125, spring: 0.3, crown: 0.368 };
export const MANTEL = 0.47;
// The printed picture inside its frame, as the camera saw it: it leans back a little.
export const PICTURES = {
  small: { bottom: 0.48926, top: 0.71639, low: 0.11499, high: 0.11417 },
  tall: { bottom: 0.48932, top: 0.88581, low: 0.20014, high: 0.19862 },
};
// Pictures that replace a part of the room.
export const PARTS = {
  tall: { left: -0.27, bottom: 0.44, right: 0.27, top: 1.06 },
  wreath: { left: -0.27, bottom: 0.44, right: 0.27, top: 1.06 },
};
// Their picture is centred at `x`; they stand nearer than the wall, so they are seen at `seen`.
export const CANDLE = { x: 0.236, seen: 0.2402, half: 0.039, bottom: 0.462, top: 0.66, foot: 0.472, wick: 0.6115, long: 0.135, burnt: 0.05, wide: 0.0195 };

// The curtain of fairy lights: STRANDS wires a side, each with its own spacing of bulbs.
export const STRANDS = 24;
export const CURTAIN = { first: 0.16, step: 0.0245, lowest: 0.486, highest: 1.235 };
const BULB = 0.0205;
const EYE = 0.5;
const NEARER = 1.0024; // the bulbs hang a little in front of the wall

export const clamp01 = (v) => Math.min(1, Math.max(0, v));

export function room(width, height) {
  const unit = Math.max(Math.min(height, width / LEAST_WIDTH), height / MOST_HEIGHT);
  const tall = height / unit;
  const half = width / unit / 2;
  const spare = tall - 1; // a narrow window has height left over
  const base = BASE + 0.4 * spare;
  // The wires you can see. The outermost keeps a little wall beside it.
  const fit = Math.floor((half - 0.022 - CURTAIN.first) / CURTAIN.step) + 1;
  return {
    unit,
    tall,
    half,
    base,
    picture: tall - base > 1 ? 'tall' : 'small',
    strands: Math.min(STRANDS, Math.max(1, fit)),
    ceiling: Math.min(1.1, tall - base - 0.035), // how high the loudest strand lights
    words: 1 + Math.min(0.3, 0.6 * spare), // how much larger the words may be
  };
}

// Every bulb as [x, y, strand], strands counted from left to right.
export function bulbs() {
  const all = [];
  for (const hand of [-1, 1]) {
    for (let i = 0; i < STRANDS; i++) {
      const s = i + (hand < 0 ? 0 : 40);
      const spacing = BULB * (0.88 + 0.24 * ((s * 0.754878) % 1));
      for (let k = 0; ; k++) {
        const y = CURTAIN.lowest + (k + ((s * 0.618034) % 1)) * spacing + 0.0042 * Math.sin(s * 12.9 + k * 7.2);
        if (y > CURTAIN.highest) break;
        const sway = 0.0022 * Math.sin(y * 9 + s * 1.7) + 0.0011 * Math.sin(y * 23 + s * 4.1);
        const x = hand * (CURTAIN.first + i * CURTAIN.step) + sway;
        all.push([x * NEARER, EYE + (y - EYE) * NEARER, hand < 0 ? STRANDS - 1 - i : STRANDS + i]);
      }
    }
  }
  return all;
}
