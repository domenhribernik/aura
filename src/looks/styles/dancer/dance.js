// The dancer: what she does now, and how one thing becomes the next.
//
// She always does a little of everything she knows (moves.js), most of it none at all. To change
// is to let one weight sink while another rises, over a beat or two, so there is no moment at
// which a move ends. Legs and arms change at different times. All of it runs on her own beat
// (groove.js), and each part of her comes a little after the one that carries it: hips, ribs,
// shoulders, head, hands. The result is a pose in plain numbers, which poise.js puts on her bones.
import { createGroove, glide } from './groove.js';
import { ARMS, ARM_AT, ARM_NUMBERS, ROUND, STANDING, STEPS, TURNING, WAITING } from './moves.js';

const LATE = { ribs: 0.14, chest: 0.1, shrug: 0.06, hands: 0.17, head: 0.24 }; // beats behind her hips
const LIFTS = 0.8; // beats before the beat a foot leaves the floor
const LANDS = 0.12; // and comes down again
const ARRIVES = 0.12; // beats from a step to her weight being on it
const TOES_OUT = 0.16;
const LEGS_LAST = 8; // beats of one step, before another
const TURN_SECONDS = 2.5; // once round
const HIPS = 1.25; // how much of a move is in them
const LARGER = 0.3; // how much larger she dances when the moment takes her

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const soft = (t) => t * t * t * (t * (6 * t - 15) + 10); // 0 to 1, starting and ending at rest
const ramp = (x, a, b) => soft(clamp((x - a) / (b - a), 0, 1));

