// Skyline: a night city lit floor by floor. Each building answers to its own
// band, bass in the middle, and Tokyo Tower in the centre climbs with the kick.
import { mixRgb } from '../../../renderer/motion.js';
import { dusk } from '../../../renderer/palette.js';
import { WHITE, css } from '../../../renderer/paint.js';

const TOWER_LIGHT = [255, 122, 48];
const BEACON = [255, 60, 50];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
// The same city every time.
const hash = (n) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

// Buildings from the tower outward, as { side, x, width, height, across }: x and
// width in px, height as a share of the tallest, across 0 (centre) … 1 (edge).
export function buildings(w, unit) {
  const city = [];
  for (const side of [-1, 1]) {
    let reach = unit * 0.62;
    for (let i = 0; reach < w / 2; i++) {
      const seed = i * 2 + (side > 0 ? 1 : 0);
      if (i > 0) reach += Math.round(unit * 0.1 * hash(seed + 37));
      const width = Math.round(unit * (0.62 + 0.75 * hash(seed)));
      const across = clamp01((reach + width / 2) / (w / 2));
      const height = (0.4 + 0.34 * hash(seed + 91)) * (i % 5 === 2 ? 1.15 : 1);
      const left = side > 0 ? w / 2 + reach : w / 2 - reach - width;
      city.push({ side, x: Math.round(left), width, height: Math.min(0.94, height), across, seed });
      reach += width;
    }
  }
  return city;
}

function paintWindows(ctx, { x, width, height, seed }, h, maxH, floor) {
  const columns = Math.max(2, Math.round(width / (floor * 1.15)));
  const step = width / (columns + 0.6);
  const floors = Math.floor((height * maxH) / floor);
  const strips = hash(seed + 5) > 0.72; // some towers are glass bands, not windows
  for (let f = 0; f < floors - 1; f++) {
    const y = h - (f + 1) * floor + floor * 0.28;
    if (strips) {
      ctx.globalAlpha = 0.75;
      ctx.fillRect(x + step * 0.35, y, width - step * 0.7, floor * 0.36);
      continue;
    }
    for (let c = 0; c < columns; c++) {
      const on = hash(seed * 31 + f * 7.3 + c * 3.1);
      if (on < 0.16) continue;
      ctx.globalAlpha = 0.45 + 0.55 * on;
      ctx.fillRect(x + step * (0.45 + c), y, step * 0.62, floor * 0.5);
    }
  }
  ctx.globalAlpha = 1;
}

// Half the tower's width at a height of 0 (ground) … 1 (tip), in units of its height.
const towerHalf = (t) => (t > 0.8 ? 0.006 : 0.013 + 0.17 * (1 - t / 0.8) ** 2.1);

function paintTower(canvas, w, h, maxH) {
  const ctx = canvas.getContext('2d');
  canvas.width = Math.max(2, Math.ceil(maxH * 0.42));
  canvas.height = h;
  const mid = canvas.width / 2;
  const at = (t, side) => [mid + side * towerHalf(t) * maxH, h - t * maxH];
  const line = Math.max(1, maxH * 0.008);
  ctx.strokeStyle = css(TOWER_LIGHT);
  ctx.lineWidth = line;
  ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let t = 0; t <= 0.8; t += 0.04) ctx.lineTo(...at(t, side));
    ctx.stroke();
  }
  ctx.lineWidth = line * 0.6;
  ctx.beginPath();
  let t = 0.1;
  let flip = 1;
  while (t < 0.78) {
    const next = t + 0.035 + towerHalf(t) * 0.35;
    ctx.moveTo(...at(t, -1));
    ctx.lineTo(...at(t, 1));
    ctx.moveTo(...at(t, flip));
    ctx.lineTo(...at(next, -flip));
    ctx.moveTo(...at(t, -flip));
    ctx.lineTo(...at(next, flip));
    flip = -flip;
    t = next;
  }
  ctx.stroke();
  ctx.lineWidth = line * 1.1;
  ctx.beginPath();
  ctx.moveTo(mid, h - 0.78 * maxH);
  ctx.lineTo(mid, h - maxH);
  ctx.stroke();
  // The two observation decks.
  ctx.fillStyle = css(mixRgb(TOWER_LIGHT, WHITE, 0.65));
  for (const [deck, half, tall] of [[0.42, 0.062, 0.04], [0.68, 0.028, 0.026]]) {
    ctx.fillRect(mid - half * maxH, h - (deck + tall) * maxH, 2 * half * maxH, tall * maxH);
  }
}

let built = { key: '' };

