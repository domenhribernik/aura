// The NowPlaying the window sees: the active player's state plus its cover as
// a data URL. While new art loads, the previous cover stays (artPending), so
// a title that arrives before its art never flashes the no-art look.
import { createLatestLoader } from './artwork.js';

const PENDING = Symbol('pending');

export function createNowPlaying({ loadArt, send, now = Date.now }) {
  const latestArt = createLatestLoader(loadArt);
  let current = null;
  let lastState = null;
  let lastSentArt; // what the window last got: undefined (nothing yet), PENDING, null or a data URL

  // The cover travels only when the window's view of it changes: artDataUrl
  // `undefined` in a message means "keep the cover you have" (it can be
  // megabytes, and position ticks arrive every second). The window applies a
  // cover only once it is no longer pending, so that transition always sends.
  function emit() {
    if (current === null) {
      lastSentArt = null;
      send(null);
      return;
    }
    const art = current.artPending ? PENDING : current.artDataUrl;
    const unchanged = art === lastSentArt;
    lastSentArt = art;
    send(unchanged ? { ...current, artDataUrl: undefined } : current);
  }

  function set(state) {
    // playerctl re-reports the active player's stored state (on prunes and on
    // other players' lines); its position is only as fresh as its own last
    // line, so re-stamping it would make the progress clock jump back.
    if (state === lastState) return;
    lastState = state;
    if (!state) {
      if (current !== null) {
        current = null;
        emit();
      }
      return;
    }
    const artChanged = !current || current.artUrl !== state.artUrl;
    current = {
      ...state,
      artDataUrl: artChanged ? (current?.artDataUrl ?? null) : current.artDataUrl,
      artPending: artChanged ? Boolean(state.artUrl) : current.artPending,
      receivedAtMs: now(),
    };
    if (artChanged && !state.artUrl) current.artDataUrl = null;
    emit();

    if (artChanged && state.artUrl) {
      latestArt(state.artUrl).then((result) => {
        if (result === 'stale' || !current || current.artUrl !== result.url) return;
        current = { ...current, artDataUrl: result.dataUrl, artPending: false };
        emit();
      });
    }
  }

  return { set, current: () => current };
}
