// Wires the window together: the chosen look, IPC in, one animation loop, keys out.
import { createNowPlayingView } from './nowplaying.js';
import { createVisualizer } from './visualizer.js';

// The looks chosen on the command line (src/main/options.js has checked them).
// Only these are loaded, so no look can get in the way of another.
const params = new URLSearchParams(location.search);
const LOOKS = new URL('../looks/', import.meta.url);

function loadStylesheet(url) {
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: url });
  return new Promise((resolve, reject) => {
    link.onload = resolve;
    link.onerror = () => reject(new Error(`could not load ${url}`));
    document.head.append(link);
  });
}

const styleName = params.get('style');
const [{ default: style }, { default: look }] = await Promise.all([
  import(new URL(`styles/${styleName}/index.js`, LOOKS)),
  import(new URL(`visualizers/${params.get('visualizer')}.js`, LOOKS)),
  loadStylesheet(new URL(`styles/${styleName}/style.css`, LOOKS)),
]);
document.body.classList.add(`style-${styleName}`);
document.body.classList.toggle('has-ground', Boolean(look.ground));
if (style.horizon) document.body.style.setProperty('--horizon', style.horizon);
document.body.hidden = false;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const visualizer = createVisualizer(
  document.getElementById('ridge'),
  document.getElementById('ridge-glow'),
  look,
  { horizon: style.horizon, reducedMotion },
);
const fixedPalette = JSON.parse(params.get('palette')); // null: from each cover
const scene = style.createScene({
  backdrop: document.getElementById('backdrop'),
  scene: document.getElementById('scene'),
  cover: document.getElementById('cover'),
  spectrum: document.getElementById('ridge'),
  spectrumGlow: document.getElementById('ridge-glow'),
  visualizer: look,
  palette: fixedPalette,
  reducedMotion,
});
const view = createNowPlayingView(document, {
  scene,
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
  scene.frame(now, visualizer.frame(now));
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

window.aura.ready();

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
