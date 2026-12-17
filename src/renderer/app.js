// Wires the window together: IPC in, one animation loop, keys out.
import { createNowPlayingView } from './nowplaying.js';
import { createVisualizer } from './visualizer.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const visualizer = createVisualizer(
  document.getElementById('ridge'),
  document.getElementById('ridge-glow'),
  { reducedMotion },
);
const view = createNowPlayingView(document, {
  onPalette: (colors) => visualizer.setPalette(colors),
  reducedMotion,
});

// The ridge stays a little below the text block, whatever the layout.
const text = document.querySelector('.text');
const RIDGE_GAP_PX = 24;
const updateCeiling = () =>
  visualizer.setCeiling(text.getBoundingClientRect().bottom + RIDGE_GAP_PX);
new ResizeObserver(updateCeiling).observe(text);
addEventListener('resize', updateCeiling);

window.aura.onNowPlaying((np) => {
  view.update(np);
  visualizer.setPlaying(np?.status === 'Playing');
  requestAnimationFrame(updateCeiling);
});
const debug = new URLSearchParams(location.search).has('debug');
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

const showFps = new URLSearchParams(location.search).has('fps');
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
