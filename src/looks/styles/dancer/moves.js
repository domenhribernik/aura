// What she knows. Every move is a loop that never ends: its keys lie evenly over some beats, and
// the curve through them has no corners. Legs and arms are two lists, so any of one goes with any
// of the other. dance.js mixes them; there is no clip that starts or stops.
//
// To give her another move, add it to STEPS or ARMS. `fit` is how lively the music should be, from
// 0 to 1; `beats` must divide 8, so that all of them stay together.
//
// Metres and radians, seen from her: x to her left, y up, z ahead. Turning: [bow, to her left,
// left side up].

// A smooth closed curve through keys of one or more numbers (a periodic cubic spline).
// Gives its mean, and at any beat how far it is from that: so a move can be danced small or large.
export function loop(keys, beats) {
  const rows = (Array.isArray(keys) ? keys : [keys]).map((k) => (Array.isArray(k) ? k : [k]));
  const n = rows.length;
  const wide = rows[0].length;
  const mean = Array.from({ length: wide }, (_, c) => rows.reduce((sum, r) => sum + r[c], 0) / n);
  const y = rows.map((r) => r.map((v, c) => v - mean[c]));
  const still = y.every((r) => r.every((v) => Math.abs(v) < 1e-12));
  // The bend at every key, from the bends beside it: settles within a few rounds.
  const bend = y.map((r) => r.map(() => 0));
  if (!still) {
    for (let round = 0; round < 60; round++) {
      for (let i = 0; i < n; i++) {
        const [l, r] = [(i + n - 1) % n, (i + 1) % n];
        for (let c = 0; c < wide; c++) bend[i][c] = (6 * (y[l][c] - 2 * y[i][c] + y[r][c]) - bend[l][c] - bend[r][c]) / 4;
      }
    }
  }
  return {
    mean,
    // Adds gain times the swing at this beat, and weight times all of it, to out.
    add(out, o, beat, weight, gain) {
      for (let c = 0; c < wide; c++) out[o + c] += weight * mean[c];
      if (still) return;
      const at = (((beat / beats) % 1) + 1) % 1 * n;
      const i = Math.floor(at) % n;
      const j = (i + 1) % n;
      const t = at - Math.floor(at);
      const u = 1 - t;
      const [p, q] = [(u * u * u - u) / 6, (t * t * t - t) / 6];
      for (let c = 0; c < wide; c++) out[o + c] += weight * gain * (u * y[i][c] + t * y[j][c] + p * bend[i][c] + q * bend[j][c]);
    },
  };
}

// ── legs and hips ───────────────────────────────────────────────────────────
// feet: where they are at every beat, [left x, left z, right x, right z]; a foot that is somewhere
// else on the next beat steps there. load: who carries her on it, 0 the left foot to 1 the right.
// kick: a foot that swings out on that beat. hips, waist: turning, on top of what load does.
// quickest: beats a second up to which she can do it without hurrying.
// tilt: how much her hips swing out. bounce: how deep her knees give on the beat. low: all along.
const S = [0.12, 0, -0.12, 0];
const step = (move) => ({
  feet: [S],
  tilt: 0.2,
  bounce: 0.02,
  low: 0.012,
  pivot: 0,
  kick: {},
  quickest: 9,
  ...move,
  kicks: Object.keys(move.kick ?? {}).length > 0,
  curves: {
    load: loop(move.load, move.beats),
    hips: loop(move.hips ?? [[0, 0, 0]], move.beats),
    waist: loop(move.waist ?? [[0, 0, 0]], move.beats),
  },
});

