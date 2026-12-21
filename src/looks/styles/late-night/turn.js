// From one song to the next. Skipped: the cursor grows as tall as the screen and sweeps
// the old song away, out at one side and in at the other, until it is back where it started. Played to
// its end, or nothing at all: what was there scrolls away, like a terminal after Enter. Then
// the new one is typed.
// Nothing here draws.
export const GROW_MS = 130;
export const SWEEP_MS = 780;
export const SCROLL_MS = 720;
export const TYPE_MS = 900;
const FADE_MS = 380;
const NEARLY_OVER = 0.985; // of a song: what comes next was not a skip
const REMEMBERED = 30;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

// What is left of the old song, as [from, to] parts of the width, after sweeping `run` (0..1)
// of the way round from `start`, to the right (1) or the left (-1).
export function leftOver(start, direction, run) {
  if (direction < 0) return leftOver(1 - start, 1, run).map(([a, b]) => [1 - b, 1 - a]).reverse();
  const at = start + run;
  const parts = at < 1 ? [[0, start], [at, 1]] : [[at - 1, start]];
  return parts.filter(([a, b]) => b - a > 1e-6);
}

export function createTurn({ calm = false } = {}) {
  let phase = 'still'; // still, leaving, coming
  let kind = null; // sweep, scroll, fade
  let direction = 1;
  let age = 0;
  let done = 0; // how much of the song was heard
  const heard = [];

  const leaveMs = () => (kind === 'sweep' ? GROW_MS + SWEEP_MS : kind === 'scroll' ? SCROLL_MS : FADE_MS);

  return {
    get phase() {
      return phase;
    },
    get kind() {
      return kind;
    },
    get direction() {
      return direction;
    },
    // 0..1: how far round the cursor has swept, or how far the old song has scrolled or faded.
    get gone() {
      if (phase === 'coming') return 1;
      if (phase === 'still') return 0;
      return ease(clamp01(kind === 'sweep' ? (age - GROW_MS) / SWEEP_MS : age / leaveMs()));
    },
    // 0..1: how much of the new one is there.
    get here() {
      return phase === 'coming' ? clamp01(age / (calm ? FADE_MS : TYPE_MS)) : phase === 'still' ? 1 : 0;
    },
    get growing() {
      return phase === 'leaving' && kind === 'sweep' && age < GROW_MS;
    },
    heard(part) {
      done = part;
    },
    // Another song, or null for nothing. Returns whether there is something to leave.
    next(title) {
      const first = heard.length === 0;
      const silent = heard.at(-1) === null; // nothing was playing
      const back = heard.length > 1 && heard.at(-2) === title && title !== null;
      if (back) heard.pop();
      else heard.push(title);
      if (heard.length > REMEMBERED) heard.shift();
      const over = done >= NEARLY_OVER || silent || title === null;
      done = 0;
      if (first) return false;
      if (phase === 'leaving') return true; // already on the way; the newest song wins
      kind = calm ? 'fade' : over ? 'scroll' : 'sweep';
      direction = back ? -1 : 1;
      phase = 'leaving';
      age = 0;
      return true;
    },
    // Returns true in the frame the old song is gone and the new one may be put up.
    step(dt) {
      if (phase === 'still') return false;
      age += dt;
      if (phase === 'leaving' && age >= leaveMs()) {
        phase = 'coming';
        age = 0;
        return true;
      }
      if (phase === 'coming' && age >= (calm ? FADE_MS : TYPE_MS)) phase = 'still';
      return false;
    },
  };
}
