// Cover art → data URL, in the main process: the window can then read the
// pixels for its palette (no cross-origin taint) and file:// art just works.
import { readFile, stat } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 5000;
const CACHE_SIZE = 8;

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
};

const cache = new Map(); // url → data URL, oldest first

const toDataUrl = (mime, bytes) => `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;

async function fromFile(url) {
  const path = fileURLToPath(url);
  const info = await stat(path);
  if (!info.isFile() || info.size > MAX_BYTES) return null;
  const mime = MIME_BY_EXT[extname(path).toLowerCase()] ?? 'image/jpeg';
  return toDataUrl(mime, await readFile(path));
}

async function fromHttp(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) return null;
  const mime = (res.headers.get('content-type') ?? 'image/jpeg').split(';')[0].trim();
  if (!mime.startsWith('image/')) return null;
  const bytes = await res.arrayBuffer();
  if (bytes.byteLength > MAX_BYTES) return null;
  return toDataUrl(mime, bytes);
}

export async function loadArtwork(url) {
  if (!url) return null;
  if (url.startsWith('data:')) {
    return url.startsWith('data:image/') && url.length <= MAX_BYTES * 1.4 ? url : null;
  }
  if (cache.has(url)) return cache.get(url);
  let dataUrl = null;
  try {
    if (url.startsWith('file://')) dataUrl = await fromFile(url);
    else if (url.startsWith('https://') || url.startsWith('http://')) dataUrl = await fromHttp(url);
  } catch {
    dataUrl = null; // missing file, network error, timeout
  }
  if (dataUrl) {
    cache.set(url, dataUrl);
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value);
  }
  return dataUrl;
}

// Wraps a loader so only the newest request wins: when a newer call starts
// before an older one resolves, the older one resolves 'stale'.
export function createLatestLoader(load) {
  let generation = 0;
  return async (url) => {
    const mine = ++generation;
    const dataUrl = await load(url);
    return mine === generation ? { url, dataUrl } : 'stale';
  };
}
