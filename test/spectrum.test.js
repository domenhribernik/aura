import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bandEdges, createSpectrum } from '../src/renderer/spectrum.js';

const FFT = 4096;
const RATE = 48000;
const SILENT = new Float32Array(FFT / 2).fill(-Infinity);

// What an analyser reports for some tones: { hz: dB }, quiet everywhere else.
function heard(tones, rate = RATE) {
  const db = new Float32Array(FFT / 2).fill(-140);
  for (const [hz, level] of Object.entries(tones)) {
    const bin = Math.round((hz * FFT) / rate);
    db[bin] = level;
    db[bin - 1] = db[bin + 1] = level - 6;
  }
  return db;
}
const settled = (spectrum, left, right, ms = 4000) => {
  let frame;
  for (let t = 0; t < ms; t += 16) frame = spectrum(left, right, 16);
  return frame;
};
const loudest = (bands) => bands.indexOf(Math.max(...bands));

test('the bands run from 40 Hz to 16 kHz without a gap', () => {
  const edges = bandEdges(48);
  assert.equal(edges.length, 49);
  assert.equal(Math.round(edges[0]), 40);
  assert.equal(Math.round(edges[48]), 16000);
  for (let i = 0; i < 48; i++) assert.ok(edges[i + 1] > edges[i]);
});

test('a tone shows in its own band, on the side it plays on', () => {
  for (const [bands, rate] of [[48, 48000], [24, 44100], [48, 96000], [48, 192000]]) {
    const edges = bandEdges(bands);
    for (const hz of [250, 1000, 8000]) {
      const { left, right } = settled(createSpectrum({ bands, sampleRate: rate, fftSize: FFT }), heard({ [hz]: -30 }, rate), SILENT);
      const at = loudest(left);
      assert.ok(Math.abs(at - edges.findIndex((edge) => edge > hz) + 1) <= 1, `${hz} Hz at ${rate} is in band ${at}`);
      assert.ok(right.every((v) => v === 0));
    }
  }
});

test('every band can move, the lowest ones too', () => {
  const { left } = settled(createSpectrum({ bands: 48, sampleRate: RATE, fftSize: FFT }), new Float32Array(FFT / 2).fill(-40), SILENT);
  assert.ok(left.every((v) => v > 0.05 && v <= 1), Array.from(left).join(' '));
});

test('a player turned down low fills the window like a loud one', () => {
  const at = (level) => {
    const spectrum = createSpectrum({ bands: 48, sampleRate: RATE, fftSize: FFT });
    return settled(spectrum, heard({ 100: level, 2000: level - 12 }), SILENT);
  };
  const loud = at(-15).left;
  const quiet = at(-50).left;
  assert.ok(Math.max(...loud) > 0.7);
  loud.forEach((v, i) => assert.ok(Math.abs(v - quiet[i]) < 0.03, `band ${i}: ${v} and ${quiet[i]}`));
});

test('silence and hiss stay flat', () => {
  const spectrum = createSpectrum({ bands: 48, sampleRate: RATE, fftSize: FFT });
  for (const sound of [SILENT, new Float32Array(FFT / 2).fill(-115)]) {
    const { left, right } = settled(spectrum, sound, sound, 60_000);
    assert.ok([...left, ...right].every((v) => v < 0.04)); // the visualizer's own floor
  }
});

test('nothing goes past the top, even when loud comes out of quiet', () => {
  const spectrum = createSpectrum({ bands: 48, sampleRate: RATE, fftSize: FFT });
  settled(spectrum, heard({ 100: -60 }), SILENT);
  for (let i = 0; i < 60; i++) {
    const { left } = spectrum(heard({ 100: -5 }), SILENT, 16);
    assert.ok(left.every((v) => v >= 0 && v <= 1));
  }
});

test('a quiet passage stays quieter than the loud one before it', () => {
  const spectrum = createSpectrum({ bands: 48, sampleRate: RATE, fftSize: FFT });
  settled(spectrum, heard({ 100: -20 }), SILENT);
  const { left } = settled(spectrum, heard({ 100: -40 }), SILENT, 1000);
  assert.ok(Math.max(...left) < 0.4);
});

// ── From sound to what the styles react to ──────────────────────────────────
import { createKick, approach, bassLevel, gate } from '../src/renderer/motion.js';
import { createEar } from '../src/looks/styles/cat/ear.js';
import { analyse, drums, piano } from './fixtures/sound.js';

function played(samples) {
  const dt = 1000 / 60;
  const spectrum = createSpectrum({ bands: 48, sampleRate: RATE, fftSize: FFT });
  const kick = createKick();
  const ear = createEar();
  const shown = [new Float32Array(48), new Float32Array(48)];
  const seconds = samples.length / RATE;
  let bass = 0;
  let kicks = 0;
  for (let i = 1; i <= seconds * 60; i++) {
    const db = analyse(samples, Math.round((i * RATE) / 60));
    const frame = spectrum(db, db, dt);
    const targets = [gate(frame.left, 0.04), gate(frame.right, 0.04)]; // as visualizer.js does it
    shown.forEach((side, c) => side.forEach((v, b) => (side[b] = approach(v, targets[c][b], dt, 35, 180))));
    bass = approach(bass, bassLevel(...targets), dt, 40, 260);
    if (kick(bass, dt) && i > 120) kicks++;
    ear.hear(...shown, dt);
    if (i === 60) ear.forget(); // the start is a jump out of silence
  }
  return { kicks: kicks / (seconds - 2), storm: ear.storm };
}

test('drums land a kick on every beat, and are lively enough to upset the cat', () => {
  const { kicks, storm } = played(drums(8));
  assert.ok(Math.abs(kicks - 2) < 0.4, `${kicks} kicks a second`);
  assert.ok(storm > 0.15, `storm ${storm}`);
});

test('soft piano has no kicks and leaves the cat in peace', () => {
  const { kicks, storm } = played(piano(8));
  assert.equal(kicks, 0);
  assert.ok(storm < 0.09, `storm ${storm}`);
});
