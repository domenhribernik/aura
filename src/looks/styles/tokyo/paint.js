// Everything in the scene that is drawn flat first: the evening sky, the
// picture on the screen, the dials, the charm, and the signs and cars outside.
import { dusk, tone } from '../../../renderer/palette.js';
import { mixRgb } from '../../../renderer/motion.js';
import { WHITE, css } from '../../../renderer/paint.js';

const FACE = "'M PLUS 1 Variable', 'Noto Sans CJK JP', sans-serif";
const font = (weight, size) => `${weight} ${size}px ${FACE}`;

export function* noise(seed) {
  let s = seed;
  for (;;) {
    s = (s * 1664525 + 1013904223) >>> 0;
    yield s / 2 ** 32;
  }
}
const roll = (seed) => {
  const random = noise(seed);
  return () => random.next().value;
};

// ── Sky ─────────────────────────────────────────────────────────────────────

// A bank of cumulus in three flat tones, lit from below by the city.
function cloudBank(ctx, { x, y, size, puffs, tones, next }) {
  const shape = Array.from({ length: puffs }, (_, i) => {
    const t = (i + 0.5) / puffs;
    const hump = Math.sin(Math.PI * t) ** 0.7;
    return [x + (t - 0.5) * size * 2.6, y - hump * size * (0.15 + 0.5 * next()), size * (0.16 + 0.26 * hump * (0.5 + next()))];
  });
  tones.forEach(([colour, dx, dy, grow]) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (const [px, py, r] of shape) {
      ctx.moveTo(px + dx * size + r * grow, py + dy * size);
      ctx.arc(px + dx * size, py + dy * size, r * grow, 0, 2 * Math.PI);
    }
    ctx.fill();
  });
}

