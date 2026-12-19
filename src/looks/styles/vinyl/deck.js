// The record player's mechanics, with nothing drawn: where the arm is, which
// record is on the platter and how fast it turns. Lengths are in record radii,
// from the centre of the platter, y down; angles are in radians, clockwise.
import { approach } from '../../../renderer/motion.js';

// A real one turns in 1800 ms (33⅓ rpm). A third of that is calm enough to sit
// beside your work, and the cover can still be read.
const TURN_MS = 5400;
const SPIN_UP_MS = 500;
const SPIN_DOWN_MS = 750;

const LEAVE_MS = 650;
const ARRIVE_MS = 950;
const FADE_MS = 400; // in place of both, for reduced motion
const SETTLE_MS = 120; // a cover that has just loaded still has to be decoded
const LIFT_MS = 220;
const SWING = 7; // how briskly the arm crosses, 1/s

export const PLATTER = 1.045;
export const LABEL = 0.43;
export const PIVOT = { x: 1.02, y: -0.9 };
export const ARM = 1.42;
const FIRST_GROOVE = 0.94;
const LAST_GROOVE = 0.51;

const reach = Math.hypot(PIVOT.x, PIVOT.y);
const toCentre = Math.atan2(-PIVOT.y, -PIVOT.x);

// The arm's angle when its needle is `r` from the centre.
export const armAngle = (r) => toCentre - Math.acos((reach ** 2 + ARM ** 2 - r ** 2) / (2 * reach * ARM));
// …and when `done` (0..1) of the song has played: this is the progress bar.
export const grooveAngle = (done) =>
  armAngle(FIRST_GROOVE + (LAST_GROOVE - FIRST_GROOVE) * Math.min(1, Math.max(0, done)));
export const REST = armAngle(1.24);
const CLEAR = armAngle(1.1); // past here a record can be lifted off

const FAR = 0.02;
const THERE = 0.002;

const easeIn = (t) => t ** 2.4;
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => t * t * (3 - 2 * t);

export function createDeck({ calm = false } = {}) {
  const arm = { angle: REST, lift: 0, speed: 0, crossing: false };
  let plates = []; // the one leaving, if any, then the one that stays
  let platter = 0; // 0 still … 1 at full speed
  let done = 0;
  let playing = false;
  let ready = false;
  let readyFor = 0;

  const staying = () => plates.find((p) => p.phase !== 'leaving');

  function stepPlate(plate, dt) {
    const others = plates.some((p) => p !== plate);
    if (plate.phase === 'waiting') {
      if (others || !ready || readyFor < SETTLE_MS) return;
      plate.phase = 'arriving';
      plate.t = 0;
    }
    if (plate.phase === 'arriving') {
      plate.t = Math.min(1, plate.t + dt / (calm ? FADE_MS : ARRIVE_MS));
      if (calm) {
        plate.alpha = plate.t;
      } else {
        // Carried in above the table, then set down.
        plate.x = easeOut(Math.min(1, plate.t / 0.8)) - 1;
        plate.lift = 1 - easeInOut(Math.max(0, (plate.t - 0.55) / 0.45));
      }
      if (plate.t === 1) plate.phase = 'down';
    } else if (plate.phase === 'leaving') {
      if (arm.angle > CLEAR) return;
      plate.t = Math.min(1, plate.t + dt / (calm ? FADE_MS : LEAVE_MS));
      if (calm) {
        plate.alpha = Math.min(plate.alpha, 1 - plate.t);
      } else {
        plate.x = plate.from + (-1 - plate.from) * easeIn(plate.t);
        plate.lift = Math.max(plate.lift, Math.min(1, plate.t * 3));
      }
    }
  }

  function stepArm(dt) {
    const on = staying()?.phase === 'down';
    const target = on ? grooveAngle(done) : REST;
    const off = target - arm.angle;
    if (Math.abs(off) > FAR) arm.crossing = true;
    if (arm.crossing) {
      // Up, across, down: never over the grooves with the needle in them.
      arm.lift = Math.min(1, arm.lift + dt / LIFT_MS);
      if (arm.lift === 1) {
        const s = dt / 1000;
        arm.speed += (off * SWING ** 2 - 2 * SWING * arm.speed) * s;
        arm.angle += arm.speed * s;
        if (Math.abs(target - arm.angle) < THERE && Math.abs(arm.speed) < 0.02) {
          arm.crossing = false;
          arm.speed = 0;
        }
      }
      return;
    }
    arm.angle = approach(arm.angle, target, dt, 300, 300);
    const height = on && !playing ? 0.7 : 0; // paused: held just above the groove
    const step = dt / (LIFT_MS * 2);
    arm.lift += Math.max(-step, Math.min(step, height - arm.lift));
  }

  return {
    arm,
    plates: () => plates,

    // Another song, so another record; null takes the last one off.
    change(song) {
      const plate = staying();
      if (plate?.phase === 'waiting') {
        plates = plates.filter((p) => p !== plate); // skipped before it was seen
      } else if (plate) {
        Object.assign(plate, { phase: 'leaving', t: 0, from: plate.x });
      }
      done = 0;
      if (song !== null) {
        plates.push({ song, phase: 'waiting', t: 0, x: calm ? 0 : -1, lift: calm ? 0 : 1, alpha: calm ? 0 : 1, turn: 0, speed: 0 });
      }
    },

    // The next record waits for this, so it never arrives with the last cover.
    setReady(value) {
      if (value !== ready) readyFor = 0;
      ready = value;
    },

    setPlaying(value) {
      playing = value;
    },

    setDone(value) {
      done = value;
    },

    step(dt) {
      if (ready) readyFor += dt;
      platter = approach(platter, playing ? 1 : 0, dt, SPIN_UP_MS, SPIN_DOWN_MS);
      for (const plate of plates) {
        stepPlate(plate, dt);
        plate.speed = approach(plate.speed, plate.phase === 'down' ? platter : 0, dt, 250, 500);
        plate.turn += (plate.speed * (calm ? 0.25 : 1) * dt * 2 * Math.PI) / TURN_MS;
      }
      plates = plates.filter((p) => !(p.phase === 'leaving' && p.t === 1));
      stepArm(dt);
    },
  };
}
