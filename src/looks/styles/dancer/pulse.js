// The dancer's ear: finds the beat in the spectrum, and how much the music wants her to move.
//
// It keeps the last eight seconds of "something was struck", looks for the distance at which
// they repeat (the tempo) and for where the strikes fall (the beat), and lets a count of beats
// run along with that. The count never jumps and never runs backwards: she is dancing to it.
//
// TODO (future work): real data, once aura has a music API. Where it goes:
//   tempo   call it `known.bpm` and use it in `findTempo` instead of the search (try it, its
//           double and its half: the databases are often an octave out). Only the beat's place
//           is then left to find, and she is in time from the first bar.
//   beats   a list of times, with the song's position (MPRIS has it): set `count` from it, no
//           listening needed. With bars too, start her moves on a bar's first beat (dance.js).
//   energy, danceability, valence
//           blend `energy` below toward them, 50:50. Keep listening as well: a loud song has
//           quiet bridges, and she should hear them.
//   genre   weigh the moves by it where dance.js picks one: hips for latin, hands up for house.
//   sections  a chorus is when she should change to something large.
// Fetch it in src/main (it needs a token), by the track's id (mpris:trackid from playerctl,
// /com/spotify/track/<id>), and pass it along with the now-playing state to `song()`.
// Before building on Spotify itself, check what it still gives. When this was written (December
// 2026), /v1/audio-features and /v1/audio-analysis (tempo, energy, beats, sections) had been
// closed to new apps since November 2024, and an artist's `genres` was reported gone for apps in
// development mode since 2026. Other databases know tempo and genre by ISRC or by artist and
// title. Whatever the source, keep this file: other players have no API at all.
import { approach } from '../../../renderer/motion.js';

const STEP_MS = 20; // one sample of the strikes
const KEPT = 400; // eight seconds of them
const FASTEST = 15; // samples in a beat: 200 a minute
const SLOWEST = 50; // 60 a minute
const EVERY_MS = 400; // how often the tempo is looked for
const USUAL = 27; // people tap at about 110 a minute, given a choice
const UNSURE_BPM = 72; // what she moves to when there is no beat to find
// The spectrum reaches the window a little after the sound does, and is smoothed on the way.
const LATE_MS = 65;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ramp = (x, a, b) => clamp((x - a) / (b - a), 0, 1);

// How well strikes `lag` samples apart match, -1 to 1. A steady beat also matches at its multiples.
function likeness(strikes, lag, power) {
  let sum = 0;
  let n = 0;
  for (let i = Math.ceil(lag); i < strikes.length; i++) {
    const back = i - lag;
    const j = Math.floor(back);
    const f = back - j;
    const then = f === 0 ? strikes[j] : strikes[j] * (1 - f) + strikes[j + 1] * f;
    sum += strikes[i] * then;
    n++;
  }
  return n > 40 ? sum / n / power : 0;
}

