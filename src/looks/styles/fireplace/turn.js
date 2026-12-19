// From one song to the next: the embers fly up first, and while they are thickest the
// old cover burns away from the new one. Nothing here draws.
export const BURN_MS = 1300;
const PLAIN_MS = 900; // a cover that changes without a new song, or a calm one

export function createTurn({ holdMs, calm = false }) {
  let wait = 0; // until the new song may be seen
  let offered = null; // the next cover, as { image }
  let burning = 1; // 0 only the old cover … 1 only the new one
  let takes = PLAIN_MS;
  let fresh = false; // a new song whose cover has not been seen
  let started = false;

  return {
    get mix() {
      return burning;
    },
    newSong() {
      if (calm) return;
      wait = holdMs;
      fresh = true;
    },
    offer(image) {
      offered = { image };
    },
    // Returns { image } in the frame the new cover starts to appear.
    step(dt) {
      burning = Math.min(1, burning + dt / takes);
      wait = Math.max(0, wait - dt);
      if (!offered || wait > 0 || (started && burning < 1)) return null;
      const next = offered;
      offered = null;
      takes = fresh ? BURN_MS : PLAIN_MS;
      fresh = false;
      burning = started ? 0 : 1; // the first one is simply there
      started = true;
      return next;
    },
  };
}
