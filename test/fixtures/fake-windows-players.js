// Stand-in for players.ps1 in tests: one player, and it answers to commands.
import { createInterface } from 'node:readline';

if (process.argv[2] === 'fail') {
  process.stderr.write('scripts are not allowed here\n');
  process.exit(1);
}
const say = (line) => process.stdout.write(`${JSON.stringify(line)}\n`);
const player = 'Some Player!App'; // ids can have spaces
const song = (title) => say({ player, status: 'Playing', title, artist: '', album: '', artUrl: null, lengthMs: 1000, positionMs: 0, updatedMs: 1 });

say({ players: [player] });
song('私以外私じゃないの');
createInterface({ input: process.stdin })
  .on('line', (line) => (line.startsWith('previous') ? say({ players: [] }) : song(line)))
  .on('close', () => process.exit(0));