export function paintSky(canvas, palette, w, h) {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const [c1, , c3] = palette;
  const next = roll(31);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, css(dusk(c1, 0.12, 0.07)));
  g.addColorStop(0.4, css(dusk(c1, 0.2, 0.11)));
  g.addColorStop(0.72, css(mixRgb(dusk(c1, 0.33, 0.16), tone(c1, { L: 0.42, C: 0.17 }), 0.55)));
  g.addColorStop(0.93, css(tone(c1, { L: 0.56, C: 0.19, turn: 14 })));
  g.addColorStop(1, css(tone(c1, { L: 0.66, C: 0.16, turn: 34 })));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 90; i++) {
    const y = next() ** 1.6 * 0.6;
    ctx.fillStyle = `rgb(255 245 255 / ${(0.2 + 0.6 * next() ** 3) * (1 - y)})`;
    const r = 0.6 + next() ** 4 * 1.2;
    ctx.beginPath();
    ctx.arc(next() * w, y * h, r, 0, 2 * Math.PI);
    ctx.fill();
  }

  // The moon, low and large.
  const [mx, my, mr] = [w * 0.735, h * 0.36, h * 0.125];
  const halo = ctx.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 4);
  halo.addColorStop(0, css(tone(c1, { L: 0.8, C: 0.1, turn: 30 }), 0.34));
  halo.addColorStop(1, css(tone(c1, { L: 0.6, C: 0.14 }), 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
  const face = ctx.createLinearGradient(0, my - mr, 0, my + mr);
  face.addColorStop(0, css(mixRgb(WHITE, tone(c1, { L: 0.9, C: 0.08, turn: 60 }), 0.4)));
  face.addColorStop(1, css(tone(c1, { L: 0.8, C: 0.13, turn: 30 })));
  ctx.save();
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, 2 * Math.PI);
  ctx.fillStyle = face;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = css(tone(c1, { L: 0.72, C: 0.12, turn: 20 }), 0.35);
  for (const [dx, dy, r] of [[-0.35, -0.2, 0.3], [0.1, -0.42, 0.2], [0.22, 0.12, 0.34], [-0.2, 0.42, 0.22], [0.58, -0.22, 0.16]]) {
    ctx.beginPath();
    ctx.ellipse(mx + dx * mr, my + dy * mr, r * mr, r * mr * 0.8, 0.4, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();

  const body = dusk(c1, 0.25, 0.1);
  const lit = tone(c1, { L: 0.62, C: 0.17, turn: 12 });
  for (const [x, y, size, puffs, depth] of [
    [0.06, 0.74, 0.34, 11, 0.5],
    [0.95, 0.72, 0.3, 11, 0.45],
    [0.3, 0.88, 0.2, 10, 0.75],
    [0.68, 0.87, 0.24, 11, 0.7],
    [0.86, 0.93, 0.2, 9, 0.9],
    [0.14, 0.96, 0.22, 9, 0.9],
  ]) {
    const away = (a, b) => css(mixRgb(a, b, depth * 0.55));
    const air = tone(c1, { L: 0.5, C: 0.17, turn: 10 });
    const at = roll(Math.round(x * 1000));
    cloudBank(ctx, {
      x: x * w,
      y: y * h,
      size: size * h,
      puffs,
      next: at,
      tones: [
        [away(lit, air), 0, 0.035, 1.02],
        [away(mixRgb(body, lit, 0.42), air), 0, 0.0, 1],
        [away(body, air), -0.01, -0.035, 0.94],
      ],
    });
  }
  // Streaks of thin cloud, drawn in one stroke each.
  for (let i = 0; i < 9; i++) {
    const y = h * (0.16 + 0.5 * next());
    const x = w * next();
    const long = w * (0.06 + 0.14 * next());
    const s = ctx.createLinearGradient(x - long, 0, x + long, 0);
    s.addColorStop(0, css(lit, 0));
    s.addColorStop(0.4, css(lit, 0.26));
    s.addColorStop(1, css(lit, 0));
    ctx.fillStyle = s;
    ctx.beginPath();
    ctx.ellipse(x, y, long, h * (0.004 + 0.006 * next()), 0, 0, 2 * Math.PI);
    ctx.fill();
  }
}

// ── The display ─────────────────────────────────────────────────────────────

const OPENING = /^[([{「『（【〈《“‘]$/;
const CLOSING = /^[)\]}」』）】〉》”’、。，．！？!?,.:;…ー]$/;

// Breaks text into at most `most` lines, between words and Japanese phrases
// where it can; the last one ends in an ellipsis if there is more.
export function wrap(text, width, most, measure) {
  // A bracket or a comma stays with the word it belongs to.
  const words = [];
  let before = '';
  for (const { segment } of new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)) {
    if (OPENING.test(segment)) before += segment;
    else if (CLOSING.test(segment) && words.length && !before) words[words.length - 1] += segment;
    else {
      words.push(before + segment);
      before = '';
    }
  }
  if (before) words.push(before);
  const lines = [''];
  const fits = (s) => measure(s.trimEnd()) <= width;
  for (const word of words) {
    const line = lines.at(-1);
    if (fits(line + word)) {
      lines[lines.length - 1] += word;
      continue;
    }
    if (line.trim()) lines.push('');
    for (const letter of fits(word) ? [word.trimStart()] : word) {
      if (!fits(lines.at(-1) + letter)) lines.push('');
      lines[lines.length - 1] += letter;
    }
  }
  const trimmed = lines.map((l) => l.trim()).filter(Boolean);
  if (trimmed.length <= most) return trimmed;
  const kept = trimmed.slice(0, most);
  let last = [...kept[most - 1]];
  while (last.length && measure(`${last.join('').trimEnd()}…`) > width) last = last.slice(0, -1);
  kept[most - 1] = `${last.join('').trimEnd()}…`;
  return kept;
}

// The biggest size at which the title fits whole, or the smallest with an
// ellipsis. `room(size)` is how many lines of that size there is height for.
function fitTitle(ctx, title, width, sizes, weight, room) {
  for (const size of sizes) {
    ctx.font = font(weight, size);
    const lines = wrap(title, width, Math.max(1, room(size)), (s) => ctx.measureText(s).width);
    if (!lines.at(-1)?.endsWith('…') || size === sizes.at(-1)) return { size, lines };
  }
}

// The display is drawn at this many pixels, whatever its shape.
const PICTURE = 480_000;
const PALE = '#e9fff8';

// The time in lit segments, as on the dials. Returns where it ends.
function segments(ctx, text, x, y, h, colour) {
  const w = h * 0.5;
  for (const letter of text) {
    if (letter === ':') {
      ctx.fillStyle = colour;
      ctx.fillRect(x + h * 0.02, y + h * 0.24, h * 0.11, h * 0.11);
      ctx.fillRect(x - h * 0.02, y + h * 0.64, h * 0.11, h * 0.11);
      x += h * 0.3;
      continue;
    }
    digit(ctx, Number(letter), x, y, w, h, colour);
    x += w + h * 0.3;
  }
  return x - h * 0.2;
}
const segmentsWidth = (text, h) => [...text].reduce((sum, c) => sum + (c === ':' ? 0.3 : 0.8) * h, -0.2 * h);

function progressBar(ctx, x, y, width, h, done) {
  const step = h * 0.62;
  const count = Math.floor(width / step);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = i / count <= done ? (i + 1) / count > done ? PALE : VFD : DIM;
    ctx.fillRect(x + i * step, y, step * 0.62, h);
  }
}

