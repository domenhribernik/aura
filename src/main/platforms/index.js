// Everything that aura needs from the system it runs on. Another system is another
// file here, with a default export of:
//   startSound({ barsPerChannel, framerate, onFrame, onExit }) → { stop }
//       calls onFrame({ left, right }), bands from bass to treble, 0 to 1;
//       or null, and the window listens for itself
//   startPlayers({ onState, onExit }) → { stop, control(action) }
//       calls onState(state or null); what is in a state is in ../players.js
//   takeTerminal(auraPid) → true once the terminal will make way for the window
const FILES = { __proto__: null, win32: './win32.js' };

export const platformFile = (name) => FILES[name] ?? './linux.js';

export const loadPlatform = async (name = process.platform) => (await import(platformFile(name))).default;
