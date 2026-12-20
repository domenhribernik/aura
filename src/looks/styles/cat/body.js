// The cat's body: a heavy, soft thing on four short legs. Every foot stands on its own
// spot of the curve and steps when it is left behind; the body hangs above them on a
// spring, and head, ears and tail follow it a little later. Lengths are in cats (half
// its width), y is up, times in seconds. romp.js decides where it wants to go.

const GRAVITY = 15;
export const LEG = 0.2;
const HIPS = [-0.64, -0.3, 0.34, 0.68];
const PARTNER = [2, 3, 0, 1]; // these two step together
const EDGE = 1.45; // how near the window's edge it goes
const STEP = 1 / 120;
export const TAIL = 9;

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const toward = (v, to, dt, tau) => v + (to - v) * (1 - Math.exp(-dt / tau));

// A damped spring: it swings `hertz` times a second; at damping 1 not at all.
export function spring(value = 0) {
  return {
    value,
    speed: 0,
    step(to, dt, hertz, damping) {
      const w = 2 * Math.PI * hertz;
      this.speed += ((to - this.value) * w * w - 2 * damping * w * this.speed) * dt;
      this.value += this.speed * dt;
      return this.value;
    },
  };
}

export function createBody({ calm = false } = {}) {
  const height = spring();
  const tilt = spring();
  const squash = spring();
  const headX = spring();
  const headY = spring();
  const ears = spring();
  const body = {
    x: null,
    facing: -1, // -1 left to 1 right; it turns through 0
    speed: 0,
    lying: 1, // 0 on its feet, 1 tucked in
    airborne: false,
    flying: 0, // s in the air
    standing: 9, // s since it landed
    feet: HIPS.map(() => ({ x: 0, y: 0, from: 0, t: 1 })),
    tail: new Float32Array(TAIL),
    get y() {
      return height.value;
    },
    get tilt() {
      return tilt.value;
    },
    get squash() {
      return squash.value;
    },
    get head() {
      return { x: headX.value, y: headY.value };
    },
    get ears() {
      return ears.value;
    },

    // Off its feet: up by `rise`, at `across` cats a second.
    throw(rise, across) {
      height.speed = Math.sqrt(2 * GRAVITY * rise);
      body.speed = across;
      body.airborne = true;
      body.flying = 0;
      squash.speed -= 3.2;
    },

    // It ducks: something moved. Also a nod, when small.
    duck(amount) {
      if (body.airborne || calm) return;
      height.speed -= amount * 1.5 * (1 - 0.6 * body.lying);
      squash.speed += amount * 0.9;
      ears.speed += amount * 9;
    },

    // pace: cats a second it wants to go, signed. lie: 0 or 1. ears: 0 up to 1 flat.
    // tail: { raise, swing, beat } (beats a second). look: { x, y } from -1 to 1.
    step(ms, want) {
      const { floor, width } = want;
      const edge = Math.min(EDGE, width / 2);
      if (body.x === null) {
        body.x = width * 0.5;
        height.value = floor(body.x) + LEG * (1 - body.lying);
        body.feet.forEach((foot, i) => {
          foot.x = body.x + HIPS[i];
          foot.y = floor(foot.x);
        });
      }
      for (let left = ms / 1000; left > 1e-6; left -= STEP) tick(Math.min(STEP, left), want, floor, edge, width - edge);
    },
  };

  let wag = 0;
  let before = 0; // the body's speed up or down, a moment ago
  let ground = null;

  function tick(dt, want, floor, low, high) {
    const { pace, lie, look, tail } = want;

    // Along the curve: it turns first, then picks up speed.
    if (body.airborne) {
      if (Math.abs(body.speed) > 0.3) body.facing = toward(body.facing, Math.sign(body.speed), dt, 0.11);
    } else {
      const rising = body.lying > 0.35;
      const to = rising ? 0 : pace;
      if (Math.abs(to) > 0.08) body.facing = toward(body.facing, Math.sign(to), dt, 0.1);
      const aligned = clamp(0.2 + 0.8 * body.facing * Math.sign(to), 0.1, 1);
      body.speed = toward(body.speed, to * aligned, dt, Math.abs(to) > Math.abs(body.speed) ? 0.16 : 0.11);
      body.lying = toward(body.lying, Math.abs(pace) > 0.05 ? 0 : lie, dt, lie ? 0.28 : 0.13);
    }
    const moved = body.x + body.speed * dt;
    body.x = clamp(moved, low, high);
    if (body.x !== moved) body.speed *= 0.5;

    // What its feet feel.
    const feel = HIPS.reduce((sum, hip) => sum + floor(body.x + hip), 0) / 4;
    ground = ground === null ? feel : toward(ground, feel, dt, 0.028);
    const leg = LEG * (1 - body.lying);

    if (body.airborne) {
      body.flying += dt;
      height.speed -= GRAVITY * dt;
      height.value += height.speed * dt;
      if (height.speed < 1 && height.value <= ground + LEG * 0.75) {
        body.airborne = false;
        body.standing = 0;
        body.lying = 0;
        squash.speed += clamp(-height.speed * 0.55, 0, 3.4);
        height.speed = Math.max(height.speed * 0.6, -3.4); // the legs take the rest of it
        body.speed *= 0.45;
        body.feet.forEach((foot, i) => {
          foot.x = body.x + HIPS[i] * 1.08;
          foot.t = 1;
        });
      }
    } else {
      body.standing += dt;
      height.step(ground + leg, dt, calm ? 2 : 3, calm ? 1 : 0.62);
      const floorOfBelly = ground + 0.015;
      if (height.value < floorOfBelly) {
        height.value = floorOfBelly;
        height.speed = Math.max(height.speed, 0);
      }
    }

    const stretch = body.airborne ? -0.05 - Math.abs(height.speed) * 0.012 : clamp((ground + leg - height.value) * 0.5, -0.08, 0.16);
    squash.step(calm ? 0 : stretch, dt, 3.4, 0.42);
    squash.value = clamp(squash.value, -0.2, 0.24);

    const slope = (floor(body.x + 0.6) - floor(body.x - 0.6)) / 1.2;
    const lean = body.airborne ? clamp(height.speed * Math.sign(body.speed || 1) * 0.05, -0.28, 0.28) : clamp(Math.atan(slope) * 0.6, -0.26, 0.26);
    tilt.step(calm ? 0 : lean, dt, 2.2, 0.7);

    // Head, ears and tail lag behind the body.
    const jolt = clamp((height.speed - before) / dt, -60, 60);
    before = height.speed;
    headX.step(look.x * 0.07 + clamp(body.speed * 0.02, -0.05, 0.05), dt, 2.4, 0.7);
    headY.speed -= jolt * dt * 0.1;
    headY.step(look.y * 0.04, dt, 3.2, 0.5);
    headY.value = clamp(headY.value, -0.1, 0.1);
    ears.step(want.ears - (body.airborne ? height.speed * 0.03 : 0), dt, 4.2, 0.45);

    wag += dt * tail.beat * 2 * Math.PI;
    for (let i = 0; i < TAIL; i++) {
      const lag = i * 0.5;
      const drag = -height.speed * 0.018 + Math.abs(body.speed) * -0.01;
      const to = 0.05 + 0.1 * tail.raise + tail.swing * 0.13 * Math.sin(wag - lag) * (0.35 + i / TAIL) + drag;
      body.tail[i] = toward(body.tail[i], to, dt, 0.05 + 0.016 * i);
    }

    body.feet.forEach((foot, i) => step(foot, i, dt, floor));
  }

  function step(foot, i, dt, floor) {
    if (body.airborne) {
      // They hang, and paddle.
      const paddle = Math.sin(body.flying * 17 + i * 2.1) * 0.07;
      foot.x = toward(foot.x, body.x + HIPS[i] * 1.12 + paddle - body.speed * 0.03, dt, 0.045);
      foot.y = toward(foot.y, body.y - LEG * 1.15 + Math.abs(paddle) * 0.5, dt, 0.03);
      return;
    }
    const pace = Math.abs(body.speed);
    const home = body.x + HIPS[i] + body.speed * 0.09;
    const partner = body.feet[PARTNER[i]];
    const others = body.feet.filter((other) => other !== foot && other !== partner);
    if (foot.t >= 1) {
      const behind = Math.abs(home - foot.x);
      const free = others.every((other) => other.t >= 0.75);
      if (behind > 0.5 || (free && behind > 0.09 + 0.035 * pace)) {
        foot.from = foot.x;
        foot.t = 0;
      }
    }
    let lift = 0;
    if (foot.t < 1) {
      foot.t = Math.min(1, foot.t + dt / clamp(0.24 - 0.055 * pace, 0.1, 0.24));
      foot.x = mix(foot.from, home, ease(foot.t));
      lift = Math.sin(Math.PI * foot.t) * (0.05 + 0.03 * Math.min(2.5, pace));
    }
    foot.y = floor(foot.x) + lift;
  }

  return body;
}
