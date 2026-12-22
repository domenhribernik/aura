// Keeps a style's settings in a small JSON file, one for each style, or wherever
// --settings says: one file for each shop, say.
import { copyFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { cleanSettings } from '../renderer/settings.js';

export function settingsPath(style, env = process.env, system = process.platform) {
  const home = (system === 'win32' && env.APPDATA) || env.XDG_CONFIG_HOME || join(homedir(), '.config');
  return join(home, 'aura', `${style}.json`);
}

// { values, fresh, problem, save }. save() returns what it kept. `fresh` is true until something has been saved.
export function openSettings(spec, file) {
  const path = resolve(file);
  let saved = null;
  let problem = null;
  let broken = false;
  try {
    saved = JSON.parse(readFileSync(path, 'utf8'));
    if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) throw new Error('it is not a list of settings');
  } catch (err) {
    saved = null;
    if (err.code !== 'ENOENT') {
      broken = true;
      problem = `could not read ${path}: ${err.message}. Using the usual settings.`;
    }
  }
  const { values, refused } = cleanSettings(spec, saved);
  if (refused.length) problem = `${path}: these don't fit and were left out: ${refused.join(', ')}.`;

  return {
    values,
    fresh: saved === null && !broken,
    problem,
    save(next) {
      mkdirSync(dirname(path), { recursive: true });
      // Someone wrote that file by hand: keep what they had.
      if (broken) copyFileSync(path, `${path}.broken`);
      broken = false;
      // Written beside it and moved into place, so a power cut can't leave half a file.
      const clean = cleanSettings(spec, next).values;
      const partial = `${path}.partial`;
      writeFileSync(partial, `${JSON.stringify(clean, null, 2)}\n`);
      renameSync(partial, path);
      return clean;
    },
  };
}
