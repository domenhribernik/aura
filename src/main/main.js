// aura's main process: owns cava, playerctl and artwork, and feeds the window.
import { app, BrowserWindow, ipcMain, powerSaveBlocker, screen } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { isatty } from 'node:tty';
import { fileURLToPath } from 'node:url';
import { startCava } from './cava.js';
import { startPlayerctl } from './playerctl.js';
import { loadArtwork } from './artwork.js';
import { createNowPlaying } from './nowplaying.js';
import { appArgs, helpText, parseOptions } from './options.js';
import { ancestorPids, hideTerminal } from './terminal.js';
import { findLooks } from './looks.js';
import { openSettings, settingsPath } from './settings.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const ACTIONS = new Set(['play-pause', 'next', 'previous']);

// ── CLI ─────────────────────────────────────────────────────────────────────
function leave(message, code) {
  (code ? console.error : console.log)(message);
  process.exit(code);
}

const looks = await findLooks().catch((err) => leave(`aura: ${err.message}`, 2));
const parsed = parseOptions(appArgs(process.argv), looks);
if (parsed.help) leave(helpText(looks), 0);
if (parsed.error) leave(`aura: ${parsed.error}`, 2);
const { options } = parsed;

const { visualizer, settings: spec } = looks.style[options.style];
let palette = null; // null: the window takes it from each cover
try {
  palette = looks.colors[options.colors].palette?.() ?? null;
} catch (err) {
  leave(`aura: ${err.message}`, 2);
}

const settings = spec ? openSettings(spec, options.settings ?? settingsPath(options.style)) : null;
if (settings?.problem) console.error(`aura: ${settings.problem}`);

const [width, height] = (options.size ?? '1280x800').split('x').map(Number);
const screenshotPath = options.screenshot;
const screenshotAfterMs = Number(options.after ?? 2500);
const fakePath = options.fake;
const showFps = options.fps;
const verbose = options.verbose || Boolean(screenshotPath) || showFps;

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
    query: {
      style: options.style,
      palette: JSON.stringify(palette),
      ...(options.ownColors ? { own: '1' } : {}),
      ...(options.tv ? { tv: '1' } : {}),
      ...(showFps ? { fps: '1' } : {}),
      ...(verbose ? { debug: '1' } : {}),
    },
  });
  if (!screenshotPath) {
    // KWin hides the terminal the moment this window appears, so it has to be
    // watching first.
    const swap =
      !options.keepTerminal && isatty(0)
        ? hideTerminal({ auraPid: process.pid, ancestors: ancestorPids(process.pid) })
        : Promise.resolve(false);
    win.once('ready-to-show', async () => {
      const hidden = await swap;
      if (verbose) console.log(`terminal: ${hidden ? 'handed to KWin' : 'kept'}`);
      if (win.isDestroyed()) return;
      win.show();
      if (options.tv) win.setFullScreen(true);
    });
    if (options.tv) {
      powerSaveBlocker.start('prevent-display-sleep');
      // Nobody stands beside a screen on a wall: if the window dies, start it again.
      win.webContents.on('render-process-gone', () => {
        setTimeout(() => !win.isDestroyed() && win.webContents.reload(), 2000);
      });
    }
  }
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

// The window has loaded its look and is listening.
ipcMain.on('aura:ready', () => send('aura:now-playing', nowPlaying.current()));
ipcMain.on('aura:control', (_e, action) => {
  if (ACTIONS.has(action)) sources.find((s) => s.control)?.control(action);
});
ipcMain.on('aura:fullscreen', () => win?.setFullScreen(!win.isFullScreen()));
ipcMain.on('aura:exit-fullscreen', () => win?.setFullScreen(false));
ipcMain.on('aura:quit', () => app.quit());
// Settings, for a style that has them. Saving answers null, or what went wrong.
ipcMain.handle('aura:settings', () => settings && { values: settings.values, fresh: settings.fresh && !screenshotPath });
ipcMain.handle('aura:save-settings', (_e, values) => {
  try {
    settings.values = settings.save(values);
    settings.fresh = false;
    return null;
  } catch (err) {
    return `This couldn’t be saved: ${err.message}`;
  }
});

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
      barsPerChannel: visualizer.bandsPerChannel,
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
