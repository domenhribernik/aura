// What's playing on Windows: players.ps1 watches the system's media controls (the
// ones beside the volume slider) and this turns what it says into player states.
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PlayerTable } from '../players.js';

const SCRIPT = fileURLToPath(new URL('./players.ps1', import.meta.url));
// By its full path: whatever else is called powershell stays out of it.
const POWERSHELL = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
const RESTART_MS = 2000;
const RESTART_MAX_MS = 60_000;

const alive = (pid) => {
  try {
    process.kill(pid, 0); // only asks
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
};

// A folder for this aura's covers. Ctrl+C on Windows ends everything on the spot, so
// each start also clears up after any aura that couldn't.
export function coverFolder(root = tmpdir()) {
  for (const name of readdirSync(root)) {
    const pid = /^aura-covers-(\d+)-/.exec(name)?.[1];
    if (pid && !alive(Number(pid))) rmSync(join(root, name), { recursive: true, force: true });
  }
  return mkdtempSync(join(root, `aura-covers-${process.pid}-`));
}

// Turns one player's lines into states. Windows says where a song was and when
// that was true, and after a new title it goes on giving the old song's time for a
// moment: until that changes, count from the title.
export function createReader() {
  let last = null;
  let since = 0;
  let oldTime = null; // the updatedMs that belongs to the song before

  return (line, nowMs) => {
    const newSong = last !== null && (line.title !== last.title || line.artist !== last.artist);
    if (newSong) {
      since = nowMs;
      oldTime = line.updatedMs === last.updatedMs ? line.updatedMs : null;
    } else if (line.updatedMs !== oldTime) {
      oldTime = null;
    }
    const status =
      line.status === 'Playing' || line.status === 'Paused' ? line.status
      : line.status === 'Changing' ? (last?.status ?? 'Playing')
      : 'Stopped';
    last = { ...line, status };

    const known = line.lengthMs > 0; // else a stream, or a player that doesn't say
    const from = oldTime === null ? line.positionMs : 0;
    const at = oldTime === null ? line.updatedMs : since;
    const position = from + (status === 'Playing' ? Math.max(0, nowMs - at) : 0);
    return {
      player: line.player,
      status,
      title: line.title || null,
      artist: line.artist || null,
      album: line.album || null,
      artUrl: line.artUrl || null,
      lengthUs: known ? Math.round(line.lengthMs * 1000) : null,
      positionUs: known ? Math.round(Math.min(position, line.lengthMs) * 1000) : null,
    };
  };
}

export function startWindowsPlayers({ onState, onExit = () => {}, command = POWERSHELL, commandArgs }) {
  const covers = coverFolder();
  const args = commandArgs ?? ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-Covers', covers];
  const table = new PlayerTable();
  let readers = new Map();
  let child = null;
  let stopped = false;
  let restartTimer = null;
  let restartMs = RESTART_MS;

  function hear(text) {
    let line;
    try {
      line = JSON.parse(text);
    } catch {
      return; // not ours
    }
    if (Array.isArray(line.players)) {
      table.retain(line.players);
      for (const id of readers.keys()) if (!line.players.includes(id)) readers.delete(id);
    } else if (line.player) {
      if (!readers.has(line.player)) readers.set(line.player, createReader());
      table.update(readers.get(line.player)(line, Date.now()), Date.now());
    }
    restartMs = RESTART_MS; // it works
    onState(table.active());
  }

  function run() {
    let buffer = '';
    let complaint = '';
    let ended = false;
    child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      const lines = (buffer + chunk).split('\n');
      buffer = lines.pop();
      lines.forEach((text) => !stopped && text.trim() && hear(text));
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => (complaint = (complaint + chunk).slice(-500)));
    child.stdin.on('error', () => {}); // it has gone; 'exit' says so
    const end = (err) => {
      if (ended) return;
      ended = true;
      child = null;
      if (stopped) return;
      onExit(new Error(complaint.trim() || err));
      readers = new Map();
      table.retain([]);
      onState(null);
      restartTimer = setTimeout(run, restartMs);
      restartMs = Math.min(restartMs * 2, RESTART_MAX_MS);
    };
    child.on('error', (err) => end(err.message));
    child.on('exit', (code) => end(`it stopped (${code})`));
  }
  run();

  return {
    stop() {
      stopped = true;
      clearTimeout(restartTimer);
      child?.stdin.end();
      child?.kill();
      rmSync(covers, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
    },
    control(action) {
      const active = table.active();
      if (active) child?.stdin.write(`${action} ${active.player}\n`);
    },
  };
}