export const STEPS = [
  step({ name: 'sway', fit: [0, 0.75], beats: 2, load: [0.1, 0.9], hips: [[0, 0.075, 0], [0, -0.075, 0]] }),
  step({
    name: 'eight', // her hips draw an 8
    fit: [0, 0.55],
    beats: 4,
    load: [0.06, 0.5, 0.94, 0.5],
    tilt: 0.25,
    bounce: 0.012,
    hips: [[0.03, 0, 0], [-0.045, -0.255, 0], [0.03, 0, 0], [-0.045, 0.255, 0]],
    waist: [[0, 0, 0], [0, 0.192, 0], [0, 0, 0], [0, -0.192, 0]],
  }),
  step({
    name: 'roll', // a wave runs up her back
    fit: [0, 0.65],
    beats: 4,
    load: [0.3, 0.5, 0.7, 0.5],
    tilt: 0.14,
    bounce: 0.01,
    low: 0.03,
    hips: [[0.15, 0, 0], [-0.06, 0, 0], [-0.18, 0, 0], [0.03, 0, 0]],
    waist: [[-0.032, 0, 0], [-0.208, 0, 0], [0.08, 0, 0], [0.272, 0, 0]],
  }),
  step({
    name: 'touch', // to the side, and the other foot comes along
    fit: [0.1, 0.95],
    quickest: 2.7,
    beats: 4,
    load: [0.9, 0.93, 0.1, 0.07],
    feet: [[0.19, 0, -0.19, 0], [0.03, 0.02, -0.19, 0], [0.19, 0, -0.19, 0], [0.19, 0, -0.03, 0.02]],
    hips: [[0, -0.09, 0], [0, 0.075, 0], [0, 0.09, 0], [0, -0.075, 0]],
  }),
  step({
    name: 'travel', // two steps to the side, and two back
    fit: [0.3, 1],
    quickest: 2.15,
    beats: 8,
    load: [0.88, 0.14, 0.9, 0.93, 0.12, 0.86, 0.1, 0.07],
    feet: [[0.27, 0, -0.06, 0], [0.08, 0, -0.06, 0], [0.08, 0, -0.27, 0], [-0.06, 0.02, -0.27, 0], [0.06, 0, -0.27, 0], [0.06, 0, -0.08, 0], [0.27, 0, -0.08, 0], [0.27, 0, 0.06, 0.02]],
    hips: [[0, -0.135, 0], [0, 0, 0], [0, -0.135, 0], [0, 0.06, 0], [0, 0.135, 0], [0, 0, 0], [0, 0.135, 0], [0, -0.06, 0]],
  }),
  step({
    name: 'rock', // one foot back, and home again
    fit: [0.25, 1],
    quickest: 2.4,
    beats: 8,
    load: [0.24, 0.88, 0.14, 0.16, 0.76, 0.12, 0.86, 0.84],
    feet: [[0.12, -0.17, -0.1, 0], [0.12, -0.17, -0.1, 0], S, S, [0.1, 0, -0.12, -0.17], [0.1, 0, -0.12, -0.17], S, S],
    hips: [[0.045, 0.21, 0], [0, 0, 0], [0, 0.06, 0], [0, -0.06, 0], [0.045, -0.21, 0], [0, 0, 0], [0, -0.06, 0], [0, 0.06, 0]],
  }),
  step({
    name: 'tap', // a toe out in front, to one side and the other
    fit: [0.15, 0.9],
    quickest: 2.6,
    beats: 4,
    load: [0.08, 0.84, 0.92, 0.16],
    feet: [[0.1, 0, -0.17, 0.17], S, [0.17, 0.17, -0.1, 0], S],
    hips: [[-0.045, 0.18, 0], [0, 0, 0], [-0.045, -0.18, 0], [0, 0, 0]],
  }),
  step({
    name: 'bounce', // both knees, easily
    fit: [0.35, 1],
    beats: 4,
    load: [0.34, 0.42, 0.66, 0.58],
    tilt: 0.17,
    bounce: 0.055,
    low: 0.02,
    hips: [[0.045, 0.075, 0], [0.045, 0.075, 0], [0.045, -0.075, 0], [0.045, -0.075, 0]],
  }),
  step({
    name: 'twist', // on the balls of her feet
    fit: [0.5, 1],
    beats: 2,
    load: [0.3, 0.7],
    tilt: 0.14,
    bounce: 0.02,
    low: 0.045,
    pivot: 1,
    hips: [[0.045, 0.405, 0], [0.045, -0.405, 0]],
    waist: [[0, -0.432, 0], [0, 0.432, 0]],
  }),
  step({
    name: 'box',
    fit: [0.35, 1],
    quickest: 2.15,
    beats: 8,
    load: [0.86, 0.14, 0.88, 0.84, 0.14, 0.86, 0.12, 0.16],
    feet: [[0.15, -0.05, -0.02, 0.15], [0.12, -0.12, -0.02, 0.15], [0.12, -0.12, -0.15, -0.05], [0.12, 0, -0.15, -0.05], [0.02, 0.15, -0.15, -0.05], [0.02, 0.15, -0.12, -0.12], [0.15, -0.05, -0.12, -0.12], [0.15, -0.05, -0.12, 0]],
    hips: [[0, 0.15, 0], [0, 0.06, 0], [0, -0.09, 0], [0, 0, 0], [0, -0.15, 0], [0, -0.06, 0], [0, 0.09, 0], [0, 0, 0]],
  }),
  step({
    name: 'kick', // a small one, from the knee
    fit: [0.6, 1],
    quickest: 2.4,
    beats: 4,
    load: [0.07, 0.82, 0.93, 0.18],
    kick: { 0: 1, 2: 0 },
    bounce: 0.03,
    hips: [[-0.075, 0.12, 0], [0.03, 0, 0], [-0.075, -0.12, 0], [0.03, 0, 0]],
  }),
];