// What the deck is doing, in the words Japanese decks used.
function deckState(ctx, playing, x, y, size) {
  ctx.fillStyle = AMBER;
  if (playing) {
    ctx.beginPath();
    ctx.moveTo(x, y - size * 0.82);
    ctx.lineTo(x + size * 0.72, y - size * 0.38);
    ctx.lineTo(x, y + size * 0.06);
    ctx.fill();
  } else {
    ctx.fillRect(x, y - size * 0.8, size * 0.24, size * 0.84);
    ctx.fillRect(x + size * 0.42, y - size * 0.8, size * 0.24, size * 0.84);
  }
  ctx.font = font(700, size);
  ctx.fillText(playing ? '再生' : '一時停止', x + size * 1.15, y);
}

// The title and the line under it, centred in the space they are given.
function words(ctx, { title, meta }, { x, y, width, height, sizes, metaLines = 1 }) {
  const smallFor = (size) => Math.round(Math.min(size * 0.62, sizes[0] * 0.46));
  const under = (size) => (meta ? smallFor(size) * (0.3 + 1.25 * metaLines) : 0);
  const room = (size) => Math.min(3, Math.floor((height - under(size)) / (size * 1.14)));
  const { size, lines } = fitTitle(ctx, title, width, sizes, 800, room);
  const step = size * 1.14;
  const small = smallFor(size);
  ctx.font = font(600, small);
  const said = wrap(meta, width, metaLines, (s) => ctx.measureText(s).width);
  const block = lines.length * step + (said.length ? small * (0.3 + 1.25 * said.length) : 0);
  const top = y + (height - block) / 2;
  ctx.fillStyle = VFD;
  said.forEach((line, i) => ctx.fillText(line, x, top + lines.length * step + small * (1.12 + 1.25 * i)));
  ctx.fillStyle = PALE;
  ctx.font = font(800, size);
  lines.forEach((line, i) => ctx.fillText(line, x, top + size * 0.9 + i * step));
}

