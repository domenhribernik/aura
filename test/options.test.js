import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as cli from '../src/main/options.js';
import { findLooks } from '../src/main/looks.js';

const looks = await findLooks();
const { appArgs } = cli;
const parseOptions = (args) => cli.parseOptions(args, looks);
const helpText = () => cli.helpText(looks);

test('plain aura keeps the original look and hides the terminal', () => {
  const { options } = parseOptions([]);
  assert.equal(options.style, 'full');
  assert.equal(options.colors, 'cover');
  assert.equal(options.keepTerminal, false);
});

test('looks combine, with either a space or =', () => {
  const { options } = parseOptions(['--style', 'bare', '--colors=wal', '--keep-terminal']);
  assert.deepEqual(
    [options.style, options.colors, options.keepTerminal],
    ['bare', 'wal', true],
  );
});

test('a style brings its own colours, but typed ones win in any order', () => {
  const chosen = (args) => {
    const { style, colors } = parseOptions(args).options;
    return [style, colors];
  };
  assert.deepEqual(chosen(['-s', 'synthwave']), ['synthwave', 'neon']);
  assert.deepEqual(chosen(['-c', 'cover', '-s', 'synthwave']), ['synthwave', 'cover']);
  assert.deepEqual(chosen(['-s', 'bare']), ['bare', 'cover']);
});

test('short flags do the same as the long ones', () => {
  assert.deepEqual(
    parseOptions(['-s', 'bare', '-c=cava', '-k']),
    parseOptions(['--style', 'bare', '--colors', 'cava', '--keep-terminal']),
  );
  assert.deepEqual(parseOptions(['-h']), { help: true });
  assert.equal(parseOptions(['-s', '-k']).error, '-s needs a name. Choose one of: full, bare, cafe, cat, dancer, fireplace, late-night, synthwave, tokyo, vinyl.');
});

test('a mistyped name lists the valid ones', () => {
  assert.equal(parseOptions(['--colors', 'neom']).error, "unknown colors 'neom'. Choose one of: beige, blush, cava, christmas, cover, neon, sage, wal.");
  assert.match(parseOptions(['--style', 'toString']).error, /Choose one of: full, bare/);
});

test('a flag without its value says so', () => {
  assert.equal(parseOptions(['--style']).error, '--style needs a name. Choose one of: full, bare, cafe, cat, dancer, fireplace, late-night, synthwave, tokyo, vinyl.');
  assert.match(parseOptions(['--style', '--fps']).error, /--style needs a name/);
  assert.match(parseOptions(['--size']).error, /--size needs a value/);
});

test('unknown flags are refused', () => {
  for (const arg of ['--styel', 'bars', '-v', '--visualizer', '--toString', 'toString', '-x', '--verbose=1']) {
    assert.match(parseOptions([arg]).error, /unknown option/, arg);
  }
});

test('help wins and names every look', () => {
  assert.deepEqual(parseOptions(['--style', 'bare', '--help']), { help: true });
  for (const names of Object.values(looks)) {
    for (const name of Object.keys(names)) assert.ok(helpText().includes(` ${name} `), name);
  }
});

test('appArgs skips electron, its switches and the app folder', () => {
  assert.deepEqual(appArgs(['/e/electron', '--log-level=3', '/repo', '--style', 'bare']), ['--style', 'bare']);
  assert.deepEqual(appArgs(['electron', '.']), []);
});

test('settings belong to a style that has them, and a screen on a wall has its own switch', () => {
  const { options } = parseOptions(['-s', 'cafe', '--settings', 'harbour.json', '--tv']);
  assert.deepEqual([options.settings, options.tv], ['harbour.json', true]);
  assert.equal(parseOptions(['--settings', 'x.json']).error, "the style 'full' has no settings.");
  assert.match(helpText(), /--settings <file>.*\(cafe\)/);
});

test('a style can tell its own colours from typed ones, even when they are the same', () => {
  assert.equal(parseOptions(['-s', 'cafe']).options.ownColors, true);
  assert.equal(parseOptions(['-s', 'cafe', '-c', 'cover']).options.ownColors, false);
});
