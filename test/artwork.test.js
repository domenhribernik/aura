import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadArtwork, createLatestLoader } from '../src/main/artwork.js';

// 1×1 transparent PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

function serve(handler) {
  return new Promise((resolve) => {
    const server = createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() });
    });
  });
}

test('loadArtwork reads file:// art into a data URL', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'aura-art-'));
  const file = join(dir, 'cover.png');
  writeFileSync(file, PNG);
  const url = await loadArtwork(pathToFileURL(file).href);
  assert.equal(url, `data:image/png;base64,${PNG.toString('base64')}`);
});

test('loadArtwork returns null for a missing file', async () => {
  assert.equal(await loadArtwork('file:///nonexistent/aura/cover.jpg'), null);
});

test('loadArtwork returns null for null and unsupported schemes', async () => {
  assert.equal(await loadArtwork(null), null);
  assert.equal(await loadArtwork('ftp://example.com/cover.jpg'), null);
});

test('loadArtwork returns null on an HTTP error', async () => {
  const s = await serve((req, res) => {
    res.writeHead(404);
    res.end();
  });
  try {
    assert.equal(await loadArtwork(`${s.url}/missing.jpg`), null);
  } finally {
    s.close();
  }
});

test('loadArtwork fetches http art with the served content type', async () => {
  const s = await serve((req, res) => {
    res.writeHead(200, { 'content-type': 'image/jpeg' });
    res.end(PNG);
  });
  try {
    const url = await loadArtwork(`${s.url}/cover.jpg`);
    assert.ok(url.startsWith('data:image/jpeg;base64,'));
  } finally {
    s.close();
  }
});

test('createLatestLoader marks an older load stale when a newer one starts', async () => {
  const delays = { A: 80, B: 10 };
  const load = (url) => new Promise((r) => setTimeout(() => r(`data:${url}`), delays[url]));
  const latest = createLatestLoader(load);
  const a = latest('A');
  const b = latest('B');
  assert.deepEqual(await b, { url: 'B', dataUrl: 'data:B' });
  assert.equal(await a, 'stale');
});

test('createLatestLoader returns the result when nothing newer started', async () => {
  const latest = createLatestLoader(async (url) => (url ? `data:${url}` : null));
  assert.deepEqual(await latest('A'), { url: 'A', dataUrl: 'data:A' });
  assert.deepEqual(await latest(null), { url: null, dataUrl: null });
});

test('loadArtwork passes through data:image URLs some players send', async () => {
  const url = `data:image/png;base64,${PNG.toString('base64')}`;
  assert.equal(await loadArtwork(url), url);
  assert.equal(await loadArtwork('data:text/html,<b>no</b>'), null);
});