function cityFor({ w, h, maxH, dpr }) {
  const key = `${w} ${h} ${Math.round(maxH)} ${dpr}`;
  if (built.key === key) return built;
  const unit = Math.max(16 * dpr, maxH * 0.115);
  const floor = Math.max(3 * dpr, Math.round(maxH / 52));
  const city = buildings(w, unit);
  const windows = new OffscreenCanvas(w, h);
  const ctx = windows.getContext('2d');
  ctx.fillStyle = '#fff';
  for (const building of city) paintWindows(ctx, building, h, maxH, floor);
  const tower = new OffscreenCanvas(1, 1);
  paintTower(tower, w, h, maxH);
  const behind = buildings(w, unit * 1.35).map((b) => ({ ...b, x: b.x + unit * 0.5, height: b.height * 1.08 }));
  built = { key, city, behind, windows, tower, floor };
  return built;
}

const bandAt = (values, across) => {
  const at = clamp01(across) * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(at));
  return values[i] + (values[i + 1] - values[i]) * (at - i);
};

// How loud it is `across` the city, 0 (centre) … 1 (edge). Treble gets a lift.
const levelAt = (values, across) => clamp01(bandAt(values, across) * (1.05 + 0.75 * across));

// How far up a building the music starts, in px: about where the roofs beside
// the road end (roadside.js), which climb toward the window's edges.
export const roofline = (w, { x, width, height }, maxH) =>
  Math.min(0.5 * height * maxH, 0.2 * Math.abs(x + width / 2 - w / 2));

export default {
  bandsPerChannel: 48,

  draw(ctx, view) {
    const { w, h, maxH, left, right, colors, presence, dpr } = view;
    const [c1, c2, c3] = colors;
    const { city, behind, windows, tower, floor } = cityFor(view);
    ctx.clearRect(0, 0, w, h);

    // A few windows are always on; the music switches on the rest from the rooftops up.
    ctx.globalAlpha = 0.13;
    ctx.drawImage(windows, 0, 0);
    ctx.globalAlpha = presence;
    const tops = [];
    for (const building of city) {
      const { side, x, width, height, across } = building;
      const level = levelAt(side < 0 ? left : right, across);
      const from = roofline(w, building, maxH) * Math.min(1, level * 12);
      const lit = Math.min(Math.round((from + level * (height * maxH - from)) / floor), Math.floor((height * maxH) / floor) - 1) * floor;
      if (lit <= 0) continue;
      ctx.drawImage(windows, x, h - lit, width, lit, x, h - lit, width, lit);
      tops.push([x, h - lit, width]);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-in';
    const light = ctx.createLinearGradient(0, h, 0, h - maxH * 0.85);
    light.addColorStop(0, css(mixRgb(c1, WHITE, 0.2)));
    light.addColorStop(0.4, css(mixRgb(c2, WHITE, 0.12)));
    light.addColorStop(0.8, css(c3));
    light.addColorStop(1, css(mixRgb(c3, WHITE, 0.4)));
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = css(mixRgb(c3, WHITE, 0.55), 0.85 * presence);
    for (const [x, y, width] of tops) ctx.fillRect(x, y, width, Math.max(1, dpr));

    // Aircraft warning lights on the tall ones, breathing slowly.
    const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(performance.now() / 900));
    ctx.fillStyle = css(BEACON, pulse);
    for (const { x, width, height } of city) {
      if (height > 0.5) ctx.fillRect(x + width / 2 - dpr, h - height * maxH - 3 * dpr, 2 * dpr, 2 * dpr);
    }

    // The buildings themselves, behind their own windows.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = css(dusk(c1, 0.15, 0.06));
    ctx.beginPath();
    for (const { x, width, height } of city) ctx.rect(x, h - height * maxH, width, height * maxH);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    const kick = clamp01((left[0] + left[1] + left[2] + right[0] + right[1] + right[2]) / 5);
    const tx = Math.round(w / 2 - tower.width / 2);
    ctx.globalAlpha = 0.34;
    ctx.drawImage(tower, tx, 0);
    ctx.globalAlpha = presence;
    const climb = Math.round(Math.max(1, kick * maxH));
    ctx.drawImage(tower, 0, h - climb, tower.width, climb, tx, h - climb, tower.width, climb);
    ctx.globalAlpha = 1;

    // A farther row in the haze.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = css(dusk(c1, 0.24, 0.1), 0.8);
    ctx.beginPath();
    for (const { x, width, height } of behind) ctx.rect(x, h - height * maxH, width, height * maxH);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  },

  // The city is opaque, so its glow is itself, blurred.
  drawGlow(glow, view, gw, gh) {
    glow.drawImage(view.canvas, 0, 0, gw, gh);
  },
};
