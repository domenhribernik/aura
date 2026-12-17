// aura's command line: which flags exist, and what to say when one is mistyped.
import { STYLES, VISUALIZERS, COLORS, defaultOf } from '../shared/looks.js';

const CHOICES = { style: STYLES, visualizer: VISUALIZERS, colors: COLORS };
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

export function parseOptions(args) {
  const options = { keepTerminal: false, verbose: false, fps: false };
  for (const [key, names] of Object.entries(CHOICES)) options[key] = defaultOf(names);

  for (let i = 0; i < args.length; i++) {
    const [typed, inline] = args[i].split(/=(.*)/s);
    const flag = SHORT[typed] ?? typed;
    if (flag === '--help') return { help: true };
    if (SWITCHES[flag] && inline === undefined) {
      options[SWITCHES[flag]] = true;
      continue;
    }
    const key = flag.slice(2);
    const names = flag.startsWith('--') && Object.hasOwn(CHOICES, key) ? CHOICES[key] : null;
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
  return { options };
}

export function helpText() {
  const lines = ['Usage: aura [options]', ''];
  for (const [key, names] of Object.entries(CHOICES)) {
    Object.entries(names).forEach(([name, about], i) => {
      const flag = i === 0 ? `  ${shortFor(`--${key}`)}, --${key}` : '';
      lines.push(`${flag.padEnd(20)}${name.padEnd(8)}${about}` + (i === 0 ? ' (default)' : ''));
    });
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
