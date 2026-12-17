// Which layout the window takes for a NowPlaying (body classes is-empty and
// is-no-art). While a cover is loading the cover slot is kept, so the text
// doesn't jump right when the cover lands.

export function layoutFor(np, previous = { noArt: true }) {
  if (!np) return { empty: true, noArt: true };
  if (np.artPending) return { empty: false, noArt: false };
  if (np.artDataUrl === undefined) return { empty: false, noArt: previous.noArt };
  return { empty: false, noArt: !np.artDataUrl };
}
