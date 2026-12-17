// playerctl as aura's view of MPRIS: one long-running `metadata --follow` for
// every player, a periodic `-l` to notice players that quit, and one-shot
// control commands.
import { spawn, execFile } from 'node:child_process';
import { PLAYERCTL_FORMAT, parsePlayerLine, PlayerTable } from './players.js';

const PRUNE_EVERY_MS = 5000;
const RESTART_AFTER_MS = 2000;

export function startPlayerctl({ onState, command = 'playerctl', commandArgs = [] }) {
  const table = new PlayerTable();
  let child = null;
  let stopped = false;
  let restartTimer = null;

  const run = (args, cb) =>
    execFile(command, [...commandArgs, ...args], { timeout: 3000 }, cb ?? (() => {}));

  const prune = () =>
    run(['-l'], (err, stdout) => {
      if (stopped) return;
      // "No players found" exits non-zero with empty stdout: that is a valid answer.
      const names = (stdout ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
      if (err && names.length === 0 && err.code !== 1) return;
      table.retain(names);
      onState(table.active());
    });

  const follow = () => {
    let buffer = '';
    child = spawn(
      command,
      [...commandArgs, '--all-players', 'metadata', '--follow', '--format', PLAYERCTL_FORMAT],
      { stdio: ['ignore', 'pipe', 'ignore'] },
    );
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      buffer += chunk;
      let nl;
      while ((nl = buffer.indexOf('\n')) !== -1) {
        const raw = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        const state = parsePlayerLine(raw);
        if (state) {
          table.update(state, Date.now());
          onState(table.active());
        } else if (raw.trim() === '') {
          prune(); // playerctl prints an empty line when a player goes away
        }
      }
    });
    const restart = () => {
      child = null;
      if (!stopped) restartTimer = setTimeout(follow, RESTART_AFTER_MS);
    };
    child.on('error', restart);
    child.on('exit', restart);
  };

  follow();
  const pruneTimer = setInterval(prune, PRUNE_EVERY_MS);

  return {
    stop() {
      stopped = true;
      clearInterval(pruneTimer);
      clearTimeout(restartTimer);
      child?.removeAllListeners('exit');
      child?.kill();
    },
    control(action) {
      const active = table.active();
      if (active) run(['-p', active.player, action]);
    },
  };
}
