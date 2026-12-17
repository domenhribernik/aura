// Stand-in for playerctl in tests.
//   -l                → prints $FAKE_PLAYERS
//   metadata --follow → prints each entry of JSON $FAKE_LINES, then stays alive
//   anything else     → appends its argv to $FAKE_LOG (control commands)
import { appendFileSync } from 'node:fs';

const args = process.argv.slice(2);
if (args.includes('-l')) {
  process.stdout.write(process.env.FAKE_PLAYERS ?? '');
} else if (args.includes('--follow')) {
  const lines = JSON.parse(process.env.FAKE_LINES ?? '[]');
  let i = 0;
  const timer = setInterval(() => {
    if (i < lines.length) process.stdout.write(lines[i++] + '\n');
  }, 20);
  process.on('SIGTERM', () => {
    clearInterval(timer);
    process.exit(0);
  });
} else {
  appendFileSync(process.env.FAKE_LOG, args.join(' ') + '\n');
}
