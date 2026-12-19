import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findLooks } from '../src/main/looks.js';
import { helpText, parseOptions } from '../src/main/options.js';
import { barSlots } from '../src/looks/visualizers/bars.js';
import { FALLBACK_PALETTE, paletteFromHex } from '../src/renderer/palette.js';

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

const STYLE = "export default { about: 'rain on glass', visualizer: 'drops', colors: 'slate', createScene() {} };";
const DROPS = "export default { about: 'falling drops', bandsPerChannel: 48, draw() {}, drawGlow() {} };";
const SLATE = "export default { about: 'cold greys', palette: () => [[1, 2, 3], [4, 5, 6], [7, 8, 9]] };";

test('a new look is only its own files: found, accepted as a flag and in the help', async (t) => {
  const looks = await findLooks(
    looksWith(t, {
      'styles/rain/index.js': STYLE,
      'styles/rain/style.css': '',
      'visualizers/drops.js': DROPS,
      'colors/slate.js': SLATE,
    }),
  );
  const chosen = (args) => {
    const { style, visualizer, colors } = parseOptions(args, looks).options;
    return [style, visualizer, colors];
  };
  assert.deepEqual(chosen(['-s', 'rain']), ['rain', 'drops', 'slate']);
  assert.deepEqual(chosen(['-c', 'wal', '-s', 'rain']), ['rain', 'drops', 'wal']);
  assert.deepEqual(chosen(['-v', 'drops']), ['full', 'drops', 'cover']);
  assert.match(helpText(looks), /rain +rain on glass \(drops, slate\)/);
  assert.match(parseOptions(['-s', 'x'], looks).error, /full, bare, rain, synthwave/);
});

test('helper folders and editor leftovers are not looks', async (t) => {
  const { style, visualizer, colors } = await findLooks(
    looksWith(t, {
      'visualizers/grid/helper.js': 'export const x = 1;',
      'visualizers/.#bars.js': '',
      'visualizers/bars.js~': '',
      'styles/notes.txt': '',
      'colors/.neon.js.swp': '',
    }),
  );
  assert.deepEqual(Object.keys(style), ['full', 'bare', 'synthwave', 'tokyo']);
  assert.deepEqual(Object.keys(visualizer), ['bars', 'grid', 'ridge', 'skyline', 'wave']);
  assert.deepEqual(Object.keys(colors), ['cava', 'cover', 'neon', 'wal']);
});

test('a look that cannot work is refused, naming its file', async (t) => {
  const broken = [
    [{ 'styles/rain/index.js': STYLE, 'styles/rain/style.css': '' }, /styles\/rain\/index\.js: there is no visualizer 'drops'/],
    [{ 'styles/rain/index.js': STYLE, 'styles/rain/style.css': '', 'visualizers/drops.js': DROPS }, /rain\/index\.js: there are no colors 'slate'/],
    [{ 'styles/rain/index.js': STYLE, 'visualizers/drops.js': DROPS, 'colors/slate.js': SLATE }, /rain\/index\.js: it has no style\.css/],
    [{ 'visualizers/drops.js': DROPS.replace('drawGlow', 'glow') }, /visualizers\/drops\.js: it needs both draw and drawGlow/],
    [{ 'colors/slate.js': "export default { about: 'x', palette: [] };" }, /colors\/slate\.js: palette must be a function/],
    [{ 'colors/slate.js': 'export const palette = 1;' }, /colors\/slate\.js: its default export needs an 'about' line/],
    [{ 'colors/slate.js': 'export default {' }, /could not load src\/looks\/colors\/slate\.js/],
  ];
  for (const [files, message] of broken) await assert.rejects(findLooks(looksWith(t, files)), { message });
});

test('the app itself never names a style or a visualizer', async () => {
  const { style, visualizer } = await findLooks();
  const names = [...Object.keys(style), ...Object.keys(visualizer)].filter((name) => name !== 'full');
  // The spectrum's canvases have carried the id and class "ridge" since the first version.
  const named = new RegExp(`(style|viz)-(${names.join('|')})\\b|['"\`](${names.filter((n) => n !== 'ridge').join('|')})['"\`]|looks/\\w+/\\w`);
  for (const path of readdirSync(src, { recursive: true })) {
    if (path.startsWith('looks') || !/\.(c?js|css|html)$/.test(path)) continue;
    const hit = readFileSync(join(src, path), 'utf8').split('\n').find((line) => named.test(line) && !line.startsWith('//'));
    assert.equal(hit, undefined, path);
  }
});

test('bars never overlap or leave the canvas, at any width', () => {
  for (const width of [480, 600, 953, 1280, 1920, 3840]) {
    const slots = barSlots(320, width);
    slots.forEach(([x, w], i) => {
      assert.ok(Number.isInteger(x) && Number.isInteger(w) && w >= 1, `bar ${i} at ${width}`);
      assert.ok(x + w <= (slots[i + 1]?.[0] ?? width), `bar ${i} at ${width}`);
    });
  }
});

test('dark pywal colours are lifted until they glow', () => {
  const palette = paletteFromHex(['#044773', '#412087', '#054D90', '#0D5C9D', '#045BA9', '#0968B4']);
  assert.equal(palette.length, 3);
  for (const rgb of palette) assert.ok(Math.max(...rgb) > 170, String(rgb));
});

test('an all-grey pywal palette falls back to the gradient', () => {
  assert.deepEqual(paletteFromHex(Array(6).fill('#777777')), FALLBACK_PALETTE);
});
