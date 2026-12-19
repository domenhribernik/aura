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
  assert.equal(options.visualizer, 'ridge');
  assert.equal(options.colors, 'cover');
  assert.equal(options.keepTerminal, false);
});

test('looks combine, with either a space or =', () => {
  const { options } = parseOptions(['--style', 'bare', '--visualizer=bars', '--colors', 'wal', '--keep-terminal']);
  assert.deepEqual(
    [options.style, options.visualizer, options.colors, options.keepTerminal],
    ['bare', 'bars', 'wal', true],
  );
});

test('synthwave brings its own visualizer and colours, but typed flags win in any order', () => {
  const chosen = (args) => {
    const { style, visualizer, colors } = parseOptions(args).options;
    return [style, visualizer, colors];
  };
  assert.deepEqual(chosen(['-s', 'synthwave']), ['synthwave', 'grid', 'neon']);
  assert.deepEqual(chosen(['-s', 'synthwave', '-v', 'bars']), ['synthwave', 'bars', 'neon']);
  assert.deepEqual(chosen(['-c', 'cover', '-v', 'ridge', '-s', 'synthwave']), ['synthwave', 'ridge', 'cover']);
  assert.deepEqual(chosen(['-s', 'bare']), ['bare', 'ridge', 'cover']);
});

test('short flags do the same as the long ones', () => {
  assert.deepEqual(
    parseOptions(['-s', 'bare', '-v', 'bars', '-c=cava', '-k']),
    parseOptions(['--style', 'bare', '--visualizer', 'bars', '--colors', 'cava', '--keep-terminal']),
  );
  assert.deepEqual(parseOptions(['-h']), { help: true });
  assert.equal(parseOptions(['-s', '-k']).error, '-s needs a name. Choose one of: full, bare, synthwave, tokyo.');
});

test('a mistyped name lists the valid ones', () => {
  assert.equal(parseOptions(['--visualizer', 'barz']).error, "unknown visualizer 'barz'. Choose one of: bars, grid, ridge, skyline, wave.");
  assert.match(parseOptions(['--style', 'toString']).error, /Choose one of: full, bare/);
});

test('a flag without its value says so', () => {
  assert.equal(parseOptions(['--style']).error, '--style needs a name. Choose one of: full, bare, synthwave, tokyo.');
  assert.match(parseOptions(['--style', '--fps']).error, /--style needs a name/);
  assert.match(parseOptions(['--size']).error, /--size needs a value/);
});

test('unknown flags are refused', () => {
  for (const arg of ['--styel', 'bars', '--toString', 'toString', '-x', '--verbose=1']) {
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