// `aspect` is the display's width over its height. Wide ones put the words
// beside the cover; nearly square ones put them under it.
export function paintPicture(canvas, { image, title, meta, playing, empty, time }, aspect) {
  const w = Math.round(Math.sqrt(PICTURE * aspect));
  const h = Math.round(w / aspect);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#010607';
  ctx.fillRect(0, 0, w, h);

  const under = aspect < 1.45;
  const unit = under ? w / 720 : h / 440;
  const m = 34 * unit;
  if (empty) {
    words(ctx, { title, meta }, { x: m * 1.4, y: 0, width: w - m * 2.8, height: h, sizes: [78, 64, 50, 40].map((v) => v * unit), metaLines: 2 });
    return;
  }

  // The cover, in a thin lit frame.
  const art = image ? (under ? Math.min(h * 0.54, w - 2 * m) : h - 2 * m) : 0;
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, m, m, art, art);
    ctx.strokeStyle = VFD;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2 * unit;
    ctx.strokeRect(m - 5 * unit, m - 5 * unit, art + 10 * unit, art + 10 * unit);
    ctx.globalAlpha = 1;
  }

  if (under) {
    // Tall: cover and clock on top, the words across the width, the bar below.
    const x = image ? m + art + 30 * unit : m;
    const free = w - m - x;
    const label = 27 * unit;
    deckState(ctx, playing, x, m + label * 0.85, label);
    if (time) {
      const big = Math.min(92 * unit, (free / segmentsWidth(time.elapsed, 1)) * 0.96);
      segments(ctx, time.elapsed, x, m + label * 2.1, big, VFD);
      segments(ctx, time.total, x, m + label * 2.1 + big + 26 * unit, big * 0.46, AMBER);
      progressBar(ctx, m, h - m - 18 * unit, w - 2 * m, 18 * unit, time.done);
    }
    const y = (image ? m + art : m + label * 2.1 + (time ? 150 * unit : 0)) + 24 * unit;
    words(ctx, { title, meta }, { x: m, y, width: w - 2 * m, height: h - m - 34 * unit - y, sizes: [78, 66, 56, 46].map((v) => v * unit) });
    return;
  }

  // Wide: everything in a column beside the cover.
  const x = image ? m + art + 40 * unit : m * 1.3;
  const width = w - m - x;
  const label = 28 * unit;
  deckState(ctx, playing, x, m + label * 0.85, label);
  let floor = h - m;
  if (time) {
    const tall = 34 * unit;
    const from = segments(ctx, time.elapsed, x, h - m - tall, tall, VFD) + 20 * unit;
    const to = w - m - segmentsWidth(time.total, tall) - 4 * unit;
    segments(ctx, time.total, to, h - m - tall, tall, AMBER);
    progressBar(ctx, from, h - m - tall * 0.76, to - from - 18 * unit, tall * 0.52, time.done);
    floor -= tall + 14 * unit;
  }
  const y = m + label * 1.6;
  words(ctx, { title, meta }, { x, y, width, height: floor - y, sizes: [76, 66, 56, 47].map((v) => v * unit) });
}

// The light the picture throws into the cabin, in linear 0..1.
export function lightOf(canvas) {
  const ctx = new OffscreenCanvas(8, 8).getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, 8, 8);
  const { data } = ctx.getImageData(0, 0, 8, 8);
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += (data[i + k] / 255) ** 2.2;
  const mean = sum.map((v) => v / (data.length / 4));
  const grey = (mean[0] + mean[1] + mean[2]) / 3;
  return mean.map((v) => Math.max(0.01, (grey + (v - grey) * 1.5) * 1.8));
}

// ── Dials: a vacuum-fluorescent cluster ─────────────────────────────────────

export const DIALS = { w: 800, h: 256 };
const VFD = '#5cffd2';
const AMBER = '#ffb03a';
const REDLINE = '#ff3b2e';
const DIM = 'rgb(92 255 210 / 0.07)';

const SEGMENTS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];

function digit(ctx, n, x, y, w, h, colour) {
  const t = w * 0.17;
  const mid = h / 2;
  const bar = (x0, y0, x1, y1) => {
    const flat = y0 === y1;
    const [k, g] = [t / 2, t * 0.12];
    ctx.beginPath();
    if (flat) {
      ctx.moveTo(x0 + g, y0);
      ctx.lineTo(x0 + g + k, y0 - k);
      ctx.lineTo(x1 - g - k, y0 - k);
      ctx.lineTo(x1 - g, y0);
      ctx.lineTo(x1 - g - k, y0 + k);
      ctx.lineTo(x0 + g + k, y0 + k);
    } else {
      ctx.moveTo(x0, y0 + g);
      ctx.lineTo(x0 + k, y0 + g + k);
      ctx.lineTo(x0 + k, y1 - g - k);
      ctx.lineTo(x0, y1 - g);
      ctx.lineTo(x0 - k, y1 - g - k);
      ctx.lineTo(x0 - k, y0 + g + k);
    }
    ctx.fill();
  };
  const lines = {
    a: [0, 0, w, 0], b: [w, 0, w, mid], c: [w, mid, w, h], d: [0, h, w, h],
    e: [0, mid, 0, h], f: [0, 0, 0, mid], g: [0, mid, w, mid],
  };
  ctx.save();
  ctx.transform(1, 0, -0.1, 1, x + h * 0.1, y);
  for (const [name, line] of Object.entries(lines)) {
    ctx.fillStyle = SEGMENTS[n]?.includes(name) ? colour : DIM;
    bar(...line);
  }
  ctx.restore();
}

