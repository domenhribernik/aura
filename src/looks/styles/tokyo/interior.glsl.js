// The cabin. It never moves, so its shape is worked out once per window size
// (BAKE, by marching rays through a 3D model) and only its light is worked out
// every frame (LIGHT). The wheel and the charm do move: LIGHT draws those.
import { DASH, GLASS } from './cabin.js';
import { COMMON } from './street.glsl.js';

const f = (n) => n.toFixed(5);

export const SAMPLES = 16;

const LAYOUT = `
uniform vec4 uScreen, uGauge, uMirror; // x, y, half width, half height
uniform vec4 uFascia;                  // left, bottom, right, top
uniform float uControls;               // height of the row of buttons
#define GLASS ${f(GLASS)}
#define FLAT (GLASS / FOCAL)           // from window units to the glass's depth
uniform vec3 uWheel;                   // x, y, radius
`;

export const BAKE_FRAGMENT = `${COMMON}
${LAYOUT}
in vec2 vAt;
layout(location = 0) out vec4 oNormal;  // normal, coverage
layout(location = 1) out vec4 oSurface; // colour, gloss
layout(location = 2) out vec4 oMore;    // depth, openness, glass, backlight
uniform vec2 uPixels;
uniform float uPass;

float box(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}
float rect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float merge(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float carve(float a, float b, float k) { return -merge(-a, b, k); }

// Materials: 1 dashboard, 2 hard plastic, 3 metal, 4 glass, 5 headliner,
// 6 backlit buttons, 7 vent slats, 8 gloss trim, 9 knobs
vec2 nearer(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

vec2 model(vec3 p) {
  // The dashboard: a thin padded lip over a flat face, dropping to the doors.
  vec3 q = p;
  q.y += 0.02 * p.x * p.x;
  float lip = box(q - vec3(0.0, ${f(DASH)} - 0.010, 1.4), vec3(6.0, 0.010, 0.445), 0.009);
  float face = box(q - vec3(0.0, ${f(DASH)} - 1.8, 1.42), vec3(6.0, 1.795, 0.435), 0.004);
  float edge = uFascia.x * FLAT;
  // The glovebox: a shut line pressed into the face.
  float lid = rect(q.xy - vec2(edge - 0.76, -0.655), vec2(0.70, 0.155), 0.02);
  if (p.z < 1.05) face += 0.004 * exp(-pow(lid * 300.0, 2.0));
  // Defroster slots along the windscreen and a seam behind the lip.
  float slot = length(max(abs(vec2(mod(q.x, 0.56) - 0.28, q.z - 1.56)) - vec2(0.215, 0.030), 0.0)) - 0.012;
  lip = max(lip, -max(slot, 0.02 - abs(q.y - ${f(DASH)})));
  lip += 0.0030 * exp(-pow((q.z - 1.05) * 240.0, 2.0)) + 0.0022 * exp(-pow((q.z - 1.47) * 200.0, 2.0));
  float dash = merge(lip, face, 0.006);

  // One sheet of black glass-smooth trim holds the display and the dials.
  vec2 trim = vec2(uFascia.x + uFascia.z, uFascia.y + uFascia.w) * 0.5;
  float sheet = rect(p.xy / FLAT - trim, (uFascia.zw - uFascia.xy) * 0.5, 0.012) * FLAT;
  vec2 k = vec2(sheet, abs(p.z - 1.05) - 0.076) + 0.002;
  float fascia = min(max(k.x, k.y), 0.0) + length(max(k, 0.0)) - 0.002;
  vec2 c = p.xy / FLAT - uScreen.xy, g = p.xy / FLAT - uGauge.xy;
  float openings = min(rect(c, uScreen.zw + 0.002, 0.008), rect(g, uGauge.zw + 0.002, 0.008)) * FLAT;
  float well = max(openings, p.z - 0.983);
  dash = carve(dash, well, 0.002);
  fascia = carve(fascia, well, 0.002);
  vec2 d = nearer(vec2(dash, 1.0), vec2(fascia, 8.0));
  d = nearer(d, vec2(max(abs(p.z - 0.986) - 0.004, openings - 0.004), 4.0));

  // The row below: a ridged knob at each end, flat buttons between.
  vec2 u = vec2(abs(c.x) - uScreen.z + 0.022, p.y / FLAT - uControls) * FLAT;
  float ridges = 0.0007 * sin(atan(u.y, u.x) * 30.0);
  d = nearer(d, vec2(max(length(u) - 0.0170 + ridges + (0.975 - p.z) * 0.08, abs(p.z - 0.970) - 0.014) * 0.8, 9.0));
  float pitch = (uScreen.z - 0.055) * 2.0 / 7.0;
  vec2 key = vec2(c.x - clamp(floor(c.x / pitch + 0.5), -3.0, 3.0) * pitch, p.y / FLAT - uControls);
  d = nearer(d, vec2(box(vec3(key * FLAT, p.z - 0.974), vec3(pitch * 0.45 * FLAT, 0.0125, 0.0045), 0.0025), 6.0));

  // An air vent, a bright strip and the glovebox catch on the passenger side.
  vec3 v = q - vec3(edge - 0.135, -0.375, 0.980);
  float hole = box(v, vec3(0.100, 0.036, 0.06), 0.008);
  d.x = max(d.x, -hole);
  float ring = max(box(v, vec3(0.107, 0.043, 0.012), 0.010), -box(v, vec3(0.098, 0.034, 0.1), 0.007));
  d = nearer(d, vec2(ring, 2.0));
  if (hole < 0.02) {
    vec3 sl = v - vec3(0.0, 0.0, 0.022);
    sl.y = mod(sl.y + 0.0095, 0.019) - 0.0095;
    sl.yz = mat2(0.88, -0.47, 0.47, 0.88) * sl.yz;
    d = nearer(d, vec2(max(box(sl, vec3(0.097, 0.0018, 0.016), 0.001), hole), 7.0));
    d = nearer(d, vec2(box(v - vec3(0.0, 0.0, 0.012), vec3(0.006, 0.013, 0.008), 0.003), 3.0));
  }
  d = nearer(d, vec2(box(q - vec3(edge - 6.012, -0.462, 0.985), vec3(6.0, 0.0022, 0.0035), 0.001), 3.0));
  d = nearer(d, vec2(box(q - vec3(edge - 0.30, -0.522, 0.984), vec3(0.034, 0.0085, 0.006), 0.004), 2.0));

  // Steering column.
  vec3 w = p - vec3(uWheel.xy, 0.0);
  float column = max(length(w.xy) - 0.075 + (1.0 - w.z) * 0.06, abs(w.z - 0.98) - 0.2);
  d = nearer(d, vec2(column * 0.9, 2.0));

  // The windscreen frame: header and pillars, rounded toward you.
  vec2 o = p.xy * FOCAL / 1.2;
  float lean = 0.08 / UP; // how much the pillars tilt in
  float pillars = (abs(o.x) + o.y * lean - (uHalf - 0.062)) * 0.98;
  float outside = -merge(-pillars, -(o.y - UP + 0.048), 0.05);
  float frame = max(-outside, abs(p.z - 1.2) - 0.05 - clamp(outside * 1.5, 0.0, 0.14));
  d = nearer(d, vec2(frame * 0.6 - 0.006, 5.0));

  // The mirror and its stalk.
  vec3 m = p - vec3(uMirror.xy, FOCAL);
  vec2 mh = uMirror.zw;
  float back = box(m - vec3(0.0, 0.0, 0.016), vec3(mh + 0.0085, 0.022), 0.0075 + 0.012);
  float pane = max(rect(m.xy, mh, 0.026), m.z - 0.004);
  back = carve(back, pane, 0.002);
  d = nearer(d, vec2(back, 2.0));
  d = nearer(d, vec2(max(abs(m.z - 0.006) - 0.003, rect(m.xy, mh + 0.004, 0.028)), 4.0));
  vec3 st = m - vec3(0.0, mh.y + 0.05, 0.05);
  d = nearer(d, vec2(max(length(st.xz) - 0.011 - 0.02 * smoothstep(0.02, 0.06, st.y), abs(st.y) - 0.07), 2.0));
  return d;
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.0007, -0.0007);
  return normalize(e.xyy * model(p + e.xyy).x + e.yyx * model(p + e.yyx).x + e.yxy * model(p + e.yxy).x + e.xxx * model(p + e.xxx).x);
}

void main() {
  vec2 jitter = vec2(hash(uPass + 0.37), hash(uPass + 7.91)) - 0.5;
  vec2 at = vAt + jitter / uPixels;
  vec2 s = vec2((at.x * 2.0 - 1.0) * uHalf, at.y * TALL - (TALL - UP));
  vec3 ray = normalize(vec3(s, FOCAL));
  float t = 0.45;
  vec2 hit = vec2(1.0, 0.0);
  for (int i = 0; i < 130; i++) {
    hit = model(ray * t);
    if (hit.x < 0.0004 * t) break;
    t += hit.x * 0.82;
    if (t > 3.2) break;
  }
  oNormal = oSurface = oMore = vec4(0.0);
  if (t > 3.2) return;
  vec3 p = ray * t, n = normalAt(p);

  // Openness: how much of the cabin this point can see.
  float open = 1.0, near = 0.0;
  for (int i = 1; i <= 5; i++) {
    float h = 0.012 * float(i * i) * (0.8 + 0.4 * hash2(gl_FragCoord.xy + uPass * 17.0));
    near += max(0.0, h - model(p + n * h).x) / h * pow(0.75, float(i));
  }
  open = clamp(1.0 - near * 0.55, 0.0, 1.0);

  float id = hit.y;
  vec3 colour = vec3(0.034, 0.030, 0.040);
  float gloss = 0.34, glass = 0.0, back = 0.0;
  if (id < 1.5) {
    // Moulded vinyl: a fine pebble grain.
    vec2 g = abs(n.y) > 0.6 ? p.xz : p.xy;
    float grain = noise(g * 520.0) + 0.5 * noise(g * 1100.0);
    n = normalize(n + (vec3(hash2(floor(g * 620.0)), hash2(floor(g * 620.0) + 9.0), 0.5) - 0.5) * 0.10);
    colour *= 0.8 + 0.3 * grain;
    if (n.y > 0.6) {
      colour *= 0.62;
      float thread = smoothstep(0.0016, 0.0008, abs(p.z - 1.062)) * step(0.35, fract(p.x / 0.013));
      colour = mix(colour, vec3(0.34, 0.20, 0.26), thread);
      // The slots' louvres.
      vec2 in2 = abs(vec2(mod(p.x, 0.56) - 0.28, p.z - 1.56));
      if (in2.x < 0.222 && in2.y < 0.037) colour *= 0.10 + 0.55 * step(0.45, fract(p.x / 0.018));
    }
  } else if (id < 2.5) {
    colour = vec3(0.020, 0.019, 0.024);
    gloss = 0.52;
  } else if (id < 3.5) {
    colour = vec3(0.6);
    gloss = 0.9;
  } else if (id < 4.5) {
    colour = vec3(0.004);
    gloss = 0.7;
    glass = 1.0;
  } else if (id < 5.5) {
    colour = vec3(0.105, 0.094, 0.104) * (0.85 + 0.3 * hash2(floor(p.xy * 700.0)));
    gloss = 0.12;
  } else if (id < 6.5) {
    colour = vec3(0.03, 0.03, 0.034);
    gloss = 0.5;
    float pitch = (uScreen.z - 0.055) * 2.0 / 7.0;
    vec2 b = p.xy / FLAT - vec2(uScreen.x, uControls);
    b.x -= clamp(floor(b.x / pitch + 0.5), -3.0, 3.0) * pitch;
    back = smoothstep(0.0017, 0.0007, abs(b.y + 0.006)) * smoothstep(pitch * 0.2, pitch * 0.19, abs(b.x)) * step(0.5, -n.z);
  } else if (id < 7.5) {
    colour = vec3(0.016);
    gloss = 0.45;
  } else if (id < 8.5) {
    // Piano black, with a bright hairline just inside its edge.
    colour = vec3(0.007, 0.007, 0.009);
    gloss = 0.72;
    vec2 trim = vec2(uFascia.x + uFascia.z, uFascia.y + uFascia.w) * 0.5;
    float in2 = rect(p.xy / FLAT - trim, (uFascia.zw - uFascia.xy) * 0.5, 0.012) + 0.006;
    float hair = smoothstep(0.0014, 0.0006, abs(in2)) * step(0.5, -n.z);
    colour = mix(colour, vec3(0.5, 0.5, 0.55), hair);
    gloss = mix(gloss, 0.86, step(0.5, hair));
  } else {
    vec2 u = vec2(abs(p.x / FLAT - uScreen.x) - uScreen.z + 0.022, p.y / FLAT - uControls) * FLAT;
    float rim = smoothstep(0.0018, 0.0006, abs(length(u) - 0.0115));
    colour = mix(vec3(0.022), vec3(0.55), rim * step(0.5, -n.z));
    gloss = mix(0.6, 0.88, rim);
    back = smoothstep(0.0012, 0.0005, abs(u.x)) * step(0.002, u.y) * step(u.y, 0.011) * step(0.5, -n.z);
  }
  oNormal = vec4(n, 1.0);
  oSurface = vec4(colour, gloss);
  oMore = vec4(p.z, open, glass, back);
}`;

