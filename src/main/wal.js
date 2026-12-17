// The current pywal palette, for --colors wal.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const WAL_PATH = join(homedir(), '.cache/wal/colors.json');

// color1 … color6 are the accents; 0 and 7 are background and foreground.
export function readWalColors(path = WAL_PATH) {
  let colors;
  try {
    ({ colors } = JSON.parse(readFileSync(path, 'utf8')));
  } catch (err) {
    if (err.code === 'ENOENT') throw new Error(`no pywal colours at ${path}. Run wal first.`);
    throw new Error(`could not read the pywal colours in ${path}.`);
  }
  const accents = [1, 2, 3, 4, 5, 6].map((i) => colors?.[`color${i}`]);
  if (!accents.every((c) => /^#[0-9a-f]{6}$/i.test(c))) {
    throw new Error(`could not read the pywal colours in ${path}.`);
  }
  return accents;
}
