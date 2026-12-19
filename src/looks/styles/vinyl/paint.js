// The record player's pictures: the table, the record and the arm. Each is
// painted once and then only moved, so a frame costs next to nothing.
// The light is one lamp at the top left; it stays put while the record turns.
import { tone } from '../../../renderer/palette.js';
import { css } from '../../../renderer/paint.js';
import { ARM, LABEL, PLATTER } from './deck.js';

const TAU = 2 * Math.PI;
const LAMP = -0.75 * Math.PI; // where the light comes from

const ring = (ctx, r, width, style) => {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.stroke();
};
const disc = (ctx, r, style) => {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = style;
  ctx.fill();
};

// Light on a turned or grooved disc: bright where it faces the lamp, and again
// straight across. `stops` are [angle from the lamp, alpha].
function sheen(ctx, stops, colour) {
  const g = ctx.createConicGradient(LAMP, 0, 0);
  for (const [at, alpha] of stops) g.addColorStop(at, css(colour, alpha));
  return g;
}

// A matte surface in the song's colour. Never lighter than L 0.5, so white
// words stay legible on it.
export const tableTones = ([c1]) => ({
  lit: tone(c1, { L: 0.5, C: 0.062 }),
  flat: tone(c1, { L: 0.4, C: 0.056 }),
  far: tone(c1, { L: 0.27, C: 0.044 }),
});

export function paintTable(canvas, palette) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d');
  const { lit, flat, far } = tableTones(palette);
  const g = ctx.createRadialGradient(w * 0.24, h * 0.02, 0, w * 0.24, h * 0.02, Math.hypot(w * 0.8, h));
  g.addColorStop(0, css(lit));
  g.addColorStop(0.45, css(flat));
  g.addColorStop(1, css(far));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // A fine grain: it makes the surface matte and keeps the gradient from banding.
  const side = 192;
  const tile = new OffscreenCanvas(side, side);
  const grain = tile.getContext('2d');
  const noise = grain.createImageData(side, side);
  for (let i = 0; i < noise.data.length; i += 4) {
    noise.data.fill(Math.random() < 0.5 ? 0 : 255, i, i + 3);
    noise.data[i + 3] = Math.random() * 6;
  }
  grain.putImageData(noise, 0, 0);
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(0, 0, w, h);
}

// What the record lies on: a rim of brushed metal around a dark mat.
export function paintPlatter(canvas, scale) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  disc(ctx, PLATTER, 'rgb(112 112 116)');
  disc(ctx, PLATTER, sheen(ctx, [[0, 0.75], [0.14, 0.2], [0.3, 0.05], [0.5, 0.5], [0.7, 0.05], [0.86, 0.2], [1, 0.75]], [255, 255, 255]));
  disc(ctx, 1.012, 'rgb(30 30 33)');
  for (let r = 0.2; r < 1; r += 0.1) ring(ctx, r, 0.008, 'rgb(255 255 255 / 0.045)');
  disc(ctx, 0.022, 'rgb(190 190 194)');
}

// Grooves, in as many bands as a side has songs.
export function paintVinyl(canvas, scale, palette) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  const black = tone(palette[0], { L: 0.17, C: 0.012 });
  disc(ctx, 1, css(black));

  const gaps = [0.6, 0.71, 0.83].map((r) => r + (Math.random() - 0.5) * 0.07);
  const pitch = Math.max(0.0065, 1.9 / scale);
  for (let r = LABEL + 0.06; r < 0.97; r += pitch) {
    if (gaps.some((gap) => Math.abs(gap - r) < 0.0065)) continue;
    ring(ctx, r, pitch * 0.5, `rgb(255 255 255 / ${0.025 + 0.04 * Math.random()})`);
  }

  // Grooves catch light in two opposite fans, a narrow bright one in a wide soft one.
  const light = tone(palette[0], { L: 0.93, C: 0.03 });
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 0.985, 0, TAU);
  ctx.arc(0, 0, LABEL, 0, TAU, true);
  ctx.clip();
  const fan = [[0, 0.34], [0.025, 0.2], [0.07, 0.07], [0.16, 0]];
  const fans = [
    ...fan,
    ...fan.slice(1).reverse().map(([at, a]) => [0.5 - at, a * 0.8]),
    [0.5, 0.27],
    ...fan.slice(1).map(([at, a]) => [0.5 + at, a * 0.8]),
    ...fan.slice(1).reverse().map(([at, a]) => [1 - at, a]),
    [1, 0.34],
  ];
  disc(ctx, 1, sheen(ctx, fans, light));
  ctx.restore();
  ring(ctx, 0.992, 0.008, sheen(ctx, [[0, 0.6], [0.2, 0.1], [0.5, 0.35], [0.8, 0.1], [1, 0.6]], [255, 255, 255]));
}

