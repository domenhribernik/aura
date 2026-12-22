// aura on Linux: cava hears, playerctl knows the song, KWin hides the terminal.
import { isatty } from 'node:tty';
import { startCava } from '../cava.js';
import { startPlayerctl } from '../playerctl.js';
import { ancestorPids, hideTerminal } from '../terminal.js';

export default {
  startSound: startCava,
  startPlayers: startPlayerctl,
  takeTerminal: async (auraPid) => isatty(0) && hideTerminal({ auraPid, ancestors: ancestorPids(auraPid) }),
};
