import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutFor } from '../src/renderer/layout.js';

const np = (extra) => ({ status: 'Playing', title: 'T', artDataUrl: null, artPending: false, ...extra });

test('nothing playing: empty, no cover', () => {
  assert.deepEqual(layoutFor(null), { empty: true, noArt: true });
});

test('a track whose cover is still loading keeps the cover slot (no jump when it lands)', () => {
  assert.deepEqual(layoutFor(np({ artPending: true })), { empty: false, noArt: false });
});

test('a track with a cover has the cover slot', () => {
  assert.deepEqual(layoutFor(np({ artDataUrl: 'data:a' })), { empty: false, noArt: false });
});

test('a track known to have no cover (ads) gives the text the cover place', () => {
  assert.deepEqual(layoutFor(np({ artDataUrl: null })), { empty: false, noArt: true });
});

test('a position tick (cover unchanged, undefined) keeps the cover slot as it was', () => {
  assert.equal(layoutFor(np({ artDataUrl: undefined }), { noArt: true }).noArt, true);
  assert.equal(layoutFor(np({ artDataUrl: undefined }), { noArt: false }).noArt, false);
});