// Round she goes: small steps on the spot, while dance.js turns her.
export const ROUND = step({
  name: 'round',
  fit: [0, 1],
  beats: 1,
  load: [0.25, 0.75],
  tilt: 0.04,
  bounce: 0.012,
  feet: [[0.085, 0, -0.085, 0]],
});

export const STANDING = step({ name: 'stand', fit: [0, 1], beats: 1, load: [0.2], tilt: 0.1, bounce: 0, low: 0, feet: [[0.085, 0, -0.11, 0.045]] });

// ── arms, chest and head ────────────────────────────────────────────────────
// left, right: where the wrists are, from the shoulder: [out, up, ahead]; an arm is 0.43 long.
// right may be 'same' (as in a mirror) or 'late' (the same, half a round later).
// elbow: how far they lift out. palm: how far the hands roll over, outward.
// chest, head: turning. shrug: each shoulder [up, ahead], left then right.
const KEYS = { left: 3, right: 3, elbow: 2, palm: 2, chest: 3, head: 3, shrug: 4 };
export const ARM_NUMBERS = Object.values(KEYS).reduce((a, b) => a + b);
export const ARM_AT = Object.fromEntries(Object.keys(KEYS).map((k, i) => [k, Object.values(KEYS).slice(0, i).reduce((a, b) => a + b, 0)]));

const late = (keys) => keys.map((_, i) => keys[(i + (keys.length >> 1)) % keys.length]);
const arms = (move) => {
  const { beats, left, right = 'late' } = move;
  const of = {
    left,
    right: right === 'late' ? late(left) : right === 'same' ? left : right,
    elbow: move.elbow ?? [[0, 0]],
    palm: move.palm ?? [[0.7, 0.7]],
    chest: move.chest ?? [[0, 0, 0]],
    head: move.head ?? [[0, 0, 0]],
    shrug: move.shrug ?? [[0, 0, 0, 0]],
  };
  return { ...move, curves: Object.fromEntries(Object.keys(KEYS).map((k) => [k, loop(of[k], beats)])) };
};
const NOD = [[0.03, 0, 0.04], [-0.02, 0, 0], [0.03, 0, -0.04], [-0.02, 0, 0]];

