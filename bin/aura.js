#!/usr/bin/env node
// The `aura` command that `npm link` makes, on every system. (bin/aura is the older
// one for Linux: it replaces itself with Electron, so no Node stays behind.)
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

const repo = fileURLToPath(new URL('..', import.meta.url));
const typed = process.argv.slice(2);
const switches = [
  ...(process.platform === 'linux' ? ['--ozone-platform-hint=auto'] : []),
  // Chromium logs harmless errors; --verbose asks for everything.
  ...(typed.includes('--verbose') ? [] : ['--log-level=3']),
];

const child = spawn(electron, [...switches, repo, ...typed], { stdio: 'inherit' });
child.on('error', (err) => {
  console.error(`aura: could not start Electron: ${err.message}. Try npm install in ${repo}`);
  process.exit(1);
});
child.on('exit', (code) => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill(signal));
