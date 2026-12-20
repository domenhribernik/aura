// What the cat does about it. Gentle music: it lies there being nudged, and after too
// much of that gets up and lies down somewhere quieter. Lively music: the spikes throw
// it, it runs to the calmest valley it can find, and creeps back out when it has been
// left alone too long. Lengths are in cats; places are cats from the window's left edge.
import { approach } from '../../../renderer/motion.js';
import { createBody } from './body.js';
import { createFeelings } from './feelings.js';

const PLACES = 40;
const RUN = 2.7;
const WALK = 0.75;
const CREEP = 0.42;

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

// How it holds its ears and tail in each mood.
const POSE = {
  asleep: { ears: 0.12, raise: 0.1, swing: 0.1, beat: 0.12 },
  dozing: { ears: 0.2, raise: 0.1, swing: 0.2, beat: 0.2 },
  bothered: { ears: 0.5, raise: 0.25, swing: 0.8, beat: 0.5 },
  content: { ears: 0, raise: 0.7, swing: 0.6, beat: 0.45 },
  relieved: { ears: 0.08, raise: 0.6, swing: 0.5, beat: 0.35 },
  watchful: { ears: -0.08, raise: 0.5, swing: 0.4, beat: 0.8 },
  startled: { ears: -0.12, raise: 1, swing: 0.1, beat: 1 },
  scared: { ears: 0.75, raise: 0.5, swing: 0.5, beat: 1.4 },
  cross: { ears: 0.85, raise: 0.9, swing: 1, beat: 1.7 },
  hit: { ears: 1, raise: 0.9, swing: 0.3, beat: 1 },
};

