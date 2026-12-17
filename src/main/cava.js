// cava as aura's ears: spawn it with a generated config, read raw ASCII frames
// from a FIFO, and turn each frame into two bass→treble channels in 0..1.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, openSync, constants } from 'node:fs';
import { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MAX_RANGE = 1000;

export function buildCavaConfig({ barsPerChannel = 48, framerate = 60, rawTarget = '/dev/stdout' } = {}) {
  return `[general]
framerate = ${framerate}
bars = ${barsPerChannel * 2}
autosens = 1
sensitivity = 100
lower_cutoff_freq = 40
higher_cutoff_freq = 16000
sleep_timer = 0

[input]
method = pulse
source = auto

[output]
method = raw
raw_target = ${rawTarget}
data_format = ascii
ascii_max_range = ${MAX_RANGE}
bar_delimiter = 59
frame_delimiter = 10
channels = stereo

[smoothing]
noise_reduction = 70
`;
}

// cava 2.4.1 stereo raw layout (verified on the owner's machine): the first
// half is the left channel bass→treble, the second half is the right channel
// treble→bass.
export function parseCavaLine(line, barsPerChannel) {
  if (!line) return null;
  const fields = line.split(';');
  if (fields[fields.length - 1] === '') fields.pop();
  if (fields.length !== barsPerChannel * 2) return null;

  const left = new Float32Array(barsPerChannel);
  const right = new Float32Array(barsPerChannel);
  for (let i = 0; i < fields.length; i++) {
    const n = Number(fields[i]);
    if (fields[i] === '' || !Number.isFinite(n)) return null;
    const v = Math.min(1, Math.max(0, n / MAX_RANGE));
    if (i < barsPerChannel) left[i] = v;
    else right[fields.length - 1 - i] = v;
  }
  return { left, right };
}

// cava opens raw_target by path. Node hands children sockets, not pipes, and
// Linux refuses open("/dev/stdout") on a socket, so cava writes into a FIFO
// instead. The FIFO is opened read+write and non-blocking: the open never
// waits for cava, and a cava restart never ends the stream.
export function startCava({
  barsPerChannel = 48,
  framerate = 60,
  onFrame,
  onExit = () => {},
  command = 'cava',
  commandArgs = [],
}) {
  const dir = mkdtempSync(join(tmpdir(), 'aura-cava-'));
  const configPath = join(dir, 'config');
  const fifoPath = join(dir, 'frames');
  writeFileSync(configPath, buildCavaConfig({ barsPerChannel, framerate, rawTarget: fifoPath }));
  const made = spawnSync('mkfifo', ['-m', '600', fifoPath]);

  let child = null;
  let stopped = false;
  let backoffMs = 1000;
  let retryTimer = null;
  let reader = null;

  if (made.status === 0) {
    let buffer = '';
    const fd = openSync(fifoPath, constants.O_RDWR | constants.O_NONBLOCK);
    reader = new Socket({ fd, readable: true, writable: false });
    reader.setEncoding('utf8');
    reader.on('data', (chunk) => {
      buffer += chunk;
      let nl;
      while ((nl = buffer.indexOf('\n')) !== -1) {
        const frame = parseCavaLine(buffer.slice(0, nl), barsPerChannel);
        buffer = buffer.slice(nl + 1);
        if (frame) onFrame(frame);
      }
    });
    reader.on('error', (err) => onExit(err));
  }

  const launch = () => {
    const startedAt = Date.now();
    child = spawn(command, [...commandArgs, '-p', configPath], { stdio: 'ignore' });

    let reported = false;
    const handleEnd = (err) => {
      if (reported) return;
      reported = true;
      child = null;
      if (stopped) return;
      onExit(err ?? null);
      // A run that lasted a while was healthy: start the backoff over.
      if (Date.now() - startedAt > 30_000) backoffMs = 1000;
      retryTimer = setTimeout(launch, backoffMs);
      backoffMs = Math.min(backoffMs * 2, 30_000);
    };
    child.on('error', handleEnd); // e.g. cava not installed
    child.on('exit', (code, signal) => handleEnd(new Error(`cava exited (${signal ?? code})`)));
  };

  if (reader) launch();
  else queueMicrotask(() => onExit(new Error('could not create the cava FIFO')));

  return {
    stop() {
      stopped = true;
      clearTimeout(retryTimer);
      child?.kill();
      reader?.destroy();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
