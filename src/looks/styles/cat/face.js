// The cat's face in each mood, as numbers, so that one can turn into another.
//   open    how far the eyes are open        white   1: startled eyes, all white
//   droop   how low the upper lids hang      slant   the lids' tilt: above 0 is cross
//   curl    a closed eye: -1 asleep, 1 happy squeeze 1: pressed shut, > <
//   smile   the mouth, -1 to 1               gape    how far it is open
import { approach } from '../../../renderer/motion.js';

const PLAIN = { open: 1, white: 0, droop: 0, slant: 0, curl: -1, squeeze: 0, smile: 0.7, gape: 0 };
export const FACES = {
  asleep: { ...PLAIN, open: 0, smile: 0.5 },
  dozing: { ...PLAIN, open: 0.62, droop: 0.5, smile: 0.2 },
  bothered: { ...PLAIN, droop: 0.44, slant: 0.1, smile: -0.75 },
  content: { ...PLAIN, smile: 1 },
  relieved: { ...PLAIN, open: 0, curl: 1, smile: 1 },
  watchful: { ...PLAIN, open: 1.18, smile: 0.1 },
  startled: { ...PLAIN, open: 1.1, white: 1, smile: 0, gape: 0.65 },
  scared: { ...PLAIN, white: 0.85, smile: -0.7, gape: 0.12 },
  cross: { ...PLAIN, droop: 0.36, slant: 0.55, smile: -1 },
  hit: { ...PLAIN, open: 0.5, squeeze: 1, smile: 0, gape: 0.9 },
};

export function createFace() {
  const face = { ...FACES.asleep };
  let untilBlink = 2500;
  return {
    // The face for this frame.
    step(mood, dt, random = Math.random) {
      const to = FACES[mood];
      const tau = mood === 'startled' || mood === 'hit' ? 25 : 110; // a shock shows at once
      for (const key of Object.keys(face)) face[key] = approach(face[key], to[key], dt, tau, tau);
      untilBlink -= dt;
      if (untilBlink < -150) untilBlink = 2200 + random() * 3800;
      const blink = untilBlink < 0 ? Math.sin((-untilBlink / 150) * Math.PI) : 0;
      return { ...face, open: face.open * (1 - blink) };
    },
  };
}
