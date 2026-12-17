// Wires the window together: IPC in, one animation loop, keys out.
import { createNowPlayingView } from './nowplaying.js';
import { createVisualizer } from './visualizer.js';
import { visualizers } from './visualizers/index.js';
import { FALLBACK_PALETTE, paletteFromHex } from './palette.js';

// The looks chosen on the command line (src/main/options.js has checked them).
const params = new URLSearchParams(location.search);
document.body.classList.add(`style-${params.get('style')}`);
const FIXED_PALETTES = {
  cava: () => FALLBACK_PALETTE,
  wal: () => paletteFromHex(params.get('wal').split(',')),
};
const fixedPalette = FIXED_PALETTES[params.get('colors')]?.() ?? null;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const visualizer = createVisualizer(
  document.getElementById('ridge'),
  document.getElementById('ridge-glow'),
  visualizers[params.get('visualizer')],
  { reducedMotion },
);
const view = createNowPlayingView(document, {
  onPalette: (colors) => visualizer.setPalette(colors),
  fixedPalette,
  reducedMotion,
});

// The peaks stay a little below the text block, whatever the layout. A style
// that hides the text gives them the whole canvas.
const text = document.querySelector('.text');
const RIDGE_GAP_PX = 24;
const updateCeiling = () =>
  visualizer.setCeiling(
    text.checkVisibility({ visibilityProperty: true })
      ? text.getBoundingClientRect().bottom + RIDGE_GAP_PX
      : 0,
  );
new ResizeObserver(updateCeiling).observe(text);
addEventListener('resize', updateCeiling);

window.aura.onNowPlaying((np) => {
  view.update(np);
  visualizer.setPlaying(np?.status === 'Playing');
  requestAnimationFrame(updateCeiling);
});
const debug = params.has('debug');
let debugFrames = 0;
let debugPeak = 0;
window.aura.onFrame(({ left, right }) => {
  visualizer.setFrame(left, right);
  if (debug) {
    debugFrames++;
    debugPeak = Math.max(debugPeak, ...left, ...right);
  }
});
if (debug) {
  setInterval(() => {
    console.info(
      `window ${innerWidth}x${innerHeight} dpr ${devicePixelRatio} · frames ${debugFrames}/s peak ${debugPeak.toFixed(2)}`,
    );
    debugFrames = 0;
    debugPeak = 0;
  }, 1000);
}

const showFps = params.has('fps');
let frames = 0;
let fpsSince = performance.now();

function loop(now) {
  const { bass } = visualizer.frame(now);
  view.setPulse(bass);
  view.tick();
  if (showFps) {
    frames++;
    if (now - fpsSince >= 1000) {
      console.info(`fps ${Math.round((frames * 1000) / (now - fpsSince))}`);
      frames = 0;
      fpsSince = now;
    }
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

document.getElementById('close').addEventListener('click', () => window.aura.quit());

const KEYS = {
  ' ': () => window.aura.control('play-pause'),
  ArrowLeft: () => window.aura.control('previous'),
  ArrowRight: () => window.aura.control('next'),
  f: () => window.aura.toggleFullscreen(),
  F: () => window.aura.toggleFullscreen(),
  Escape: () => window.aura.exitFullscreen(),
  q: () => window.aura.quit(),
  Q: () => window.aura.quit(),
};

addEventListener('keydown', (event) => {
  const action = KEYS[event.key];
  if (!action || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
  event.preventDefault();
  action();
});