// Averages the samples, and inks the edges: a fine dark line where the cabin
// folds or one part stands in front of another, as in a drawn background.
export const INK_FRAGMENT = `${COMMON}
in vec2 vAt;
layout(location = 0) out vec4 oNormal;
layout(location = 1) out vec4 oSurface;
layout(location = 2) out vec4 oMore;
uniform sampler2D uNormal, uSurface, uMore;
uniform float uPass, uLine;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), last = textureSize(uNormal, 0) - 1;
  vec4 n = texelFetch(uNormal, at, 0), s = texelFetch(uSurface, at, 0), m = texelFetch(uMore, at, 0);
  float fold = 0.0, step3 = 0.0;
  int r = int(uLine);
  for (int i = 0; i < 2; i++) {
    ivec2 o = i == 0 ? ivec2(r, 0) : ivec2(0, r);
    vec4 na = texelFetch(uNormal, clamp(at + o, ivec2(0), last), 0), nb = texelFetch(uNormal, clamp(at - o, ivec2(0), last), 0);
    float za = texelFetch(uMore, clamp(at + o, ivec2(0), last), 0).x, zb = texelFetch(uMore, clamp(at - o, ivec2(0), last), 0).x;
    if (na.w > 0.5 && nb.w > 0.5) {
      fold += 1.0 - dot(normalize(na.xyz), normalize(nb.xyz));
      step3 += abs(za / na.w + zb / nb.w - 2.0 * m.x / max(n.w, 1.0));
    }
  }
  float ink = clamp(smoothstep(0.35, 1.1, fold) * 0.75 + smoothstep(0.012, 0.05, step3), 0.0, 1.0);
  float c = max(n.w, 1e-4);
  oNormal = vec4(n.xyz / c, n.w / uPass);
  oSurface = s / c;
  oMore = vec4(m.x / c, m.y / c * (1.0 - 0.8 * ink), m.z / c, m.w / c);
}`;

