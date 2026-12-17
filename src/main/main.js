// aura's main process: owns cava, playerctl and artwork, and feeds the window.
import { app, BrowserWindow, ipcMain, screen } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startCava } from './cava.js';
import { startPlayerctl } from './playerctl.js';
import { loadArtwork } from './artwork.js';
import { createNowPlaying } from './nowplaying.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const ACTIONS = new Set(['play-pause', 'next', 'previous']);

// ── CLI ─────────────────────────────────────────────────────────────────────
function flag(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : (process.argv[i + 1] ?? '');
}
const has = (name) => process.argv.includes(name);

const [width, height] = (flag('--size') ?? '1280x800').split('x').map(Number);
const screenshotPath = flag('--screenshot');
const screenshotAfterMs = Number(flag('--after') ?? 2500);
const fakePath = flag('--fake');
const showFps = has('--fps');
const verbose = has('--verbose') || Boolean(screenshotPath) || showFps;

app.setName('aura');

let win = null;
const sources = [];

const send = (channel, payload) => {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
};

// ── Now playing ─────────────────────────────────────────────────────────────
const nowPlaying = createNowPlaying({
  loadArt: loadArtwork,
  send: (np) => send('aura:now-playing', np),
});

// ── Window ──────────────────────────────────────────────────────────────────
function createWindow() {
  win = new BrowserWindow({
    width,
    height,
    minWidth: 480,
    minHeight: 320,
    title: 'aura',
    frame: false,
    backgroundColor: '#000000',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: here('../preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      // Screenshots render offscreen: exact sizes, and no window on the
      // owner's desktop (their tiling manager would resize a real one).
      offscreen: Boolean(screenshotPath),
    },
  });
  if (screenshotPath) win.webContents.setFrameRate(60);
  win.removeMenu();
  win.loadFile(here('../renderer/index.html'), {
    query: { ...(showFps ? { fps: '1' } : {}), ...(verbose ? { debug: '1' } : {}) },
  });
  if (!screenshotPath) win.once('ready-to-show', () => win.show());
  win.webContents.on('did-finish-load', () => send('aura:now-playing', nowPlaying.current()));

  win.webContents.on('console-message', (event) => {
    const { message, level } = event;
    const serious = level === 'warning' || level === 'error';
    if (level === 'debug' && !verbose) return;
    if (verbose || serious) console.log(`[window] ${message}`);
  });

  if (screenshotPath) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const image = await win.webContents.capturePage();
        writeFileSync(screenshotPath, image.toPNG());
        console.log(`screenshot: ${screenshotPath} (${image.getSize().width}x${image.getSize().height})`);
        app.quit();
      }, screenshotAfterMs);
    });
  }
}

ipcMain.on('aura:control', (_e, action) => {
  if (ACTIONS.has(action)) sources.find((s) => s.control)?.control(action);
});
ipcMain.on('aura:fullscreen', () => win?.setFullScreen(!win.isFullScreen()));
ipcMain.on('aura:exit-fullscreen', () => win?.setFullScreen(false));
ipcMain.on('aura:quit', () => app.quit());

// ── Lifecycle ───────────────────────────────────────────────────────────────
let framesThisSecond = 0;

app.whenReady().then(() => {
  createWindow();

  if (verbose) {
    const d = screen.getPrimaryDisplay();
    console.log(`display: ${d.size.width}x${d.size.height} work ${d.workAreaSize.width}x${d.workAreaSize.height} scale ${d.scaleFactor}`);
    if (!screenshotPath) win.once('show', () => console.log(`window: ${JSON.stringify(win.getBounds())}`));
    setInterval(() => {
      console.log(`cava: ${framesThisSecond} frames/s`);
      framesThisSecond = 0;
    }, 1000).unref();
  }

  sources.push(
    startCava({
      barsPerChannel: 48,
      framerate: 60,
      onFrame: (frame) => {
        framesThisSecond++;
        send('aura:frame', frame);
      },
      onExit: (err) => verbose && err && console.log(`cava: ${err.message}`),
    }),
  );

  if (fakePath) {
    nowPlaying.set(JSON.parse(readFileSync(fakePath, 'utf8')));
  } else {
    sources.push(startPlayerctl({ onState: nowPlaying.set }));
  }
});

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => sources.forEach((s) => s.stop()));
