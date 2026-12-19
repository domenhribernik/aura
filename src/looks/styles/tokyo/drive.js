// How the car moves: speed, bends, steering, revs, the swinging charm and the
// chase. Numbers only, so it runs anywhere; metres and seconds unless said.
import { approach } from '../../../renderer/motion.js';

export const LAMP_GAP = 38;
const CRUISE = 46;
const ROLL_ON = 7; // paused: an easy roll
const SURGE = 13; // what a full bass adds
const SWING = 46; // the charm's stiffness, 1/s²
const DRAG = 1.1;
const PATROL_FROM = 260;
const PATROL_EVERY_MS = [24_000, 42_000];

// How sharply the road bends after `distance`, as sideways metres per metre².
export const bend = (distance) => 0.00042 * Math.sin(distance / 330) + 0.0003 * Math.sin(distance / 141 + 1);

export function createDrive(random = Math.random) {
  const d = {
    distance: 0,
    speed: 0,
    curve: 0,
    steer: 0,
    roll: 0,
    bounce: 0,
    revs: 0.2,
    gear: 4,
    swing: 0,
    swingSpeed: 0,
    chase: 0, // 0 nobody behind … 1 right behind you
    beacon: 0, // turns of the patrol cars' rotating lights
    patrol: null, // metres to a patrol car on the shoulder
    coupe: { x: 0.2, z: 10, yaw: 0, lean: 0, smoke: 0 }, // the car ahead
  };
  let nextPatrol = 9000;
  let side = 1;

  d.step = ({ dt, bass, kick, playing, calm }) => {
    const s = dt / 1000;
    const target = playing ? (calm ? ROLL_ON * 1.6 : CRUISE + SURGE * bass) : ROLL_ON;
    d.speed = approach(d.speed, target, dt, 1100, 1500);
    d.distance += d.speed * s;
    d.curve = bend(d.distance);

    const push = d.curve * d.speed ** 2; // sideways pull, m/s²
    d.steer = approach(d.steer, d.curve * 620 + (calm ? 0 : 0.012 * Math.sin(d.distance / 23)), dt, 180, 180);
    d.roll = approach(d.roll, push * 0.011, dt, 350, 350);
    d.bounce = calm ? 0 : approach(d.bounce, kick ? 1 : 0, dt, 12, 170);

    // Revs climb through a gear and drop when it changes; the bass blips them.
    const climb = (d.distance / 620) % 1;
    d.revs = approach(d.revs, playing ? 0.5 + 0.22 * climb + 0.28 * bass : 0.16, dt, 70, 220);

    if (kick && !calm) {
      d.swingSpeed += side * 0.35;
      side = -side;
    }
    for (let left = s; left > 0; left -= 0.008) {
      const step = Math.min(left, 0.008);
      const pull = -SWING * Math.sin(d.swing) - DRAG * d.swingSpeed - (calm ? 0 : push * 4.5);
      d.swingSpeed += pull * step;
      d.swing += d.swingSpeed * step;
    }

    // The car ahead hangs its tail out: the sharper the bend, the more.
    const c = d.coupe;
    const pace = d.speed / CRUISE;
    const slide = calm ? 0 : d.curve * 640 * pace ** 2 + 0.05 * Math.sin(d.distance / 61);
    c.yaw = approach(c.yaw, Math.max(-0.5, Math.min(0.5, slide)), dt, 420, 420);
    c.lean = approach(c.lean, push * 0.016, dt, 300, 300);
    c.smoke = approach(c.smoke, Math.max(0, Math.abs(c.yaw) - 0.13) * 4 * Math.min(1, pace), dt, 300, 900);
    c.x = 0.35 + 0.55 * Math.sin(d.distance / 290) - d.curve * 1100;
    c.z = 9.4 + 0.9 * Math.sin(d.distance / 230) + 0.4 * Math.sin(d.distance / 87) - (calm ? 0 : 0.5 * bass);

    d.chase = approach(d.chase, playing ? 1 : 0, dt, 2600, 1800);
    d.beacon += s * (calm ? 0.25 : 1.15);

    if (d.patrol !== null) {
      d.patrol -= d.speed * s;
      if (d.patrol < -8) d.patrol = null;
    } else if (playing && !calm) {
      nextPatrol -= dt;
      if (nextPatrol <= 0) {
        d.patrol = PATROL_FROM;
        nextPatrol = PATROL_EVERY_MS[0] + (PATROL_EVERY_MS[1] - PATROL_EVERY_MS[0]) * random();
      }
    }
    return d;
  };
  return d;
}

// A rotating beacon seen from the front: a soft sweep, once a turn, never a strobe.
export const sweep = (turns) => Math.max(0, Math.cos(2 * Math.PI * turns)) ** 3;

// Metres ahead of every lamp on one side, nearest first, from just behind you.
export function lampsAhead(distance, side, count) {
  const offset = side < 0 ? 0 : LAMP_GAP / 2;
  const first = LAMP_GAP - ((distance + offset) % LAMP_GAP);
  return Array.from({ length: count }, (_, i) => first + (i - 1) * LAMP_GAP);
}
