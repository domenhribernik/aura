// Stand-in for cava in tests: reads `-p <config>`, opens raw_target BY PATH
// (exactly what cava does), writes a few raw ascii frames and exits.
import { readFileSync, openSync, writeSync, closeSync } from 'node:fs';

const config = readFileSync(process.argv[process.argv.indexOf('-p') + 1], 'utf8');
const target = /raw_target = (.+)/.exec(config)[1].trim();
const bars = Number(/bars = (\d+)/.exec(config)[1]);

let fd;
try {
  fd = openSync(target, 'w');
} catch (err) {
  process.stdout.write(`could not open file ${target} for writing\n`);
  process.exit(1);
}
for (let f = 1; f <= 3; f++) {
  writeSync(fd, Array.from({ length: bars }, () => f * 100).join(';') + ';\n');
}
closeSync(fd);
