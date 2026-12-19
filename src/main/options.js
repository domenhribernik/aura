// aura's command line: which flags exist, and what to say when one is mistyped.
// The looks (style, visualizer, colors) are whatever findLooks() found.
import { DEFAULT_STYLE } from './looks.js';

const SWITCHES = { __proto__: null, '--keep-terminal': 'keepTerminal', '--verbose': 'verbose', '--fps': 'fps' };
const VALUES = { __proto__: null, '--size': 'size', '--screenshot': 'screenshot', '--after': 'after', '--fake': 'fake' };
const SHORT = {
  __proto__: null,
  '-s': '--style',
  '-v': '--visualizer',
  '-c': '--colors',
  '-k': '--keep-terminal',
  '-h': '--help',
};
const shortFor = (long) => Object.keys(SHORT).find((short) => SHORT[short] === long);

// argv is [electron, ...chromium switches, app folder, ...what the user typed].
export function appArgs(argv) {
  const app = argv.findIndex((arg, i) => i > 0 && !arg.startsWith('-'));
  return app === -1 ? [] : argv.slice(app + 1);
}

export function parseOptions(args, looks) {
  const options = { keepTerminal: false, verbose: false, fps: false };

  for (let i = 0; i < args.length; i++) {
    const [typed, inline] = args[i].split(/=(.*)/s);
    const flag = SHORT[typed] ?? typed;
    if (flag === '--help') return { help: true };
    if (SWITCHES[flag] && inline === undefined) {
      options[SWITCHES[flag]] = true;
      continue;
    }
    const key = flag.slice(2);
    const names = flag.startsWith('--') && Object.hasOwn(looks, key) ? looks[key] : null;
    if (!names && !VALUES[flag]) {
      return { error: `unknown option '${args[i]}'. Run aura --help to see them all.` };
    }
    const next = args[i + 1];
    const value = inline ?? (next === undefined || next.startsWith('-') ? '' : args[++i]);
    if (names && !Object.hasOwn(names, value)) {
      const said = value ? `unknown ${key} '${value}'` : `${typed} needs a name`;
      return { error: `${said}. Choose one of: ${Object.keys(names).join(', ')}.` };
    }
    if (!value) return { error: `${flag} needs a value.` };
    options[names ? key : VALUES[flag]] = value;
  }
  // A style brings a visualizer and colours; typing either flag replaces it.
  options.style ??= DEFAULT_STYLE;
  const { visualizer, colors } = looks.style[options.style];
  options.visualizer ??= visualizer;
  options.colors ??= colors;
  return { options };
}

export function helpText(looks) {
  const lines = ['Usage: aura [options]', ''];
  for (const [key, choices] of Object.entries(looks)) {
    Object.entries(choices).forEach(([name, { about, visualizer, colors }], i) => {
      const flag = i === 0 ? `  ${shortFor(`--${key}`)}, --${key}` : '';
      const brings = key === 'style' ? ` (${visualizer}, ${colors})` : '';
      const usual = key === 'style' && name === DEFAULT_STYLE ? ' (default)' : '';
      lines.push(`${flag.padEnd(20)}${name.padEnd(11)}${about}${brings}${usual}`);
    });
    if (key === 'style') {
      lines.push(`${''.padEnd(20)}In brackets: the visualizer and colors it brings. -v and -c change them.`);
    }
    lines.push('');
  }
  lines.push(
    "  -k, --keep-terminal       don't hide the terminal while aura is open",
    '      --verbose             print diagnostics',
    '  -h, --help                show this',
    '',
    'Keys: space play/pause, left/right previous/next, f fullscreen, q quit',
  );
  return lines.join('\n');
}
