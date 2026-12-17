// The now-playing view: backdrop, cover, title, meta and progress, plus the
// one authored moment: a new song pulls into focus.
import { extractPalette, FALLBACK_PALETTE } from './palette.js';
import { formatTime, metaLine } from './format.js';
import { layoutFor } from './layout.js';

const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
const EMPTY_TITLE = 'Nothing playing';
const EMPTY_HINT = 'Play something in Spotify or any media player.';
const BACKDROP_SIZE = 64;
const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/;

const rgb = ([r, g, b], a = 1) => `rgb(${r} ${g} ${b} / ${a})`;
const langOf = (text) => (JAPANESE.test(text) ? 'ja' : '');

export function createNowPlayingView(root, { onPalette, fixedPalette = null, reducedMotion = false }) {
  const $ = (id) => root.getElementById(id);
  const els = {
    backdrop: $('backdrop'),
    cover: $('cover'),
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

  function paletteOf(image) {
    const canvas = new OffscreenCanvas(64, 64);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 64, 64);
    const result = extractPalette(ctx.getImageData(0, 0, 64, 64).data, 64, 64);
    console.debug(
      `palette ${result.fallback ? 'fallback' : 'cover'} · colourful ${(result.share * 100).toFixed(1)}% · ${JSON.stringify(result.colors)}`,
    );
    return result.colors;
  }

  function meanLuminance(ctx, s) {
    const d = ctx.getImageData(0, 0, s, s).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return sum / (d.length / 4) / 255;
  }

  // Two soft pools of palette colour, top-left and bottom-right.
  function palettePools(ctx, s, colours) {
    for (const [colour, cx, cy] of [
      [colours[0], 0.15, 0.2],
      [colours[2], 0.85, 0.85],
    ]) {
      const g = ctx.createRadialGradient(cx * s, cy * s, 0, cx * s, cy * s, s * 0.75);
      g.addColorStop(0, rgb(colour));
      g.addColorStop(1, rgb(colour, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }
  }

  function paintBackdrop(image, palette) {
    const canvas = root.createElement('canvas');
    canvas.width = canvas.height = BACKDROP_SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const s = BACKDROP_SIZE;
    if (image) {
      ctx.filter = 'blur(4px) saturate(1.6)';
      ctx.drawImage(image, -s * 0.125, -s * 0.125, s * 1.25, s * 1.25);
      ctx.filter = 'none';
      // Wash the cover's own palette over it, so neutral-heavy covers
      // (cream, grey) still colour the room.
      ctx.globalCompositeOperation = 'color';
      ctx.globalAlpha = 0.3;
      palettePools(ctx, s, palette);
      // Dark covers would leave the room black: light it with the cover's
      // palette, more the darker the cover is.
      const lift = Math.min(1, Math.max(0, (0.25 - meanLuminance(ctx, s)) / 0.25)) * 0.5;
      if (lift > 0) {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = lift;
        palettePools(ctx, s, palette);
      }
      ctx.globalAlpha = 1;
    } else {
      // No cover: the owner's gradient.
      ctx.filter = 'blur(10px)';
      ctx.fillStyle = rgb(palette[1]);
      ctx.fillRect(0, 0, s, s);
      palettePools(ctx, s, palette);
      ctx.filter = 'none';
    }
    // Deepen: multiply by 0.38, so the brightest pixel is ≈ 97/255 and white
    // text keeps ≥ 4.5:1 on any cover (DESIGN.md).
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgb(97 97 97)';
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = 'source-over';
    els.backdrop.append(canvas);
    canvas.getBoundingClientRect(); // commit opacity 0 before fading in
    canvas.classList.add('is-in');
    canvas.addEventListener(
      'transitionend',
      () => {
        while (els.backdrop.firstChild && els.backdrop.firstChild !== canvas) {
          els.backdrop.firstChild.remove();
        }
      },
      { once: true },
    );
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
    paintBackdrop(image, palette);
    onPalette(palette);
    body.classList.toggle('is-no-art', !image);

    const previous = [...els.cover.children];
    if (!image) {
      // No cover: the text takes the cover's place (no stand-in square).
      previous.forEach((el) => el.remove());
      return;
    }
    const layer = image;
    els.cover.append(layer);
    const entrance = reducedMotion
      ? layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, fill: 'both' })
      : layer.animate(
          [
            { opacity: 0, filter: 'blur(18px)', transform: 'scale(1.06)' },
            { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' },
          ],
          { duration: 900, easing: EASE_OUT, fill: 'both' },
        );
    entrance.finished
      .then(() => {
        previous.forEach((el) => el.remove());
        entrance.commitStyles?.();
        entrance.cancel();
      })
      .catch(() => {});

  }

  function update(next) {
    np = next;
    const layout = layoutFor(next, { noArt: body.classList.contains('is-no-art') });
    body.classList.toggle('is-empty', layout.empty);
    body.classList.toggle('is-no-art', layout.noArt);
    body.classList.toggle('is-paused', Boolean(next) && next.status !== 'Playing');

    if (!next) {
      setText(EMPTY_TITLE, EMPTY_HINT);
      setArt(null);
      return;
    }
    setText(next.title ?? 'Untitled', metaLine(next.artist, next.album));
    // artDataUrl undefined = the cover is unchanged (main sends it only when it changes)
    if (!next.artPending && next.artDataUrl !== undefined) setArt(next.artDataUrl);

    const hasTime = Boolean(next.lengthUs) && next.positionUs !== null;
    els.progress.classList.toggle('is-hidden', !hasTime);
    els.total.textContent = formatTime(next.lengthUs);
    tick();
  }

  function tick() {
    if (!np || !np.lengthUs || np.positionUs === null) return;
    const running = np.status === 'Playing' ? (Date.now() - np.receivedAtMs) * 1000 : 0;
    const elapsedUs = Math.min(np.lengthUs, Math.max(0, np.positionUs + running));
    els.fill.style.transform = `scaleX(${elapsedUs / np.lengthUs})`;
    const text = formatTime(elapsedUs);
    if (text !== shownElapsed) els.elapsed.textContent = shownElapsed = text;
  }

  function setPulse(level) {
    if (reducedMotion) return;
    els.cover.style.transform = `scale(${1 + 0.014 * level})`;
  }

  return { update, tick, setPulse };
}
