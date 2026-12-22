// The visualizer engine: smooths the bands, blends the palette and runs the
// glow that swells on the kick. What it looks like is up
// to the style's own visualizer, which draws one frame from a `view`:
//   canvas       the sharp canvas, for a glow made from the finished picture
//   left, right  smoothed bands, bass → treble, 0..1
//   w, h, maxH   canvas size and the tallest a peak may be, in device px
//   dpr          device pixels per CSS px
//   colors       three rgb colours, bass first
//   presence     0.7 when paused … 1 when playing
//   dt           ms since the last frame
//   kick         true on the frame a bass hit lands
//   horizon      device px from the top where the style puts its horizon, or null
//   focus        { x, y, r } in device px on the canvas: the round thing the style
//                puts in the middle of things, or null
//   calm         true when the desktop asks for reduced motion
// draw() clears and paints the sharp canvas. drawGlow() paints the same shape on a
// small canvas (gw × gh) that the engine has cleared, and blurs and stretches.
import { approach, gate, bassLevel, mixRgb, breathing, createKick } from './motion.js';
import { FALLBACK_PALETTE } from './palette.js';

const FLOOR = 0.04;
const ATTACK_MS = 35;
const RELEASE_MS = 180;
const BASS_ATTACK_MS = 40;
const BASS_RELEASE_MS = 260;
const PALETTE_TAU_MS = 300;
const STALE_AFTER_MS = 250;

// `horizon` is where the style puts it, as a fraction of the window's height.
export function createVisualizer(canvas, glowCanvas, look, { horizon = null, reducedMotion = false } = {}) {
  const ctx = canvas.getContext('2d');
  const glow = glowCanvas.getContext('2d');
  const releaseMs = reducedMotion ? 300 : RELEASE_MS;
  const kicked = createKick();

  let bands = look.bandsPerChannel;
  let targetL = new Float32Array(bands);
  let targetR = new Float32Array(bands);
  let curL = new Float32Array(bands);
  let curR = new Float32Array(bands);
  let lastFrameAt = -Infinity;
  let bass = 0;
  let treble = 0;
  let kick = false;
  let dt = 16;
  let playing = false;
  let presence = 0.7;
  let from = FALLBACK_PALETTE;
  let to = FALLBACK_PALETTE;
  let blend = 1;
  let shown = FALLBACK_PALETTE;
  let last = null;
  let ceiling = 0; // CSS px from the top the peaks must stay below
  let focus = null; // in CSS px of the window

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
    // A style with a horizon arranges the text itself, so it has no ceiling.
    const room = horizon === null ? (window.innerHeight - ceiling) * dpr : Infinity;
    const maxH = Math.max(h * 0.3, Math.min(h * 0.95, room));
    const view = {
      canvas,
      left: curL,
      right: curR,
      w,
      h,
      maxH,
      dpr,
      colors: shown,
      presence,
      dt,
      kick,
      horizon: horizon === null ? null : Math.round(horizon * window.innerHeight * dpr),
      focus: focus && {
        x: (focus.x - canvas.offsetLeft) * dpr,
        y: (focus.y - canvas.offsetTop) * dpr,
        r: focus.r * dpr,
      },
      calm: reducedMotion,
    };
    look.draw(ctx, view);

    // Glow: drawn at quarter resolution and stretched, so the blur is nearly free.
    const gw = glowCanvas.width;
    const gh = glowCanvas.height;
    glow.clearRect(0, 0, gw, gh);
    glow.filter = 'blur(3px)';
    look.drawGlow(glow, view, gw, gh);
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

    setFocus(circle) {
      focus = circle;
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
      dt = last === null ? 16 : Math.min(100, now - last);
      last = now;
      resize();

      if (now - lastFrameAt > STALE_AFTER_MS) {
        targetL = new Float32Array(bands); // the sound stopped: let it settle
        targetR = new Float32Array(bands);
      }
      const span = 2 * bands - 2;
      for (let i = 0; i < bands; i++) {
        const restL = breathing(now, (bands - 1 - i) / span);
        const restR = breathing(now, (bands - 1 + i) / span);
        curL[i] = approach(curL[i], Math.max(targetL[i], restL), dt, ATTACK_MS, releaseMs);
        curR[i] = approach(curR[i], Math.max(targetR[i], restR), dt, ATTACK_MS, releaseMs);
      }
      bass = approach(bass, bassLevel(targetL, targetR, Math.round(bands / 12)), dt, BASS_ATTACK_MS, BASS_RELEASE_MS);
      const top = Math.floor(bands * 0.6);
      treble = approach(
        treble,
        bassLevel(targetL.subarray(top), targetR.subarray(top), bands - top),
        dt,
        BASS_ATTACK_MS,
        BASS_RELEASE_MS,
      );
      kick = kicked(bass, dt) && !reducedMotion;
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
      return { bass, treble, kick };
    },
  };
}
