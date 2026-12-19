// The world outside: sky, the city (whatever the visualizer drew), buildings by
// the expressway, barriers and a wet road, then the lights and signs on top.
// `s` is in window heights from the vanishing point, as in cabin.js.
import { FOCAL, HORIZON } from './cabin.js';
import { LAMP_GAP } from './drive.js';

const f = (n) => n.toFixed(5);

// The street is drawn this far below the horizon; the dashboard hides the rest.
export const BELOW = 0.2;
export const EYE = 1.15; // metres above the road
export const ROADSIDE = 6.4;

export const COMMON = `#version 300 es
precision highp float;
#define FOCAL ${f(FOCAL)}
#define HORIZON ${f(HORIZON)}
uniform vec4 uView;       // the window in units: half width, sky, height, street
#define uHalf uView.x
#define UP uView.y
#define TALL uView.z
#define STREET uView.w
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), w = fract(p);
  w = w * w * (3.0 - 2.0 * w);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), w.x),
             mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), w.x), w.y);
}
vec3 lin(vec3 c) { return c * c * (0.305 * c + 0.695); }
`;

export const STREET_FRAGMENT = `${COMMON}
in vec2 vAt;
out vec4 colour;
uniform float uCurve, uRoll, uZoom, uTravel, uGround, uBass, uSkyMix, uPixel, uCityTall;
uniform vec2 uShift;
uniform vec3 uHaze, uGlow, uTint, uPolice, uUnder;
uniform vec4 uCoupe;
uniform sampler2D uSky, uSkyBefore, uCity, uCityGlow;

const vec3 LAMP = vec3(1.0, 0.52, 0.16);

vec3 sky(vec2 s) {
  vec2 at = vec2(s.x / (2.3 * uHalf) + 0.5, (UP - s.y) / UP * 0.92 + 0.06);
  return mix(lin(texture(uSkyBefore, at).rgb), lin(texture(uSky, at).rgb), uSkyMix);
}
// The visualizer's canvas covers the sky, or everything if it has its own ground.
vec2 cityAt(vec2 s) {
  float y = uGround > 0.5 ? HORIZON - s.y / TALL : 1.0 - s.y / uCityTall;
  return vec2((s.x + uShift.x * 0.6) / (2.06 * uHalf) + 0.5, max(y, 0.0));
}
// Where a line of sight of slope a meets something w metres to the side of a bending road.
float beside(float a, float w, float c) {
  if (abs(c) < 1e-6) c = 1e-6;
  float d = a * a - 4.0 * c * w;
  if (d < 0.0) return 1e5;
  float q = a + (a >= 0.0 ? 1.0 : -1.0) * sqrt(d);
  float z1 = 2.0 * w / q, z2 = q / (2.0 * c);
  if (z1 <= 0.0) z1 = 1e5;
  if (z2 <= 0.0) z2 = 1e5;
  return min(z1, z2);
}
// Lamp light reaching the point: the lamps repeat, so only the near ones count.
float lamplight(float x, float y, float along) {
  float sum = 0.0;
  for (int side = 0; side < 2; side++) {
    float lx = side == 0 ? -5.4 : 5.4;
    float dz = mod(along + (side == 0 ? 0.0 : ${f(LAMP_GAP / 2)}) + ${f(LAMP_GAP / 2)}, ${f(LAMP_GAP)}) - ${f(LAMP_GAP / 2)};
    vec3 d = vec3(lx - x, 9.0 - y, dz);
    sum += 9.0 * 9.0 * d.y / pow(dot(d, d), 1.5);
  }
  return sum;
}

void main() {
  vec2 s = vec2((vAt.x * 2.0 - 1.0) * uHalf, UP - STREET * (1.0 - vAt.y));
  float cr = cos(uRoll), sr = sin(uRoll);
  s = mat2(cr, -sr, sr, cr) * s * uZoom + uShift * vec2(0.0, 1.0);
  vec3 c = sky(s);
  vec4 city = texture(uCity, cityAt(s));
  float above = step(0.0, s.y);
  c = c * (1.0 - city.a * above) + lin(city.rgb) * 1.5 * above;
  c += lin(texture(uCityGlow, cityAt(s)).rgb) * (0.25 + 0.75 * uBass) * above;
  // City haze, thick at the horizon.
  c += uHaze * (0.5 * exp(-abs(s.y) * 30.0) + 0.16 * exp(-abs(s.y) * 8.0)) * (0.75 + 0.5 * uBass);

  float a = s.x / FOCAL;
  float side = 0.0, z = 1e5, w;

  // Buildings along the expressway.
  for (int i = 0; i < 2; i++) {
    float dir = i == 0 ? -1.0 : 1.0;
    float zb = beside(a, dir * 21.0, uCurve);
    if (zb > 420.0) continue;
    float y = EYE_H + s.y / FOCAL * zb;
    float along = zb + uTravel;
    float plot = floor(along / 17.0);
    float seed = hash(plot + (dir > 0.0 ? 51.0 : 0.0));
    float inPlot = fract(along / 17.0);
    float top = mix(2.5, 12.0, seed * seed) + (seed > 0.86 ? 6.0 : 0.0);
    if (seed < 0.13 || inPlot > 0.93) continue;
    float cover = clamp((top - y) / (zb / FOCAL * uPixel) + 0.5, 0.0, 1.0);
    if (cover <= 0.0) continue;
    vec3 wall = mix(vec3(0.006, 0.005, 0.014), uTint * 0.03, seed);
    vec2 cell = vec2(along / 1.9, y / 1.6);
    float fine = max(fwidth(cell.x), fwidth(cell.y));
    vec2 id = floor(cell), in2 = fract(cell);
    float lit = step(0.68, hash2(id + seed * 71.0));
    float pane = smoothstep(0.12, 0.2, in2.x) * smoothstep(0.88, 0.8, in2.x) * smoothstep(0.2, 0.3, in2.y) * smoothstep(0.85, 0.75, in2.y);
    vec3 warmth = mix(vec3(1.0, 0.62, 0.3), mix(vec3(0.5, 0.8, 1.0), uGlow, 0.4), step(0.55, hash2(id.yx + plot)));
    wall += warmth * mix(lit * pane * (0.25 + 0.5 * hash2(id)), 0.07, smoothstep(0.4, 1.1, fine));
    wall += LAMP * 0.012 * lamplight(dir * 12.0, y, along);
    float fog = 1.0 - exp(-zb / 150.0);
    c = mix(c, mix(wall, uHaze * 0.26, fog * 0.85), cover);
  }

  if (s.y < 0.0) {
    float zg = EYE_H * FOCAL / -s.y;
    float x = s.x * zg / FOCAL - uCurve * zg * zg;
    float along = zg + uTravel;
    float fog = 1.0 - exp(-zg / 170.0);
    if (uGround > 0.5) {
      vec4 land = texture(uCity, cityAt(s));
      c = mix(c, lin(land.rgb) * 1.4, land.a);
    } else if (abs(x) < ${f(ROADSIDE)}) {
      float px = fwidth(x) + 1e-4;
      float grit = noise(vec2(x * 9.0, along * 2.2)) * 0.6 + noise(vec2(x * 31.0, along * 7.0)) * 0.4;
      float worn = noise(vec2(x * 0.9, along * 0.05));
      float puddle = smoothstep(0.42, 0.72, noise(vec2(x * 0.42 + 7.0, along * 0.06)) * 0.75 + noise(vec2(x * 1.7, along * 0.21)) * 0.25);
      float lamps = lamplight(x, 0.0, along);
      vec3 tar = vec3(0.020, 0.020, 0.028) * (0.6 + 0.8 * mix(grit, 0.5, smoothstep(0.02, 0.4, px))) * (0.8 + 0.4 * worn);
      // Lines: dashes between the lanes, solid at the edges.
      float dash = step(fract(along / 20.0), 0.4);
      float lane = min(abs(abs(x) - 1.75), 99.0);
      float edge = abs(abs(x) - 5.3);
      float paint = smoothstep(0.075 + px, 0.075 - px * 0.4, lane) * dash + smoothstep(0.1 + px, 0.1 - px * 0.4, edge);
      paint *= min(1.0, 0.15 / px) * (0.65 + 0.35 * grit);
      tar = mix(tar, vec3(0.42, 0.4, 0.42), clamp(paint, 0.0, 1.0) * 0.8);
      // Our own headlights.
      float beam = smoothstep(2.0, 9.0, zg) * exp(-zg / 26.0) * exp(-x * x / 9.0);
      c = tar * (LAMP * lamps * 2.1 + vec3(1.0, 0.93, 0.8) * beam * 1.7 + uHaze * 0.5 + uPolice * 0.5);

      // Wet: the city and sky upside down, smeared toward you.
      vec2 ripple = vec2(noise(vec2(x * 3.1, along * 0.9)) - 0.5, noise(vec2(x * 2.3 + 9.0, along * 0.6)) - 0.5);
      float grazing = pow(1.0 - clamp(-s.y / 0.26, 0.0, 1.0), 2.0);
      float wet = mix(0.16, 1.0, puddle) * (0.16 + 0.84 * grazing);
      vec2 up = vec2(s.x + ripple.x * 0.03, -s.y * 1.15 + ripple.y * 0.05 + 0.004);
      vec3 seen = sky(up) * 0.8;
      for (int i = 0; i < 3; i++) {
        vec2 at = cityAt(up + vec2(0.0, float(i) * 0.035));
        vec4 g = texture(uCityGlow, at);
        seen = mix(seen, lin(g.rgb) * 2.6, g.a * 0.36);
      }
      c += seen * wet * 1.15 + uHaze * wet * 0.08;
      // The car ahead: its shadow, and the neon under its sills.
      vec2 rel = vec2(x - uCoupe.x, zg - uCoupe.y - 2.1);
      rel = mat2(cos(uCoupe.z), sin(uCoupe.z), -sin(uCoupe.z), cos(uCoupe.z)) * rel;
      vec2 out2 = abs(rel) - vec2(0.72, 1.95);
      float off = length(max(out2, 0.0)) + min(max(out2.x, out2.y), 0.0);
      c *= mix(0.12, 1.0, smoothstep(-0.25, 0.35, off));
      c += uUnder * (0.5 * exp(-max(off, 0.0) * 4.0) + 0.12 * exp(-max(off, 0.0) * 1.3)) * (0.45 + 0.9 * puddle * grit + 0.25 * grit);
      c = mix(c, uHaze * 0.55, fog * 0.6);
    } else {
      c = mix(vec3(0.004, 0.003, 0.01), uHaze * 0.3, fog);
    }

  }

  // The barriers, with a rail on top that catches the lamps.
  for (int i = 0; i < 2; i++) {
    if (uGround > 0.5) break;
    float dir = i == 0 ? -1.0 : 1.0;
    float zw = beside(a, dir * ${f(ROADSIDE)}, uCurve);
    float y = EYE_H + s.y / FOCAL * zw;
    float soft = zw / FOCAL * uPixel;
    if (zw > 500.0 || y < 0.0 || y > 1.0 + soft) continue;
    vec3 past = c;
    float along = zw + uTravel;
    float fine = fwidth(along);
    float lamps = lamplight(dir * ${f(ROADSIDE)}, y, along);
    float joint = mix(smoothstep(0.0, 0.08, abs(fract(along / 6.0) - 0.5) * 6.0), 1.0, smoothstep(0.3, 2.0, fine));
    float rail = smoothstep(0.86, 0.9, y);
    vec3 wall = vec3(0.075, 0.072, 0.085) * (0.55 + 0.45 * y) * joint * (0.75 + 0.5 * noise(vec2(along * 0.35, y * 5.0)));
    wall = mix(wall, vec3(0.4), rail);
    // A painted band in the city's colour.
    wall = mix(wall, uGlow * 0.5, smoothstep(0.03, 0.0, abs(y - 0.62) - 0.05) * 0.7);
    c = wall * (LAMP * lamps * 1.3 + uHaze * 0.28 + uPolice * 1.3 + vec3(1.0, 0.9, 0.75) * 0.4 * exp(-zw / 24.0) * smoothstep(5.0, 14.0, zw));
    c += rail * LAMP * lamps * 0.4;
    // Reflector studs answer to our headlights.
    float stud = exp(-pow((fract(along / 9.0) - 0.5) * 9.0 * 7.0, 2.0) - pow((y - 0.8) * 16.0, 2.0));
    c += vec3(1.0, 0.45, 0.08) * stud * 2.4 * exp(-zw / 60.0) * smoothstep(10.0, 26.0, zw) * smoothstep(1.4, 0.2, fine);
    c = mix(c, uHaze * 0.35, (1.0 - exp(-zw / 170.0)) * 0.7);
    c = mix(past, c, clamp((1.0 - y) / soft + 0.5, 0.0, 1.0));
  }
  colour = vec4(max(c, 0.0), 1.0);
}`.replaceAll('EYE_H', f(EYE));