export function createDance({ calm = false, random = Math.random } = {}) {
  const groove = createGroove({ calm });
  let time = 0;
  let swell = 1; // how large she moves
  const moment = glide(0, 1.5); // now and then the music takes her, for a few beats
  let momentFrom = 16;
  let momentTo = 0;

  // ── what she is doing: weights that always add up to 1 ────────────────────
  const layer = (first) => {
    let parts = [{ move: first, flip: false, weight: glide(1, 1) }];
    let now = parts[0];
    let seconds = 1;
    return {
      get parts() {
        return parts;
      },
      get now() {
        return now;
      },
      turnTo(move, flip, slowly) {
        seconds = slowly;
        now = parts.find((p) => p.move === move && p.flip === flip);
        if (!now) parts.push((now = { move, flip, weight: glide(0, 1) }));
      },
      step(dt) {
        for (const p of parts) p.weight.to(p === now ? 1 : 0, dt, seconds);
        parts = parts.filter((p) => p === now || p.weight.value > 1e-9);
      },
    };
  };
  const legs = layer(STANDING);
  const arms = layer(WAITING);
  const lately = new Map([[STEPS, []], [ARMS, []]]);

  const sum = new Float64Array(8);
  // The legs' numbers at a beat. Mirrored moves are mirrored here.
  function curve(name, beat, wide, gain) {
    sum.fill(0);
    const one = new Float64Array(4);
    for (const { move, flip, weight } of legs.parts) {
      one.fill(0);
      // Her weight goes onto a foot once it has landed, not before.
      const late = name === 'load' && (move.feet.length > 1 || move.kicks) ? ARRIVES : 0;
      move.curves[name].add(one, 0, beat - late, 1, gain);
      if (flip) {
        if (name === 'load') one[0] = 1 - one[0];
        else [one[1], one[2]] = [-one[1], -one[2]];
      }
      for (let c = 0; c < wide; c++) sum[c] += weight.value * one[c];
    }
    return sum;
  }
  const loadAt = (beat) => curve('load', beat, 1, Math.min(1.03, 0.35 + 0.65 * swell))[0];
  const all = (what) => legs.parts.reduce((n, { move, weight }) => n + weight.value * move[what], 0);

  const reach = new Float64Array(ARM_NUMBERS);
  function gesture(beat) {
    reach.fill(0);
    const one = new Float64Array(ARM_NUMBERS);
    for (const { move, flip, weight } of arms.parts) {
      one.fill(0);
      for (const [name, at] of Object.entries(ARM_AT)) {
        const mine = LATE[name] ?? LATE.hands;
        // Small music makes small gestures, but never cuts one in half.
        move.curves[name].add(one, at, beat - mine, 1, name === 'left' || name === 'right' ? mix(0.55, 1, swell) : swell);
      }
      if (flip) {
        const was = one.slice();
        const swap = (a, b, wide) => {
          for (let k = 0; k < wide; k++) [one[a + k], one[b + k]] = [was[b + k], was[a + k]];
        };
        swap(ARM_AT.left, ARM_AT.right, 3);
        swap(ARM_AT.elbow, ARM_AT.elbow + 1, 1);
        swap(ARM_AT.palm, ARM_AT.palm + 1, 1);
        swap(ARM_AT.shrug, ARM_AT.shrug + 2, 2);
        for (const at of [ARM_AT.chest, ARM_AT.head]) for (const k of [1, 2]) one[at + k] *= -1;
      }
      for (let k = 0; k < ARM_NUMBERS; k++) reach[k] += weight.value * one[k];
    }
    return reach;
  }

  // ── which way she faces ───────────────────────────────────────────────────
  // One smooth path at a time, from wherever she is and however fast she is turning.
  let path = { from: 0, long: 1, c: [0, 0, 0, 0, 0, 0] };
  function facing(beat) {
    const { from, long, c } = path;
    const t = clamp((beat - from) / long, 0, 1);
    const at = c.reduceRight((n, v) => n * t + v, 0);
    const speed = t < 1 ? c.reduceRight((n, v, k) => (k ? n * t + k * v : n), 0) / long : 0;
    const bend = t < 1 ? c.reduceRight((n, v, k) => (k > 1 ? n * t + k * (k - 1) * v : n), 0) / long ** 2 : 0;
    return { at, speed, bend };
  }
  function face(to, beat, long) {
    const { at, speed, bend } = facing(beat);
    const [v, a, d] = [speed * long, (bend * long * long) / 2, to - at];
    path = { from: beat, long, c: [at, v, a, 10 * d - 6 * v - 3 * a, -15 * d + 8 * v + 3 * a, 6 * d - 3 * v - a] };
  }
  const front = () => 2 * Math.PI * Math.round(path.c.reduce((a, b) => a + b, 0) / (2 * Math.PI));

  // ── feet ──────────────────────────────────────────────────────────────────
  const feet = [1, -1].map((side) => ({ side, x: 0.1 * side, z: 0, yaw: TOES_OUT * side, swing: null, waited: 0 }));

  let stepped = -1; // the last one that did

  // Where a foot belongs on a beat, on the stage.
  function home(foot, beat) {
    const { move, flip } = legs.now;
    const [lx, lz, rx, rz] = move.feet[Math.floor(beat) % move.feet.length];
    const [x, z] = foot === 0 ? (flip ? [-rx, rz] : [lx, lz]) : flip ? [-lx, lz] : [rx, rz];
    const wide = mix(0.8, 1.02, swell) * clamp(2.1 / groove.rate, 0.8, 1);
    const { at } = facing(beat - LANDS);
    const [c, s] = [Math.cos(at), Math.sin(at)];
    return { x: (x * c + z * s) * wide, z: (z * c - x * s) * wide, yaw: at + TOES_OUT * feet[foot].side };
  }

  // One foot at most is in the air: the one that carries least and is furthest from its place.
  // small: a quick little step, two to a beat, for when she turns round.
  function stepTo(beat, now, small = false) {
    const load = small ? 0.5 : loadAt(beat - 0.5);
    const kicker = legs.now.move.kick[beat % 4];
    const kicks = legs.now.weight.value > 0.6 && kicker !== undefined ? (legs.now.flip ? 1 - kicker : kicker) : -1;
    let best = { much: 0 };
    feet.forEach((foot, i) => {
      if (foot.swing) return;
      const to = home(i, small ? beat + 0.4 : beat);
      const off = Math.hypot(to.x - foot.x, to.z - foot.z) + 0.16 * Math.abs(to.yaw - foot.yaw);
      const carries = i === 0 ? 1 - load : load;
      if (off > 0.045) foot.waited++;
      else foot.waited = 0;
      let much = i === kicks ? 9 : off < 0.045 ? 0 : off * (carries < 0.45 ? 1 : foot.waited > 2 ? 0.5 : 0);
      if (small) much = off < 0.045 || i === stepped ? 0 : off;
      if (much > best.much) best = { much, i, to, kick: i === kicks, off };
    });
    if (!best.much) return;
    const foot = feet[best.i];
    stepped = best.i;
    foot.waited = 0;
    foot.swing = { from: { x: foot.x, z: foot.z, yaw: foot.yaw }, to: best.to, start: now, end: beat + (best.kick ? 0.19 : small ? -0.02 : -LANDS), kick: best.kick, high: best.kick ? 0.075 : small ? 0.02 : clamp(0.025 + 0.1 * best.off, 0.03, 0.06) };
  }

  // ── what comes next ───────────────────────────────────────────────────────
  let legsUntil = 0;
  let armsUntil = 0;
  let round = 0; // the beat at which she has turned round
  let rounds = 0; // beats since she last did
  let owes = false; // a turn, for a new song
  let moodThen = 0;
  let side = 1;
  let resting = true;

  // One that fits how lively she is, and that she has not just done.
  function pick(list) {
    const v = groove.vigor;
    const done = lately.get(list);
    const chances = list.map((move) => {
      const [low, high] = move.fit;
      const hurry = Math.max(0, groove.rate - (move.quickest ?? 9));
      const fits = Math.exp(-(((Math.max(0, low - v) + Math.max(0, v - high) + hurry) / 0.09) ** 2));
      const ago = done.indexOf(move);
      return (fits + 1e-6) * (ago < 0 ? 1 : 0.6 * (ago / done.length) ** 3 + 1e-4);
    });
    let dice = random() * chances.reduce((a, b) => a + b);
    const move = list[Math.max(0, chances.findIndex((c) => (dice -= c) < 0))];
    done.unshift(move);
    done.length = Math.min(done.length, list.length >> 1);
    return move;
  }
  const inBeats = (beats, least, most) => clamp(beats / groove.rate, least, most);

  function newLegs(beat) {
    legs.turnTo(pick(STEPS), random() < 0.5, inBeats(1.9, 0.85, 1.5));
    legsUntil = beat + LEGS_LAST * (groove.rate > 1.7 && random() < 0.35 ? 2 : 1);
    // Never quite straight on, and not the same way for long.
    side = random() < 0.75 ? -side : side;
    face(front() + side * (random() < 0.2 ? 0.08 : 0.3 + 0.38 * random()), beat - LIFTS, 6);
    moodThen = groove.vigor;
  }
  function newArms(beat) {
    arms.turnTo(pick(ARMS), random() < 0.5, inBeats(2.2, 1, 1.7));
    armsUntil = beat + (random() < 0.6 ? 8 : 4) + (beat % 8 === 0 ? 4 : 0);
  }
  function turnRound(beat) {
    const long = Math.max(4, Math.round(TURN_SECONDS * groove.rate));
    face(front() + side * 2 * Math.PI, beat - LIFTS, long);
    legs.turnTo(ROUND, side < 0, inBeats(1, 0.6, 0.9));
    arms.turnTo(TURNING, side < 0, inBeats(1.4, 0.8, 1.1));
    round = beat + long;
    rounds = 0;
    owes = false;
  }

  // Called once a beat, a little before it, so that what she does lands on it.
  function decide(beat, dancing) {
    rounds++;
    if (round) {
      // She is turning, and finishes that whatever happens. The next thing grows out of its end.
      if (beat < round - 1) return;
      round = 0;
      legsUntil = armsUntil = beat;
    }
    if (!dancing) {
      if (!resting) {
        legs.turnTo(STANDING, false, 1.2);
        arms.turnTo(WAITING, false, 1.4);
        face(front(), beat - LIFTS, Math.max(2, 1.6 * groove.rate));
      }
      resting = true;
      return;
    }
    if (resting) legsUntil = armsUntil = beat;
    if (beat >= momentFrom && beat % 4 === 0) {
      momentTo = beat + (random() < 0.5 ? 4 : 8);
      momentFrom = momentTo + 12 + 4 * Math.floor(4 * random());
    }
    resting = false;
    const other = Math.abs(groove.vigor - moodThen) > 0.28; // the music has become another
    if (!calm && (owes || (beat % 4 === 0 && beat >= legsUntil && rounds > 40 && groove.vigor > 0.25 && random() < 0.2))) return turnRound(beat);
    if (beat >= legsUntil || (other && beat % 4 === 0)) newLegs(beat);
    if (beat >= armsUntil || (other && beat % 4 === 2)) newArms(beat);
  }

  // ── all of it together ────────────────────────────────────────────────────
  const pose = {
    x: 0, z: 0, drop: 0, turn: 0,
    hips: [0, 0, 0], waist: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0],
    shrug: [[0, 0], [0, 0]], hands: [[0, 0, 0], [0, 0, 0]], elbows: [0, 0], palms: [0, 0],
    feet: feet.map(() => ({ x: 0, y: 0, z: 0, yaw: 0, heel: 0 })),
  };
  let planned = null;
  let quick = null;
  // She has a weight of her own: it takes a moment to go anywhere.
  const mass = { load: glide(0.2, 0.09), x: null, z: null };

  return {
    pose,
    groove,
    get legs() {
      return legs.now.move.name;
    },
    get arms() {
      return arms.now.move.name;
    },
    // How large she dances: about 1, and more when the moment takes her.
    get size() {
      return swell;
    },
    get resting() {
      return resting;
    },
    get label() {
      return `${legs.now.move.name} / ${arms.now.move.name}`;
    },

    // A new song began: she turns into it, on the next beat.
    spin() {
      owes = !calm && !resting;
    },

    // pulse: what she hears. dancing: false when paused.
    step(pulse, dancing, dt) {
      groove.step(pulse, dt);
      const { beat, rate, vigor } = groove;
      const next = Math.floor(beat + LIFTS);
      if (next !== planned) {
        planned = next;
        decide(next, dancing);
        if (!round) stepTo(next, beat);
      }
      const half = Math.floor(2 * (beat + 0.46)) / 2;
      if (half !== quick) {
        quick = half;
        if (round) stepTo(half, beat, true);
      }
      legs.step(dt);
      arms.step(dt);

      // Nobody does the same thing twice: a little larger, a little later, never by much.
      time += dt;
      const awake = 1 - legs.parts.reduce((n, p) => n + (p.move === STANDING ? p.weight.value : 0), 0);
      const large = mix(0.72, 1.34, vigor) * clamp(2.1 / rate, 0.72, 1) * (1 + 0.07 * Math.sin(time * 0.41) + 0.05 * Math.sin(time * 0.67 + 2)) * (calm ? 0.8 : 1);
      const taken = moment.to(!calm && !resting && beat < momentTo ? 1 : 0, dt);
      swell = mix(1, large * (1 + LARGER * taken * mix(0.6, 1, vigor)), awake); // but standing is always the same
      const about = beat - 0.04 + 0.025 * Math.sin(time * 0.53);
      // She lingers where a movement ends and is quicker in between, more so when it is lively.
      const hit = 0.18 + 0.22 * vigor;
      const lean = (b) => b - (hit * Math.sin(2 * Math.PI * b)) / (2 * Math.PI);
      const hipsAt = lean(about);

      const turned = facing(beat);
      pose.turn = turned.at;

      // Her weight, off a foot that is in the air.
      let load = loadAt(hipsAt);
      const middle = { x: 0, z: 0 };
      const hips = curve('hips', hipsAt, 3, swell).slice(0, 3);
      const pivot = all('pivot');
      feet.forEach((foot, i) => {
        const out = pose.feet[i];
        let peel = 0;
        out.y = 0;
        if (foot.swing) {
          const { from, to, start, end, kick, high } = foot.swing;
          const t = clamp((beat - start) / (end - start), 0, 1);
          const s = soft(t);
          foot.x = mix(from.x, to.x, s);
          foot.z = mix(from.z, to.z, s);
          foot.yaw = mix(from.yaw, to.yaw, s);
          const arc = Math.sin(Math.PI * soft(t)) ** 2;
          out.y = high * arc;
          peel = (kick ? 0.5 : 0.3) * arc;
          load += ((i ? 0 : 1) - load) * 0.45 * arc;
          const ahead = kick ? 0.25 * arc : 0;
          out.x = foot.x + Math.sin(foot.yaw) * ahead;
          out.z = foot.z + Math.cos(foot.yaw) * ahead;
          if (t >= 1) foot.swing = null;
        } else {
          // A standing foot turns on its ball when she has turned too far for it.
          const off = foot.yaw - TOES_OUT * foot.side - turned.at;
          const much = Math.max(0, Math.abs(off) - 0.4);
          foot.yaw -= Math.sign(off) * much * (1 - Math.exp(-7 * dt));
          out.x = foot.x;
          out.z = foot.z;
        }
        out.yaw = foot.yaw + 0.85 * pivot * hips[1];
        out.peel = peel;
      });
      load = mass.load.to(load, dt);
      feet.forEach((foot, i) => {
        // The leg that rests has its heel up and its knee soft.
        pose.feet[i].heel = pose.feet[i].peel + 0.4 * ramp(i ? 1 - load : load, 0.42, 1.02);
        const share = 0.5 + (i ? 1 : -1) * (load - 0.5) * mix(0.95, 1.12, awake);
        middle.x += foot.x * share;
        middle.z += foot.z * share;
      });
      mass.x ??= glide(middle.x, 0.1);
      mass.z ??= glide(middle.z, 0.1);
      pose.x = mass.x.to(middle.x, dt) - 0.07 * Math.sin(turned.at);
      pose.z = mass.z.to(middle.z, dt) - 0.07 * Math.cos(turned.at);
      pose.drop = all('low') * mix(0.6, 1.1, vigor) + all('bounce') * swell * (0.5 + 0.5 * Math.cos(2 * Math.PI * hipsAt));

      // Hips go up over the leg that carries her, ribs the other way a moment later.
      const tilt = all('tilt') * swell * mix(1, HIPS, awake);
      const early = 2 * (load - 0.5);
      const ribs = 2 * (loadAt(lean(about - LATE.ribs)) - 0.5);
      const later = 2 * (loadAt(lean(about - LATE.head)) - 0.5);
      pose.hips = [hips[0], hips[1], hips[2] - tilt * early];
      const waist = curve('waist', lean(about - LATE.ribs), 3, swell).slice(0, 3);
      // On a turn her chest goes first and her eyes stay with us as long as they can.
      const ahead = 0.055 * turned.speed * rate;
      const pulseOf = (late) => swell * awake * (0.5 + 0.5 * Math.cos(2 * Math.PI * (lean(about - late))));
      pose.waist = [waist[0] - 0.4 * hips[0] + 0.012 * pulseOf(LATE.ribs), waist[1] - 0.35 * hips[1] + ahead, waist[2] + 1.15 * tilt * ribs];
      const a = gesture(lean(about));
      const at = (name, k) => a[ARM_AT[name] + k];
      pose.chest = [at('chest', 0) + 0.02 * pulseOf(LATE.chest + 0.05), at('chest', 1) + 0.6 * ahead, at('chest', 2) + 0.45 * tilt * ribs];
      const look = -0.55 * Math.sin(turned.at) * (0.5 + 0.5 * Math.cos(turned.at));
      pose.neck = [at('head', 0) + 0.045 * pulseOf(LATE.head) - 0.3 * (pose.waist[0] + pose.chest[0]), at('head', 1) + look - 0.5 * (at('chest', 1) + waist[1]), at('head', 2) - 0.85 * tilt * later];
      for (const i of [0, 1]) {
        pose.shrug[i] = [at('shrug', 2 * i), at('shrug', 2 * i + 1)];
        pose.hands[i] = [0, 1, 2].map((k) => at(i ? 'right' : 'left', k));
        pose.elbows[i] = at('elbow', i);
        pose.palms[i] = at('palm', i);
      }
      return pose;
    },
  };
}
