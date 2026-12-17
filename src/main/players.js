// What's playing, from playerctl's MPRIS view: line parsing and the rule for
// which player aura follows when several are open.

export const FIELD_SEP = '\x1f';

export const PLAYERCTL_FORMAT = [
  '{{playerInstance}}',
  '{{status}}',
  '{{title}}',
  '{{artist}}',
  '{{album}}',
  '{{mpris:artUrl}}',
  '{{mpris:length}}',
  '{{position}}',
].join(FIELD_SEP);

const STATUSES = new Set(['Playing', 'Paused', 'Stopped']);

const text = (s) => (s === undefined || s === '' ? null : s);
const micros = (s) => {
  const n = Number(s);
  return s === '' || !Number.isFinite(n) || n < 0 ? null : n;
};
const length = (s) => {
  const n = micros(s);
  return n === 0 ? null : n; // a zero length means "unknown" (streams, ads)
};

export function parsePlayerLine(line) {
  if (!line) return null;
  const f = line.split(FIELD_SEP);
  if (f.length !== 8 || !f[0] || !STATUSES.has(f[1])) return null;
  return {
    player: f[0],
    status: f[1],
    title: text(f[2]),
    artist: text(f[3]),
    album: text(f[4]),
    artUrl: text(f[5]),
    lengthUs: length(f[6]),
    positionUs: micros(f[7]),
  };
}

export function nowPlayingEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.player === b.player &&
    a.status === b.status &&
    a.title === b.title &&
    a.artist === b.artist &&
    a.album === b.album &&
    a.artUrl === b.artUrl &&
    a.lengthUs === b.lengthUs
  );
}

// Follows the player that most recently *started* playing; if none is
// playing, the most recently updated paused one.
export class PlayerTable {
  #entries = new Map(); // player → { state, updatedAt, playingSince }

  update(state, nowMs) {
    const prev = this.#entries.get(state.player);
    let playingSince = null;
    if (state.status === 'Playing') {
      playingSince = prev?.state.status === 'Playing' ? prev.playingSince : nowMs;
    }
    this.#entries.set(state.player, { state, updatedAt: nowMs, playingSince });
  }

  retain(names) {
    const keep = new Set(names);
    for (const name of this.#entries.keys()) {
      if (!keep.has(name)) this.#entries.delete(name);
    }
  }

  active() {
    let best = null;
    for (const e of this.#entries.values()) {
      if (e.playingSince !== null && (!best || e.playingSince > best.playingSince)) best = e;
    }
    if (best) return best.state;
    for (const e of this.#entries.values()) {
      if (e.state.status !== 'Stopped' && (!best || e.updatedAt > best.updatedAt)) best = e;
    }
    return best ? best.state : null;
  }
}
