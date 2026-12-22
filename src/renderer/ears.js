// The window's own ears, on a system where it can hear what the computer plays
// (Windows). The main process answers getDisplayMedia() with the system's sound.
import { createSpectrum } from './spectrum.js';

const FFT_SIZE = 4096;
const RETRY_MS = 1000;
const RETRY_MAX_MS = 30_000;
// A song that plays without a sound for this long: the speakers have changed
// under us, or somebody has muted the player. Listening again tells.
const SILENT_MS = 4000;

async function open() {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true, // can't be left out; it is aura's own window, and it goes at once
    audio: { channelCount: 2, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  stream.getVideoTracks().forEach((track) => track.stop());
  const context = new AudioContext();
  const split = context.createChannelSplitter(2);
  context.createMediaStreamSource(stream).connect(split);
  const sides = [0, 1].map((channel) => {
    const analyser = new AnalyserNode(context, { fftSize: FFT_SIZE, smoothingTimeConstant: 0 });
    split.connect(analyser, channel);
    return { analyser, db: new Float32Array(analyser.frequencyBinCount) };
  });
  return {
    sampleRate: context.sampleRate,
    onEnd: (fn) => stream.getAudioTracks()[0].addEventListener('ended', fn),
    read: () =>
      sides.map(({ analyser, db }) => {
        analyser.getFloatFrequencyData(db);
        return db;
      }),
    close() {
      stream.getTracks().forEach((track) => track.stop());
      context.close();
    },
  };
}

// Calls onFrame({ left, right }) for every picture. `playing()` says whether a
// player claims to be playing.
export function listen({ bands, onFrame, playing }) {
  let sound = null;
  let spectrum = null;
  let opening = false;
  let retryMs = RETRY_MS;
  let last = performance.now();
  let silentMs = 0;
  let patience = SILENT_MS;

  async function start() {
    if (opening) return;
    opening = true;
    sound?.close();
    sound = null;
    try {
      const opened = await open();
      opened.onEnd(() => opened === sound && start());
      spectrum = createSpectrum({ bands, sampleRate: opened.sampleRate, fftSize: FFT_SIZE });
      sound = opened;
      silentMs = 0;
      retryMs = RETRY_MS;
    } catch (err) {
      console.warn(`can't hear the computer: ${err.message}. Trying again.`);
      setTimeout(start, retryMs);
      retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
    } finally {
      opening = false;
    }
  }

  // Other speakers or headphones: Windows says so, but not always to an open stream.
  navigator.mediaDevices.addEventListener('devicechange', start);

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(100, now - last);
    last = now;
    if (!sound) return;
    const [left, right] = sound.read();
    const heard = spectrum(left, right, dt);
    onFrame(heard);

    if (!playing()) {
      silentMs = 0;
    } else if (heard.left.some((v) => v > 0) || heard.right.some((v) => v > 0)) {
      silentMs = 0;
      patience = SILENT_MS;
    } else if ((silentMs += dt) > patience) {
      patience = Math.min(patience * 2, 60_000); // muted, then: don't keep at it
      start();
    }
  }

  start();
  requestAnimationFrame(frame);
}