// `speed` in km/h, `revs` and `fuel` 0..1.
export function paintDials(canvas, { speed, revs, clock, fuel }) {
  const { w, h } = DIALS;
  if (canvas.width !== w) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#010405';
  ctx.fillRect(0, 0, w, h);

  // Revs climb along a rising curve, red at the top.
  const bars = 38;
  for (let i = 0; i < bars; i++) {
    const t = i / (bars - 1);
    const x = 66 + t * 420;
    const tall = 26 + 92 * t ** 1.7;
    const base = 222 - 70 * t ** 2.2;
    const hot = t > 0.8;
    ctx.fillStyle = t <= revs ? (hot ? REDLINE : VFD) : hot ? 'rgb(255 59 46 / 0.14)' : DIM;
    ctx.fillRect(x, base - tall, 8, tall);
  }
  ctx.font = font(700, 19);
  ctx.fillStyle = VFD;
  for (let k = 0; k <= 8; k++) ctx.fillText(String(k), 64 + (k / 8) * 412, 246 - 66 * (k / 8) ** 2.2);

  const digits = String(Math.min(999, Math.max(0, Math.round(speed)))).padStart(3, ' ');
  for (let i = 0; i < 3; i++) digit(ctx, digits[i] === ' ' ? -1 : Number(digits[i]), 520 + i * 66, 74, 42, 88, VFD);
  ctx.font = font(700, 21);
  ctx.fillStyle = VFD;
  ctx.fillText('km/h', 664, 196);

  ctx.font = font(700, 30);
  ctx.fillStyle = AMBER;
  ctx.fillText(clock, 176, 78);
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i / 10 < fuel ? AMBER : 'rgb(255 176 58 / 0.12)';
    ctx.fillRect(530 + i * 12, 212, 9, 18);
  }
  ctx.font = font(700, 19);
  ctx.fillStyle = AMBER;
  ctx.fillText('E', 511, 228);
  ctx.fillText('F', 656, 228);
}

// ── The charm ───────────────────────────────────────────────────────────────

