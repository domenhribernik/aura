// aura on Windows: the window hears the computer itself (src/renderer/ears.js), and
// the system's own media controls know the song. The terminal stays: its window may
// hold other tabs, or be VS Code.
import { startWindowsPlayers } from '../windows/players.js';

export default {
  startSound: null,
  startPlayers: startWindowsPlayers,
  takeTerminal: async () => false,
};
