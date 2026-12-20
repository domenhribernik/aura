// What the cat feels, from the spikes alone. A spike by itself makes it jump or
// grumble; many of them wear on its nerves; being thrown about costs it its temper.
// All of that fades again when the music lets it.
import { approach } from '../../../renderer/motion.js';

const CALM_STORM = 0.05; // see ear.js: below this it is a gentle song
const FULL_STORM = 0.15; // and from here on there is no rest
const HOLD_MS = 550; // no face is shorter than this, unless something happens to it

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export function createFeelings() {
  let nerves = 0;
  let temper = 0; // 1 is lost
  let fright = 0; // from the last spikes; gone in a moment
  let tense = false; // the music gives it no rest
  let usual = 0.3; // the size of a spike, lately
  let shock = 0; // ms left
  let relief = 0; // ms left
  let frightened = 0; // ms it has been frightened
  let sinceSpike = 1e4;
  let sinceBig = 1e4;
  let resting = 1e4; // ms since the music stopped
  let held = 1e4;

  const feelings = {
    mood: 'asleep',
    get nerves() {
      return nerves;
    },
    // Lively music: it keeps clear of the spikes, whatever its face says.
    get tense() {
      return tense;
    },

    spike(size) {
      if (size > 0.45 && size > usual * 1.6) shock = 480;
      fright = Math.min(1, fright + 0.2 * Math.min(1, 1.5 * size) * Math.min(2, Math.max(0, size / usual - 0.45))); // it gets used to an even beat
      usual += (size - usual) * 0.12;
      nerves = clamp01(nerves + 0.1 * size * size);
      sinceSpike = 0;
      if (size > 0.4) sinceBig = 0;
    },

    startle() {
      shock = 650;
    },

    thrown() {
      temper = Math.min(1, temper + 0.26);
      fright = 1;
    },

    // playing; storm from the ear; flying: ms since it was thrown, or null on its feet.
    step(dt, { playing, storm, flying }) {
      sinceSpike += dt;
      sinceBig += dt;
      held += dt;
      shock = Math.max(0, shock - dt);
      relief = Math.max(0, relief - dt);
      resting = playing ? 0 : resting + dt;
      const wearing = playing ? clamp01((storm - CALM_STORM) / (FULL_STORM - CALM_STORM)) : 0;
      nerves = approach(nerves, wearing, dt, 900, 2200);
      temper = approach(temper, 0, dt, 1, feelings.mood === 'cross' ? 3500 : 7500); // being cross uses it up
      fright = approach(fright, 0, dt, 1, 1500);

      const was = feelings.mood;
      tense = nerves > (tense ? 0.46 : 0.58);
      if (tense) frightened += dt;
      else if (frightened > 0) {
        if (frightened > 4000 && playing) relief = 4500;
        frightened = 0;
      }

      let next;
      let urgent = true;
      if (!playing) next = resting > 1800 ? 'asleep' : 'dozing';
      else if (flying !== null) next = flying < 260 ? 'hit' : 'scared';
      else if (shock > 0) next = 'startled';
      else {
        urgent = was === 'hit' || was === 'asleep';
        if (tense) {
          // Thrown once too often it is past being scared.
          const fedUp = temper > (was === 'cross' ? 0.34 : 0.8);
          if (!fedUp && fright > (was === 'scared' ? 0.42 : 0.55)) next = 'scared';
          else next = fedUp || temper > 0.48 ? 'cross' : 'watchful';
        }
        else if (relief > 0) next = 'relieved';
        else if (nerves > (was === 'content' || was === 'watchful' ? 0.14 : 0.22)) next = sinceBig < 1300 ? 'watchful' : 'content';
        else next = sinceSpike > 5200 ? 'dozing' : 'bothered';
      }
      if (next !== was && (urgent || held > HOLD_MS)) {
        feelings.mood = next;
        held = 0;
      }
      return feelings.mood;
    },
  };
  return feelings;
}
