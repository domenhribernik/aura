// aura's command line: which flags exist, and what to say when one is mistyped.
// The looks (style, colors) are whatever findLooks() found.
import { DEFAULT_STYLE } from './looks.js';

const SWITCHES = { __proto__: null, '--keep-terminal': 'keepTerminal', '--verbose': 'verbose', '--fps': 'fps', '--tv': 'tv' };
const VALUES = { __proto__: null, '--settings': 'settings', '--size': 'size', '--screenshot': 'screenshot', '--after': 'after', '--fake': 'fake' };
const SHORT = {
  __proto__: null,
  '-s': '--style',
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
  const options = { keepTerminal: false, verbose: false, fps: false, tv: false };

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
  // A style brings its own colours, unless others are typed.
  options.style ??= DEFAULT_STYLE;
  options.ownColors = options.colors === undefined;
  options.colors ??= looks.style[options.style].colors;
  if (options.settings && !looks.style[options.style].settings) {
    return { error: `the style '${options.style}' has no settings.` };
  }
  return { options };
}

export function helpText(looks) {
  const lines = ['Usage: aura [options]', ''];
  const withSettings = Object.keys(looks.style).filter((name) => looks.style[name].settings).join(', ');
  for (const [key, choices] of Object.entries(looks)) {
    Object.entries(choices).forEach(([name, { about, colors }], i) => {
      const flag = i === 0 ? `  ${shortFor(`--${key}`)}, --${key}` : '';
      const brings = key === 'style' ? ` (${colors})` : '';
      const usual = key === 'style' && name === DEFAULT_STYLE ? ' (default)' : '';
      lines.push(`${flag.padEnd(20)}${name.padEnd(11)}${about}${brings}${usual}`);
    });
    if (key === 'style') {
      lines.push(`${''.padEnd(20)}In brackets: the colors it brings. -c changes them.`);
    }
    lines.push('');
  }
  lines.push(
    "  -k, --keep-terminal       don't hide the terminal while aura is open",
    '      --tv                  full screen, for a screen on a wall: stays awake, hides the pointer',
    `      --settings <file>     where to keep the settings of a style that has them (${withSettings})`,
    '      --verbose             print diagnostics',
    '  -h, --help                show this',
    '',
    'Keys: space play/pause, left/right previous/next, f fullscreen, s settings, q quit',
  );
  return lines.join('\n');
}
