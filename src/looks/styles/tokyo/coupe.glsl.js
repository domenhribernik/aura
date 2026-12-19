// The car ahead: a wide-bodied 90s coupe in 3D, marched live in the small part
// of the window it covers, so it can slide through the bends. Metres; x to the
// right, y up, z forward from the rear bumper.
import { LAMP_GAP } from './drive.js';
import { SPOTS } from './paint.js';
import { COMMON, EYE } from './street.glsl.js';

const f = (n) => n.toFixed(5);
export const MIDDLE = 2.1; // it turns around this point

export const COUPE_VERTEX = `${COMMON}
uniform vec4 uBox; // left, bottom, right, top
out vec2 vS;
void main() {
  vS = mix(uBox.xy, uBox.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1));
  gl_Position = vec4(vS.x / uHalf, ((vS.y - UP) / STREET + 1.0) * 2.0 - 1.0, 0.0, 1.0);
}`;

export const COUPE_FRAGMENT = `${COMMON}
in vec2 vS;
out vec4 colour;
uniform float uRoll, uZoom, uShift, uCurve, uTravel, uPixel, uBrake;
uniform vec4 uCoupe;  // x, z, yaw, lean
uniform vec3 uHaze, uGlow, uTint, uPolice, uUnder;
uniform sampler2D uPictures;

const vec3 LAMP = vec3(1.0, 0.52, 0.16);
const vec3 PAINT = vec3(0.86, 0.15, 0.010);

float box(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}
float egg(vec3 p, vec3 r) {
  float a = length(p / r), b = length(p / (r * r));
  return a * (a - 1.0) / b;
}
float merge(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float both(float a, float b, float k) { return -merge(-a, -b, k); }

// Materials: 1 paint, 2 black plastic, 3 metal, 4 rubber, 5 carbon
vec2 nearer(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

vec2 car(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  // Body: narrower toward the ends and the top, with a raised rear deck.
  vec3 b = q;
  b.x += 0.10 * smoothstep(1.1, 2.4, abs(p.z - 2.1)) + 0.20 * max(0.0, p.y - 0.52);
  b.z -= 0.10 * smoothstep(0.35, 0.95, q.x) * step(p.z, 2.0);
  float body = box(b - vec3(0.0, 0.50, 2.12), vec3(0.85, 0.24, 2.10), 0.11);
  body = merge(body, box(b - vec3(0.0, 0.73, 0.98), vec3(0.80, 0.11, 0.96), 0.09), 0.07);
  // Blistered wings over the wheels.
  body = merge(body, egg(q - vec3(0.74, 0.50, 0.88), vec3(0.265, 0.40, 0.72)), 0.06);
  body = merge(body, egg(q - vec3(0.72, 0.47, 3.45), vec3(0.24, 0.36, 0.62)), 0.06);
  // The cabin: a rounded canopy with a long rear window.
  float sides = q.x + (p.y - 0.8) * 0.50 - 0.665;
  float roof = p.y - 1.24 + 0.055 * (p.z - 1.95) * (p.z - 1.95) + 0.10 * p.x * p.x;
  float back = dot(p.yz - vec2(0.83, 0.52), vec2(0.905, -0.425));
  float front = dot(p.yz - vec2(0.84, 3.05), vec2(0.87, 0.49));
  float canopy = max(both(both(sides, roof, 0.14), both(back, front, 0.10), 0.08), 0.62 - p.y) * 0.9;
  body = merge(body, canopy, 0.03);
  // Wheel arches, the tail's lamp recess and the mouth of the diffuser.
  float arch = max(min(length(q.yz - vec2(0.33, 0.88)), length(q.yz - vec2(0.33, 3.45))) - 0.365, 0.60 - q.x);
  body = both(body, -arch, 0.015);
  body = both(body, -box(p - vec3(0.0, 0.665, 0.0), vec3(0.71, 0.082, 0.045), 0.035), 0.012);
  body = both(body, -box(p - vec3(0.0, 0.27, 0.0), vec3(0.60, 0.085, 0.20), 0.04), 0.02);
  body = both(body, -box(p - vec3(0.0, 0.465, 0.0), vec3(0.19, 0.075, 0.035), 0.02), 0.01);
  // Vents behind the rear wheels.
  body = both(body, -box(q - vec3(0.80, 0.50, 0.06), vec3(0.055, 0.075, 0.12), 0.02), 0.01);
  vec2 d = vec2(body, 1.0);

  // Diffuser fins and the floor above them.
  vec3 fin = p - vec3(clamp(floor(p.x / 0.15 + 0.5), -3.0, 3.0) * 0.15, 0.235, 0.17);
  d = nearer(d, vec2(box(fin, vec3(0.007, 0.075, 0.16), 0.003), 5.0));
  d = nearer(d, vec2(box(p - vec3(0.0, 0.19, 2.1), vec3(0.78, 0.03, 1.95), 0.02), 2.0));
  // Two big pipes.
  vec2 pipe = q.xy - vec2(0.40, 0.285);
  d = nearer(d, vec2(max(abs(length(pipe) - 0.056) - 0.006, abs(p.z - 0.02) - 0.12), 3.0));
  // Wheels and tyres.
  float axle = min(length(q.yz - vec2(0.33, 0.88)), length(q.yz - vec2(0.33, 3.45)));
  d = nearer(d, vec2(length(max(vec2(axle - 0.295, abs(q.x - 0.80) - 0.105), 0.0)) - 0.03, 4.0));
  // The wing: a tilted plane on two swan necks, with end plates.
  vec3 w = p - vec3(0.0, 1.13, 0.14);
  w.y += w.z * 0.16 + 0.03 * smoothstep(0.35, 0.8, q.x);
  d = nearer(d, vec2(box(w, vec3(0.84, 0.013, 0.15), 0.011), 5.0));
  d = nearer(d, vec2(box(q - vec3(0.845, 1.10, 0.15), vec3(0.009, 0.060, 0.17), 0.006), 5.0));
  d = nearer(d, vec2(box(q - vec3(0.44, 0.98, 0.26), vec3(0.010, 0.15, 0.045), 0.005), 2.0));
  // Door mirrors.
  d = nearer(d, vec2(egg(q - vec3(0.85, 0.93, 2.55), vec3(0.125, 0.07, 0.07)), 1.0));
  return d;
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.0022, -0.0022);
  return normalize(e.xyy * car(p + e.xyy).x + e.yyx * car(p + e.yyx).x + e.yxy * car(p + e.yxy).x + e.xxx * car(p + e.xxx).x);
}

// What the paint mirrors: the row of lamps overhead, the glowing city, and you.
vec3 around(vec3 p, vec3 r) {
  vec3 c = mix(uHaze * 0.9, uTint * 0.05, smoothstep(-0.02, 0.55, r.y));
  c = mix(vec3(0.008, 0.007, 0.012), c, smoothstep(-0.12, 0.02, r.y));
  // Lit windows at the roadside.
  float turn = atan(r.x, abs(r.z) + 1e-3);
  float windows = step(0.62, hash2(floor(vec2(turn * 7.0 + uTravel * 0.06 * sign(r.x), r.y * 18.0))));
  c += mix(uGlow, vec3(1.0, 0.7, 0.4), 0.5) * windows * 0.5 * smoothstep(0.30, 0.22, r.y) * smoothstep(0.03, 0.06, r.y) * smoothstep(0.15, 0.5, abs(turn));
  if (r.y > 0.02) {
    vec3 at = p + r * (9.0 - p.y) / r.y;
    for (int i = 0; i < 2; i++) {
      float side = i == 0 ? -4.9 : 4.9;
      float dz = mod(at.z + uTravel + (i == 0 ? 0.0 : ${f(LAMP_GAP / 2)}) + ${f(LAMP_GAP / 2)}, ${f(LAMP_GAP)}) - ${f(LAMP_GAP / 2)};
      float dx = at.x - side;
      c += LAMP * 9.0 * exp(-dx * dx * 0.9 - dz * dz * 0.10) * smoothstep(0.02, 0.10, r.y);
    }
  }
  // The lights behind: your headlamps and the police.
  vec3 you = normalize(vec3(-p.x, ${f(EYE)} - p.y, -p.z));
  float toward = max(dot(r, you), 0.0);
  c += vec3(1.0, 0.95, 0.86) * 1.6 * pow(toward, 260.0);
  c += uPolice * (3.0 * pow(toward, 24.0) + 0.5 * pow(toward, 4.0));
  return c;
}

vec4 look(vec2 s) {
  float cr = cos(uRoll), sr = sin(uRoll);
  s = mat2(cr, -sr, sr, cr) * s * uZoom + vec2(0.0, uShift);
  vec3 eye = vec3(0.0, ${f(EYE)}, 0.0), ray = normalize(vec3(s, FOCAL));
  vec3 base = vec3(uCoupe.x + uCurve * uCoupe.y * uCoupe.y, 0.0, uCoupe.y + ${f(MIDDLE)});
  float cy = cos(uCoupe.z), sy = sin(uCoupe.z), cl = cos(uCoupe.w), sl = sin(uCoupe.w);
  mat3 turn = mat3(cy, 0.0, sy, 0.0, 1.0, 0.0, -sy, 0.0, cy);       // world to car
  mat3 lean = mat3(cl, -sl, 0.0, sl, cl, 0.0, 0.0, 0.0, 1.0);
  vec3 o = turn * (eye - base), d = turn * ray;
  o = lean * (o - vec3(0.0, 0.3, 0.0)) + vec3(0.0, 0.3, ${f(MIDDLE)});
  d = lean * d;

  float pixel = uPixel / FOCAL, t = max(0.5, uCoupe.y - 0.9), end = uCoupe.y + 6.0;
  float closest = 1e3, at = t, id = 0.0;
  bool hit = false;
  for (int i = 0; i < 64; i++) {
    vec2 m = car(o + d * t);
    float k = m.x / (t * pixel);
    if (k < closest) { closest = k; at = t; id = m.y; }
    if (k < 0.25) { hit = true; break; }
    t += m.x * 0.9;
    if (t > end) break;
  }
  float cover = hit ? 1.0 : clamp(1.0 - closest, 0.0, 1.0);
  if (cover <= 0.0) return vec4(0.0);

  vec3 p = o + d * at, n = normalAt(p), q = vec3(abs(p.x), p.yz);
  vec3 wide = transpose(turn) * transpose(lean) * n; // the normal, back in the world
  vec3 world = eye + ray * at;
  float facing = max(dot(n, -d), 0.0);
  float fresnel = 0.05 + 0.95 * pow(1.0 - facing, 5.0);

  vec3 base2 = PAINT, light = vec3(0.0);
  float mirror = 1.0, soft = 1.0;
  if (id < 1.5) {
    // Two-tone: the lower third is black, split by a thin line.
    float split = 0.385 + 0.05 * smoothstep(0.5, 3.5, p.z);
    base2 = mix(vec3(0.010, 0.010, 0.013), base2, smoothstep(split - 0.004, split + 0.004, p.y));
    base2 = mix(base2, vec3(0.55), smoothstep(0.006, 0.003, abs(p.y - split - 0.018)) * 0.6);
    // Shut lines: the hatch, the bumper, the filler cap.
    float line = min(abs(abs(q.x) - 0.60 + (p.y - 0.8) * 0.3) + step(p.y, 0.765) + step(1.3, p.z), abs(p.y - 0.585 + 0.02 * q.x) + step(q.x, 0.715) + step(1.2, p.z));
    line = min(line, abs(p.y - 0.782) + step(0.60, q.x) + step(0.3, p.z));
    base2 *= 1.0 - 0.85 * smoothstep(0.008, 0.003, line);
    // Glass, with seats behind it and the heater's wires across it.
    float pane = q.x + (p.y - 0.8) * 0.50;
    float rearGlass = step(0.5, p.z) * step(p.z, 1.9) * smoothstep(0.585, 0.575, pane) * smoothstep(0.872, 0.880, p.y) * smoothstep(1.172, 1.164, p.y) * step(n.z, -0.1);
    float sideGlass = smoothstep(0.885, 0.895, p.y) * smoothstep(1.135, 1.125, p.y) * step(0.45, abs(n.x)) * step(1.2, p.z) * step(p.z, 2.75);
    float glass = max(rearGlass, sideGlass);
    vec3 inside = vec3(0.004, 0.004, 0.008) + uHaze * 0.05 * smoothstep(0.9, 1.15, p.y);
    float seat = smoothstep(0.02, 0.0, length(max(abs(vec2(q.x - 0.30, p.y - 0.93)) - vec2(0.10, 0.07), 0.0)) - 0.03);
    inside = mix(inside, vec3(0.002), seat);
    inside += vec3(0.02, 0.012, 0.01) * smoothstep(0.0035, 0.001, abs(fract(p.y / 0.034) - 0.5) * 0.034) * rearGlass;
    base2 = mix(base2, inside, glass);
    mirror = mix(mirror, 1.5, glass);
    // The tail: a smoked panel with four rings of light.
    float panel = step(p.z, 0.16) * smoothstep(0.715, 0.705, q.x) * smoothstep(0.084, 0.078, abs(p.y - 0.665));
    base2 = mix(base2, vec3(0.006, 0.004, 0.006), panel);
    float ring = min(length(vec2(q.x - 0.585, p.y - 0.665)), length(vec2(q.x - 0.405, p.y - 0.665)));
    float lit = smoothstep(0.016, 0.009, abs(ring - 0.053)) + 0.55 * smoothstep(0.030, 0.018, ring) * uBrake + 0.10 * smoothstep(0.066, 0.058, ring);
    light += vec3(1.0, 0.030, 0.022) * lit * panel * (1.4 + 3.2 * uBrake);
    // White and amber either side of the maker's name.
    light += vec3(1.0, 0.42, 0.05) * 0.25 * panel * smoothstep(0.012, 0.0, length(max(abs(vec2(q.x - 0.285, p.y - 0.665)) - vec2(0.028, 0.030), 0.0)));
    // The number plate and its lamp.
    vec2 plate = vec2(p.x, p.y - 0.465) / vec2(0.165, 0.0825);
    if (p.z < 0.1 && max(abs(plate.x), abs(plate.y)) < 1.0) {
      vec2 uv = mix(vec2(${f(SPOTS.plate[0])}, ${f(SPOTS.plate[1])}), vec2(${f(SPOTS.plate[2])}, ${f(SPOTS.plate[3])}), vec2(plate.x, -plate.y) * 0.5 + 0.5);
      vec4 text = texture(uPictures, uv);
      base2 = lin(text.rgb) * 0.8;
      light += base2 * vec3(1.0, 0.92, 0.75) * 0.5 * (0.6 + 0.4 * plate.y);
      mirror = 0.2;
    }
    // A high brake light under the glass.
    light += vec3(1.0, 0.03, 0.02) * 2.5 * uBrake * smoothstep(0.16, 0.15, q.x) * smoothstep(0.008, 0.004, abs(p.y - 0.895)) * step(0.4, p.z) * step(p.z, 1.0);
  } else if (id < 2.5) {
    base2 = vec3(0.012);
    mirror = 0.35;
  } else if (id < 3.5) {
    base2 = vec3(0.20, 0.17, 0.18) * smoothstep(0.02, 0.06, length(q.xy - vec2(0.40, 0.285)));
    mirror = 5.0;
    light += vec3(1.0, 0.25, 0.04) * 0.5 * uBrake * smoothstep(0.05, 0.0, length(q.xy - vec2(0.40, 0.285)));
  } else if (id < 4.5) {
    float tread = step(0.35, fract(q.x / 0.052)) * (0.8 + 0.2 * step(0.5, fract(atan(p.y - 0.33, p.z - 0.88) * 14.0 + uTravel * 2.0)));
    base2 = vec3(0.016) * tread;
    mirror = 0.12;
  } else {
    float weave = step(0.5, fract(q.x * 34.0)) * step(0.5, fract((p.z + p.y) * 34.0)) ;
    base2 = vec3(0.012) * (0.8 + 0.6 * weave);
    mirror = 0.8;
  }

  // Light: the lamp passing overhead, our headlamps, the night, the police.
  float lamps = 0.0;
  for (int i = 0; i < 2; i++) {
    float dz = mod(world.z + uTravel + (i == 0 ? 0.0 : ${f(LAMP_GAP / 2)}) + ${f(LAMP_GAP / 2)}, ${f(LAMP_GAP)}) - ${f(LAMP_GAP / 2)};
    vec3 l = vec3((i == 0 ? -4.9 : 4.9) - world.x, 9.0 - world.y, -dz);
    float far = dot(l, l);
    lamps += 81.0 * max(dot(wide, l / sqrt(far)), 0.0) / far;
  }
  vec3 home = normalize(vec3(0.0, 0.75, 0.0) - world);
  float ours = max(dot(wide, home), 0.0);
  float under = smoothstep(0.10, 0.50, p.y) * 0.75 + 0.25;
  // Stepped a little, so it belongs to the drawn city.
  lamps = mix(lamps, floor(lamps * 4.0 + 0.5) / 4.0, 0.4);
  vec3 lit = base2 * (LAMP * lamps * 1.25 + vec3(1.0, 0.94, 0.84) * ours * ours * 0.30 + uHaze * max(0.05, 0.20 + 0.30 * wide.y - 0.10 * wide.z) + uPolice * ours * 0.9);
  lit += base2 * uUnder * 0.6 * smoothstep(0.45, 0.1, p.y);
  vec3 seen = around(world, reflect(ray, wide));
  lit += seen * min(1.0, fresnel * mirror + 0.06 * mirror) * (id > 2.5 && id < 3.5 ? vec3(0.9, 0.8, 0.85) : vec3(1.0));
  lit = lit * under + light;
  return vec4(lit, 1.0) * cover;
}

void main() {
  // Two looks per pixel keep the wing and the shut lines from crawling.
  vec2 step2 = vec2(0.27, 0.23) * uPixel;
  colour = 0.5 * (look(vS + step2) + look(vS - step2));
  if (colour.a <= 0.0) discard;
}`;
