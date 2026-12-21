import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findLooks } from '../src/main/looks.js';
import { helpText, parseOptions } from '../src/main/options.js';
import { paletteFromHex } from '../src/renderer/palette.js';

const src = fileURLToPath(new URL('../src/', import.meta.url));

// A copy of src/ with these files added to its looks; returns the looks folder.
function looksWith(t, files) {
  const dir = mkdtempSync(join(tmpdir(), 'aura-looks-'));
  t.after(() => rmSync(dir, { recursive: true }));
  cpSync(src, dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }');
  for (const [path, text] of Object.entries(files)) {
    const to = join(dir, 'looks', path);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, text);
  }
  return pathToFileURL(join(dir, 'looks/'));
}

const STYLE = "import visualizer from './drops.js'; export default { about: 'rain on glass', visualizer, colors: 'slate', createScene() {} };";
const DROPS = 'export default { bandsPerChannel: 48, draw() {}, drawGlow() {} };';
const SLATE = "export default { about: 'cold greys', palette: () => [[1, 2, 3], [4, 5, 6], [7, 8, 9]] };";
const RAIN = { 'styles/rain/index.js': STYLE, 'styles/rain/style.css': '', 'styles/rain/drops.js': DROPS };

test('a new look is only its own files: found, accepted as a flag and in the help', async (t) => {
  const looks = await findLooks(
    looksWith(t, {
      ...RAIN,
      'colors/slate.js': SLATE,
    }),
  );
  const chosen = (args) => {
    const { style, colors } = parseOptions(args, looks).options;
    return [style, colors];
  };
  assert.deepEqual(chosen(['-s', 'rain']), ['rain', 'slate']);
  assert.deepEqual(chosen(['-c', 'wal', '-s', 'rain']), ['rain', 'wal']);
  assert.deepEqual(chosen([]), ['full', 'cover']);
  assert.match(helpText(looks), /rain +rain on glass \(slate\)/);
  assert.match(parseOptions(['-s', 'x'], looks).error, /full, bare, cafe, cat, dancer, fireplace, late-night, rain, synthwave/);
});

test('helper folders and editor leftovers are not looks', async (t) => {
  const { style, colors } = await findLooks(
    looksWith(t, {
      'colors/wal/helper.js': 'export const x = 1;',
      'colors/.#cava.js': '',
      'colors/cava.js~': '',
      'styles/notes.txt': '',
      'colors/.neon.js.swp': '',
    }),
  );
  assert.deepEqual(Object.keys(style), ['full', 'bare', 'cafe', 'cat', 'dancer', 'fireplace', 'late-night', 'synthwave', 'tokyo', 'vinyl']);
  assert.deepEqual(Object.keys(colors), ['beige', 'blush', 'cava', 'christmas', 'cover', 'neon', 'sage', 'wal']);
});

test('a look that cannot work is refused, naming its file', async (t) => {
  const broken = [
    [{ ...RAIN, 'styles/rain/drops.js': 'export default undefined;' }, /styles\/rain\/index\.js: visualizer is missing/],
    [{ ...RAIN, 'styles/rain/drops.js': DROPS.replace('bandsPerChannel', 'bands') }, /rain\/index\.js: its visualizer's bandsPerChannel is missing/],
    [{ ...RAIN, 'styles/rain/drops.js': DROPS.replace('drawGlow', 'glow') }, /rain\/index\.js: its visualizer needs both draw and drawGlow/],
    [RAIN, /rain\/index\.js: there are no colors 'slate'/],
    [{ 'styles/rain/index.js': STYLE, 'styles/rain/drops.js': DROPS, 'colors/slate.js': SLATE }, /rain\/index\.js: it has no style\.css/],
    [{ ...RAIN, 'colors/slate.js': SLATE, 'styles/rain/index.js': STYLE.replace('visualizer,', "visualizer, settings: { name: { label: 'Name', type: 'txt' } },") }, /rain\/index\.js: the setting 'name' has no type/],
    [{ 'colors/slate.js': "export default { about: 'x', palette: [] };" }, /colors\/slate\.js: palette must be a function/],
    [{ 'colors/slate.js': 'export const palette = 1;' }, /colors\/slate\.js: its default export needs an 'about' line/],
    [{ 'colors/slate.js': 'export default {' }, /could not load src\/looks\/colors\/slate\.js/],
  ];
  for (const [files, message] of broken) await assert.rejects(findLooks(looksWith(t, files)), { message });
});

test('the app itself never names a style', async () => {
  const { style } = await findLooks();
  const names = Object.keys(style).filter((name) => name !== 'full');
  const named = new RegExp(`style-(${names.join('|')})\\b|['"\`](${names.join('|')})['"\`]|looks/\\w+/\\w`);
  for (const path of readdirSync(src, { recursive: true })) {
    if (path.startsWith('looks') || !/\.(c?js|css|html)$/.test(path)) continue;
    const hit = readFileSync(join(src, path), 'utf8').split('\n').find((line) => named.test(line) && !line.startsWith('//'));
    assert.equal(hit, undefined, path);
  }
});

test('dark pywal colours are lifted until they glow', () => {
  const palette = paletteFromHex(['#044773', '#412087', '#054D90', '#0D5C9D', '#045BA9', '#0968B4']);
  assert.equal(palette.length, 3);
  for (const rgb of palette) assert.ok(Math.max(...rgb) > 170, String(rgb));
});

test('an all-grey pywal palette stays grey', () => {
  for (const [r, g, b] of paletteFromHex(Array(6).fill('#777777'))) assert.ok(r === g && g === b);
});
