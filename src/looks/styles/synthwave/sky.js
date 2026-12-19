// The synthwave sky and ground, painted once per song or resize, and the stars,
// which are drawn every frame.
import { dusk, tone } from '../../../renderer/palette.js';
import { mixRgb } from '../../../renderer/motion.js';
import { css } from '../../../renderer/paint.js';
import { sunlight } from './sun.js';

// Repeatable 0..1 noise, so the stars stay put across resizes.
function* noise(seed) {
  let s = seed;
  for (;;) {
    s = (s * 1664525 + 1013904223) >>> 0;
    yield s / 2 ** 32;
  }
}

let grain = null;
function grainPattern(ctx) {
  if (!grain) {
    grain = new OffscreenCanvas(128, 128);
    const g = grain.getContext('2d');
    const image = g.createImageData(128, 128);
    const random = noise(7);
    for (let i = 0; i < image.data.length; i += 4) {
      const v = random.next().value * 255;
      image.data.set([v, v, v, 9], i); // just enough to hide gradient banding
    }
    g.putImageData(image, 0, 0);
  }
  return ctx.createPattern(grain, 'repeat');
}

// `sun` is { x, y, r } in canvas px. Floor lines stand in for the landscape when
// the visualizer doesn't draw its own ground.
export function paintSky(canvas, palette, { horizon, sun, dpr, floorLines }) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d');
  const [c1] = palette;
  const { warm } = sunlight(palette);
  const line = Math.round(horizon * h);

  const sky = ctx.createLinearGradient(0, 0, 0, line);
  sky.addColorStop(0, css(dusk(c1, 0.13, 0.07)));
  sky.addColorStop(0.45, css(dusk(c1, 0.2, 0.12)));
  sky.addColorStop(0.78, css(mixRgb(dusk(c1, 0.3, 0.15), tone(c1, { L: 0.4, C: 0.18 }), 0.5)));
  sky.addColorStop(1, css(tone(c1, { L: 0.56, C: 0.2 })));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, line);

  // The air around the sun.
  ctx.globalCompositeOperation = 'screen';
  const air = ctx.createRadialGradient(sun.x, sun.y, sun.r * 0.6, sun.x, sun.y, sun.r * 3);
  air.addColorStop(0, css(tone(c1, { L: 0.55, C: 0.22 }), 0.55));
  air.addColorStop(0.35, css(tone(c1, { L: 0.4, C: 0.18 }), 0.28));
  air.addColorStop(1, css(dusk(c1, 0.3, 0.15), 0));
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, w, line);

  // Long thin clouds lying over the horizon.
  const random = noise(23);
  const next = () => random.next().value;
  for (let i = 0; i < 12; i++) {
    const x = next() * w;
    const y = line * (0.62 + 0.36 * next());
    const rx = w * (0.1 + 0.2 * next());
    const ry = line * (0.004 + 0.011 * next());
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const cloud = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    const colour = i % 3 === 0 ? warm : c1;
    cloud.addColorStop(0, css(colour, 0.3));
    cloud.addColorStop(1, css(colour, 0));
    ctx.fillStyle = cloud;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';

  const ground = ctx.createLinearGradient(0, line, 0, h);
  ground.addColorStop(0, css(dusk(c1, 0.22, 0.1)));
  ground.addColorStop(0.35, css(dusk(c1, 0.14, 0.06)));
  ground.addColorStop(1, css(dusk(c1, 0.09, 0.04)));
  ctx.fillStyle = ground;
  ctx.fillRect(0, line, w, h - line);

  if (floorLines) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, line, w, h - line);
    ctx.clip();
    ctx.beginPath();
    for (let z = 13; z >= 1; z -= 0.75) {
      const y = line + (h - line) / z;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    const gap = Math.max(w / 84, 13 * dpr);
    for (let k = -42; k <= 42; k++) {
      ctx.moveTo(w / 2 + k * gap, line);
      ctx.lineTo(w / 2 + k * gap * 13, h);
    }
    const fade = ctx.createLinearGradient(0, line, 0, h);
    fade.addColorStop(0, css(c1, 0.15));
    fade.addColorStop(1, css(c1, 0.6));
    ctx.strokeStyle = fade;
    ctx.lineWidth = 1.25 * dpr;
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = css(tone(c1, { L: 0.82, C: 0.14 }), 0.9);
  ctx.fillRect(0, line - Math.ceil(dpr / 2), w, Math.ceil(dpr));

  ctx.fillStyle = grainPattern(ctx);
  ctx.fillRect(0, 0, w, h);
}

// Stars as { x, y } fractions of the sky, thinning out toward the horizon.
export function scatterStars(count) {
  const random = noise(41);
  const next = () => random.next().value;
  return Array.from({ length: count }, () => ({
    x: next(),
    y: next() ** 1.5 * 0.9,
    size: 0.5 + 1.1 * next() ** 3,
    phase: next() * 2 * Math.PI,
    pace: 0.5 + next(),
    eager: next(), // how much this star answers to the treble
  }));
}

const SHOOTING_MS = 900;
const SHOOTING_REST_MS = 11_000;

export function createStars(canvas) {
  const ctx = canvas.getContext('2d');
  const stars = scatterStars(190);
  let shooting = null;
  let restUntil = 4000;
  let nth = 0;

  return {
    frame(now, { bass, treble, kick }) {
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgb(255 244 255)';
      for (const star of stars) {
        const twinkle = 0.5 + 0.5 * Math.sin((now / 1000) * star.pace + star.phase);
        const lit = (0.2 + 0.35 * twinkle + 1.1 * treble * star.eager) * (1 - 0.75 * star.y);
        const r = star.size * dpr * (1 + 0.5 * treble * star.eager);
        ctx.globalAlpha = Math.min(1, lit);
        ctx.beginPath();
        ctx.arc(star.x * w, star.y * h, r, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (kick && bass > 0.6 && now > restUntil) {
        restUntil = now + SHOOTING_REST_MS;
        nth++;
        const fromLeft = nth % 2 === 1;
        shooting = { at: now, x: fromLeft ? 0.08 : 0.92, y: 0.08 + 0.07 * (nth % 3), dir: fromLeft ? 1 : -1 };
      }
      if (!shooting) return;
      const t = (now - shooting.at) / SHOOTING_MS;
      if (t >= 1) {
        shooting = null;
        return;
      }
      const head = 1 - (1 - t) ** 2;
      const x = (shooting.x + shooting.dir * 0.26 * head) * w;
      const y = shooting.y * h + 0.1 * w * head;
      const tail = 0.11 * w * Math.sin(Math.PI * t);
      const trail = ctx.createLinearGradient(x, y, x - shooting.dir * tail, y - tail * 0.385);
      trail.addColorStop(0, `rgb(255 255 255 / ${Math.sin(Math.PI * t)})`);
      trail.addColorStop(1, 'rgb(255 255 255 / 0)');
      ctx.strokeStyle = trail;
      ctx.lineWidth = 2 * dpr;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - shooting.dir * tail, y - tail * 0.385);
      ctx.stroke();
    },
  };
}
