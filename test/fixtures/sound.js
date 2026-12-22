// Made-up music, and what a browser's analyser would report for it, so tests can go
// all the way from sound to picture without a sound card.
export const RATE = 48000;
export const FFT = 4096;

// The analyser's own recipe: a Blackman window, then the size of each frequency in dB.
export function analyse(samples, end) {
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  for (let i = 0; i < FFT; i++) {
    const x = (2 * Math.PI * i) / FFT;
    re[i] = (samples[end - FFT + i] ?? 0) * (0.42 - 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x));
  }
  for (let i = 1, j = 0; i < FFT; i++) {
    let bit = FFT >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let size = 2; size <= FFT; size *= 2) {
    const half = size / 2;
    for (let k = 0; k < half; k++) {
      const c = Math.cos((2 * Math.PI * k) / size);
      const s = -Math.sin((2 * Math.PI * k) / size);
      for (let a = k; a < FFT; a += size) {
        const b = a + half;
        const x = re[b] * c - im[b] * s;
        const y = re[b] * s + im[b] * c;
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
    }
  }
  return Float32Array.from({ length: FFT / 2 }, (_, i) => 20 * Math.log10(Math.hypot(re[i], im[i]) / FFT));
}

// Soft piano: a new chord every two seconds, each note with overtones, dying away.
export function piano(seconds) {
  const chords = [[131, 196, 262, 330], [110, 165, 220, 262], [175, 220, 262, 349], [98, 196, 247, 294]];
  return Float32Array.from({ length: seconds * RATE }, (_, i) => {
    const t = i / RATE;
    const since = t % 2;
    const swell = Math.min(1, since / 0.03) * Math.exp(-since / 1.3);
    let v = 0;
    for (const hz of chords[Math.floor(t / 2) % 4]) {
      for (let n = 1; n <= 5; n++) v += Math.sin(2 * Math.PI * hz * n * t) / n ** 2;
    }
    return 0.03 * swell * v;
  });
}

// A band at 120 beats a minute: a clear kick, snare, hi-hat, a soft bass line and a held chord.
export function drums(seconds) {
  let seed = 1;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  let before = 0;
  return Float32Array.from({ length: seconds * RATE }, (_, i) => {
    const t = i / RATE;
    const beat = t % 0.5;
    const hiss = noise();
    const bright = hiss - before;
    before = hiss;
    const kick = Math.sin(2 * Math.PI * (50 * beat + 6 * (1 - Math.exp(-beat / 0.03)))) * Math.exp(-beat / 0.12);
    const snare = t % 1 >= 0.5 ? hiss * Math.exp(-beat / 0.07) : 0;
    const hat = bright * Math.exp(-(t % 0.25) / 0.03);
    const bass = Math.sin(2 * Math.PI * 82 * t) + 0.4 * Math.sin(2 * Math.PI * 164 * t);
    const chord = [330, 415, 494].reduce((sum, hz) => sum + Math.sin(2 * Math.PI * hz * t), 0);
    return 0.5 * kick + 0.12 * snare + 0.05 * hat + 0.02 * bass + 0.03 * chord;
  });
}
