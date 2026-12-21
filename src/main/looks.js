// Finds every look in src/looks/ and checks that it can work, so adding one
// means adding its file. What each kind must export is in README.md.
import { existsSync, readdirSync } from 'node:fs';
import { settingsProblem } from '../renderer/settings.js';

export const DEFAULT_STYLE = 'full';
const LOOKS = new URL('../looks/', import.meta.url);

const isFunction = (value) => typeof value === 'function';

// Each kind of look: its flag, its folder, how its files are named, and what is
// wrong with one (the first problem, or undefined).
const KINDS = {
  style: {
    folder: 'styles/',
    file: (entry) => (entry.isDirectory() ? `${entry.name}/index.js` : null),
    problem: ({ visualizer, colors, createScene, horizon, settings }, found, url) => {
      if (!visualizer) return 'visualizer is missing';
      if (!(visualizer.bandsPerChannel > 0)) return "its visualizer's bandsPerChannel is missing";
      if (!isFunction(visualizer.draw) || !isFunction(visualizer.drawGlow)) return 'its visualizer needs both draw and drawGlow';
      if (!Object.hasOwn(found.colors, colors ?? '')) return `there are no colors '${colors}'`;
      if (!isFunction(createScene)) return 'createScene is missing';
      if (horizon !== undefined && !(horizon > 0 && horizon < 1)) return 'horizon must be between 0 and 1';
      if (settings && settingsProblem(settings)) return settingsProblem(settings);
      if (!existsSync(new URL('style.css', url))) return 'it has no style.css beside it';
    },
  },
  colors: {
    folder: 'colors/',
    file: (entry) => (entry.name.endsWith('.js') ? entry.name : null),
    problem: ({ palette }) => {
      if (palette !== undefined && !isFunction(palette)) return 'palette must be a function';
    },
  },
};

const NAME = /^[a-z][a-z0-9-]*$/;

async function load(url, path) {
  let look;
  try {
    look = (await import(url)).default;
  } catch (err) {
    throw new Error(`could not load src/looks/${path}: ${err.message}`);
  }
  if (typeof look?.about !== 'string') throw new Error(`src/looks/${path}: its default export needs an 'about' line.`);
  return look;
}

// { style, colors }, each { name: look } the default style first, then by name.
export async function findLooks(root = LOOKS) {
  const found = {};
  const paths = {};
  for (const [kind, { folder, file }] of Object.entries(KINDS)) {
    const files = readdirSync(new URL(folder, root), { withFileTypes: true })
      .map((entry) => [entry.name.replace(/\.js$/, ''), file(entry)])
      .filter(([name, path]) => path && NAME.test(name))
      .sort(([a], [b]) => (b === DEFAULT_STYLE) - (a === DEFAULT_STYLE) || (a < b ? -1 : 1));
    const looks = await Promise.all(files.map(([, path]) => load(new URL(folder + path, root), folder + path)));
    found[kind] = Object.fromEntries(files.map(([name], i) => [name, looks[i]]));
    paths[kind] = Object.fromEntries(files.map(([name, path]) => [name, folder + path]));
  }
  for (const [kind, { problem }] of Object.entries(KINDS)) {
    for (const [name, look] of Object.entries(found[kind])) {
      const path = paths[kind][name];
      const wrong = problem(look, found, new URL(path, root));
      if (wrong) throw new Error(`src/looks/${path}: ${wrong}.`);
    }
  }
  return found;
}
