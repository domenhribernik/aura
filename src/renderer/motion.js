// Small, frame-rate independent motion helpers for the visualizer.

// Exponential smoothing toward a target, with separate rise and fall time
// constants (ms). dtMs can be any frame interval.
export function approach(current, target, dtMs, attackMs, releaseMs) {
  const tau = target > current ? attackMs : releaseMs;
  return current + (target - current) * (1 - Math.exp(-dtMs / tau));
}

// Silences values at or below `floor` and rescales the rest to 0..1, so cava's
// auto-sensitivity can't turn near-silence into fizz.
export function gate(values, floor) {
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    out[i] = Math.max(0, (values[i] - floor) / (1 - floor));
  }
  return out;
}

export function bassLevel(left, right, bins = 4) {
  let sum = 0;
  for (let i = 0; i < bins; i++) sum += left[i] + right[i];
  return sum / (bins * 2);
}

const toLinear = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const toByte = (x) => {
  const v = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, v)) * 255);
};

// Mixes two sRGB colours in linear light, so blends don't sag through grey.
export function mixRgb(a, b, t) {
  return a.map((v, i) => toByte(toLinear(v) + (toLinear(b[i]) - toLinear(v)) * t));
}

// The paused line: a slow wave travelling across the width (x in 0..1).
export function breathing(tMs, x) {
  return 0.05 + 0.025 * (0.5 + 0.5 * Math.sin((2 * Math.PI * tMs) / 5500 + 3 * x));
}

// Tells a kick from a loud passage: fires once when the bass jumps above its own
// recent average, then waits for it to settle before it can fire again.
export function createKick() {
  let average = 0;
  let armed = true;
  return (level, dtMs) => {
    const jump = level - average;
    const hit = armed && level > 0.25 && jump > 0.14;
    if (hit) armed = false;
    else if (jump < 0.05) armed = true;
    average = approach(average, level, dtMs, 260, 420);
    return hit;
  };
}
