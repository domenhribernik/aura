// The room as shaders: the rendered layers of light (tools/fireplace) mixed as bright as
// each light is right now, with the fire, the cover, the candles and the bulbs put in.
// Everything is added up as real light and developed like film at the very end.
import { CANDLE, CURTAIN, OPENING, PARTS, STRANDS, VIEW } from './room.js';

const f = (v) => v.toFixed(5);
const box = ({ left, bottom, right, top }) => `vec4(${[left, bottom, right - left, top - bottom].map(f).join(', ')})`;
const ARC = (OPENING.half ** 2 + (OPENING.crown - OPENING.spring) ** 2) / (2 * (OPENING.crown - OPENING.spring));

const LIT = `
uniform vec4 uBands[${STRANDS / 2}];
uniform vec4 uCurtain; // highest lit y, how bright lit and unlit bulbs are, strands a side
uniform vec3 uColors[3];
float band(int i) {
  i = clamp(i, 0, ${2 * STRANDS - 1});
  return uBands[i >> 2][i & 3];
}
// How high the curtain is lit at this strand (from left to right, with fractions).
float lit(float strand) {
  float i = floor(strand);
  float v = mix(band(int(i)), band(int(i) + 1), strand - i);
  return ${f(CURTAIN.lowest)} - 0.012 + v * (uCurtain.x - ${f(CURTAIN.lowest)});
}
// Bass, middle, treble: the three colours, from beside the picture outward.
vec3 tint(float strand) {
  float out1 = clamp((abs(strand - ${f(STRANDS - 0.5)}) - 0.5) / max(1.0, uCurtain.w - 1.0), 0.0, 1.0);
  return out1 < 0.4 ? mix(uColors[0], uColors[1], smoothstep(0.0, 0.4, out1)) : mix(uColors[1], uColors[2], smoothstep(0.4, 1.0, out1));
}`;

const NOISE = `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), t = p - i;
  t = t * t * (3.0 - 2.0 * t);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), t.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), t.x), t.y);
}`;

export const ROOM_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
uniform vec3 uView;     // half width, height and the hearth's height in the window
uniform vec4 uFlames;   // left, bottom, width, height of the fire's picture
uniform vec2 uFire;     // light thrown to the left and the right
uniform vec4 uLights;   // candles, curtain, night, how much the fire burns
uniform vec4 uPrint;    // the print: bottom, top, half widths there
uniform vec4 uBurn;     // how far the new cover has come, calm, what hangs: new, old (1 picture, 0 wreath)
uniform vec2 uLeft;     // how tall the candles are, and their flames' light
uniform float uTime;
uniform sampler2D uFireL, uFireR, uCandles, uFairy, uNight, uMask, uWreath, uWax, uBlaze, uNew, uOld;
out vec4 oColor;
${LIT}
${NOISE}
const vec4 VIEW = ${box(VIEW)};
const vec4 WREATH = ${box(PARTS.wreath)};
const vec3 FIRE = vec3(1.0, 0.50, 0.185);
const vec3 WAX = vec3(1.0, 0.52, 0.21);
const vec3 NIGHT = vec3(0.50, 0.62, 1.0);

// Undoes what pack.py did to fit light into eight bits.
vec3 light(vec3 c, float scale) {
  c = min(pow(c, vec3(2.2)), 0.996);
  return c / ((1.0 - c) * scale);
}

vec3 sheet(sampler2D t, vec2 at, vec2 cell, vec2 cells) {
  return texture(t, (cell + clamp(at, 0.004, 0.996)) / cells).rgb;
}

// How bright the curtain makes the wall here: a soft edge at the lit top.
float wash(vec2 p, float strand) {
  float top = 0.25 * lit(strand - 1.0) + 0.5 * lit(strand) + 0.25 * lit(strand + 1.0);
  float near = smoothstep(top + 0.034, top - 0.034, p.y);
  // Below the mantel and away from the wall it is the sum of all of them that counts.
  return mix(uCurtain.z, uCurtain.y, p.y > ${f(CURTAIN.lowest - 0.03)} ? near : clamp((top - ${f(CURTAIN.lowest)}) * 3.0, 0.0, 1.0));
}

float inside(vec2 p) {
  float side = ${f(OPENING.half)} - abs(p.x);
  float arch = ${f(ARC)} - length(p - vec2(0.0, ${f(OPENING.crown - ARC)}));
  return smoothstep(-0.002, 0.006, p.y) * smoothstep(-0.002, 0.004, min(side, p.y < ${f(OPENING.spring - 0.04)} ? side : arch));
}

vec4 blaze(vec2 p) {
  vec2 at = (p - uFlames.xy) / uFlames.zw;
  vec2 d = min(at, 1.0 - at);
  return min(d.x, d.y) < 0.0 ? vec4(0.0) : texture(uBlaze, at);
}