export const LIGHT_FRAGMENT = `${COMMON}
${LAYOUT}
in vec2 vAt;
out vec4 colour;
uniform sampler2D uNormal, uSurface, uMore, uStreet, uPicture, uDials, uCharm;
uniform float uTime, uTravel, uSteer, uSwing, uChase, uLost, uFade, uWake, uRain;
uniform vec4 uLamps[6];      // x, y, z in metres, strength
uniform float uUnit; // device pixels to a unit
uniform vec3 uHaze, uGlow, uTint, uScreenLight, uBeacons; // beacons: red, blue, spare

const vec3 LAMP = vec3(1.0, 0.50, 0.15);
const vec3 RED = vec3(1.0, 0.03, 0.045), BLUE = vec3(0.04, 0.16, 1.0);
const vec3 DIAL = vec3(0.16, 1.0, 0.72);

float rect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// Half smooth, half in steps: painted shadows on a real shape.
float cel(float v) {
  float k = v * 3.2;
  float steps = (floor(k) + smoothstep(0.35, 0.65, fract(k))) / 3.2;
  return mix(v, steps, 0.55);
}

struct Surface { vec3 p; vec3 n; vec3 colour; float gloss; float open; };

vec3 from(Surface s, vec3 l, vec3 light, float wrap) {
  vec3 v = normalize(-s.p);
  float lit = cel(clamp((dot(s.n, l) + wrap) / (1.0 + wrap), 0.0, 1.0));
  vec3 h = normalize(l + v);
  float shine = exp2(1.0 + 9.0 * s.gloss);
  float spec = pow(max(dot(s.n, h), 0.0), shine) * (shine + 6.0) * 0.045 * s.gloss;
  spec *= 0.35 + 0.65 * pow(1.0 - max(dot(v, h), 0.0), 2.0) + s.gloss * 0.3;
  vec3 metal = s.gloss > 0.8 ? s.colour : vec3(1.0);
  return light * (s.colour * lit * (s.gloss > 0.8 ? 0.35 : 1.0) + metal * spec * step(0.0, dot(s.n, l) + 0.05)) ;
}

vec3 shade(Surface s) {
  vec3 c = vec3(0.0);
  vec3 v = normalize(-s.p);
  float rim = pow(1.0 - max(dot(s.n, v), 0.0), 3.0);
  // The night through the windscreen: city colour from ahead and above.
  c += from(s, normalize(vec3(0.0, 0.55, 0.85)), uHaze * 1.35, 0.25);
  c += from(s, normalize(vec3(-0.7, 0.5, 0.4)), uGlow * 0.5, 0.2);
  c += s.colour * (uHaze * 0.30 + vec3(0.05, 0.05, 0.09));
  c += uHaze * rim * 0.05;
  // Street lamps, until the roof cuts them off: its shadow sweeps the dashboard.
  for (int i = 0; i < 6; i++) {
    vec3 d = uLamps[i].xyz - s.p;
    float far = dot(d, d);
    vec3 l = d / sqrt(far);
    float through = 1.0;
    if (s.p.z < 1.2) {
      float y = s.p.y + l.y / max(l.z, 0.05) * (1.2 - s.p.z);
      float header = (UP - 0.048) * 1.2 / FOCAL;
      through = smoothstep(header + 0.15, header - 0.07, y) * smoothstep(0.02, 0.2, l.z);
    } else {
      through = smoothstep(-0.25, 0.25, l.z);
    }
    vec3 light = LAMP * uLamps[i].w * through * 130.0 / (far + 30.0);
    c += from(s, l, light, 0.1);
    c += light * rim * 0.035 * through;
  }
  // The chase, through the rear window.
  vec3 left = normalize(vec3(-1.5, 0.5, -2.4) - s.p), right = normalize(vec3(1.7, 0.45, -2.4) - s.p);
  c += from(s, left, RED * uBeacons.x * 1.05 * uChase, 0.1);
  c += from(s, right, BLUE * uBeacons.y * 1.7 * uChase, 0.1);
  // The screen lights what is in front of it.
  vec3 d = vec3(uScreen.xy * FLAT, GLASS - 0.05) - s.p;
  float reach = uScreen.z * uScreen.w * 4.0;
  c += from(s, normalize(d + vec3(0.0, 0.0, -0.08)), uScreenLight * reach * 1.5 / (dot(d, d) + 0.035), 0.35) * smoothstep(-0.01, 0.02, GLASS - s.p.z);
  vec3 g = vec3(uGauge.xy * FLAT, 0.94) - s.p;
  c += from(s, normalize(g), DIAL * 0.016 / (dot(g, g) + 0.02), 0.3) * smoothstep(-0.01, 0.02, GLASS - s.p.z);
  return c * mix(0.25, 1.0, s.open) * s.open;
}

// ── Through the glass ──────────────────────────────────────────────────────
vec3 street(vec2 s, float blur) {
  vec2 at = vec2(s.x / (2.0 * uHalf) + 0.5, 1.0 - (UP - s.y) / STREET);
  return textureLod(uStreet, at, blur).rgb;
}
// Rain on the windscreen: beads that sit, and a few the wind drives upward.
// Returns the bend each one gives the picture, and how much of a drop is here.
vec3 rain(vec2 s) {
  vec3 sum = vec3(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float size = layer == 0 ? 0.015 : 0.036;
    vec2 q = s / size + float(layer) * 13.7;
    vec2 id = floor(q), p = fract(q) - 0.5;
    float h = hash2(id), cycle = uTime * (0.05 + 0.08 * h) + h * 9.0;
    float seed = hash2(id + floor(cycle) * 7.0);
    if (seed > uRain * (layer == 0 ? 0.42 : 0.16)) continue;
    float age = fract(cycle);
    vec2 centre = (vec2(hash2(id + 3.1 + floor(cycle)), hash2(id + 8.7 + floor(cycle))) - 0.5) * 0.5;
    float r = mix(0.07, 0.2, pow(hash2(id + 1.9), 2.0)) * smoothstep(0.0, 0.06, age) * smoothstep(1.0, 0.8, age);
    vec2 d = p - centre;
    d.y *= 0.82;
    float k = length(d) / max(r, 1e-3);
    if (k < 1.0) sum = vec3(d / max(r, 1e-3) * size * 0.9, smoothstep(1.0, 0.45, k) * 0.8);
  }
  // Streaks climbing the glass.
  vec2 q = vec2(s.x / 0.075, s.y / 0.5);
  float lane = floor(q.x), h = hash(lane + 2.0);
  if (h < uRain * 0.55) {
    float wander = sin(s.y * 38.0 + h * 40.0) * 0.07 + sin(s.y * 91.0 + h * 9.0) * 0.03;
    float x = fract(q.x) - 0.5 - (hash(lane + 5.0) - 0.5) * 0.4 - wander;
    float head = fract(uTime * (0.10 + 0.13 * h) + h * 7.0) * 1.5 - 0.25;
    float y = q.y + 0.3 - head;
    float trail = smoothstep(-0.55, -0.02, y) * smoothstep(0.012, 0.0, y);
    float wide = 0.05 + 0.045 * smoothstep(-0.07, 0.0, y);
    float k = abs(x) / wide;
    if (k < 1.0 && trail > 0.02) sum = mix(sum, vec3(sign(x) * k * 0.018, -0.012, (1.0 - k * k) * trail), step(sum.z, 0.1));
  }
  return sum;
}

vec3 window(vec2 s) {
  vec3 drop = rain(s);
  vec2 bent = s - drop.xy * 3.0 * step(0.02, drop.z);
  vec3 c = mix(street(s, 0.0), street(bent, 1.5) * 1.15 + uHaze * 0.03, drop.z);
  // Bloom, and light caught in the wet film on the glass.
  c += street(s, 3.0) * 0.07 + street(s, 4.5) * 0.08 + street(s, 6.0) * 0.07;
  // The bonnet: dark paint that holds the road's lights upside down.
  float crown = -0.104 - 0.022 * pow(abs(s.x) / 0.8, 2.2) + 0.004 * smoothstep(0.02, 0.0, abs(abs(s.x) - 0.33) - 0.012);
  float on = smoothstep(0.0, -0.003, s.y - crown);
  if (on > 0.0) {
    float down = crown - s.y;
    vec3 paint = street(vec2(s.x * 0.92, crown + down * 3.6 + 0.035), 2.2) * 0.42 + street(vec2(s.x * 0.8, 0.10 + down * 4.0), 3.5) * 0.30;
    paint += uHaze * 0.12 * exp(-down * 160.0);
    c = mix(c, paint + vec3(0.002, 0.002, 0.005), on);
  }
  return c;
}

// ── Behind you, in the mirror ──────────────────────────────────────────────
// The glass has fogged up: nothing in it but light, red and blue, soaking
// through the mist.
float bloom(vec2 d, float r) {
  return exp(-dot(d, d) / (r * r)) + 0.20 * exp(-abs(d.y) * 10.0 - abs(d.x) * 3.2);
}
vec3 behind(vec2 p) {
  float mist = noise(p * vec2(2.2, 3.6) + vec2(uTime * 0.03, 4.0)) * 0.6 + noise(p * vec2(7.0, 9.0) + 2.0) * 0.4;
  vec3 c = mix(uTint * 0.10, uHaze * 0.10, smoothstep(0.25, -0.2, p.y));
  // Lamps falling away, just smudges.
  for (int i = 0; i < 4; i++) {
    float side = i < 2 ? -1.0 : 1.0;
    float go = fract(uTravel / 76.0 + float(i) * 0.5 + (side > 0.0 ? 0.25 : 0.0));
    vec2 at = vec2(side * mix(1.05, 0.10, sqrt(go)), mix(0.26, 0.05, sqrt(go)));
    c += LAMP * 0.50 * exp(-dot(p - at, p - at) / mix(0.030, 0.004, go)) * smoothstep(0.0, 0.1, go) * smoothstep(1.0, 0.8, go);
  }
  float a = uBeacons.x, b = uBeacons.y;
  vec2 drift = vec2(sin(uTime * 0.31), cos(uTime * 0.23)) * vec2(0.10, 0.015);
  vec2 other = vec2(sin(uTime * 0.19 + 2.0), cos(uTime * 0.37)) * vec2(0.12, 0.015);
  vec3 cops = RED * bloom(p - vec2(-0.40, 0.02) - drift, 0.19 + 0.17 * a) * (0.16 + 3.6 * a);
  cops += BLUE * bloom(p - vec2(0.36, 0.03) - other, 0.20 + 0.18 * b) * (0.24 + 5.0 * b);
  cops += BLUE * bloom(p - vec2(-0.13, 0.05) - drift, 0.09 + 0.07 * b) * (0.10 + 2.0 * b);
  cops += RED * bloom(p - vec2(0.70, 0.00) - other, 0.10 + 0.08 * a) * (0.10 + 1.6 * a);
  cops += vec3(1.0, 0.95, 0.88) * 0.22 * (bloom(p - vec2(-0.32, -0.09) - drift, 0.12) + bloom(p - vec2(0.40, -0.08) - other, 0.12));
  c += cops * uChase;
  // The mist itself lights up, unevenly, and beads where it is thickest.
  c = c * (0.50 + 0.85 * mist) + (RED * a * 0.07 + BLUE * b * 0.09) * uChase * (0.3 + mist);
  vec2 cell = p * 46.0, id = floor(cell), in2 = fract(cell) - 0.5;
  float bead = step(0.80, hash2(id)) * smoothstep(0.34, 0.10, length(in2 - (vec2(hash2(id + 3.0), hash2(id + 5.0)) - 0.5) * 0.4));
  return c * (1.0 + 0.55 * bead * mist) + uHaze * 0.012;
}

// ── The display ────────────────────────────────────────────────────────────
// Flat and dark, drawn in lit cells like the dials beside it.
vec3 display(vec2 q) {
  vec2 at = vec2(q.x, -q.y) * 0.5 + 0.5;
  // A new song lights up cell by cell, left to right.
  vec2 cells = floor(at * vec2(90.0, 90.0 * uScreen.w / uScreen.z));
  float front = (1.0 - uLost) * 1.35 - at.x;
  float on = step(hash2(cells) * 0.35, front);
  vec3 c = lin(textureLod(uPicture, at, 0.0).rgb);
  vec3 halo = lin(textureLod(uPicture, at, 3.0).rgb) * 0.45 + lin(textureLod(uPicture, at, 4.6).rgb) * 0.55;
  c = c * on + halo * 0.10 * on;
  if (uLost > 0.0) c += DIAL * 0.8 * exp(-abs(front - 0.17) * 22.0) * step(0.45, hash2(cells + floor(uTime * 24.0)));
  // Three device pixels to a cell, so the pattern never shimmers.
  vec2 grid = mod(gl_FragCoord.xy, 3.0);
  c *= (grid.x < 1.0 ? 0.72 : 1.10) * (grid.y < 1.0 ? 0.72 : 1.10);
  c = c * 1.75 + halo * 0.20;
  return (c + DIAL * 0.0035) * uWake;
}

float over(float d) { return smoothstep(0.9, -0.9, d * uUnit); }

void main() {
  vec2 s = vec2((vAt.x * 2.0 - 1.0) * uHalf, vAt.y * TALL - (TALL - UP));
  ivec2 px = ivec2(vAt * vec2(textureSize(uNormal, 0)));
  vec4 n = texture(uNormal, vAt), surface = texture(uSurface, vAt), more = texture(uMore, vAt);
  vec3 c = vec3(0.0);
  if (n.w < 0.999) c = window(s);

  if (n.w > 0.001) {
    vec3 p = vec3(s * more.x / FOCAL, more.x);
    vec3 nn = normalize(n.xyz + 1e-5);
    Surface at = Surface(p, nn, surface.rgb, surface.a, more.y);
    vec3 lit = shade(at);
    lit += vec3(1.0, 0.45, 0.12) * more.w * 1.1;
    if (more.z > 0.01) {
      vec3 glass = vec3(0.0);
      if (abs(s.x - uMirror.x) < uMirror.z + 0.02 && s.y > uMirror.y - 0.1) {
        vec2 q = (s - uMirror.xy) / uMirror.z;
        glass = behind(vec2(q.x, q.y) * vec2(0.92, 0.92)) * 0.92;
        float e = -rect(s - uMirror.xy, uMirror.zw, 0.026);
        glass *= smoothstep(0.0, 0.006, e);
        glass += uHaze * 0.5 * smoothstep(0.004, 0.0015, abs(e - 0.003)) * 0.25;
      } else if (abs(s.x - uScreen.x) < uScreen.z + 0.01 && s.y > uScreen.y - uScreen.w - 0.008) {
        vec2 q = (s - uScreen.xy) / uScreen.zw;
        glass = display(q);
        // A long diagonal sheen lies over the flat glass.
        float sheen = smoothstep(0.25, 0.0, abs(q.x * 0.8 - q.y * 0.30 - 0.55)) + 0.6 * smoothstep(0.10, 0.0, abs(q.x * 0.8 - q.y * 0.30 - 0.18));
        glass += (uHaze * 0.016 + (RED * uBeacons.x + BLUE * uBeacons.y) * uChase * 0.012) * sheen;
      } else {
        vec2 q = (s - uGauge.xy) / uGauge.zw;
        vec2 uv = vec2(q.x, -q.y) * 0.5 + 0.5;
        glass = lin(textureLod(uDials, uv, 0.0).rgb) * 2.3 + lin(textureLod(uDials, uv, 2.5).rgb) * 0.9 + lin(textureLod(uDials, uv, 4.0).rgb) * 0.7;
        glass *= uWake * step(abs(q.x), 1.02) * step(abs(q.y), 1.02);
        glass += vec3(0.004, 0.008, 0.009);
      }
      lit = mix(lit, glass, more.z);
    }
    c = mix(c, lit, n.w);
  }

  // ── The charm: 交通安全, "traffic safety", on a cord from the mirror ──
  vec2 pivot = uMirror.xy - vec2(0.0, uMirror.w + 0.004);
  vec2 h = s - pivot;
  if (abs(h.x) < 0.16 && h.y < 0.03 && h.y > -0.30) {
    float cs = cos(uSwing), sn = sin(uSwing);
    vec2 q = mat2(cs, sn, -sn, cs) * h;
    q.y = -q.y;
    float loop = 0.062;
    float cord = max(abs(abs(q.x) - 0.011 * sin(3.1416 * clamp(q.y / loop, 0.0, 1.0))) - 0.0013, max(-q.y, q.y - loop));
    float twist = 0.75 + 0.35 * sin(q.y * 1500.0 + q.x * 700.0);
    vec3 lightSum = vec3(0.0);
    float a = over(cord);
    if (a > 0.0) {
      Surface m = Surface(vec3(s, 0.86), normalize(vec3(q.x * 40.0, 0.25, -0.9)), vec3(0.62, 0.50, 0.42) * twist, 0.3, 1.0);
      c = mix(c, shade(m) + uHaze * 0.03, a);
    }
    // The bag, with folded shoulders.
    vec2 b = q - vec2(0.0, loop + 0.072);
    vec2 size = vec2(0.047, 0.070);
    float bag = rect(b, size, 0.005);
    bag = max(bag, (abs(b.x) - b.y * 0.72 - 0.0785));
    a = over(bag);
    if (a > 0.0) {
      vec2 uv = b / size * 0.5 + 0.5;
      vec4 cloth = texture(uCharm, uv);
      vec3 silk = lin(cloth.rgb);
      float gold = smoothstep(0.25, 0.6, cloth.r - cloth.b);
      vec2 puff = b / size;
      vec3 bn = normalize(vec3(puff.x * 0.65 + 0.10 * sin(b.y * 160.0) * smoothstep(0.6, 1.0, abs(puff.x)), -puff.y * 0.35 + 0.15, -1.0));
      // Threads catch the light in turn as it swings.
      bn.xy += (vec2(hash2(floor(uv * vec2(90.0, 130.0))), hash2(floor(uv * vec2(90.0, 130.0)) + 4.0)) - 0.5) * 0.07;
      bn = normalize(vec3(cs * bn.x + sn * bn.y, -sn * bn.x + cs * bn.y, bn.z));
      Surface m = Surface(vec3(s, 0.86), bn, silk * 1.15, 0.28 + 0.4 * gold, smoothstep(0.0, -0.008, bag) * 0.45 + 0.55);
      vec3 lit = shade(m);
      // Lamps behind it glow through the weave and burn along its edge.
      vec3 behindIt = street(s, 5.0);
      lit += silk * behindIt * 0.55 + behindIt * 0.45 * smoothstep(-0.007, 0.0, bag);
      c = mix(c, lit + silk * 0.05, a);
    }
    // The knot it hangs from.
    vec2 k = q - vec2(0.0, loop + 0.0055);
    float knot = min(length(k * vec2(1.0, 1.25)) - 0.0075, min(length(k - vec2(0.010, 0.001)) , length(k + vec2(0.010, -0.001))) - 0.0062);
    a = over(knot);
    if (a > 0.0) {
      Surface m = Surface(vec3(s, 0.85), normalize(vec3(k.x * 80.0, -k.y * 80.0 + 0.2, -1.0)), vec3(0.75, 0.62, 0.5) * twist, 0.35, 1.0);
      c = mix(c, shade(m) + uHaze * 0.04, a);
    }
    // A bell beneath, which lags a little behind.
    vec2 e = q - vec2(uSwing * 0.028, loop + 0.072 + size.y);
    a = over(max(abs(e.x) - 0.001, max(-e.y, e.y - 0.014)));
    c = mix(c, vec3(0.10, 0.05, 0.04) + uHaze * 0.1, a);
    e.y -= 0.030;
    float r = 0.0185, bell = length(e) - r;
    a = over(bell);
    if (a > 0.0) {
      vec2 u = e / r;
      vec3 bn = vec3(u.x, -u.y, -sqrt(max(0.0, 1.0 - dot(u, u))));
      vec3 bounced = reflect(vec3(0.0, 0.0, 1.0), bn);
      // Polished brass: the whole street in miniature.
      vec3 room = street(vec2(bounced.x * 0.9, bounced.y * 0.36 + 0.02), 3.5);
      room = mix(vec3(dot(room, vec3(0.35, 0.5, 0.15))), room, 0.3) * (0.6 + 0.8 * smoothstep(-0.6, 0.7, bn.y));
      vec3 lit = vec3(1.0, 0.66, 0.20) * (room * 2.2 + 0.05);
      lit += vec3(1.0, 0.85, 0.6) * 1.2 * smoothstep(0.34, 0.12, length(u - vec2(-0.38, -0.42)));
      Surface m = Surface(vec3(s, 0.85), bn, vec3(1.0, 0.70, 0.28), 0.82, 1.0);
      lit += shade(m) * 0.6;
      lit *= 1.0 - 0.85 * smoothstep(0.0018, 0.0006, abs(e.y - 0.004)) * step(abs(e.x), r * 0.96);
      lit *= 1.0 - 0.8 * smoothstep(0.003, 0.002, length(e - vec2(0.0, 0.0065)));
      c = mix(c, lit, a);
    }
  }

  // ── The wheel: thin leather rim, three drilled spokes ──
  vec2 w = s - uWheel.xy;
  if (dot(w, w) < uWheel.z * uWheel.z * 1.35) {
    float cs = cos(uSteer), sn = sin(uSteer);
    vec2 q = mat2(cs, sn, -sn, cs) * vec2(w.x, w.y * 1.04);
    float r = length(q), tube2 = 0.0215, R = uWheel.z - tube2;
    // Its shadow on what is behind.
    c *= 1.0 - 0.5 * smoothstep(0.05, 0.0, abs(length(w + vec2(0.0, 0.018)) - R) - tube2) * step(s.y, -0.16);
    float spokes = 1e3, hole = 1e3, edgeY = 0.0;
    for (int i = 0; i < 3; i++) {
      vec2 dir = i == 0 ? vec2(0.985, 0.17) : i == 1 ? vec2(-0.985, 0.17) : vec2(0.0, -1.0);
      float along = dot(q, dir), across = dot(q, vec2(-dir.y, dir.x));
      float wide = mix(0.034, 0.021, smoothstep(0.05, 0.24, along));
      float d = max(abs(across) - wide, max(-along, along - R));
      if (d < spokes) { spokes = d; edgeY = across / wide; }
      float n2 = clamp(floor((along - 0.125) / 0.042 + 0.5), 0.0, 2.0);
      hole = min(hole, length(vec2(along - 0.125 - n2 * 0.042, across)) - (0.0125 - n2 * 0.0018));
    }
    float a = over(max(spokes, -hole));
    if (a > 0.0) {
      float lip = smoothstep(0.0035, 0.0, abs(hole)) * 0.7;
      float brushed = noise(vec2(q.x * 30.0, q.y * 320.0)) - 0.5;
      vec3 bn = normalize(vec3(brushed * 0.05 + lip * 0.4, 0.22 + brushed * 0.08 + edgeY * edgeY * edgeY * 0.5, -1.0));
      Surface m = Surface(vec3(s * 0.78 / FOCAL, 0.78), bn, vec3(0.42, 0.42, 0.46), 0.83, 0.9);
      vec3 sheen = street(vec2(s.x * 0.7, 0.14 + 0.2 * bn.y), 5.5);
      c = mix(c, shade(m) * 0.9 + sheen * 0.07 + vec3(0.004, 0.004, 0.006), a);
    }
    float rimAt = (r - R) / tube2;
    a = over(abs(r - R) - tube2);
    if (a > 0.0) {
      vec2 out2 = w / max(length(w), 1e-4);
      float angle = atan(q.y, q.x);
      vec3 bn = normalize(vec3(out2 * rimAt, -sqrt(max(0.02, 1.0 - rimAt * rimAt))));
      // Stitches along the inside, and thumb rests where the spokes meet.
      float stitch = smoothstep(0.35, 0.1, abs(rimAt + 0.45)) * smoothstep(0.25, 0.5, abs(fract(angle * 46.0) - 0.5));
      float leather = noise(vec2(angle * 190.0, rimAt * 9.0));
      vec3 hide = vec3(0.022, 0.019, 0.023) * (0.7 + 0.6 * leather);
      hide = mix(hide, uGlow * 0.28 + 0.03, stitch * 0.8);
      bn = normalize(bn + (leather - 0.5) * 0.16);
      Surface m = Surface(vec3(s * 0.74 / FOCAL, 0.74), bn, hide, 0.48, 0.95);
      c = mix(c, shade(m), a);
    }
    a = over(r - 0.072);
    if (a > 0.0) {
      float ring = smoothstep(0.004, 0.0, abs(r - 0.066));
      vec3 bn = normalize(vec3(q * (r > 0.052 ? 16.0 : 5.0), -1.0));
      Surface m = Surface(vec3(s * 0.72 / FOCAL, 0.72), bn, mix(vec3(0.018), vec3(0.5), ring), mix(0.55, 0.85, ring), 0.95);
      vec3 lit = shade(m);
      // The horn button's mark: a sun rising in sixteen rays.
      float ray = smoothstep(0.3, 0.2, abs(fract(atan(q.y, q.x) * 8.0 / 6.28318) - 0.5));
      float mark = max(smoothstep(0.0012, -0.0012, r - 0.015), ray * smoothstep(0.019, 0.021, r) * smoothstep(0.045, 0.043, r));
      lit = mix(lit, shade(Surface(m.p, bn, vec3(0.75, 0.10, 0.10), 0.5, 1.0)) * 1.3 + vec3(0.02, 0.0, 0.0), mark);
      c = mix(c, lit, a);
    }
  }

  // The fogged mirror spills its colour into the cabin.
  vec2 near = s - uMirror.xy;
  float spill = exp(-max(rect(near, uMirror.zw, 0.026), 0.0) * 17.0) * uChase;
  c += (RED * uBeacons.x * smoothstep(0.16, -0.16, near.x) * 0.10 + BLUE * uBeacons.y * smoothstep(-0.16, 0.16, near.x) * 0.14) * spill;

  // ── Grade: film curve, cool shadows, a little grain ──
  c *= 1.0 - 0.32 * smoothstep(0.35, 1.15, length(vec2(s.x / uHalf, (vAt.y - 0.5) * 1.9)) * 0.8);
  c += vec3(0.0012, 0.0008, 0.0030);
  c *= 1.25;
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  c += (hash2(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.022;
  colour = vec4(c * uFade, 1.0);
}`;
