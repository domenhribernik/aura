// Draws the cat: a round brown tabby, the only cartoon in the picture. Lengths are in
// cats (half its width), from under its belly, up is minus. It is drawn around
// `facing`, from -1 (left) to 1 (right), so that it turns its head and not like a page.
import { INK } from './shades.js';
import { LEG, TAIL } from './body.js';

const FUR = '#b5927a';
const DARK = '#86654f';
const EAR = '#d9b3a3';
const TONGUE = '#b8675f';
const LINE = 0.052;
const HEAD = 1.4; // how high it is at the head, and at the back
const BACK = 1.22;
const HIPS = [-0.6, -0.3, 0.34, 0.64];

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

const ellipse = (ctx, x, y, rx, ry, turn = 0) => {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, Math.PI * 2);
};

// One soft shape, head and all, like a loaf. left, right: how high each side is.
function bodyPath(left, right, shift) {
  const p = new Path2D();
  p.moveTo(-0.6, 0);
  p.bezierCurveTo(-0.99, 0, -1.17, -0.26, -1.15, -0.62);
  p.bezierCurveTo(-1.12, -left + 0.24, -0.88 + shift, -left, -0.46 + shift, -left);
  p.bezierCurveTo(-0.12 + shift, -left, 0.12 + shift, -right, 0.46 + shift, -right);
  p.bezierCurveTo(0.88 + shift, -right, 1.12, -right + 0.24, 1.15, -0.62);
  p.bezierCurveTo(1.17, -0.26, 0.99, 0, 0.6, 0);
  p.closePath();
  return p;
}

// An ear at x, y, tipped outward. back: 0 up, 1 flat.
function earPath(x, y, side, back, size = 1) {
  const turn = side * (0.16 + 0.75 * back);
  const high = (0.37 - 0.1 * clamp(back, 0, 1)) * size;
  const half = 0.2 * size;
  const at = (dx, dy) => [x + dx * Math.cos(turn) - dy * Math.sin(turn), y + dx * Math.sin(turn) + dy * Math.cos(turn)];
  const p = new Path2D();
  p.moveTo(...at(-half, 0.14));
  p.quadraticCurveTo(...at(-half * 0.85, -high * 0.5), ...at(-0.035 * size, -high));
  p.quadraticCurveTo(...at(0, -high - 0.03 * size), ...at(0.035 * size, -high));
  p.quadraticCurveTo(...at(half * 0.85, -high * 0.5), ...at(half, 0.14));
  p.closePath();
  return p;
}

// The tail's spine, from the side it is not looking to.
function tailLine(bends, raise, facing) {
  const side = -facing;
  const points = [];
  let x = side * 0.9;
  let y = -0.3;
  let angle = 0.18 + 0.75 * raise;
  for (let i = 0; i <= TAIL; i++) {
    points.push([x, y]);
    angle += bends[Math.min(TAIL - 1, i)];
    x += Math.cos(angle) * 0.085 * side;
    y -= Math.sin(angle) * 0.085;
  }
  return points;
}

