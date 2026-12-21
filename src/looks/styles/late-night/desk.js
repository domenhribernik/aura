// Where everything on the desk is, in desk units: 1 is the window's height, or less in a
// narrow window, so the screen always fits. x runs from the middle, y up from the desk.
// The same numbers are in tools/late-night/scene.py, which rendered the room. Nothing here
// draws.

const LONG = 1.08;
const SHORT = 0.6075;
const FOOT = 0.125; // the screen's lower edge
const BASE = 0.2; // of desk, below the screen's stand

// A tall, narrow window gets a screen that stands upright, as some programmers have theirs.
const UPRIGHT_BELOW = 0.72; // width : height
export const ROOMS = {
  wide: { view: { left: -1.25, bottom: -0.5, right: 1.25, top: 1.2 }, across: LONG, high: SHORT, leastWide: 1.13, leastHigh: 1, below: 0.4 },
  tall: { view: { left: -0.6, bottom: -0.4, right: 0.6, top: 1.55 }, across: SHORT, high: LONG, leastWide: 0.66, leastHigh: 1.42, below: 0.3 },
};

export function desk(width, height) {
  const name = width / height < UPRIGHT_BELOW ? 'tall' : 'wide';
  const { across, high, leastWide, leastHigh, below } = ROOMS[name];
  const unit = Math.min(height / leastHigh, width / leastWide);
  const tall = height / unit;
  const base = BASE + below * (tall - leastHigh); // height left over goes to both sides
  const half = width / unit / 2;
  return {
    name,
    unit,
    half,
    tall,
    base,
    // The screen, in window pixels, on whole ones so that its picture stays sharp.
    screen: {
      left: Math.round((half - across / 2) * unit),
      top: Math.round((tall - base - FOOT - high) * unit),
      width: Math.round(across * unit),
      height: Math.round(high * unit),
    },
    // and for the shader: left, bottom, right, top in units
    glass: [-across / 2, FOOT, across / 2, FOOT + high],
  };
}
