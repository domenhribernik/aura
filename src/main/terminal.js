// Gives aura the terminal's place: hides the window `aura` was typed in and
// brings it back when aura goes. KWin does the work (kwin/swallow.js).
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const SCRIPT = new URL('./kwin/swallow.js', import.meta.url);

const readStatFile = (pid) => readFileSync(`/proc/${pid}/stat`, 'utf8');

// The process's parents, nearest first: shell, then terminal, and so on up.
export function ancestorPids(pid, readStat = readStatFile) {
  const pids = [];
  for (;;) {
    let stat;
    try {
      stat = readStat(pid);
    } catch {
      return pids;
    }
    // "pid (name) state ppid …": the name may itself contain spaces or brackets.
    pid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);
    if (!(pid > 1) || pids.includes(pid)) return pids;
    pids.push(pid);
  }
}

const busctl = async (...args) => {
  const { stdout } = await promisify(execFile)(
    'busctl',
    ['--user', '--timeout=1', 'call', 'org.kde.KWin', ...args],
    { timeout: 1500 },
  );
  return stdout;
};

// Resolves once KWin is watching for aura's window, so show it after this.
// Resolves false, and hides nothing, when there is no KWin to ask.
export async function hideTerminal({ auraPid, ancestors, call = busctl }) {
  const dir = mkdtempSync(join(tmpdir(), 'aura-kwin-'));
  const name = `aura-swallow-${auraPid}`;
  const path = join(dir, 'swallow.js');
  try {
    writeFileSync(
      path,
      `const AURA_PID = ${auraPid};
const ANCESTOR_PIDS = ${JSON.stringify(ancestors)};
const SCRIPT_NAME = ${JSON.stringify(name)};
${readFileSync(SCRIPT, 'utf8')}`,
    );
    const scripting = ['/Scripting', 'org.kde.kwin.Scripting'];
    const id = /^i (\d+)/.exec(await call(...scripting, 'loadScript', 'ss', path, name))?.[1];
    if (id === undefined) return false;
    await call(`/Scripting/Script${id}`, 'org.kde.kwin.Script', 'run');
    return true;
  } catch {
    return false;
  } finally {
    rmSync(dir, { recursive: true, force: true }); // run() has read it by now
  }
}
