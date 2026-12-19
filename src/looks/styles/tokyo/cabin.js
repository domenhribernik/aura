// Where everything in the car sits, for any shape of window. Distances are from
// the point on the horizon the road runs to: x to the right, y up. One unit is
// the window's height, until the window is narrower than it is tall: then the
// scene is sized by the width instead, so nothing is cropped, and the height to
// spare becomes more sky and more dashboard.
export const HORIZON = 0.4; // where visualizers with a landscape put it, from the top
export const FOCAL = 0.9;
export const DASH = -0.235; // height of the dashboard's near edge
export const GLASS = 0.982; // depth of the display and the dials
const NARROW = 1.2; // width / height at which the width takes over
const BROW = -0.262; // the display starts right under the dashboard's lip
const CONTROLS = 0.062; // the row of knobs and buttons along the bottom
const CITY = 0.62; // the tallest the visualizer may stand

const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function cabin(w, h) {
  const aspect = w / h;
  const half = aspect < NARROW ? 0.377 + 0.186 * aspect : aspect / 2;
  const tall = (2 * half) / aspect; // the window's height in units
  const up = 0.4 + 0.32 * (tall - 1); // sky above the horizon
  const below = tall - up;
  // Japanese cars are right-hand drive: the display is left of you, the wheel
  // right. As the window narrows the display fills it and the wheel slides out.
  const narrow = 1 - smoothstep(1, 1.28, aspect);
  // With no wheel in view and height to spare, the dials move to the console.
  const stacked = tall > 1.6;

  const hw = mix(Math.min(0.33, half - 0.06), half - 0.05, narrow);
  const x = mix(-Math.min(0.2, Math.max(0, half - hw - 0.17)), 0, narrow);
  const controls = -below + CONTROLS / 2;
  const floor = -below + CONTROLS + 0.008 + (stacked ? 0.16 : 0);
  const hh = (BROW - floor) / 2;
  const screen = { x, y: (BROW + floor) / 2, hw, hh };

  const r = 0.3;
  const wheel = { x: Math.max(half * 0.6, x + hw + 0.07 + r), y: -0.525, r };
  const gauge = { x: stacked ? 0 : wheel.x, y: stacked ? -below + CONTROLS + 0.084 : -0.342, hw: 0.2, hh: 0.064 };
  const fascia = {
    left: x - hw - 0.018,
    right: stacked ? x + hw + 0.018 : gauge.x + gauge.hw + 0.035,
    bottom: -below - 0.1,
    top: BROW + 0.009,
  };
  const mirror = { x: -Math.min(0.29, half * 0.34), y: up - 0.117, hw: Math.min(0.19, half * 0.42), hh: 0.046 };
  return { half, tall, up, below, city: Math.min(up, CITY), stacked, screen, controls, wheel, gauge, fascia, mirror };
}
