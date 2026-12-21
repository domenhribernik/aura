// The shop's sign: its name in letters, or its logo. There are two of it in the same
// place: one on the wall, and one that only shows where the pool has risen over it.
import { css } from '../../../renderer/paint.js';
import { bounds, cutOut, inOneColour, mainColour } from './logo.js';
import { contrast } from './shades.js';

const LOGO_SIDE = 1200; // px: sharp at its largest on a 4K screen
const SHOWS = 3; // the least contrast at which a logo keeps its own colours

const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

// The logo without its background or margins, or null when it can't be read.
async function readLogo(dataUrl) {
  const image = new Image();
  image.src = dataUrl;
  try {
    await image.decode();
  } catch {
    return null;
  }
  const [nw, nh] = [image.naturalWidth || 600, image.naturalHeight || 300];
  // A drawing (SVG) has no size of its own to lose, so it is drawn large.
  const most = dataUrl.startsWith('data:image/svg') ? LOGO_SIDE : Math.min(LOGO_SIDE, Math.max(nw, nh));
  const by = most / Math.max(nw, nh);
  const canvas = canvasOf(Math.max(1, Math.round(nw * by)), Math.max(1, Math.round(nh * by)));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  cutOut(data.data, canvas.width, canvas.height);
  const box = bounds(data.data, canvas.width, canvas.height);
  if (!box) return null;
  ctx.putImageData(data, 0, 0);
  return ctx.getImageData(box.x, box.y, box.w, box.h);
}

// A copy of the logo that shows on this background.
function painted(logo, background, ink) {
  const data = new ImageData(new Uint8ClampedArray(logo.data), logo.width, logo.height);
  if (contrast(mainColour(data.data), background) < SHOWS) inOneColour(data.data, ink);
  const canvas = canvasOf(logo.width, logo.height);
  canvas.getContext('2d').putImageData(data, 0, 0);
  return canvas;
}

export function createSign(onWall, onPool) {
  let name = '';
  let source = ''; // the data URL the logo came from
  let logo = null;
  let shades = null;

  function paint() {
    for (const [el, background, ink] of [
      [onWall, 'ground', 'ink'],
      [onPool, 'pool', 'onPool'],
    ]) {
      el.classList.toggle('is-logo', Boolean(logo));
      if (logo && shades) el.replaceChildren(painted(logo, shades[background], shades[ink]));
      else if (!logo) el.textContent = name;
      el.style.color = shades ? css(shades[ink]) : '';
    }
  }

  return {
    async write(nextName, dataUrl) {
      name = nextName;
      if (dataUrl !== source) {
        source = dataUrl;
        const read = dataUrl ? await readLogo(dataUrl) : null;
        if (source !== dataUrl) return; // changed again while it was being read
        logo = read;
      }
      paint();
    },

    shade(next) {
      shades = next;
      paint();
    },
  };
}
