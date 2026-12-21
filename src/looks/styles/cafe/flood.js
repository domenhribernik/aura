// What happens between two songs: the pool rises over everything, the wall is
// repainted behind it, and it drains away again.
const RISE_MS = 1700;
const STAY_MS = 350; // after the repaint, before it drains
const DRAIN_MS = 2600;
const PATIENCE_MS = 1500; // how long a slow cover may keep it up
// For a desktop that asks for less motion the same steps are a plain fade.
const CALM = { rise: 450, drain: 550 };

const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const out = (t) => 1 - (1 - t) ** 4;

export function createFlood({ calm = false } = {}) {
  const rise = calm ? CALM.rise : RISE_MS;
  const drain = calm ? CALM.drain : DRAIN_MS;
  let phase = 'rest';
  let at = 0; // ms into the phase
  let from = 0; // how high it stood when the phase began
  let height = 0;

  const enter = (next) => {
    phase = next;
    at = 0;
    from = height;
  };

  return {
    // 0: at rest, 1: over the top of the window.
    get height() {
      return height;
    },
    get phase() {
      return phase;
    },

    // While it is still rising there is nothing to start over: what it uncovers
    // is whatever is newest by then.
    start() {
      if (phase === 'rest' || phase === 'draining' || phase === 'staying') enter('rising');
    },

    // True on the one frame when everything is covered and can be repainted.
    step(dt, ready) {
      at += dt;
      if (phase === 'rising') {
        const t = Math.min(1, at / (rise * Math.max(0.15, 1 - from)));
        height = from + (1 - from) * inOut(t);
        if (t === 1) enter('waiting');
      } else if (phase === 'waiting') {
        if (ready || at >= PATIENCE_MS) {
          enter('staying');
          return true;
        }
      } else if (phase === 'staying') {
        if (at >= STAY_MS) enter('draining');
      } else if (phase === 'draining') {
        const t = Math.min(1, at / drain);
        height = from * (1 - out(t));
        if (t === 1) enter('rest');
      }
      return false;
    },
  };
}
