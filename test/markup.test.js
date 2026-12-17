import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../src/renderer/index.html', import.meta.url), 'utf8');

test('only the title and meta are live regions (the clock must not be announced every second)', () => {
  const live = [...html.matchAll(/<[^>]*aria-live[^>]*>/g)].map((m) => m[0]);
  assert.equal(live.length, 2, live.join('\n'));
  assert.ok(live.some((tag) => tag.includes('id="title"')));
  assert.ok(live.some((tag) => tag.includes('id="meta"')));
});

test('the × is a labelled button outside the now-playing block, so every style keeps it', () => {
  assert.match(html, /<button[^>]*id="close"[^>]*aria-label="Quit aura"/);
  assert.ok(html.indexOf('id="close"') > html.indexOf('</main>'));
});