export function paintCharm(canvas) {
  const [w, h] = [376, 560];
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const gold = '#e9b64c';
  ctx.fillStyle = '#b3122b';
  ctx.fillRect(0, 0, w, h);
  // Seigaiha, the wave pattern of festival cloth.
  ctx.lineWidth = 3.2;
  const r = 34;
  for (let row = 0; row * r * 0.5 < h + r * 2; row++) {
    for (let x = (row % 2) * r; x < w + r * 2; x += r * 2) {
      const y = row * r * 0.5;
      ctx.fillStyle = row % 4 < 2 ? '#a50f27' : '#bd1831';
      ctx.beginPath();
      ctx.arc(x, y, r, Math.PI, 2 * Math.PI);
      ctx.fill();
      for (const k of [1, 0.68, 0.36]) {
        ctx.strokeStyle = k === 1 ? 'rgb(225 150 70 / 0.75)' : 'rgb(225 150 70 / 0.45)';
        ctx.beginPath();
        ctx.arc(x, y, r * k - 1.5, Math.PI, 2 * Math.PI);
        ctx.stroke();
      }
    }
  }
  // The embroidered panel with the words on it.
  ctx.fillStyle = '#f4ead2';
  ctx.strokeStyle = gold;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.roundRect(w / 2 - 66, 118, 132, 388, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#8d0f1f';
  ctx.font = font(900, 94);
  ctx.textAlign = 'center';
  [...'交通安全'].forEach((letter, i) => ctx.fillText(letter, w / 2, 208 + i * 93));
  ctx.fillStyle = gold;
  ctx.fillRect(0, h - 24, w, 10);
  ctx.fillRect(0, 60, w, 8);
}

// ── Signs and cars ──────────────────────────────────────────────────────────

export const PICTURES = 2048;
const TALL = ['ラーメン', 'カラオケ', '居酒屋', 'ホテル', '薬', '寿司', '深夜営業', '麻雀'];
const WIDE = ['パチンコ', '駐車場 24H', 'ボウリング', '銭湯'];

// Where each picture is in the atlas, as [u0, v0, u1, v1].
const at = (x, y, w, h) => [x, y, x + w, y + h].map((v) => v / PICTURES);
export const SPOTS = {
  tall: TALL.map((_, i) => at(i * 180 + 8, 8, 164, 624)),
  wide: WIDE.map((_, i) => at(i * 506 + 8, 648, 490, 180)),
  gantry: at(8, 848, 1400, 420),
  plate: at(8, 1290, 400, 200),
  patrol: at(800, 1290, 760, 560),
};
const box = ([u0, v0, u1, v1]) => [u0, v0, u1 - u0, v1 - v0].map((v) => v * PICTURES);

function neonText(ctx, text, x, y, colour, blur) {
  ctx.shadowColor = colour;
  ctx.shadowBlur = blur;
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = blur / 3;
  ctx.fillStyle = css(mixRgb([255, 255, 255], [255, 220, 240], 0.3));
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}

function paintSigns(ctx, palette) {
  const next = roll(5);
  const hues = [...palette, [255, 170, 60], [255, 70, 60], [120, 255, 190]];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  TALL.forEach((text, i) => {
    const [x, y, w, h] = box(SPOTS.tall[i]);
    const colour = hues[(i * 2 + 1) % hues.length];
    const boxed = i % 3 === 0;
    ctx.fillStyle = boxed ? css(colour) : 'rgb(10 6 18)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = css(boxed ? WHITE : colour, 0.9);
    ctx.lineWidth = 8;
    ctx.strokeRect(x + 9, y + 9, w - 18, h - 18);
    const letters = [...text];
    const size = Math.min(134, (h - 60) / letters.length);
    ctx.font = font(900, size * 0.94);
    letters.forEach((letter, k) => {
      const cy = y + h / 2 + (k - (letters.length - 1) / 2) * size;
      const turned = letter === 'ー'; // a long vowel runs down the sign
      ctx.save();
      ctx.translate(x + w / 2, cy);
      if (turned) ctx.rotate(Math.PI / 2);
      if (boxed) {
        ctx.fillStyle = '#fff';
        ctx.fillText(letter, 0, 0);
      } else neonText(ctx, letter, 0, 0, css(colour), 20);
      ctx.restore();
    });
  });
  WIDE.forEach((text, i) => {
    const [x, y, w, h] = box(SPOTS.wide[i]);
    const colour = hues[(i + 2) % hues.length];
    ctx.fillStyle = i % 2 ? css(mixRgb(colour, [0, 0, 0], 0.72)) : 'rgb(8 6 16)';
    ctx.fillRect(x, y, w, h);
    ctx.font = font(900, Math.min(120, (w - 60) / [...text].length));
    neonText(ctx, text, x + w / 2, y + h / 2 + 4, css(i % 2 ? WHITE : colour), i % 2 ? 0 : 18);
    ctx.fillStyle = css(colour);
    for (let k = 0; k < 24; k++) if (next() > 0.2) ctx.fillRect(x + 8 + k * 20, y + h - 14, 10, 6);
  });
  ctx.textBaseline = 'alphabetic';
}

// A green expressway sign that names the next song, as if it were the next exit.
export function paintGantry(ctx, { title, meta }) {
  const [x, y, w, h] = box(SPOTS.gantry);
  ctx.clearRect(x, y, w, h);
  ctx.fillStyle = '#0c6b43';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 26);
  ctx.fill();
  ctx.strokeStyle = '#f4fff8';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(x + 14, y + 14, w - 28, h - 28, 18);
  ctx.stroke();
  ctx.fillStyle = '#f4fff8';
  // Straight on.
  ctx.beginPath();
  ctx.moveTo(x + 130, y + 80);
  ctx.lineTo(x + 196, y + 176);
  ctx.lineTo(x + 152, y + 176);
  ctx.lineTo(x + 152, y + 340);
  ctx.lineTo(x + 108, y + 340);
  ctx.lineTo(x + 108, y + 176);
  ctx.lineTo(x + 64, y + 176);
  ctx.fill();
  ctx.textAlign = 'left';
  const width = w - 310;
  const { size, lines } = fitTitle(ctx, title, width, [150, 118, 96], 800, () => 2);
  const top = y + h / 2 - ((lines.length - 1) * size * 1.12 + (meta ? 70 : 0)) / 2;
  lines.forEach((line, i) => ctx.fillText(line, x + 250, top + size * 0.36 + i * size * 1.12));
  ctx.font = font(600, 56);
  const [said] = wrap(meta, width, 1, (s) => ctx.measureText(s).width);
  if (said) ctx.fillText(said, x + 250, top + size * 0.36 + (lines.length - 1) * size * 1.12 + 84);
}