function along(ctx, points, from = 0, to = points.length - 1) {
  ctx.beginPath();
  ctx.moveTo(...points[from]);
  for (let i = from + 1; i < to; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.lineTo(...points[to]);
}

function drawEye(ctx, side, face, look) {
  ctx.fillStyle = ctx.strokeStyle = INK;
  ctx.lineWidth = LINE * 1.15;
  if (face.squeeze > 0.5) {
    ctx.beginPath();
    ctx.moveTo(side * 0.085, -0.085);
    ctx.lineTo(-side * 0.065, 0);
    ctx.lineTo(side * 0.085, 0.085);
    ctx.stroke();
    return;
  }
  if (face.open < 0.22) {
    const bow = 0.075 * face.curl;
    ctx.beginPath();
    ctx.moveTo(-0.1, bow * 0.5);
    ctx.quadraticCurveTo(0, -bow * 1.4, 0.1, bow * 0.5);
    ctx.stroke();
    return;
  }
  const rx = mix(0.078, 0.128, face.white);
  const ry = mix(0.104, 0.14, face.white) * face.open;
  const lid = -ry + 2 * ry * face.droop;
  ctx.save();
  if (face.droop > 0.02) {
    // The lid, tilted when it is cross.
    const tilt = side * face.slant * 0.1;
    ctx.beginPath();
    ctx.moveTo(-0.2, lid + tilt);
    ctx.lineTo(0.2, lid - tilt);
    ctx.lineTo(0.2, 0.3);
    ctx.lineTo(-0.2, 0.3);
    ctx.clip();
  }
  if (face.white > 0.05) {
    ellipse(ctx, 0, 0, rx, ry);
    ctx.fillStyle = '#fffaf3';
    ctx.fill();
    ctx.lineWidth = LINE * 0.85;
    ctx.stroke();
    ctx.fillStyle = INK;
    const pupil = mix(1, 0.42, face.white);
    ellipse(ctx, look.x * 0.055, -look.y * 0.035, rx * pupil, ry * pupil);
    ctx.fill();
  } else {
    const x = look.x * 0.035;
    const y = -look.y * 0.02;
    ellipse(ctx, x, y, rx, ry);
    ctx.fill();
    ellipse(ctx, x + 0.024, y - ry * 0.4, 0.022, 0.026 * face.open);
    ctx.fillStyle = '#fffaf3';
    ctx.fill();
  }
  ctx.restore();
  if (face.droop > 0.02) {
    const tilt = side * face.slant * 0.1;
    ctx.globalAlpha = clamp(face.droop * 4, 0, 1);
    ctx.beginPath();
    ctx.moveTo(-0.125, lid + tilt * 0.62);
    ctx.lineTo(0.125, lid - tilt * 0.62);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawMouth(ctx, { smile, gape }) {
  if (gape > 0.08) {
    ellipse(ctx, 0, 0.035 + 0.04 * gape, 0.035 + 0.03 * gape, 0.085 * gape);
    ctx.fillStyle = TONGUE;
    ctx.fill();
    ctx.lineWidth = LINE * 0.8;
    ctx.stroke();
    if (gape > 0.4) return;
  }
  // Two little bows; when it is unhappy they are one, the other way up.
  const dip = mix(-0.02, 0.085, (smile + 1) / 2);
  const middle = mix(-0.05, 0, (smile + 1) / 2);
  ctx.lineWidth = LINE * 0.9;
  ctx.beginPath();
  ctx.moveTo(-0.11, 0);
  ctx.quadraticCurveTo(-0.06, dip, 0, middle);
  ctx.quadraticCurveTo(0.06, dip, 0.11, 0);
  ctx.stroke();
}

// cat: from body.js. face: from face.js. look: { x, y }. s: device px to one cat.
// toX, toY: from the cat's places to the canvas.
export function paintCat(ctx, { body, face, look, breath, raise, puff, s, toX, toY }) {
  const flat = body.squash + breath;
  const facing = body.facing;
  const wide = 1 + flat * 0.65;
  const high = 1 - flat;
  const turn = -body.tilt;

  // Its shadow on the curve: what puts it there.
  const gap = Math.max(0, body.y - body.feet.reduce((sum, foot) => sum + foot.y, 0) / 4);
  if (!body.airborne) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop'; // only where there is a curve to fall on
    ctx.translate(toX(body.x), toY(body.y - gap) + 0.04 * s);
    ctx.rotate(turn);
    ellipse(ctx, 0, 0, 1.02 * s, 0.13 * s);
    ctx.fillStyle = 'rgb(74 58 48 / 0.13)';
    ctx.fill();
    ctx.restore();
  }

  // Where the feet are, seen from the body.
  const feet = body.feet.map((foot) => {
    const dx = foot.x - body.x;
    const dy = body.y - foot.y;
    return [(dx * Math.cos(turn) + dy * Math.sin(turn)) / wide, (dy * Math.cos(turn) - dx * Math.sin(turn)) / high];
  });

  ctx.save();
  ctx.translate(toX(body.x), toY(body.y));
  ctx.rotate(turn);
  ctx.scale(s * wide, s * high);
  ctx.lineCap = ctx.lineJoin = 'round';

  const { x: hx, y: hy } = body.head;
  const looksLeft = (1 - facing) / 2;
  const left = mix(BACK, HEAD, looksLeft) + hy * looksLeft;
  const right = mix(HEAD, BACK, looksLeft) + hy * (1 - looksLeft);
  const shape = bodyPath(left, right, hx * 0.5);
  const head = facing * 0.42 + hx;
  const top = (x) => {
    const base = x < 0 ? mix((left + right) / 2, left, clamp(-x / 0.46, 0, 1)) : mix((left + right) / 2, right, clamp(x / 0.46, 0, 1));
    return -base + 0.34 * clamp((Math.abs(x) - 0.52) / 0.5, 0, 1) ** 1.5;
  };
  const ears = [-1, 1].map((side) => {
    const x = head + side * 0.4;
    return { x, y: top(x) + 0.03, side };
  });
  const tail = tailLine(body.tail, raise, facing);
  const thick = 0.17 + 0.075 * puff;
  const standing = 1 - body.lying;
  const legs = feet.map(([x, y], i) => {
    const p = new Path2D();
    p.moveTo(HIPS[i], -0.12);
    p.lineTo(mix(HIPS[i], clamp(x, HIPS[i] - 0.3, HIPS[i] + 0.3), standing), clamp(y, -0.02, LEG * 1.9) * standing - mix(0.14, 0.07, standing));
    return p;
  });

  // Every part in ink, then every part in fur: what is left of the ink is one outline.
  ctx.strokeStyle = INK;
  along(ctx, tail);
  ctx.lineWidth = thick + 2 * LINE;
  ctx.stroke();
  ctx.lineWidth = 2 * LINE;
  for (const { x, y, side } of ears) ctx.stroke(earPath(x, y, side, body.ears));
  ctx.stroke(shape);
  ctx.lineWidth = 0.18 + 2 * LINE;
  for (const p of legs) ctx.stroke(p);

  ctx.strokeStyle = FUR;
  along(ctx, tail);
  ctx.lineWidth = thick;
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = DARK;
  for (const i of [3, 5, 7]) {
    along(ctx, tail, i, i + 1);
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = FUR;
  ctx.lineWidth = 0.18;
  for (const p of legs) ctx.stroke(p);
  ctx.fillStyle = FUR;
  for (const { x, y, side } of ears) ctx.fill(earPath(x, y, side, body.ears));
  ctx.fillStyle = EAR;
  for (const { x, y, side } of ears) ctx.fill(earPath(x, y - 0.02, side, body.ears, 0.5));
  ctx.fillStyle = FUR;
  ctx.fill(shape);

  // The tabby's stripes: three on its forehead, two over its back.
  ctx.save();
  ctx.clip(shape);
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 0.085;
  for (const [at, long] of [[-0.15, 0.15], [0, 0.23], [0.15, 0.15]]) {
    const x = head + at;
    ctx.beginPath();
    ctx.moveTo(x, top(x) - 0.05);
    ctx.lineTo(x * 0.98 + head * 0.02, top(x) + long);
    ctx.stroke();
  }
  ctx.lineWidth = 0.13;
  for (const [at, long] of [[0.42, 0.27], [0.74, 0.3]]) {
    const x = -facing * at;
    ctx.beginPath();
    ctx.moveTo(x * 1.06, top(x) - 0.08);
    ctx.quadraticCurveTo(x * 1.04, top(x) + long * 0.5, x * 0.97, top(x) + long);
    ctx.stroke();
  }
  ctx.restore();

  ctx.translate(head, -0.74 - hy);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 0.3, 0);
    drawEye(ctx, side, face, look);
    ctx.restore();
  }
  ctx.strokeStyle = INK;
  ctx.save();
  ctx.translate(0, 0.1);
  drawMouth(ctx, face);
  ctx.restore();
  ctx.lineWidth = LINE * 0.62;
  ctx.beginPath();
  const twitch = 0.05 * clamp(body.ears, 0, 1);
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 0.53, 0.035);
    ctx.lineTo(side * 0.8, 0.0 + twitch);
    ctx.moveTo(side * 0.53, 0.11);
    ctx.lineTo(side * 0.79, 0.13 + twitch);
  }
  ctx.stroke();
  ctx.restore();
}

// A z, rising from a sleeping cat. age: 0 to 1.
export function paintZ(ctx, x, y, size, age) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.12 * Math.sin(age * 7));
  ctx.globalAlpha = 0.55 * Math.sin(Math.PI * Math.min(1, age)) ** 0.7;
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * 0.36;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-size, -size);
  ctx.lineTo(size, -size);
  ctx.lineTo(-size, size);
  ctx.lineTo(size, size);
  ctx.stroke();
  ctx.restore();
}
