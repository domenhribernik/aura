// The cat's ear: finds the spikes in the spectrum, and how stormy they make it.
//
// TODO (future work): use the real genre once aura has the Spotify Web API.
// playerctl already reports the track (mpris:trackid, /com/spotify/track/<id>), so:
// GET /v1/tracks/<id> gives the artist's id, and GET /v1/artists/<id> its `genres`.
// Fetch it in src/main (it needs a token), pass it along with the now-playing state,
// and let it set where `storm` starts for a new song: low for "classical", "ambient" or
// "acoustic", high for "rock", "metal" or anything electronic. Keep the spikes as well:
// many artists have an empty list, other players have no such API, and a quiet
// song by a loud band is still a quiet song.
import { approach } from '../../../renderer/motion.js';

const MEMORY_MS = 4000;
const SAMPLE_MS = 50;
const APART_MS = 170; // two spikes closer than this are one
const GROW_MS = 34; // a spike is measured this long after it starts
const BIG = 0.07; // how far the whole spectrum jumps for a spike of size 1

export function createEar() {
  let before = null; // the bands at the last sample
  let waited = 0;
  let heard = 0;
  let moving = 0;
  let settled = null; // the bands as they were a moment ago
  let usual = 0;
  let since = Infinity;
  let growing = null;

  return {
    // How much the spectrum has been rising lately, a second. About 0.03 for a nocturne,
    // 0.1 for folk, 0.2 and more once there are drums.
    get storm() {
      return heard > 0 ? moving / (1 - Math.exp(-heard / MEMORY_MS)) : 0;
    },

    // Another song: judge it by its own sound.
    forget() {
      heard = moving = 0;
    },

    // left, right: the bands as they are drawn. Returns { size, x } when a spike has
    // landed (size up to 1, x where it is highest, 0 to 1 across the window), or null.
    hear(left, right, dt) {
      const n = left.length;
      const bands = Float32Array.from({ length: 2 * n }, (_, i) => (i < n ? left[n - 1 - i] : right[i - n]));
      settled ??= bands.slice();

      waited += dt;
      if (waited >= SAMPLE_MS) {
        if (before) {
          const rise = bands.reduce((sum, v, i) => sum + Math.max(0, v - before[i]), 0) / bands.length;
          const keep = Math.exp(-waited / MEMORY_MS);
          moving = moving * keep + (rise * 1000 * (1 - keep)) / waited;
          heard += waited;
        }
        before = bands;
        waited = 0;
      }

      let jut = 0;
      let tallest = 0;
      let at = 0;
      let run = 0;
      for (let i = 0; i < bands.length; i++) {
        const over = Math.max(0, bands[i] - settled[i]);
        settled[i] = approach(settled[i], bands[i], dt, 160, 160);
        jut += over / bands.length;
        run = run * 0.6 + over;
        if (run > tallest) {
          tallest = run;
          at = i;
        }
      }
      since += dt;
      if (!growing && since > APART_MS && jut > usual * 1.5 + 0.005) growing = { jut, at, for: 0 };
      usual = approach(usual, jut, dt, 1500, 1500);
      if (!growing) return null;
      if (jut > growing.jut) Object.assign(growing, { jut, at });
      growing.for += dt;
      if (growing.for < GROW_MS) return null;
      const spike = { size: Math.min(1, growing.jut / BIG), x: growing.at / (bands.length - 1) };
      growing = null;
      since = 0;
      return spike;
    },
  };
}