// The label: the cover, cut round. Without one, plain paper in the song's colours.
export function paintLabel(canvas, scale, image, palette) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, LABEL, 0, TAU);
  ctx.clip();
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      -LABEL,
      -LABEL,
      2 * LABEL,
      2 * LABEL,
    );
  } else {
    const [c1, c2] = palette;
    disc(ctx, LABEL, css(tone(c1, { L: 0.74, C: 0.11 })));
    // Half in another colour, so it can be seen to turn.
    ctx.fillStyle = css(tone(c2, { L: 0.62, C: 0.12 }));
    ctx.fillRect(-LABEL, 0, 2 * LABEL, LABEL);
  }
  ctx.restore();
  ring(ctx, LABEL, 0.006, 'rgb(0 0 0 / 0.5)');
  ring(ctx, 0.15, 0.004, 'rgb(0 0 0 / 0.14)'); // where the press held it
  disc(ctx, 0.024, 'rgb(16 16 18)');
  disc(ctx, 0.016, 'rgb(205 205 210)');
}

// A soft round shadow, stretched to size by style.css.
export function paintShadow(canvas) {
  const s = (canvas.width = canvas.height = 256);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgb(0 0 0 / 0.6)');
  g.addColorStop(0.35, 'rgb(0 0 0 / 0.36)');
  g.addColorStop(0.7, 'rgb(0 0 0 / 0.1)');
  g.addColorStop(1, 'rgb(0 0 0 / 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
}

// The arm's canvas, around its pivot: it points along +x, the record is on its +y side.
export const ARM_BOX = { left: 0.42, right: ARM + 0.14, half: 0.2 };
const HEAD = { length: 0.2, turn: 0.38 };

function armParts(ctx, fill) {
  const { length, turn } = HEAD;
  const neck = [ARM - length * Math.cos(turn), -length * Math.sin(turn)];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The tube, with one bend before the head.
  ctx.beginPath();
  ctx.moveTo(-0.3, 0);
  ctx.lineTo(neck[0] - 0.3, neck[1] * 0.75);
  ctx.quadraticCurveTo(neck[0] - 0.1, neck[1] * 1.15, ...neck);
  ctx.lineWidth = 0.036;
  ctx.strokeStyle = fill.tube;
  ctx.stroke();
  if (fill.shine) {
    ctx.lineWidth = 0.011;
    ctx.strokeStyle = fill.shine;
    ctx.stroke();
  }
  // Counterweight.
  ctx.fillStyle = fill.weight;
  ctx.beginPath();
  ctx.roundRect(-0.36, -0.062, 0.17, 0.124, 0.02);
  ctx.fill();
  // Headshell, turned in toward the groove; its tip is the needle.
  ctx.save();
  ctx.translate(...neck);
  ctx.rotate(turn);
  ctx.fillStyle = fill.head;
  ctx.beginPath();
  ctx.roundRect(-0.02, -0.042, length + 0.045, 0.084, 0.018);
  ctx.fill();
  if (fill.mark) {
    ctx.fillStyle = fill.mark;
    ctx.fillRect(length - 0.012, -0.042, 0.009, 0.084);
  }
  ctx.restore();
}

const onArm = (canvas, scale) => {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, ARM_BOX.left * scale, ARM_BOX.half * scale);
  return ctx;
};

export function paintArm(canvas, scale, palette) {
  armParts(onArm(canvas, scale), {
    tube: 'rgb(176 176 180)',
    shine: 'rgb(244 244 246)',
    weight: 'rgb(38 38 41)',
    head: 'rgb(38 38 41)',
    mark: css(palette[0]),
  });
}

export function paintArmShadow(canvas, scale) {
  const ctx = onArm(canvas, scale);
  ctx.filter = `blur(${0.016 * scale}px)`;
  armParts(ctx, { tube: '#000', weight: '#000', head: '#000' });
  ctx.filter = 'none';
}

// The post the arm turns on, and the cap that covers the joint.
export function paintPost(canvas, scale) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  disc(ctx, 0.15, 'rgb(36 36 39)');
  ring(ctx, 0.146, 0.008, sheen(ctx, [[0, 0.5], [0.25, 0.08], [0.5, 0.22], [0.75, 0.08], [1, 0.5]], [255, 255, 255]));
}

export function paintCap(canvas, scale) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  disc(ctx, 0.066, 'rgb(150 150 154)');
  disc(ctx, 0.066, sheen(ctx, [[0, 0.8], [0.25, 0.1], [0.5, 0.45], [0.75, 0.1], [1, 0.8]], [255, 255, 255]));
}