// The number plate of the car ahead.
function paintPlate(ctx) {
  const [x, y, w, h] = box(SPOTS.plate);
  ctx.fillStyle = '#f0f3f0';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#1c6a48';
  ctx.lineWidth = 6;
  ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
  ctx.fillStyle = '#0f5c3a';
  ctx.textAlign = 'center';
  ctx.font = font(800, 50);
  ctx.fillText('湾岸 330', x + w / 2, y + 66);
  ctx.font = font(900, 108);
  ctx.fillText('86-34', x + w / 2 + 18, y + 170);
  ctx.font = font(700, 44);
  ctx.fillText('さ', x + 38, y + 150);
}

// A patrol car waiting on the shoulder, nose toward you: black, white and lit up.
function paintPatrol(ctx) {
  const [x, y] = box(SPOTS.patrol);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#040406';
  ctx.beginPath();
  ctx.roundRect(70, 420, 110, 130, 18);
  ctx.roundRect(580, 420, 110, 130, 18);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(206, 110);
  ctx.lineTo(554, 110);
  ctx.lineTo(630, 262);
  ctx.lineTo(130, 262);
  ctx.closePath();
  ctx.fillStyle = '#e6e8f2';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(224, 130);
  ctx.lineTo(536, 130);
  ctx.lineTo(598, 256);
  ctx.lineTo(162, 256);
  ctx.closePath();
  ctx.fillStyle = '#12131f';
  ctx.fill();
  ctx.fillStyle = '#eceef6';
  ctx.beginPath();
  ctx.roundRect(50, 252, 660, 110, [40, 40, 8, 8]);
  ctx.fill();
  ctx.fillStyle = '#15161f';
  ctx.beginPath();
  ctx.roundRect(42, 346, 676, 150, [6, 6, 34, 34]);
  ctx.fill();
  ctx.fillStyle = '#05050a';
  ctx.fillRect(240, 366, 280, 54);
  for (const cx of [140, 620]) {
    ctx.fillStyle = '#fff8e6';
    ctx.beginPath();
    ctx.roundRect(cx - 68, 360, 136, 58, 12);
    ctx.fill();
  }
  ctx.fillStyle = '#d7a63c';
  ctx.beginPath();
  ctx.arc(380, 318, 17, 0, 2 * Math.PI);
  ctx.fill();
  // The light bar.
  ctx.fillStyle = '#ff2030';
  ctx.beginPath();
  ctx.roundRect(206, 62, 168, 44, 14);
  ctx.fill();
  ctx.fillStyle = '#2048ff';
  ctx.beginPath();
  ctx.roundRect(386, 62, 168, 44, 14);
  ctx.fill();
  ctx.restore();
}

export function paintPictures(canvas, palette, song) {
  canvas.width = canvas.height = PICTURES;
  const ctx = canvas.getContext('2d');
  paintSigns(ctx, palette);
  paintGantry(ctx, song);
  paintPlate(ctx);
  paintPatrol(ctx);
}

// Fonts arrive per alphabet; canvases can only use what has been loaded.
export const loadFonts = (text) =>
  Promise.all([500, 600, 700, 800, 900].map((weight) => document.fonts.load(font(weight, 40), text))).catch(() => {});
export const SIGN_TEXT = [...TALL, ...WIDE, '交通安全湾岸さ再生一時停止0123456789km/hEF:-'].join('');
