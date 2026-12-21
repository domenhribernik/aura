// From a pose to a body: every bone in its place. Her feet are where the dance puts them and her
// legs reach them, her hips as high as that allows; hands go where they are sent and the arms
// follow; a wrist trails behind its forearm. Nothing here has a swing of its own, so when the pose
// is still, so is she.
import { add, cross, dot, framed, sub, toward, turn, unit } from './bones.js';

const TALL = 0.008; // metres her knees give, however straight she stands
const SPREAD = 0.62; // how far a hand trails: 1 would keep pointing where the forearm just was

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const NONE = [0, 0, 0, 1];
const blend = (x, a, b) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// How far each finger bends at each joint, in radians: a loose hand, never a flat one.
const CURL = { 1: [0.08, 0.1, 0.1], 2: [0.05, 0.16, 0.12], 3: [0.12, 0.22, 0.14], 4: [0.17, 0.25, 0.16], 5: [0.15, 0.24, 0.15] };

// How her trunk shares a turn between its bones.
const SHARES = [
  ['back', 'waist', 0.5],
  ['spine', 'waist', 0.5],
  ['chest', 'chest', 1],
  ['neck', 'neck', 0.35],
  ['neck2', 'neck', 0.2],
  ['head', 'neck', 0.45],
];

// round: what her arms may not go through, as [bone, from, to, radius, radius] on her resting body.
export function createPoise(body, round = body.round ?? []) {
  const { bones } = body;
  const N = bones.length;
  const id = Object.fromEntries(bones.map((b, i) => [b.name, i]));
  const reach = bones.map((b) => (b.parent < 0 ? [0, 0, 0] : sub(b.at, bones[b.parent].at)));
  const local = new Float32Array(N * 4);
  const world = new Float32Array(N * 4);
  const at = bones.map((b) => b.at.slice());
  const skin = new Float32Array(N * 12); // three rows of a matrix a bone, for the shaders
  const q = new Float32Array(8);
  const long = (bone) => Math.hypot(...reach[bone]);

  const legs = ['L', 'R'].map((s) => {
    const [hip, knee, ankle, toe] = ['thigh', 'shin', 'foot', 'toe'].map((n) => id[`${n}.${s}`]);
    return { hip, knee, ankle, toe, upper: long(knee), lower: long(ankle), from: sub(bones[hip].at, bones[0].at), up: sub(bones[ankle].at, bones[toe].at) };
  });
  const TOE = bones[legs[0].toe].at[1]; // how high the ball of her foot is when she stands

  const fingers = [];
  for (const s of ['L', 'R']) {
    const [index, small, wrist] = ['finger2-1', 'finger5-1', 'hand'].map((n) => bones[id[`${n}.${s}`]].at);
    const palm = unit(cross(sub(index, wrist), sub(small, wrist)).map((v) => (s === 'L' ? v : -v)));
    for (let f = 1; f <= 5; f++) {
      const along = unit(sub(bones[id[`finger${f}-3.${s}`]].at, bones[id[`finger${f}-1.${s}`]].at));
      const axis = unit(cross(palm, along));
      for (let k = 0; k < 3; k++) fingers.push({ bone: id[`finger${f}-${k + 1}.${s}`], axis, curl: CURL[f][k], f, side: s === 'L' ? 0 : 1 });
    }
  }
  const arms = ['L', 'R'].map((s, i) => {
    const along = unit(reach[id[`arm2.${s}`]]);
    const palm = unit(add([0, -1, 0], along, along[1]));
    return {
      side: i ? -1 : 1,
      clavicle: id[`clavicle.${s}`],
      arm: id[`arm.${s}`],
      arm2: id[`arm2.${s}`],
      fore: id[`fore.${s}`],
      fore2: id[`fore2.${s}`],
      hand: id[`hand.${s}`],
      last: id[`finger5-3.${s}`],
      upper: Math.hypot(...sub(bones[id[`fore.${s}`]].at, bones[id[`arm.${s}`]].at)),
      lower: Math.hypot(...sub(bones[id[`hand.${s}`]].at, bones[id[`fore.${s}`]].at)),
      along,
      along2: unit(reach[id[`fore2.${s}`]]),
      palm,
      palms: sub(bones[id[`finger3-1.${s}`]].at, bones[id[`hand.${s}`]].at).map((v) => v * 1.25), // to the middle of her fingers
      moved: [[0, 0, 0], [0, 0, 0]], // how far elbow and wrist are held out of her body
      movedTo: [[0, 0, 0], [0, 0, 0]],
      was: null, // where the forearm pointed a moment ago
      was2: null,
    };
  });

  const settle = (i) => {
    const p = bones[i].parent;
    turn.mul(world, i * 4, world, p * 4, local, i * 4);
    at[i] = add(at[p], turn.apply(world, p * 4, reach[i]));
  };
  const setLocal = (bone, quat) => local.set(quat, bone * 4);
  const setWorld = (bone, quat) => {
    world.set(quat, bone * 4);
    turn.unmul(q, 0, world, bones[bone].parent * 4, world, bone * 4);
    local.set(q.subarray(0, 4), bone * 4);
  };
  const after = (a, b) => {
    turn.mul(q, 0, a, 0, b, 0);
    return Array.from(q.subarray(0, 4));
  };
  const ease = (a, b, dt, seconds) => a.map((v, k) => v + (b[k] - v) * (1 - Math.exp(-dt / seconds)));

  // Where the middle joint of a limb goes: from A to T, bending toward `pole`.
  function bendAt(A, T, upper, lower, pole) {
    const line = sub(T, A);
    const far = clamp(Math.hypot(...line), 0.05, upper + lower - 0.0008);
    const way = unit(line);
    const out = unit(add(pole, way, -dot(pole, way)));
    const c = clamp((upper * upper + far * far - lower * lower) / (2 * upper * far), -1, 1);
    return { middle: add(add(A, way, c * upper), out, Math.sqrt(1 - c * c) * upper), end: add(A, way, far), way, out };
  }

  // ── legs ──────────────────────────────────────────────────────────────────
  function ankles(pose) {
    return legs.map(({ up }, i) => {
      const { x, y, z, yaw, heel } = pose.feet[i];
      const flat = turn.exp([0, yaw, 0]);
      const foot = after(flat, turn.exp([heel, 0, 0]));
      const ball = [x, TOE + y, z];
      return { ball, flat, foot, ankle: add(ball, turn.apply(foot, 0, up)) };
    });
  }

  // As high as both legs reach, and no higher: a soft minimum, so that it never takes a corner.
  function height(pose, hips, stand) {
    const highest = legs.map(({ from, upper, lower }, i) => {
      const joint = add([pose.x, 0, pose.z], turn.apply(hips, 0, from));
      const [x, z] = [stand[i].ankle[0] - joint[0], stand[i].ankle[2] - joint[2]];
      const most = (upper + lower) * 0.9965;
      return stand[i].ankle[1] + Math.sqrt(Math.max(0.09, most * most - x * x - z * z)) - joint[1];
    });
    const all = [bones[0].at[1] - TALL, ...highest];
    const least = Math.min(...all);
    const K = 0.007;
    return least - K * Math.log(all.reduce((sum, v) => sum + Math.exp((least - v) / K), 0)) - pose.drop;
  }

  function stand(leg, { flat, foot, ankle }, pose, i) {
    const H = at[leg.hip];
    const yaw = pose.feet[i].yaw * 0.6 + (pose.turn + pose.hips[1]) * 0.4;
    const facing = turn.exp([0, yaw, 0]);
    const ahead = turn.apply(facing, 0, [0, 0, 1]);
    const { middle, end } = bendAt(H, ankle, leg.upper, leg.lower, ahead);
    const down = (bone) => unit(turn.apply(facing, 0, reach[bone]));
    setWorld(leg.hip, after(toward(down(leg.knee), unit(sub(middle, H))), facing));
    at[leg.knee] = middle;
    setWorld(leg.knee, after(toward(down(leg.ankle), unit(sub(end, middle))), facing));
    at[leg.ankle] = end;
    setWorld(leg.ankle, foot);
    at[leg.toe] = add(end, turn.apply(foot, 0, reach[leg.toe]));
    // Her toes lie flat while the heel is up.
    setWorld(leg.toe, pose.feet[i].y > 0 ? blendTurn(flat, foot, blend(pose.feet[i].y, 0, 0.05)) : flat);
  }
  const blendTurn = (a, b, t) => {
    turn.mix(q, 0, a, 0, b, 0, t);
    return Array.from(q.subarray(0, 4));
  };

  // ── arms ──────────────────────────────────────────────────────────────────
  // Her arms go round her: whatever would be inside her body is held outside it.
  const solid = round.map(([name, a, b, ra, rb]) => ({ bone: id[name], a, b, ra, rb }));
  // Nor may a hand cover her face: seen from the front, there is a clear way to it.
  const FACE = [0, 1.5, 0.08];
  function beforeFace() {
    const from = carry(id.head, FACE);
    const ahead = turn.apply(world, id.head * 4, [0, 0, 1]);
    // Toward us, as far as she looks our way at all.
    const way = unit(add(ahead, [0, 0, 1], 1.5 * Math.max(0, ahead[2])));
    return { a: from, b: add(from, way, 0.36), ra: 0.085, rb: 0.095 };
  }
  const ARM = 0.034; // half as thick as her arm
  const NEAR = 0.03; // from here on it is already held off, so that nothing is ever bumped into
  function outside(p, side, front, body) {
    const push = [0, 0, 0];
    for (const { a, b, ra, rb } of body) {
      const line = sub(b, a);
      const t = clamp(dot(sub(p, a), line) / (dot(line, line) || 1e-9), 0, 1);
      const off = sub(p, add(a, line, t));
      const deep = ra + (rb - ra) * t + ARM - Math.hypot(...off);
      if (deep <= -NEAR) continue;
      const much = deep >= NEAR ? deep : (deep + NEAR) ** 2 / (4 * NEAR);
      // Near the middle there is no telling which way is out: to her own side, and to the front.
      const way = unit(add(add(off, side, 0.35 * much), front, 0.35 * much));
      for (let k = 0; k < 3; k++) push[k] = Math.abs(way[k] * much) > Math.abs(push[k]) ? way[k] * much : push[k];
    }
    return push;
  }

  function sendArm(limb, pose, i, near, dt) {
    const { side, arm, fore, hand, upper, lower } = limb;
    const chest = id.chest * 4;
    const own = ([x, y, z]) => turn.apply(world, chest, [x * side, y, z]);
    const S = at[arm];
    const sent = pose.hands[i];
    // An arm is never quite straight: the last bit of its reach comes ever slower.
    const far = Math.hypot(...sent);
    const [easy, most] = [0.36, (upper + lower) * 0.985];
    const held = far > easy ? easy + (most - easy) * (1 - Math.exp(-(far - easy) / (most - easy))) : far;
    let W = add(S, own(sent), held / (far || 1));
    // Elbows hang when the hand is low and open when it is up.
    const up = blend(sent[1], -0.22, 0.3);
    const pole = own([0.42 + 0.75 * up + pose.elbows[i], -1 + 0.72 * up + 0.5 * pose.elbows[i], -0.42 + 0.3 * up]);
    let { middle: E } = bendAt(S, W, upper, lower, pole);

    const [sideways, front] = [own([1, 0, 0]), own([0, 0, 1])];
    let [e, w] = [E, W];
    for (let k = 0; k < 3; k++) {
      const m = outside(add(e, sub(w, e), 0.55), sideways, front, near);
      e = add(add(e, outside(e, sideways, front, near), 0.8), m, 0.4);
      w = add(add(add(w, outside(w, sideways, front, near), 0.8), m, 0.5), outside(add(w, unit(sub(w, e)), 0.08), sideways, front, near), 0.5);
      e = add(S, unit(sub(e, S)), upper);
      w = add(e, unit(sub(w, e)), lower);
    }
    // Twice softened, so that it sets in and lets go without a start.
    [sub(e, E), sub(w, W)].forEach((v, k) => {
      limb.movedTo[k] = ease(limb.movedTo[k], v, dt, 0.05);
      limb.moved[k] = ease(limb.moved[k], limb.movedTo[k], dt, 0.05);
    });
    E = add(S, unit(sub(add(E, limb.moved[0]), S)), upper);
    W = add(E, unit(sub(add(W, limb.moved[1]), E)), lower);

    const [a, f] = [unit(sub(E, S)), unit(sub(W, E))];
    // The side of the arm that bends. An arm that is nearly straight has none; the pole knows.
    const line = unit(sub(W, S));
    const hinge = unit(add(cross(a, f), cross(pole, line), 0.25)).map((v) => v * side);
    const square = (to) => unit(add(hinge, to, -dot(hinge, to)));
    setWorld(arm, framed(limb.along, limb.palm, a, square(a)));
    const roll = pose.palms[i] * side;
    const straight = framed(limb.along, limb.palm, f, square(f));
    const rolled = after(turn.exp(f.map((v) => v * roll)), straight);

    // Follow-through: the hand still points where the forearm did a moment before.
    limb.was = unit(ease(limb.was ?? f, f, dt, 0.07));
    limb.was2 = unit(ease(limb.was2 ?? f, limb.was, dt, 0.07));
    const trails = unit(add(f, sub(limb.was2, f), SPREAD * 1.6));
    setWorldFrom(fore, arm, rolled);
    at[fore] = E;
    setWorldFrom(hand, fore, after(toward(f, trails), rolled));
    share(limb);
    for (let b = arm; b <= limb.last; b++) settle(b);
  }
  // As setWorld, for a bone whose parent (one of the halves of a limb) is not placed yet.
  function setWorldFrom(bone, parent, quat) {
    world.set(quat, bone * 4);
    turn.unmul(q, 0, world, parent * 4, world, bone * 4);
    local.set(q.subarray(0, 4), bone * 4);
  }

  // A turn of the upper arm or the hand is shared along the limb, as skin does.
  function share({ arm, arm2, fore2, hand, along, along2 }) {
    const twist = turn.about(local, arm * 4, along);
    turn.mix(q, 0, NONE, 0, twist, 0, 0.5);
    local.set(q.subarray(0, 4), arm2 * 4);
    turn.mul(q, 4, local, arm * 4, [-q[0], -q[1], -q[2], q[3]], 0);
    local.set(q.subarray(4, 8), arm * 4);
    const wrist = turn.about(local, hand * 4, along2);
    turn.mix(q, 0, NONE, 0, wrist, 0, 0.6);
    local.set(q.subarray(0, 4), fore2 * 4);
    turn.unmul(q, 4, q, 0, local, hand * 4);
    local.set(q.subarray(4, 8), hand * 4);
  }

  const carry = (bone, p) => add(at[bone], turn.apply(world, bone * 4, sub(p, bones[bone].at)));

  // Her ponytail: every part of it hangs from the one before, and turns toward where it would
  // hang, the further down the later. It has no swing of its own, so it comes to rest with her.
  const tail = bones.flatMap((b, i) => (b.name.startsWith('tail') ? [i] : []));
  const hangs = tail.map(() => null);
  let tieWas = null;
  let rush = [0, 0, 0];
  let rushed = [0, 0, 0];
  function follow(dt, near) {
    if (!tail.length) return;
    const head = id.head;
    settle(tail[0]);
    const tie = at[tail[0]];
    const speed = tieWas ? sub(tie, tieWas).map((v) => clamp(v / Math.max(dt, 0.004), -2.5, 2.5)) : [0, 0, 0];
    tieWas = tie;
    rushed = ease(rushed, speed, dt, 0.08);
    rush = ease(rush, rushed, dt, 0.08);
    const back = turn.apply(world, head * 4, [0, 0, -1]);
    const its = turn.apply(world, head * 4, [0, -1, 0]);
    let from = tie;
    tail.forEach((bone, k) => {
      const link = k + 1 < tail.length ? reach[tail[k + 1]] : reach[tail[k]];
      const length = Math.hypot(...link);
      let want = add(add(its.map((v) => v * (0.5 - 0.1 * k)), [0, -1, 0], 0.5 + 0.1 * k), back, 0.35 - 0.1 * k);
      want = unit(add(want, rush, -(0.16 + 0.07 * k)));
      // Not into her back.
      const end = add(from, want, length);
      want = unit(sub(add(end, outside(end, [0, 0, 0], back, near)), from));
      hangs[k] = unit(hangs[k] ? ease(hangs[k], want, dt, 0.07 + 0.05 * k) : want);
      turn.mul(q, 0, toward(its, hangs[k]), 0, world, head * 4);
      world.set(q.subarray(0, 4), bone * 4);
      at[bone] = from;
      from = add(from, hangs[k], length);
    });
  }

  return {
    at,
    id,
    world,
    skin,
    // pose: from dance.js. breath: -1 to 1.
    place(pose, { breath = 0, time = 0 }, dt) {
      for (let i = 0; i < N; i++) local.set(NONE, i * 4);
      const [bow, yaw, tilt] = pose.hips;
      const hips = after(turn.exp([0, pose.turn + yaw, 0]), turn.exp([bow, 0, tilt]));
      const feet = ankles(pose);
      setLocal(0, hips);
      world.set(hips, 0);
      at[0] = [pose.x, height(pose, hips, feet), pose.z];

      for (const [bone, which, much] of SHARES) setLocal(id[bone], turn.exp(pose[which].map((v) => v * much)));
      for (const [bone, much] of [['spine', -0.012], ['chest', -0.014], ['neck', 0.016]]) {
        turn.mul(q, 0, local, id[bone] * 4, turn.exp([much * breath, 0, 0]), 0);
        local.set(q.subarray(0, 4), id[bone] * 4);
      }
      for (const { clavicle, side } of arms) {
        const [up, ahead] = pose.shrug[side > 0 ? 0 : 1];
        setLocal(clavicle, turn.exp([0, -side * ahead, side * (up + 0.012 * breath)]));
      }
      for (const { bone, axis, curl, f, side } of fingers) {
        const drift = 0.05 * Math.sin(time * 0.9 + f * 0.7 + side * 2);
        setLocal(bone, turn.exp(axis.map((v) => v * (curl * 1.9 + drift))));
      }
      for (let i = 1; i < N; i++) settle(i);

      legs.forEach((leg, i) => stand(leg, feet[i], pose, i));
      const near = solid.map(({ bone, a, b, ra, rb }) => ({ a: carry(bone, a), b: carry(bone, b), ra, rb }));
      const kept = [...near, beforeFace()];
      arms.forEach((limb, i) => sendArm(limb, pose, i, kept, dt));
      follow(dt, near);

      for (let i = 0; i < N; i++) {
        const [x, y, z, w] = [world[i * 4], world[i * 4 + 1], world[i * 4 + 2], world[i * 4 + 3]];
        const rows = [
          [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
          [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ];
        rows.forEach((row, r) => {
          skin.set(row, i * 12 + r * 4);
          skin[i * 12 + r * 4 + 3] = at[i][r] - dot(row, bones[i].at);
        });
      }
    },

    // Where a place of the resting body is now, if it hangs on one bone.
    carry(bone, p) {
      return carry(bone, p);
    },
  };
}
