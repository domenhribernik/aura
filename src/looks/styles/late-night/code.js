// The code on the screen: aura's own, the very functions that are drawing it, read back out of
// the running program. Nothing here draws.
import { createCoverScene } from '../../../renderer/cover.js';
import { curvePoints, curveY } from '../../../renderer/curve.js';
import { program, target, texture } from '../../../renderer/gl.js';
import { createKick, approach, bassLevel, breathing, gate, mixRgb } from '../../../renderer/motion.js';
import { createNowPlayingView } from '../../../renderer/nowplaying.js';
import { mirroredGradient, trace } from '../../../renderer/paint.js';
import { extractPalette, meanLuminance, paletteFromHex, rgbToOklch, tone } from '../../../renderer/palette.js';
import { createVisualizer } from '../../../renderer/visualizer.js';
import { desk } from './desk.js';
import { createPage } from './page.js';
import { createRoom } from './room.js';
import { createSwell, reach } from './swell.js';
import { createTurn, leftOver } from './turn.js';

const FILES = {
  'visualizer.js': [createVisualizer],
  'swell.js': [createSwell, reach],
  'motion.js': [approach, gate, bassLevel, mixRgb, breathing, createKick],
  'nowplaying.js': [createNowPlayingView],
  'palette.js': [rgbToOklch, tone, meanLuminance, extractPalette, paletteFromHex],
  'turn.js': [leftOver, createTurn],
  'cover.js': [createCoverScene],
  'paint.js': [trace, mirroredGradient, curvePoints, curveY],
  'gl.js': [program, texture, target],
  'desk.js': [desk],
  'page.js': [createPage],
  'room.js': [createRoom],
};

const TOKEN =
  /(?<comment>\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<string>'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)|(?<number>\b\d[\w.]*)|(?<word>[A-Za-z_$][\w$]*)|(?<other>\s+|[^])/g;
const KEYWORDS = new Set(
  'async await break case catch class const continue default do else export extends false finally for from function if import in instanceof let new null of return static switch this throw true try typeof undefined void while yield'.split(' '),
);

// Lines of [kind, text]: comment, string, number, keyword, call, plain.
export function highlight(source) {
  const lines = [[]];
  for (const match of source.matchAll(TOKEN)) {
    let [kind] = Object.entries(match.groups).find(([, text]) => text !== undefined);
    const text = match[0];
    if (kind === 'word') {
      const called = source[match.index + text.length] === '(';
      kind = KEYWORDS.has(text) ? 'keyword' : called ? 'call' : 'plain';
    }
    if (kind === 'other') kind = 'plain';
    text.split('\n').forEach((part, i) => {
      if (i) lines.push([]);
      const line = lines.at(-1);
      if (!part) return;
      if (line.length && line.at(-1)[0] === kind) line.at(-1)[1] += part;
      else line.push([kind, part]);
    });
  }
  return lines;
}

export const lengthOf = (line) => line.reduce((sum, [, text]) => sum + text.length, 0);

const read = new Map();
function open(name) {
  if (!read.has(name)) {
    read.set(name, [...highlight(FILES[name].map((f) => `export ${f}`).join('\n\n')), []]);
  }
  return { name, lines: read.get(name) };
}

// Every song opens files of its own, always the same ones: `count` of them, side by side.
export function filesFor(title, count) {
  let hash = 7;
  for (const char of title ?? '') hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  const names = Object.keys(FILES);
  return Array.from({ length: count }, (_, i) => open(names[(hash + i * 3) % names.length]));
}