// A small flame, standing on its wick at the origin. Adds up, hides nothing.
vec3 flame(vec2 p, float seed) {
  float t = uTime * 1.0 + seed * 9.0;
  float sway = (noise(vec2(t * 1.3, seed)) - 0.5) * 0.35 + (noise(vec2(t * 4.1, seed + 3.0)) - 0.5) * 0.12;
  float high = 0.0235 * (0.94 + 0.12 * noise(vec2(t * 2.3, seed + 7.0)));
  float up = (p.y + 0.002) / high;
  p.x -= sway * 0.010 * up * up;
  float wide = 0.0040 * pow(clamp(up, 0.0, 1.0), 0.42) * pow(clamp(1.0 - up, 0.0, 1.0), 0.62) * 1.75;
  float body = smoothstep(wide, wide * 0.25 - 0.0004, abs(p.x)) * step(0.0, up) * step(up, 1.0);
  vec3 hot = mix(vec3(1.9, 0.75, 0.16), vec3(4.6, 3.0, 1.35), smoothstep(0.15, 0.55, up) * body);
  hot *= mix(0.10, 1.0, smoothstep(0.02, 0.36, up));
  vec3 blue = vec3(0.02, 0.05, 0.18) * smoothstep(0.30, 0.0, up);
  float far = length(p - vec2(0.0, 0.011));
  vec3 halo = WAX * (0.30 * exp(-far / 0.0075) + 0.055 * exp(-far / 0.034));
  return (hot * body * 1.15 + blue * body) + halo * (0.92 + 0.08 * sway);
}

// A cover in its frame, or the burning edge between two. Returns the paper's colour.
vec3 paper(vec2 at, out vec3 glow) {
  glow = vec3(0.0);
  vec2 uv = vec2(at.x, 1.0 - at.y);
  vec3 fresh = uBurn.z > 0.5 ? texture(uNew, uv).rgb : vec3(0.0);
  if (uBurn.x >= 1.0) return pow(fresh, vec3(2.2));
  vec3 old = uBurn.w > 0.5 ? pow(texture(uOld, uv).rgb, vec3(2.2)) : vec3(0.0);
  fresh = pow(fresh, vec3(2.2));
  if (uBurn.y > 0.5) return mix(old, fresh, smoothstep(0.0, 1.0, uBurn.x));
  // It catches in a few places low down and eats its way up and out.
  vec2 q = at * vec2(3.1, 2.6);
  float field = 0.50 * noise(q + 11.0) + 0.24 * noise(q * 2.3 + 4.0) + 0.13 * noise(q * 5.5) + 0.07 * noise(q * 14.0) + 0.04 * noise(q * 34.0);
  field = 0.62 * field + 0.40 * at.y;
  float edge = field - mix(0.10, 0.96, uBurn.x);
  float gone = smoothstep(0.004, -0.004, edge);
  float char1 = smoothstep(0.085, 0.004, edge);
  old = mix(old, old * vec3(0.16, 0.075, 0.04), char1);
  float crackle = 0.55 + 0.75 * noise(at * 46.0 + vec2(0.0, -uTime * 2.0));
  float live = smoothstep(0.030, 0.002, abs(edge - 0.004));
  glow = (vec3(1.0, 0.24, 0.03) * live * live * 1.7 + vec3(1.0, 0.60, 0.20) * smoothstep(0.009, 0.0, abs(edge)) * 3.6) * crackle;
  glow += vec3(1.0, 0.30, 0.05) * 0.16 * exp(-abs(edge) * 14.0);
  glow *= smoothstep(0.0, 0.06, uBurn.x) * smoothstep(1.0, 0.94, uBurn.x);
  return mix(old, fresh, gone);
}

vec3 film(vec3 v) {
  v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v;
  v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
  v = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v;
  return pow(clamp(v, 0.0, 1.0), vec3(1.0 / 2.2));
}