// Lights, poles, signs and cars: one stretched quad each, far to near.
// aShape is [radius, kind]: see SPRITE in street.js.
export const SPRITE_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aEnds;
layout(location = 1) in vec2 aShape;
layout(location = 2) in vec4 aColour;
layout(location = 3) in vec4 aPicture;
uniform vec4 uView;
out vec2 vS;
out vec2 vUv;
flat out vec4 vEnds;
flat out vec2 vShape;
flat out vec4 vColour;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 along = aEnds.zw - aEnds.xy;
  float len = length(along);
  vec2 dir = len > 1e-6 ? along / len : vec2(0.0, 1.0);
  vec2 across = vec2(dir.y, -dir.x);
  vec2 mid = (aEnds.xy + aEnds.zw) * 0.5;
  bool picture = aShape.y > 2.5 && aShape.y < 3.5;
  vec2 s = mid + dir * corner.y * (len * 0.5 + (picture ? 0.0 : aShape.x)) + across * corner.x * aShape.x;
  vS = s;
  vUv = mix(aPicture.xy, aPicture.zw, vec2(corner.x, -corner.y) * 0.5 + 0.5);
  vEnds = aEnds;
  vShape = aShape;
  vColour = aColour;
  gl_Position = vec4(s.x / uView.x, ((s.y - uView.y) / uView.w + 1.0) * 2.0 - 1.0, 0.0, 1.0);
}`;

export const SPRITE_FRAGMENT = `${COMMON}
in vec2 vS;
in vec2 vUv;
flat in vec4 vEnds;
flat in vec2 vShape;
flat in vec4 vColour;
out vec4 colour;
uniform float uTravel, uCurve;
uniform sampler2D uPictures;
void main() {
  if (vShape.y > 3.5) {
    // Tyre smoke and spray.
    vec2 at = (vS - vEnds.xy) / vShape.x;
    float far = 1.0 - min(1.0, dot(at, at));
    float puff = noise(at * 2.6 + vUv * 40.0) * 0.6 + noise(at * 6.0 + vUv * 90.0) * 0.4;
    float a = far * far * smoothstep(0.15, 0.85, puff + far * 0.3) * vColour.a;
    colour = vec4(vColour.rgb * a, a);
    return;
  }
  if (vShape.y > 2.5) {
    vec4 t = texture(uPictures, vUv);
    vec3 c = t.a > 0.003 ? lin(t.rgb / t.a) : vec3(0.0);
    colour = vec4(c * vColour.rgb * t.a, t.a) * vColour.a;
    return;
  }
  vec2 ab = vEnds.zw - vEnds.xy, ap = vS - vEnds.xy;
  float t = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-9), 0.0, 1.0);
  vec2 off = ap - ab * t;
  float d = length(off) / vShape.x;
  if (vShape.y < 0.5) {
    // A light: hot core, soft halo, and a thin anime glint across it.
    float edge = max(0.0, 1.0 - d);
    float g = 1.7 * exp(-d * d * 170.0) + 0.30 * exp(-d * d * 22.0) + 0.10 * edge * edge * edge;
    vec2 k = abs(off) / vShape.x;
    g += 0.22 * exp(-k.y * 70.0 - k.x * 5.0) * edge + 0.10 * exp(-k.x * 80.0 - k.y * 6.0) * edge;
    colour = vec4(vColour.rgb * g, 0.0);
  } else if (vShape.y < 1.5) {
    // Its reflection, broken up by the wet road.
    float zg = ${f(EYE * FOCAL)} / max(0.004, -vS.y);
    float x = vS.x * zg / FOCAL - uCurve * zg * zg;
    float along = zg + uTravel;
    float broken = noise(vec2(x * 2.6, along * 0.55)) * 0.65 + noise(vec2(x * 7.0, along * 1.9)) * 0.35;
    float ends = sin(3.14159 * clamp(dot(ap, ab) / max(dot(ab, ab), 1e-9), 0.0, 1.0));
    float across = length(off) / vShape.x;
    float g = exp(-across * across * 5.0) * ends * smoothstep(0.22, 0.75, broken) * 1.5;
    colour = vec4(vColour.rgb * g * step(vS.y, -0.004), 0.0);
  } else {
    // Something solid and dark: a pole, an arm, a gantry.
    float a = smoothstep(1.0, 0.6, d) * vColour.a;
    colour = vec4(vColour.rgb * a, a);
  }
}`;
