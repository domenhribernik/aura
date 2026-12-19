import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARM, LABEL, PIVOT, PLATTER, REST, createDeck, grooveAngle } from '../src/looks/styles/vinyl/deck.js';
import { tableTones } from '../src/looks/styles/vinyl/paint.js';
import { wrap } from '../src/looks/styles/vinyl/ripple.js';

const needle = (angle) => Math.hypot(PIVOT.x + ARM * Math.cos(angle), PIVOT.y + ARM * Math.sin(angle));
const run = (deck, ms, each = () => {}) => {
  for (let t = 0; t < ms; t += 16) {
    deck.step(16);
    each();
  }
};
const playing = (song = 'a', options) => {
  const deck = createDeck(options);
  deck.setPlaying(true);
  deck.setReady(true);
  deck.change(song);
  run(deck, 4000);
  return deck;
};
const songs = (deck) => deck.plates().map((p) => p.song);

test('the needle crosses the grooves once, from the rim to the label', () => {
  let before = Infinity;
  for (let done = 0; done <= 1; done += 0.05) {
    const r = needle(grooveAngle(done));
    assert.ok(r < before && r < 1 && r > LABEL, `${done}: ${r}`);
    before = r;
  }
  assert.ok(needle(REST) > PLATTER);
});

test('the arm follows the song with its needle down', () => {
  const deck = playing();
  deck.setDone(0.5);
  run(deck, 3000);
  assert.ok(Math.abs(deck.arm.angle - grooveAngle(0.5)) < 0.005);
  assert.equal(deck.arm.lift, 0);
});

test('a new song: the arm clears the record before it moves, and one record is left', () => {
  const deck = playing('a');
  deck.setDone(0.9);
  run(deck, 3000);
  const [old] = deck.plates();
  deck.change('b');
  run(deck, 5000, () => {
    const moving = deck.plates().some((p) => p.x !== 0 && p.phase !== 'waiting');
    if (moving) assert.ok(needle(deck.arm.angle) > 1, 'the arm is over a moving record');
    const visible = deck.plates().filter((p) => p.phase !== 'waiting');
    assert.ok(visible.length <= 1, 'two records at once');
  });
  assert.equal(old.x, -1);
  assert.deepEqual(songs(deck), ['b']);
  assert.equal(deck.plates()[0].phase, 'down');
});

test('a record waits for its cover', () => {
  const deck = createDeck();
  deck.setPlaying(true);
  deck.setReady(false);
  deck.change('a');
  run(deck, 3000);
  assert.equal(deck.plates()[0].phase, 'waiting');
  deck.setReady(true);
  run(deck, 2000);
  assert.equal(deck.plates()[0].phase, 'down');
});

test('skipping quickly ends on the last song, with no pile of records', () => {
  const deck = playing('a');
  for (const song of ['b', 'c', 'd', 'e']) {
    deck.change(song);
    run(deck, 300);
    assert.ok(deck.plates().length <= 3);
  }
  run(deck, 6000);
  assert.deepEqual(songs(deck), ['e']);
});

test('nothing playing: an empty platter and the arm at rest', () => {
  const deck = playing();
  deck.change(null);
  run(deck, 5000);
  assert.deepEqual(songs(deck), []);
  assert.ok(Math.abs(deck.arm.angle - REST) < 0.005);
});

test('paused: the record stops turning and the needle leaves the groove', () => {
  const deck = playing();
  deck.setPlaying(false);
  run(deck, 8000);
  const [plate] = deck.plates();
  const { turn } = plate;
  run(deck, 1000);
  assert.ok(plate.turn - turn < 0.001);
  assert.ok(deck.arm.lift > 0.5);
});

test('reduced motion: records fade in place', () => {
  const deck = playing('a', { calm: true });
  deck.change('b');
  run(deck, 4000, () => deck.plates().forEach((p) => assert.ok(p.x === 0 && p.lift === 0)));
  assert.equal(deck.plates()[0].alpha, 1);
});

test('white words are legible on the table, whatever the colour', () => {
  const luminance = (rgb) => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const colour of [[255, 60, 60], [250, 230, 80], [90, 240, 120], [80, 220, 255], [65, 105, 225], [240, 120, 240]]) {
    const { lit, flat } = tableTones([colour]);
    assert.ok(1.05 / (luminance(lit) + 0.05) > 4.5, `lit ${colour}`);
    // Times and artist are white at 80 %.
    const soft = flat.map((v) => 0.8 * 255 + 0.2 * v);
    assert.ok((luminance(soft) + 0.05) / (luminance(flat) + 0.05) > 4.5, `flat ${colour}`);
  }
});

test('ripple closes its line: bass at the sides, silence a perfect circle', () => {
  const bass = Float32Array.from({ length: 24 }, (_, i) => (i < 4 ? 1 : 0));
  const none = new Float32Array(24);
  const both = wrap(bass, bass);
  const n = both.length;
  assert.ok(both[0] > 0.5 && both[n / 2] > 0.5);
  assert.ok(both[n / 4] < 0.01 && both[(3 * n) / 4] < 0.01);
  const onlyLeft = wrap(bass, none);
  assert.ok(onlyLeft[n / 2] > 0.5 && onlyLeft[0] < 0.01);
  assert.ok(wrap(none, none).every((v) => v === 0));
  both.forEach((v, i) => assert.ok(Math.abs(v - both[(i + 1) % n]) < 0.2, `a corner at ${i}`));
});