void main() {
  vec2 p = vec2((vAt.x * 2.0 - 1.0) * uView.x, vAt.y * uView.y - uView.z);
  vec2 at = (p - VIEW.xy) / VIEW.zw;
  at = vec2(at.x, 1.0 - at.y);

  vec3 left = texture(uFireL, at).rgb, right = texture(uFireR, at).rgb;
  vec3 wax = texture(uCandles, at).rgb, bulbs = texture(uFairy, at).rgb;
  vec3 night = texture(uNight, at).rgb, mask = texture(uMask, at).rgb;

  // No cover: the wreath's own piece of wall takes the place of the frame's.
  float picture = mix(uBurn.w, uBurn.z, smoothstep(0.0, 1.0, uBurn.x));
  vec2 w = (p - WREATH.xy) / WREATH.zw;
  vec2 rim = smoothstep(vec2(0.0), vec2(0.05), min(w, 1.0 - w));
  if (picture < 1.0 && rim.x * rim.y > 0.0) {
    float k = rim.x * rim.y * (1.0 - picture);
    w.y = 1.0 - w.y;
    const vec2 cells = vec2(3.0, 2.0);
    left = mix(left, sheet(uWreath, w, vec2(0, 0), cells), k);
    right = mix(right, sheet(uWreath, w, vec2(1, 0), cells), k);
    wax = mix(wax, sheet(uWreath, w, vec2(2, 0), cells), k);
    bulbs = mix(bulbs, sheet(uWreath, w, vec2(0, 1), cells), k);
    night = mix(night, sheet(uWreath, w, vec2(1, 1), cells), k);
    mask = mix(mask, sheet(uWreath, w, vec2(2, 1), cells), k);
  }

  float strand = p.x < 0.0 ? ${f(STRANDS - 1)} - (-p.x - ${f(CURTAIN.first)}) / ${f(CURTAIN.step)} : ${f(STRANDS)} + (p.x - ${f(CURTAIN.first)}) / ${f(CURTAIN.step)};
  strand = p.x < 0.0 ? min(strand, ${f(STRANDS - 1)}) : max(strand, ${f(STRANDS)});
  vec3 fire = FIRE * (light(left, 4.0) * uFire.x + light(right, 4.0) * uFire.y);
  vec3 candles = WAX * light(wax, 14.0) * uLights.x;
  vec3 curtain = tint(strand) * light(bulbs, 1.0) * uLights.y * wash(p, strand);
  vec3 moon = NIGHT * light(night, 8.0) * uLights.z;

  // The fireplace's own bricks are black with soot; without this they outshine the fire.
  float hearth = inside(p);
  fire *= mix(vec3(1.55), vec3(0.34, 0.27, 0.20), hearth);
  // Away from the hearth the floor sinks into the dark, and the words lie there.
  fire *= mix(1.0, 0.17, smoothstep(-0.045, -0.085, p.y));
  vec3 color = fire + candles + curtain + moon;

  // The cover, lit by the room but not tinted so much that you can't tell its colours.
  if (mask.b > 0.002 && max(uBurn.z, uBurn.w) > 0.5) {
    float v = (p.y - uPrint.x) / (uPrint.y - uPrint.x);
    float u = 0.5 + 0.5 * p.x / mix(uPrint.z, uPrint.w, v);
    vec3 glow;
    vec3 sheen = color * 1.0 + FIRE * 0.030 * (uFire.x + uFire.y);
    float lum = dot(sheen, vec3(0.3, 0.55, 0.15));
    vec3 white = mix(sheen, vec3(1.0, 0.90, 0.78) * lum, 0.72);
    vec3 print = paper(clamp(vec2(u, v), 0.0, 1.0), glow);
    color = mix(color, print * white * 3.2 + glow, mask.b);
  }

  // The candles, as tall as what is left of the song.
  float side = p.x < 0.0 ? 0.0 : 1.0;
  vec2 c = vec2(p.x - mix(-${f(CANDLE.x)}, ${f(CANDLE.x)}, side), p.y + ${f(CANDLE.long)} - uLeft.x);
  if (abs(c.x) < ${f(CANDLE.half)} && p.y > ${f(CANDLE.foot)} && c.y < ${f(CANDLE.top)}) {
    vec2 s = vec2(c.x / ${f(2 * CANDLE.half)} + 0.5, 1.0 - (c.y - ${f(CANDLE.bottom)}) / ${f(CANDLE.top - CANDLE.bottom)});
    const vec2 cells = vec2(5.0, 2.0);
    float there = sheet(uWax, s, vec2(4.0, side), cells).r * (1.0 - mask.g * smoothstep(0.512, 0.494, p.y));
    vec3 body = FIRE * light(sheet(uWax, s, vec2(0.0, side), cells), 4.0) * (uFire.x + uFire.y)
      + WAX * light(sheet(uWax, s, vec2(1.0, side), cells), 14.0) * uLeft.y * 2.6
      + tint(strand) * light(sheet(uWax, s, vec2(2.0, side), cells), 1.0) * uLights.y * 0.5 * (uCurtain.y + uCurtain.z) * 0.4
      + NIGHT * light(sheet(uWax, s, vec2(3.0, side), cells), 8.0) * uLights.z * 0.6;
    color = mix(color, body, there);
  }
  c.x -= side > 0.5 ? ${f(CANDLE.seen - CANDLE.x)} : -${f(CANDLE.seen - CANDLE.x)};
  if (abs(c.x) < 0.17) color += flame(vec2(c.x, c.y - ${f(CANDLE.wick)}), side + 1.0) * uLeft.y * (1.0 - 0.8 * mask.g * step(p.y, 0.48));

  // Embers breathe on the bed under the logs.
  float bed = smoothstep(0.205, 0.10, abs(p.x)) * smoothstep(0.004, 0.018, p.y) * smoothstep(0.062, 0.03, p.y);
  if (bed > 0.0) {
    float coals = smoothstep(0.42, 0.85, noise(p * vec2(95.0, 150.0))) * (0.5 + 0.5 * noise(p * 14.0 + uTime * 0.5));
    color += vec3(1.0, 0.15, 0.02) * bed * (0.05 + 0.75 * coals) * uLights.w * (1.0 - 0.85 * mask.r);
  }

  // The fire itself, behind the logs and the arch; its glare is the lens's and is not.
  vec4 flames = blaze(p);
  float behind = hearth * (1.0 - mask.r);
  color = color * (1.0 - flames.a * behind) + flames.rgb * 1.25 * max(behind, 0.10);

  // It shines in the waxed boards and on the hearth's stone, broken up by their grain.
  if (p.y < 0.0) {
    vec3 gleam = vec3(0.0);
    float y = -p.y * 1.02 - 0.02;
    for (int i = 0; i < 6; i++) {
      float k = float(i) - 2.5;
      gleam += blaze(vec2(p.x * 0.96 + (hash(vec2(k, 3.0)) - 0.5) * 0.11, y + k * 0.028)).rgb;
    }
    gleam *= smoothstep(0.27, 0.12, abs(p.x));
    color += gleam * min(left + right, 0.8) * mix(0.050, 0.013, smoothstep(-0.045, -0.085, p.y));
  }

  // Past what was rendered the room is simply dark.
  color *= smoothstep(1.27, 1.02, abs(p.x)) * smoothstep(1.2, 0.95, p.y) * smoothstep(-0.56, -0.36, p.y);
  float corner = length(vec2(p.x / max(uView.x, 0.8), (p.y - 0.22) / 0.75));
  color *= 1.0 - 0.28 * smoothstep(0.65, 1.35, corner);

  vec3 seen = film(color * 0.9);
  float grain = hash(gl_FragCoord.xy + fract(floor(uTime * 24.0) * 0.137) * 61.0) - 0.5;
  oColor = vec4(seen + grain * 0.022 * (1.0 - 0.6 * seen.g), 1.0);
}`;

// The bulbs, each a tiny hot point with the lens's glow round it.
export const BULB_VERTEX = `#version 300 es
layout(location = 0) in vec3 aBulb; // x, y, strand
uniform vec3 uView;
uniform float uUnit;      // pixels in a unit
uniform float uTop;       // of the candles
uniform sampler2D uMask;
out vec2 vAt;
flat out vec3 vLight;
flat out float vCore;
${LIT}
const vec4 VIEW = ${box(VIEW)};
void main() {
  float top = lit(aBulb.z);
  // The last bulb a wire reaches is only partly on, so the wave moves smoothly.
  float on = smoothstep(top + 0.010, top - 0.010, aBulb.y);
  float crest = smoothstep(0.075, 0.0, top - aBulb.y) * on;
  vec2 at = (aBulb.xy - VIEW.xy) / VIEW.zw;
  float hidden = textureLod(uMask, vec2(at.x, 1.0 - at.y), 0.0).g;
  float candle = step(abs(abs(aBulb.x) - ${f(CANDLE.seen)}), ${f(CANDLE.wide)}) * step(aBulb.y, uTop);
  float bright = mix(uCurtain.z, uCurtain.y, on) * (1.0 + 0.5 * crest) * (1.0 - hidden) * (1.0 - candle);
  vLight = tint(aBulb.z) * bright;
  float reach = mix(0.0075, 0.0150, on) * (1.0 + 0.15 * crest);
  vCore = max(0.75, 0.0017 * uUnit) / (reach * uUnit);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vAt = corner;
  vec2 p = aBulb.xy + corner * reach;
  gl_Position = bright < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(p.x / uView.x, (p.y + uView.z) / uView.y * 2.0 - 1.0, 0.0, 1.0);
}`;

export const BULB_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec3 vLight;
flat in float vCore;
out vec4 oColor;
void main() {
  float r = length(vAt);
  float core = smoothstep(vCore * 1.35, vCore * 0.55, r);
  float halo = max(0.0, 1.0 - r);
  vec3 c = vLight * halo * halo * (0.22 + 0.60 * halo * halo) + mix(vLight, vec3(dot(vLight, vec3(0.4))), 0.55) * core * 2.2;
  oColor = vec4(1.0 - exp(-c * 1.5), 0.0);
}`;
