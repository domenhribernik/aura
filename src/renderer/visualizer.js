// The ridge: a smooth, mirrored spectrum rising from the bottom edge in the
// cover's colours, with a cheap glow that swells on the kick.
import { approach, gate, bassLevel, mixRgb, breathing } from './motion.js';
import { curvePoints, curveY } from './curve.js';
import { FALLBACK_PALETTE } from './palette.js';

const FLOOR = 0.04;
const ATTACK_MS = 35;
const RELEASE_MS = 180;
const BASS_ATTACK_MS = 40;
const BASS_RELEASE_MS = 260;
const PALETTE_TAU_MS = 300;
const STALE_AFTER_MS = 250;
const WHITE = [255, 255, 255];

const css = ([r, g, b], a = 1) => `rgb(${r} ${g} ${b} / ${a})`;

// Smooth path through the points: quadratic segments between midpoints.
function trace(ctx, pts, s) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0] * s, pts[0][1] * s);
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    ctx.quadraticCurveTo(x * s, y * s, ((x + nx) / 2) * s, ((y + ny) / 2) * s);
  }
  const [lx, ly] = pts[pts.length - 1];
  ctx.lineTo(lx * s, ly * s);
}

// Mirrored about the centre: colour 1 at the bass, 2 at 30 % out, 3 at the edges.
function ridgeGradient(ctx, width, [c1, c2, c3], alpha = 1) {
  const g = ctx.createLinearGradient(0, 0, width, 0);
  g.addColorStop(0, css(c3, alpha));
  g.addColorStop(0.2, css(c2, alpha));
  g.addColorStop(0.5, css(c1, alpha));
  g.addColorStop(0.8, css(c2, alpha));
  g.addColorStop(1, css(c3, alpha));
  return g;
}

export function createVisualizer(canvas, glowCanvas, { reducedMotion = false } = {}) {
  const ctx = canvas.getContext('2d');
  const glow = glowCanvas.getContext('2d');
  const releaseMs = reducedMotion ? 300 : RELEASE_MS;

  let bands = 48;
  let targetL = new Float32Array(bands);
  let targetR = new Float32Array(bands);
  let curL = new Float32Array(bands);
  let curR = new Float32Array(bands);
  let lastFrameAt = -Infinity;
  let bass = 0;
  let playing = false;
  let presence = 0.7;
  let from = FALLBACK_PALETTE;
  let to = FALLBACK_PALETTE;
  let blend = 1;
  let shown = FALLBACK_PALETTE;
  let last = null;
  let ceiling = 0; // CSS px from the top the ridge must stay below

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    glowCanvas.width = Math.max(1, Math.round(w / 4));
    glowCanvas.height = Math.max(1, Math.round(h / 4));
  }

  function draw() {
    const w = canvas.width;
    const h = canvas.height;
    const dpr = window.devicePixelRatio || 1;
    // Never higher than the ceiling (just under the text), never squashed flat.
    const room = (window.innerHeight - ceiling) * dpr;
    const maxH = Math.max(h * 0.3, Math.min(h * 0.95, room));
    const pts = curvePoints(curL, curR, w).map(([x, v]) => [x, curveY(v, h, maxH)]);

    // Fill: the cover's colours, fading toward the bottom edge.
    ctx.clearRect(0, 0, w, h);
    trace(ctx, pts, 1);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = ridgeGradient(ctx, w, shown);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createLinearGradient(0, h - maxH, 0, h);
    fade.addColorStop(0, `rgb(0 0 0 / ${0.55 * presence})`);
    fade.addColorStop(1, `rgb(0 0 0 / ${0.1 * presence})`);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';

    // Edge: the same colours lifted toward white.
    trace(ctx, pts, 1);
    ctx.lineWidth = 2 * dpr;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ridgeGradient(
      ctx,
      w,
      shown.map((c) => mixRgb(c, WHITE, 0.25)),
      0.95 * presence,
    );
    ctx.stroke();

    // Glow: drawn at quarter resolution and stretched, so the blur is nearly free.
    const gw = glowCanvas.width;
    const gh = glowCanvas.height;
    glow.clearRect(0, 0, gw, gh);
    glow.filter = 'blur(3px)';
    trace(glow, pts, gw / w);
    glow.lineTo(gw, gh);
    glow.lineTo(0, gh);
    glow.closePath();
    glow.fillStyle = ridgeGradient(glow, gw, shown, 0.6);
    glow.fill();
    glow.filter = 'none';
    glowCanvas.style.opacity = String((0.3 + 0.5 * bass) * presence);
  }

  return {
    setFrame(left, right) {
      if (left.length !== bands) {
        bands = left.length;
        curL = new Float32Array(bands);
        curR = new Float32Array(bands);
      }
      targetL = gate(left, FLOOR);
      targetR = gate(right, FLOOR);
      lastFrameAt = performance.now();
    },

    setCeiling(cssPx) {
      ceiling = cssPx;
    },

    setPlaying(value) {
      playing = value;
    },

    setPalette(colors) {
      from = shown;
      to = colors;
      blend = 0;
    },

    frame(now) {
      const dt = last === null ? 16 : Math.min(100, now - last);
      last = now;
      resize();

      if (now - lastFrameAt > STALE_AFTER_MS) {
        targetL = new Float32Array(bands); // cava stopped: let the ridge settle
        targetR = new Float32Array(bands);
      }
      const span = 2 * bands - 2;
      for (let i = 0; i < bands; i++) {
        const restL = breathing(now, (bands - 1 - i) / span);
        const restR = breathing(now, (bands - 1 + i) / span);
        curL[i] = approach(curL[i], Math.max(targetL[i], restL), dt, ATTACK_MS, releaseMs);
        curR[i] = approach(curR[i], Math.max(targetR[i], restR), dt, ATTACK_MS, releaseMs);
      }
      bass = approach(bass, bassLevel(targetL, targetR), dt, BASS_ATTACK_MS, BASS_RELEASE_MS);
      presence = approach(presence, playing ? 1 : 0.7, dt, 400, 400);

      if (blend < 1) {
        blend = approach(blend, 1, dt, PALETTE_TAU_MS, PALETTE_TAU_MS);
        if (blend > 0.999) {
          blend = 1;
          from = to;
        }
        shown = [0, 1, 2].map((i) => mixRgb(from[i], to[i], blend));
      }

      draw();
      return { bass };
    },
  };
}