export function createPulse() {
  const ring = new Float32Array(KEPT);
  let filled = 0;
  let before = null; // the bands a few samples ago
  let pending = 0;
  let waited = 0;
  let period = (60000 / UNSURE_BPM) / STEP_MS;
  let rival = null; // another tempo, and how often it has won
  let sure = 0;
  let sureTo = 0;
  let shift = 0; // beats the count is behind the music
  let count = 0;
  let quick = 0;
  let slow = 0;
  let heard = 0;
  let hush = 0;

  // The strikes, oldest first, without their mean.
  function history() {
    const n = Math.min(filled, KEPT);
    const out = new Float32Array(n);
    let mean = 0;
    for (let i = 0; i < n; i++) mean += out[i] = ring[(filled - n + i) % KEPT];
    mean /= n;
    for (let i = 0; i < n; i++) out[i] -= mean;
    return out;
  }

  function findTempo(strikes) {
    let power = 0;
    for (const v of strikes) power += v * v;
    power /= strikes.length;
    if (power < 1e-9) return { score: 0, lag: period };
    const score = (lag) => {
      const alone = likeness(strikes, lag, power);
      const twice = likeness(strikes, lag * 2, power);
      const four = likeness(strikes, lag * 4, power);
      return { raw: (alone + twice + 0.7 * four) / 2.7, alone };
    };
    const leaning = (lag) => Math.exp(-0.5 * (Math.log2(lag / USUAL) / 0.75) ** 2);
    let best = { won: -Infinity, lag: period, score: 0 };
    for (let lag = FASTEST; lag <= SLOWEST; lag += 0.5) {
      const { raw } = score(lag);
      const won = raw * leaning(lag);
      if (won > best.won) best = { won, lag, score: raw };
    }
    for (let lag = best.lag - 0.4; lag <= best.lag + 0.41; lag += 0.1) {
      const { raw } = score(lag);
      if (raw > best.score) best = { won: raw * leaning(lag), lag, score: raw };
    }
    return { ...best, now: score(period).raw * leaning(period) };
  }

  // Where the beats fall: how many samples ago the last one was, given how far they are apart.
  function findBeat(strikes, lag) {
    let best = -Infinity;
    let ago = 0;
    for (let at = 0; at < lag; at += 0.5) {
      let sum = 0;
      for (let k = 0, back = at; back < strikes.length - 2 && k < 12; k++, back += lag) {
        const i = strikes.length - 1 - back;
        const j = Math.floor(i);
        const f = i - j;
        const here = strikes[j] * (1 - f) + (strikes[j + 1] ?? 0) * f;
        const near = 0.5 * ((strikes[j - 1] ?? 0) + (strikes[j + 2] ?? 0));
        sum += (here + 0.5 * near) * 0.93 ** k;
      }
      if (sum > best) {
        best = sum;
        ago = at;
      }
    }
    return ago;
  }

  function think() {
    const strikes = history();
    if (strikes.length < 120) return;
    const found = findTempo(strikes);
    // A slow piano repeats itself too, but nobody would clap to it.
    sureTo = ramp(found.score, 0.12, 0.42) * ramp(energyOf(slow), 0.06, 0.26);
    const close = Math.abs(Math.log(found.lag / period)) < 0.05;
    if (close) {
      period += (found.lag - period) * 0.4;
      rival = null;
    } else if (found.score > 0.1 && (sure < 0.15 || found.won > (found.now ?? 0) * 1.12)) {
      // Another tempo has to win three times running before she changes hers.
      const same = rival && Math.abs(Math.log(found.lag / rival.lag)) < 0.05;
      rival = { lag: found.lag, won: same ? rival.won + 1 : 1 };
      if (rival.won >= 3 || sure < 0.15) {
        period = found.lag;
        rival = null;
      }
    } else rival = null;
    if (sureTo > 0) {
      const ago = findBeat(strikes, period) + (pending + LATE_MS) / STEP_MS;
      const behind = ago / period - (count - Math.floor(count));
      shift = behind - Math.round(behind);
    }
  }

  return {
    // Beats since the start, with a fraction: 12.5 is half way from one to the next.
    get count() {
      return count;
    },
    // How sure it is that there is a beat at all, 0 to 1.
    get sure() {
      return sure;
    },
    get bpm() {
      const unsure = UNSURE_BPM * (0.85 + 0.3 * energyOf(quick));
      return unsure + (60000 / (period * STEP_MS) - unsure) * ramp(sure, 0.05, 0.3);
    },
    // How much is going on, 0 a held note to 1 a full band: now, and in the song as a whole.
    get energy() {
      return energyOf(quick);
    },
    get mood() {
      return energyOf(slow);
    },
    // Fades when nothing sounds.
    get silent() {
      return hush > 700;
    },

    // Another song: nothing known about it yet. The count runs on.
    forget() {
      filled = 0;
      heard = 0;
      sureTo = Math.min(sureTo, 0.3); // the old beat will do until there is another
      rival = null;
    },

    hear(left, right, dt) {
      const n = left.length;
      const bands = new Float32Array(n);
      let loud = 0;
      for (let i = 0; i < n; i++) loud += bands[i] = (left[i] + right[i]) / 2;
      hush = loud / n > 0.012 ? 0 : hush + dt;

      before ??= Array.from({ length: 3 }, () => bands.slice());
      pending += dt;
      while (pending >= STEP_MS) {
        pending -= STEP_MS;
        // What rose since three samples ago. Low strikes and high ones carry the beat.
        const then = before.shift();
        before.push(bands);
        let rise = 0;
        let flux = 0;
        for (let i = 0; i < n; i++) {
          const up = Math.max(0, bands[i] - then[i]);
          const x = i / (n - 1);
          rise += up * (x < 0.2 ? 2.2 : x > 0.6 ? 1.2 : 0.7);
          flux += up;
        }
        rise /= n;
        flux /= n;
        ring[filled % KEPT] = Math.sqrt(rise);
        filled++;
        heard += STEP_MS;
        const early = Math.max(1, 5000 / Math.max(400, heard)); // quicker to judge a new song
        quick = approach(quick, flux, STEP_MS, 700, 1100);
        slow = approach(slow, flux, STEP_MS, 7000 / early, 7000 / early);
      }

      waited += dt;
      if (waited >= EVERY_MS) {
        waited = 0;
        think();
      }
      sure = approach(sure, hush > 700 ? 0 : sureTo, dt, 900, 1600);

      // The count follows the beat, faster or slower for a while when it is off.
      const step = (dt / 60000) * this.bpm;
      const mend = clamp(shift * (dt / 450), -0.45 * step, 0.6 * step) * ramp(sure, 0.05, 0.3);
      shift -= mend;
      count += step + mend;
    },
  };
}

// The mean rise of the spectrum in 60 ms, as energy. The two ends were measured (test).
const energyOf = (flux) => Math.sqrt(ramp(flux, 0.001, 0.02));
