import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCavaConfig, parseCavaLine } from '../src/main/cava.js';

test('buildCavaConfig asks cava for raw ascii stereo frames from the default output', () => {
  const cfg = buildCavaConfig({ barsPerChannel: 48, framerate: 60 });
  for (const line of [
    'method = raw',
    'data_format = ascii',
    'ascii_max_range = 1000',
    'bar_delimiter = 59',
    'frame_delimiter = 10',
    'channels = stereo',
    'bars = 96',
    'framerate = 60',
    'method = pulse',
    'source = auto',
    'autosens = 1',
  ]) {
    assert.ok(cfg.includes(line), `config is missing "${line}"`);
  }
});

test('buildCavaConfig defaults to 48 bars per channel at 60 fps', () => {
  const cfg = buildCavaConfig();
  assert.ok(cfg.includes('bars = 96'));
  assert.ok(cfg.includes('framerate = 60'));
});

test('parseCavaLine splits stereo frames into bass-to-treble channels scaled 0..1', () => {
  const frame = parseCavaLine('1;2;3;4;40;30;20;10;', 4);
  assert.ok(frame);
  assert.deepEqual(Array.from(frame.left, (v) => +v.toFixed(3)), [0.001, 0.002, 0.003, 0.004]);
  // cava 2.4.1 emits the right channel treble→bass; it must come out bass→treble.
  assert.deepEqual(Array.from(frame.right, (v) => +v.toFixed(3)), [0.01, 0.02, 0.03, 0.04]);
  assert.ok(frame.left instanceof Float32Array);
  assert.ok(frame.right instanceof Float32Array);
});

test('parseCavaLine accepts a line without the trailing delimiter', () => {
  const frame = parseCavaLine('1000;0;0;1000', 2);
  assert.deepEqual(Array.from(frame.left), [1, 0]);
  assert.deepEqual(Array.from(frame.right), [1, 0]);
});

test('parseCavaLine rejects frames with the wrong bar count', () => {
  assert.equal(parseCavaLine('1;2;3;', 2), null);
  assert.equal(parseCavaLine('1;2;3;4;5;6;', 2), null);
});

test('parseCavaLine rejects empty and non-numeric lines', () => {
  assert.equal(parseCavaLine('', 2), null);
  assert.equal(parseCavaLine('1;x;3;4;', 2), null);
});

// Needs a FIFO, which Windows doesn't have; there the window listens for itself.
test('startCava delivers frames from a cava that opens raw_target by path', { skip: process.platform === 'win32' }, async () => {
  const { startCava } = await import('../src/main/cava.js');
  const fake = new URL('./fixtures/fake-cava.js', import.meta.url).pathname;
  const frames = [];
  let source;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`only ${frames.length} frames`)), 3000);
    source = startCava({
      barsPerChannel: 2,
      command: process.execPath,
      commandArgs: [fake],
      onFrame: (f) => {
        frames.push(f);
        if (frames.length === 3) {
          clearTimeout(timer);
          resolve();
        }
      },
    });
  });
  source.stop();
  assert.deepEqual(Array.from(frames[2].left, (v) => +v.toFixed(2)), [0.3, 0.3]);
});