export function createRomp({ calm = false, random = Math.random } = {}) {
  const body = createBody({ calm });
  const feelings = createFeelings();
  const busy = new Float32Array(PLACES); // how high the curve has been there, lately
  const dread = new Float32Array(PLACES); // where it was thrown
  const look = { x: 0, y: 0 };
  let width = null;
  let goal = null;
  let pace = WALK;
  let decide = 0; // s until it thinks again
  let patience = 1; // s on its feet before it can be thrown again
  let bother = 0; // how much it has been nudged where it lies
  let lookFor = 0; // s more that it looks at the last spike
  let seen = { x: 0, y: 0 };
  let slowGround = null;

  const placeOf = (i) => ((i + 0.5) / PLACES) * width;
  const cell = (x) => clamp(Math.floor((x / width) * PLACES), 0, PLACES - 1);

  // The calmest place between two, not too far away if it can be helped.
  function calmest(from, to, cost = 0.07) {
    let best = null;
    let least = Infinity;
    for (let i = 0; i < PLACES; i++) {
      const x = placeOf(i);
      if (x < Math.max(1.45, from) || x > Math.min(width - 1.45, to)) continue;
      const bad = busy[i] + 1.3 * dread[i] + cost * Math.abs(x - body.x);
      if (bad < least) {
        least = bad;
        best = x;
      }
    }
    return best ?? width / 2;
  }

  function go(to, speed) {
    goal = clamp(to, Math.min(1.45, width / 2), Math.max(width - 1.45, width / 2));
    pace = calm ? Math.min(speed, WALK) : speed;
  }

  function think(mood) {
    if (feelings.tense) {
      const left = body.x - 1.45;
      const right = width - 1.45 - body.x;
      if (body.standing > 3.2) {
        // Nothing for a while. It creeps toward the noise to have a look.
        let top = 0;
        for (let i = 1; i < PLACES; i++) if (busy[i] > busy[top]) top = i;
        go(body.x + clamp(placeOf(top) - body.x, -1.1, 1.1), CREEP);
      } else if (Math.max(left, right) > 0) go(calmest(0, width), RUN * (0.65 + 0.35 * feelings.nerves));
      decide = 1.1 + random() * 1.2;
    } else if (mood === 'content' || mood === 'relieved' || mood === 'watchful') {
      go(clamp(calmest(body.x - 2.2, body.x + 2.2, 0) + (random() - 0.5), width * 0.2, width * 0.8), WALK);
      decide = 5 + random() * 5;
    } else if (mood === 'bothered' && bother > 2.6) {
      // Enough. Somewhere else, then.
      bother = 0;
      const side = body.x > width / 2 ? -1 : 1;
      go(side < 0 ? calmest(body.x - 3.2, body.x - 1.2, 0) : calmest(body.x + 1.2, body.x + 3.2, 0), WALK);
      decide = 4;
    } else decide = 0.5;
  }

  function feel(spike, floor, ceiling, mood) {
    const at = spike.x * width;
    const { size } = spike;
    feelings.spike(size);
    bother += size;
    seen = { x: clamp((at - body.x) / 2, -1, 1), y: clamp(floor(at) - floor(body.x), 0, 1) };
    lookFor = 0.7 + random() * 0.9;

    const under = floor(body.x) - slowGround; // how much it was lifted just now
    const bold = feelings.tense;
    const due = body.standing > patience + 1.1 && size > 0.3;
    if (!calm && bold && !body.airborne && body.standing > patience && (under > 0.1 || due)) {
      const away = Math.sign(body.x - at) || (random() < 0.5 ? -1 : 1);
      const room = (away > 0 ? width - 1.45 - body.x : body.x - 1.45) > 0.8;
      const wanted = 0.22 + 0.65 * size + 0.5 * clamp(under, 0, 1) + (room ? 0 : 0.45);
      const rise = clamp(wanted, 0.05, Math.max(0.05, ceiling - body.y));
      // With no way out behind it, it goes over the spike instead.
      body.throw(rise, (room ? away : -away) * (room ? 1 + 0.9 * size : 3));
      dread[cell(body.x)] += 1;
      feelings.thrown();
      patience = 0.75 + random() * 0.9;
      goal = null;
      decide = 0;
    } else {
      body.duck(size * (bold ? 0.8 : 0.55));
      // Too close. It shifts a little.
      if (mood === 'watchful' && goal === null && Math.abs(body.x - at) < 1.6) go(body.x + (Math.sign(body.x - at) || 1) * 0.8, WALK);
    }
  }

  return {
    body,
    feelings,
    look,

    startle() {
      feelings.startle();
      body.duck(0.8);
    },

    // playing; storm and spike from the ear; floor(x): the curve's height; width: the
    // window's; ceiling: how high its belly may go.
    step(ms, { playing, storm, spike, floor, width: w, ceiling }) {
      const dt = ms / 1000;
      if (width !== null && w !== width && body.x !== null) {
        const by = w / width;
        body.x *= by;
        body.feet.forEach((foot) => (foot.x = body.x + (foot.x / (body.x / by) - 1) * body.x));
        goal = null;
      }
      width = w;
      const keep = Math.exp(-dt / 5);
      for (let i = 0; i < PLACES; i++) {
        busy[i] = approach(busy[i], floor(placeOf(i)), ms, 700, 1500);
        dread[i] *= keep;
      }
      const here = body.x ?? width / 2;
      slowGround = slowGround === null ? floor(here) : approach(slowGround, floor(here), ms, 150, 150);

      const mood = feelings.step(ms, { playing, storm, flying: body.airborne ? body.flying * 1000 : null });
      if (spike && playing && body.x !== null) feel(spike, floor, ceiling, mood);
      bother *= Math.exp(-dt / 14);

      decide -= dt;
      const settled = !body.airborne && body.standing > 0.22;
      if (settled && decide <= 0 && playing) think(mood);
      if (!playing) goal = null;

      let want = 0;
      if (goal !== null && settled && mood !== 'startled') {
        const off = goal - body.x;
        if (Math.abs(off) < 0.1) goal = null;
        else want = Math.sign(off) * Math.min(pace, 0.12 + Math.abs(off) * 2.2);
      }

      // Its eyes: at the spike, at where it is going, or nowhere much.
      lookFor -= dt;
      const eyes = lookFor > 0 ? seen : { x: want ? Math.sign(want) * 0.5 : 0, y: 0 };
      const slow = mood === 'bothered' ? 190 : 80;
      look.x = approach(look.x, eyes.x, ms, slow, slow);
      look.y = approach(look.y, eyes.y, ms, slow, slow);

      const { ears, raise, swing, beat } = POSE[mood];
      const lies = mood === 'asleep' || mood === 'dozing' || mood === 'bothered';
      body.step(ms, { floor, width, pace: want, lie: lies ? 1 : 0, look, ears, tail: { raise, swing: calm ? swing * 0.3 : swing, beat } });
    },
  };
}
