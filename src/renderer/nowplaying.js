// The now-playing view: title, meta, progress and the palette. The cover and
// what is behind it belong to the style's scene (src/looks/styles/).
import { extractPalette, FALLBACK_PALETTE } from './palette.js';
import { formatTime, metaLine } from './format.js';
import { layoutFor } from './layout.js';

const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
const EMPTY_TITLE = 'Nothing playing';
const EMPTY_HINT = 'Play something in Spotify or any media player.';
const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/;

const langOf = (text) => (JAPANESE.test(text) ? 'ja' : '');

export function createNowPlayingView(root, { scene, onPalette, fixedPalette = null, reducedMotion = false }) {
  const $ = (id) => root.getElementById(id);
  const els = {
    title: $('title'),
    meta: $('meta'),
    progress: $('progress'),
    elapsed: $('elapsed'),
    total: $('total'),
    fill: $('fill'),
  };
  const body = root.body;

  let np = null;
  let shownArt; // data URL on screen, null for the no-art cover, undefined before the first
  let shownTitle = EMPTY_TITLE;
  let shownMeta = EMPTY_HINT;
  let shownElapsed = '';
  let artToken = 0;

  function revealTitle() {
    if (reducedMotion) {
      els.title.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, fill: 'backwards' });
      return;
    }
    // A karaoke line: the new title wipes in from the left.
    els.title.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], {
      duration: 700,
      delay: 150,
      easing: EASE_OUT,
      fill: 'backwards',
    });
  }

  function setText(title, meta) {
    if (title !== shownTitle) {
      shownTitle = title;
      els.title.textContent = title;
      els.title.lang = langOf(title);
      revealTitle();
    }
    if (meta !== shownMeta) {
      shownMeta = meta;
      els.meta.textContent = meta;
      els.meta.lang = langOf(meta);
      els.meta.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 400,
        delay: reducedMotion ? 0 : 230,
        easing: 'ease-out',
        fill: 'backwards',
      });
    }
  }

  // For a scene that draws the words itself.
  function tellScene(next) {
    scene.song?.({
      title: shownTitle,
      meta: shownMeta,
      artist: next?.artist ?? null,
      playing: next?.status === 'Playing',
      empty: !next,
      artPending: Boolean(next?.artPending), // its cover is still loading
    });
  }

  function paletteOf(image) {
    const canvas = new OffscreenCanvas(64, 64);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 64, 64);
    const result = extractPalette(ctx.getImageData(0, 0, 64, 64).data, 64, 64);
    const from = result.fallback ? 'fallback' : result.grey ? 'black and white cover' : 'cover';
    console.debug(
      `palette ${from} · colourful ${(result.share * 100).toFixed(1)}% · ${JSON.stringify(result.colors)}`,
    );
    return result.colors;
  }

  async function setArt(dataUrl) {
    if (dataUrl === shownArt) return;
    shownArt = dataUrl;
    const token = ++artToken;

    let image = null;
    if (dataUrl) {
      image = new Image();
      image.alt = '';
      image.src = dataUrl;
      try {
        await image.decode();
      } catch {
        image = null;
      }
      if (token !== artToken) return; // a newer cover arrived while decoding
    }

    const palette = fixedPalette ?? (image ? paletteOf(image) : FALLBACK_PALETTE);
    onPalette(palette);
    body.classList.toggle('is-no-art', !image);
    scene.show(image, palette);
  }

  function update(next) {
    np = next;
    const layout = layoutFor(next, { noArt: body.classList.contains('is-no-art') });
    body.classList.toggle('is-empty', layout.empty);
    body.classList.toggle('is-no-art', layout.noArt);
    body.classList.toggle('is-paused', Boolean(next) && next.status !== 'Playing');

    if (!next) {
      setText(EMPTY_TITLE, EMPTY_HINT);
      tellScene(null);
      scene.time?.(null);
      setArt(null);
      return;
    }
    setText(next.title ?? 'Untitled', metaLine(next.artist, next.album));
    tellScene(next);
    // artDataUrl undefined = the cover is unchanged (main sends it only when it changes)
    if (!next.artPending && next.artDataUrl !== undefined) setArt(next.artDataUrl);

    const hasTime = Boolean(next.lengthUs) && next.positionUs !== null;
    els.progress.classList.toggle('is-hidden', !hasTime);
    els.total.textContent = formatTime(next.lengthUs);
    shownElapsed = '';
    if (hasTime) tick();
    else scene.time?.(null);
  }

  function tick() {
    if (!np || !np.lengthUs || np.positionUs === null) return;
    const running = np.status === 'Playing' ? (Date.now() - np.receivedAtMs) * 1000 : 0;
    const elapsedUs = Math.min(np.lengthUs, Math.max(0, np.positionUs + running));
    els.fill.style.transform = `scaleX(${elapsedUs / np.lengthUs})`;
    const text = formatTime(elapsedUs);
    if (text === shownElapsed) return;
    els.elapsed.textContent = shownElapsed = text;
    scene.time?.({ elapsed: text, total: els.total.textContent, done: elapsedUs / np.lengthUs });
  }

  return { update, tick };
}
