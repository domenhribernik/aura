// Her sense of time. She hears the music as anyone does: it changes, she notices, and over the
// next second or two she leans into it. So her own beat and her own liveliness trail the music's
// (pulse.js), and neither of them can ever jump.

const REACTION = 1.1; // seconds until she is half way to a new tempo, about
const MOOD = 1.7; // the same, for how lively she is
const CATCH_UP = 0.16; // how much faster or slower she goes to fall in with the beat again
const EASY = [56, 168]; // beats a minute she can dance one by one; outside, every other or two for one
const FOUND = 4; // seconds of a sure beat until it is hers
const FORGETS = 9; // seconds until she gives up a beat that is no longer to be heard

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Follows a value the way a body does: slowly off, quicker, slowly there. `seconds` is how far it
// is behind. However the target jumps, speed and acceleration stay continuous.
export function glide(value, seconds) {
  let [a, b, c] = [value, value, value];
  return {
    get value() {
      return c;
    },
    to(target, dt, slowly = seconds) {
      const k = 1 - Math.exp((-3 * dt) / slowly);
      a += (target - a) * k;
      b += (a - b) * k;
      return (c += (b - c) * k);
    },
  };
}

export function createGroove({ calm = false } = {}) {
  let pace = null; // log of beats a second
  let vigor = null;
  const mend = glide(0, 0.45);
  let every = 1; // 0.5 when she takes two of the music's beats for one of hers, 2 the other way
  let sureFor = 0;
  let kept = null; // the tempo she believes in
  let beat = 0;

  return {
    // Her beats since the start, with a fraction.
    get beat() {
      return beat;
    },
    // Beats a second, as she dances them.
    get rate() {
      return Math.exp(pace?.value ?? 0);
    },
    // 0 a lullaby to 1 a full band.
    get vigor() {
      return vigor?.value ?? 0;
    },
    get every() {
      return every;
    },

    step({ count, bpm, energy, sure = 1 }, dt) {
      // Without a beat to be sure of she keeps the one she had, and only slowly lets go of it.
      kept = kept === null || sure > 0.3 ? bpm : kept + (bpm - kept) * (1 - Math.exp(-dt / FORGETS));
      // Twice or half as fast is the same beat, counted otherwise: once she has it she goes on.
      sureFor = sure > 0.3 ? sureFor + dt : 0;
      const near = (k) => pace && Math.abs(Math.log((kept * k) / 60) - pace.value) < 0.07;
      const fits = [1, 0.5, 2].filter((k) => kept * k >= EASY[0] && kept * k <= EASY[1]);
      if (!near(every)) every = (sureFor > FOUND && fits.find(near)) || fits[0] || 1;
      const want = Math.log((kept * every) / 60);
      const lively = calm ? Math.min(energy, 0.35) : energy;
      pace ??= glide(want, REACTION);
      vigor ??= glide(lively, MOOD);
      const rate = Math.exp(pace.to(want, dt));
      vigor.to(lively, dt);

      // Once she has the tempo, she lets her beats slide onto the music's.
      const off = count * every - beat;
      const grid = Math.min(1, every); // any of the music's beats will do
      const behind = off - grid * Math.round(off / grid);
      const has = 1 - clamp(Math.abs(pace.value - want) / 0.12, 0, 1);
      const leaning = mend.to(clamp(0.55 * behind, -CATCH_UP, CATCH_UP) * sure * has, dt);
      beat += rate * (1 + leaning) * dt;
    },
  };
}
