// The cover as itself: sharp and square, over a backdrop made from its own
// colours. A new one pulls into focus. A scene that any style can use.
import { meanLuminance } from './palette.js';
import { css } from './paint.js';

const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
const BACKDROP_SIZE = 64;

// Two soft pools of palette colour, top-left and bottom-right.
function palettePools(ctx, s, colours) {
  for (const [colour, cx, cy] of [
    [colours[0], 0.15, 0.2],
    [colours[2], 0.85, 0.85],
  ]) {
    const g = ctx.createRadialGradient(cx * s, cy * s, 0, cx * s, cy * s, s * 0.75);
    g.addColorStop(0, css(colour));
    g.addColorStop(1, css(colour, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
}

// Fades a new backdrop in over the old one, which is then removed.
export function crossfadeIn(backdrop, canvas) {
  backdrop.append(canvas);
  canvas.getBoundingClientRect(); // commit opacity 0 before fading in
  canvas.classList.add('is-in');
  canvas.addEventListener(
    'transitionend',
    () => {
      while (backdrop.firstChild && backdrop.firstChild !== canvas) backdrop.firstChild.remove();
    },
    { once: true },
  );
}

export function createCoverScene({ backdrop, cover, reducedMotion }) {
  function paintBackdrop(image, palette) {
    const canvas = document.createElement('canvas');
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
      const luminance = meanLuminance(ctx.getImageData(0, 0, s, s).data);
      const lift = Math.min(1, Math.max(0, (0.25 - luminance) / 0.25)) * 0.5;
      if (lift > 0) {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = lift;
        palettePools(ctx, s, palette);
      }
      ctx.globalAlpha = 1;
    } else {
      // No cover: the owner's gradient.
      ctx.filter = 'blur(10px)';
      ctx.fillStyle = css(palette[1]);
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
    crossfadeIn(backdrop, canvas);
  }

  return {
    show(image, palette) {
      paintBackdrop(image, palette);
      const previous = [...cover.children];
      if (!image) {
        // No cover: the text takes the cover's place (no stand-in square).
        previous.forEach((el) => el.remove());
        return;
      }
      cover.append(image);
      const entrance = reducedMotion
        ? image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, fill: 'both' })
        : image.animate(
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
    },

    frame(now, { bass }) {
      if (!reducedMotion) cover.style.transform = `scale(${1 + 0.014 * bass})`;
    },
  };
}