export const ARMS = [
  arms({
    name: 'easy', // forearms swinging along
    fit: [0, 0.85],
    beats: 2,
    left: [[0.12, -0.15, 0.25], [0.15, -0.21, 0.22], [0.14, -0.29, 0.18], [0.09, -0.23, 0.23]],
    chest: [[0, 0.09, 0], [0, 0, 0], [0, -0.09, 0], [0, 0, 0]],
    head: NOD,
    shrug: [[0.07, 0.04, -0.02, -0.03], [0.02, 0, 0.02, 0], [-0.02, -0.03, 0.07, 0.04], [0.02, 0, 0.02, 0]],
  }),
  arms({
    name: 'float', // out to the sides, on water
    fit: [0, 0.6],
    beats: 4,
    left: [[0.29, -0.03, 0.12], [0.33, -0.13, 0.12], [0.27, -0.25, 0.15], [0.3, -0.13, 0.09]],
    elbow: [[0.2, 0], [0.3, 0.05], [0, 0.2], [0.05, 0.3]],
    chest: [[0, 0.05, 0.06], [0, 0, 0], [0, -0.05, -0.06], [0, 0, 0]],
    head: [[0, 0.1, -0.07], [-0.03, 0, 0], [0, -0.1, 0.07], [-0.03, 0, 0]],
    shrug: [[0.12, 0, -0.04, 0], [0.04, 0, 0.02, 0], [-0.04, 0, 0.12, 0], [0.02, 0, 0.04, 0]],
  }),
  arms({
    name: 'overhead', // loose above her, both to one side, then the other
    fit: [0.25, 1],
    beats: 4,
    left: [[0.25, 0.27, 0.12], [0.13, 0.35, 0.15], [-0.04, 0.33, 0.16], [0.1, 0.22, 0.18]],
    palm: [[0, 0.5], [0.3, 0.3], [0.5, 0], [0.2, 0.2]],
    chest: [[-0.05, 0.1, 0.14], [-0.03, 0.05, 0], [-0.05, -0.1, -0.14], [-0.03, -0.05, 0]],
    head: [[-0.02, 0.12, -0.1], [0.05, 0, 0], [-0.02, -0.12, 0.1], [0.05, 0, 0]],
    shrug: [[0.34, 0, 0.2, 0], [0.3, 0, 0.26, 0], [0.2, 0, 0.34, 0], [0.26, 0, 0.3, 0]],
  }),
  arms({
    name: 'one up', // one hand in the air, the other on her hip
    fit: [0.3, 1],
    beats: 4,
    left: [[0.16, 0.3, 0.12], [0.08, 0.33, 0.14], [0.0, 0.31, 0.15], [0.08, 0.27, 0.14]],
    right: [[0.09, -0.28, 0.07]],
    elbow: [[0, 0.5]],
    chest: [[0, 0.04, -0.03], [0, 0, 0], [0, -0.08, -0.1], [0, 0, -0.04]],
    head: [[-0.02, 0.05, -0.06], [0.02, 0, 0], [-0.02, 0, 0.08], [0.02, 0, 0]],
    shrug: [[0.24, 0, 0, 0], [0.2, 0, 0.05, 0], [0.24, 0, 0.09, 0], [0.2, 0, 0.05, 0]],
  }),
  arms({
    name: 'skirt', // hands low, brushing along it
    fit: [0, 0.55],
    beats: 4,
    left: [[0.23, -0.29, 0.13], [0.21, -0.32, 0.04], [0.18, -0.33, 0.1], [0.19, -0.3, 0.2]],
    chest: [[0, 0.09, 0.03], [0, 0, 0], [0, -0.09, -0.03], [0, 0, 0]],
    head: [[0.04, 0.12, 0.05], [0, 0, 0], [0.04, -0.12, -0.05], [0, 0, 0]],
    shrug: [[0.05, 0.05, 0, -0.05], [0, 0, 0, 0], [0, -0.05, 0.05, 0.05], [0, 0, 0, 0]],
  }),
  arms({
    palm: [[0.9, 0.9], [0.4, 0.4], [0.1, 0.1], [0.6, 0.6]],
    name: 'open', // from crossed before her to wide
    fit: [0.15, 0.95],
    beats: 4,
    left: [[-0.05, -0.17, 0.27], [0.14, -0.05, 0.32], [0.33, -0.02, 0.15], [0.17, -0.18, 0.27]],
    right: [[-0.05, -0.1, 0.3], [0.14, -0.05, 0.32], [0.33, -0.02, 0.15], [0.17, -0.18, 0.27]],
    chest: [[0.07, 0, 0], [0, 0, 0], [-0.08, 0, 0], [0, 0, 0]],
    head: [[0.06, 0, 0.03], [0, 0, 0], [-0.05, 0, -0.03], [0, 0, 0]],
    shrug: [[0.02, 0.14, 0.02, 0.14], [0.06, 0, 0.06, 0], [0.03, -0.12, 0.03, -0.12], [0, 0, 0, 0]],
  }),
  arms({
    name: 'side to side', // both hands to one side, then the other
    fit: [0.3, 1],
    beats: 4,
    left: [[0.31, 0.0, 0.18], [0.14, -0.13, 0.28], [-0.05, -0.04, 0.29], [0.14, -0.1, 0.29]],
    chest: [[0, 0.13, 0.03], [0.02, 0, 0], [0, -0.13, -0.03], [0.02, 0, 0]],
    head: [[0, -0.06, 0.06], [0.02, 0, 0], [0, 0.06, -0.06], [0.02, 0, 0]],
    shrug: [[0.08, 0, 0.02, 0.1], [0, 0, 0, 0], [0.02, 0.1, 0.08, 0], [0, 0, 0, 0]],
  }),
  arms({
    name: 'snap', // fingers at her shoulders, left and right
    fit: [0.35, 1],
    beats: 2,
    left: [[0.21, -0.02, 0.2], [0.18, -0.1, 0.22], [0.15, -0.17, 0.23], [0.17, -0.09, 0.23]],
    chest: [[0, 0.06, 0.05], [0, 0, 0], [0, -0.06, -0.05], [0, 0, 0]],
    head: [[0.03, 0, -0.06], [-0.02, 0, 0], [0.03, 0, 0.06], [-0.02, 0, 0]],
    shrug: [[0.13, 0, -0.03, 0], [0.04, 0, 0.04, 0], [-0.03, 0, 0.13, 0], [0.04, 0, 0.04, 0]],
  }),
  arms({
    name: 'wave', // it runs in at one hand and out at the other
    fit: [0.1, 0.8],
    beats: 4,
    left: [[0.34, 0.08, 0.1], [0.35, -0.03, 0.1], [0.34, -0.14, 0.12], [0.35, -0.03, 0.1]],
    right: [[0.34, -0.09, 0.11], [0.34, 0.05, 0.1], [0.35, 0.03, 0.1], [0.34, -0.12, 0.12]],
    elbow: [[0.1, 0.1], [0.45, -0.1], [0.1, 0.1], [-0.2, 0.45]],
    chest: [[0, 0, -0.05], [0, 0.03, 0.05], [0, 0, 0.05], [0, -0.03, -0.05]],
    head: [[0, 0.16, 0.03], [0, 0.05, 0], [0, -0.16, -0.03], [0, -0.05, 0]],
    shrug: [[0, 0, 0, 0], [0.16, 0, 0, 0], [0.1, 0, 0.1, 0], [0, 0, 0.16, 0]],
  }),
  arms({
    name: 'hair', // one hand up along her face, out and down
    fit: [0, 0.75],
    beats: 8,
    left: [[0.12, -0.24, 0.21], [0.11, -0.08, 0.26], [0.12, 0.1, 0.2], [0.12, 0.25, 0.12], [0.26, 0.19, 0.13], [0.33, 0.01, 0.15], [0.27, -0.16, 0.17], [0.18, -0.26, 0.17]],
    right: [[0.19, -0.29, 0.14], [0.17, -0.31, 0.1], [0.2, -0.28, 0.06], [0.22, -0.26, 0.12]],
    chest: [[0, 0, 0], [0.02, -0.06, 0], [0, -0.09, -0.03], [-0.04, 0, -0.06], [-0.05, 0.08, -0.02], [0, 0.08, 0.02], [0, 0.04, 0.02], [0, 0, 0]],
    head: [[0.05, 0.05, 0], [0.04, 0.05, 0.06], [-0.02, -0.06, 0.12], [-0.08, -0.05, 0.1], [-0.05, 0.1, 0], [0, 0.18, -0.04], [0.03, 0.14, -0.03], [0.05, 0.08, 0]],
    shrug: [[0, 0, 0, 0], [0.02, 0.05, 0, 0], [0.1, 0.05, 0, 0], [0.2, 0, 0.02, 0], [0.16, -0.05, 0.04, 0], [0.08, -0.03, 0.02, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
  }),
  arms({
    name: 'reach', // up with one, down with the other
    fit: [0.4, 1],
    beats: 4,
    left: [[0.17, 0.27, 0.19], [0.18, 0.05, 0.27], [0.13, -0.18, 0.23], [0.11, 0.03, 0.27]],
    chest: [[-0.03, 0.06, 0.08], [0, 0, 0], [-0.03, -0.06, -0.08], [0, 0, 0]],
    head: [[-0.06, 0.08, -0.04], [0.02, 0, 0], [-0.06, -0.08, 0.04], [0.02, 0, 0]],
    shrug: [[0.24, 0.03, -0.03, 0], [0.08, 0, 0.08, 0], [-0.03, 0, 0.24, 0.03], [0.08, 0, 0.08, 0]],
  }),
  arms({
    name: 'shoulders', // rolling them, one after the other
    fit: [0.1, 0.9],
    beats: 2,
    left: [[0.17, -0.27, 0.17], [0.18, -0.26, 0.2], [0.17, -0.24, 0.2], [0.16, -0.25, 0.17]],
    chest: [[0, 0.1, 0.03], [0.02, 0, 0], [0, -0.1, -0.03], [0.02, 0, 0]],
    head: [[0, -0.07, 0.07], [0, 0, 0], [0, 0.07, -0.07], [0, 0, 0]],
    shrug: [[0.17, 0, -0.03, 0], [0.06, 0.14, 0.06, -0.12], [-0.03, 0, 0.17, 0], [0.06, -0.12, 0.06, 0.14]],
  }),
  arms({
    palm: [[0, 0]],
    name: 'on hips', // hands there, and all the rest of her talks
    fit: [0.1, 0.9],
    beats: 4,
    left: [[0.09, -0.28, 0.07]],
    elbow: [[0.45, 0.45]],
    chest: [[0, 0.08, 0.09], [0.02, 0, 0], [0, -0.08, -0.09], [0.02, 0, 0]],
    head: [[0.02, 0.05, -0.09], [-0.02, 0, 0], [0.02, -0.05, 0.09], [-0.02, 0, 0]],
    shrug: [[0.11, 0.04, -0.02, 0], [0, 0, 0, 0], [-0.02, 0, 0.11, 0.04], [0, 0, 0, 0]],
  }),
  arms({
    name: 'drawing', // both hands draw a lying 8
    fit: [0, 0.8],
    beats: 4,
    left: [[0.15, -0.1, 0.3], [0.24, -0.03, 0.25], [0.29, -0.1, 0.2], [0.24, -0.17, 0.24], [0.15, -0.1, 0.3], [0.05, -0.03, 0.31], [-0.02, -0.1, 0.29], [0.05, -0.17, 0.29]],
    chest: [[0, 0, 0], [0, 0.09, 0.04], [0, 0, 0], [0, -0.09, -0.04]],
    head: [[0.03, 0, 0], [0.02, 0.09, -0.04], [0.03, 0, 0], [0.02, -0.09, 0.04]],
    shrug: [[0.02, 0, 0.02, 0], [0.07, 0, 0, 0.06], [0.02, 0, 0.02, 0], [0, 0.06, 0.07, 0]],
  }),
  arms({
    name: 'swim', // slow circles ahead of her
    fit: [0.3, 0.95],
    beats: 4,
    left: [[0.17, 0.06, 0.27], [0.18, -0.08, 0.32], [0.16, -0.2, 0.24], [0.14, -0.06, 0.2]],
    chest: [[0, 0.11, 0], [0, 0, 0.03], [0, -0.11, 0], [0, 0, -0.03]],
    head: NOD,
    shrug: [[0.1, 0.08, 0, -0.06], [0.02, 0.05, 0.02, -0.03], [0, -0.06, 0.1, 0.08], [0.02, -0.03, 0.02, 0.05]],
  }),
  arms({
    name: 'roll hands', // round each other
    fit: [0.55, 1],
    beats: 2,
    left: [[-0.01, -0.07, 0.29], [0, -0.14, 0.35], [-0.01, -0.21, 0.29], [0, -0.14, 0.22]],
    elbow: [[0.5, 0.5]],
    chest: [[0.03, 0.03, 0], [0, 0, 0], [0.03, -0.03, 0], [0, 0, 0]],
    head: [[0.03, 0, 0.06], [-0.02, 0, 0], [0.03, 0, -0.06], [-0.02, 0, 0]],
    shrug: [[0.08, 0.05, 0.02, 0], [0.03, 0.05, 0.05, 0], [0.02, 0, 0.08, 0.05], [0.05, 0, 0.03, 0.05]],
  }),
];

// Arms while she turns: open, so that she looks light.
export const TURNING = arms({ name: 'turning', fit: [0, 1], beats: 4, left: [[0.29, -0.09, 0.17], [0.28, -0.12, 0.2], [0.27, -0.09, 0.19], [0.28, -0.07, 0.17]], elbow: [[0.2, 0.2]], head: [[-0.02, 0, 0]], shrug: [[0.06, 0, 0.06, 0]] });

export const WAITING = arms({ name: 'waiting', fit: [0, 1], beats: 1, left: [[0.13, -0.35, 0.08]], right: [[0.15, -0.345, 0.09]], palm: [[0.15, 0.15]], chest: [[0, 0.03, 0.015]], head: [[0.02, 0.02, 0.05]] });
