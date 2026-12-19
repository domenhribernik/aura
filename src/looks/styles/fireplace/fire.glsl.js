// The fire as shaders. Two currents of air are simulated side by side (one in .xy, one
// in .zw of the same textures); each carries two thin sheets of burning gas, which are
// moved at full resolution and then lit like glowing soot.

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vAt;
uniform vec4 uBox;   // left, bottom, width, height, in hearth units
uniform float uDt, uTime;
uniform sampler2D uGrain;
// Smooth noise, four at once, with one bump a unit. It repeats every 64 units, so time
// may wrap at 640 s without a jump when speeds are whole tenths.
vec4 grain(vec2 p) {
  return texture(uGrain, p / 64.0);
}
float inside(vec2 at) {
  vec2 d = min(at, 1.0 - at);
  return d.x < 0.0 || d.y < 0.0 ? 0.0 : 1.0;
}`;

export const GRAIN = `#version 300 es
precision highp float;
in vec2 vAt;
out vec4 oGrain;
vec4 hash(vec2 p) {
  vec4 q = fract(mod(p, 64.0).xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
void main() {
  vec2 p = vAt * 64.0, i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  oGrain = mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}`;

// How the wood gives off gas along its length, a row for each sheet: how much, and the
// height it leaves from.
export const bedFragment = (count) => `${HEAD}
uniform vec4 uBurners[${count}]; // x, y, half width, strength
out vec4 oBed;
void main() {
  float x = uBox.x + vAt.x * uBox.z, s = floor(vAt.y * 4.0);
  float all = 0.0, share = 1e-4, line = 0.0;
  for (int i = 0; i < ${count / 4}; i++) {
    vec4 b = uBurners[int(s) * ${count / 4} + i];
    float w = exp(-(x - b.x) * (x - b.x) / (b.z * b.z));
    all += w * b.w;
    share += w;
    line += w * b.y;
  }
  all = max(0.0, all - 0.08) * smoothstep(0.205, 0.175, abs(x));
  // In patches that wander, from broad ones down to threads.
  float broad = grain(vec2(x * 13.0 + s * 17.0, uTime * 0.9 + s * 7.0)).x;
  float middle = grain(vec2(x * 37.0 + s * 11.0, uTime * 2.1 + s * 5.0)).y;
  float fine = grain(vec2(x * 110.0 + s * 9.0, uTime * 4.0 + s)).z;
  float hair = grain(vec2(x * 270.0 + s * 3.0, uTime * 6.0 + s)).w;
  float patchy = 0.30 + 0.66 * broad + 0.42 * middle + 0.34 * (fine - 0.3) + 0.2 * (hair - 0.5);
  float rough = 0.022 * (grain(vec2(x * 19.0 + s * 5.0, 3.0 + s * 8.0)).x - 0.5);
  // However hard it burns there is a most it can give, so the patches stay visible.
  float given = 1.35 * (1.0 - exp(-max(0.0, all * patchy)));
  oBed = vec4(given, line / share + rough, smoothstep(0.02, 0.12, all), 1.0);
}`;

const BED = `
uniform sampler2D uBed;
vec4 bed(float x, int sheet) {
  return texture(uBed, vec2((x - uBox.x) / uBox.z, (float(sheet) + 0.5) / 4.0));
}`;

// Fresh gas, one value a sheet, at p for air that was at fromA or fromB a moment ago: it
// has crossed the line even when it jumped over it, and has burnt since.
const GAS = `${BED}
vec4 gas(vec2 p, vec2 fromA, vec2 fromB, vec4 burn) {
  vec4 all = vec4(0.0);
  if (p.y < 0.03 || p.y > 0.2) return all;
  for (int i = 0; i < 4; i++) {
    vec2 from = i % 2 == 0 ? fromA : fromB;
    from.y = min(from.y, p.y - 1e-5);
    float line = bed(p.x, i).y;
    float since = clamp((p.y - line) / (p.y - from.y), 0.0, 1.0);
    vec4 there = bed(mix(p.x, from.x, since), i); // where it crossed
    since = clamp((p.y - there.y) / (p.y - from.y), 0.0, 1.0);
    float off = max(0.0, max(from.y - there.y, there.y - 0.008 - p.y)) / 0.005;
    all[i] = max(0.0, there.x * exp(-off * off) - burn[i] * since);
  }
  return all;
}`;

// Moves the air along with itself, warms it, lets warm air rise and curls it.
export const STIR = `${HEAD}
${GAS}
uniform sampler2D uFlow, uHot;
uniform vec2 uCell; // of these textures, 0..1
uniform float uLively;
layout(location = 0) out vec4 oFlow;
layout(location = 1) out vec4 oHot; // heat a, heat b, curl a, curl b
void main() {
  vec2 p = uBox.xy + vAt * uBox.zw, per = uDt / uBox.zw;
  vec4 v = texture(uFlow, vAt);
  vec2 a = vAt - per * texture(uFlow, vAt - 0.5 * per * v.xy).xy;
  vec2 b = vAt - per * texture(uFlow, vAt - 0.5 * per * v.zw).zw;
  vec4 flow = vec4(texture(uFlow, a).xy, texture(uFlow, b).zw);
  vec2 hot = vec2(texture(uHot, a).x * inside(a), texture(uHot, b).y * inside(b));

  vec4 l = texture(uFlow, vAt - vec2(uCell.x, 0)), r = texture(uFlow, vAt + vec2(uCell.x, 0));
  vec4 d = texture(uFlow, vAt - vec2(0, uCell.y)), u = texture(uFlow, vAt + vec2(0, uCell.y));
  vec2 size = uCell * uBox.zw;
  vec2 curl = (r.yw - l.yw) / (2.0 * size.x) - (u.xz - d.xz) / (2.0 * size.y);

  vec2 cl = texture(uHot, vAt - vec2(uCell.x, 0)).zw, cr = texture(uHot, vAt + vec2(uCell.x, 0)).zw;
  vec2 cd = texture(uHot, vAt - vec2(0, uCell.y)).zw, cu = texture(uHot, vAt + vec2(0, uCell.y)).zw;
  vec4 g = vec4(abs(cr) - abs(cl), abs(cu) - abs(cd)); // .xz is a's slope, .yw b's
  vec2 na = g.xz / (length(g.xz) + 4.0), nb = g.yw / (length(g.yw) + 4.0);

  vec4 made = gas(p, uBox.xy + a * uBox.zw, uBox.xy + b * uBox.zw, vec4(0.0));
  hot *= exp(-uDt * 1.5);
  hot -= uDt * 0.55 * hot * hot;
  hot = max(hot, vec2(max(made.x, made.z), max(made.y, made.w)));

  flow.yw += uDt * 7.2 * hot;
  flow.xy += uDt * 0.011 * uLively * vec2(na.y, -na.x) * curl.x;
  flow.zw += uDt * 0.011 * uLively * vec2(nb.y, -nb.x) * curl.y;
  // Air from the room, never quite still.
  vec4 push = grain(p * 13.0 - vec2(0.0, uTime * 6.0)) + 0.8 * grain(p * 31.0 - vec2(0.0, uTime * 16.0)) - 0.9;
  flow += uDt * uLively * 9.0 * hot.xxyy * push * vec4(1.0, 0.5, 1.0, 0.5);
  flow *= exp(-uDt * 1.1);
  oFlow = clamp(flow, -4.0, 4.0);
  oHot = vec4(hot, clamp(curl, -400.0, 400.0));
}`;

// What the pressure has to even out; the last pressure is a good first guess.
export const GATHER = `${HEAD}
uniform sampler2D uFlow, uHot, uPress;
uniform vec2 uCell;
out vec4 oPress; // pressure a, b, wanted a, b
const float FRONT = 0.78;
void main() {
  vec4 l = texture(uFlow, vAt - vec2(uCell.x, 0)), r = texture(uFlow, vAt + vec2(uCell.x, 0));
  vec4 d = texture(uFlow, vAt - vec2(0, uCell.y)), u = texture(uFlow, vAt + vec2(0, uCell.y));
  if (vAt.y < uCell.y) d.yw = -texture(uFlow, vAt).yw;
  float size = uCell.x * uBox.z;
  // Speeding up draws air in. Most of it comes from the room in front, not the sides.
  vec2 up = (u.yw - d.yw) * 0.5 * size;
  vec2 spread = (r.xz - l.xz) * 0.5 * size + up - FRONT * max(up, 0.0);
  oPress = vec4(texture(uPress, vAt).xy, spread);
}`;

export const EASE = `${HEAD}
uniform sampler2D uPress;
uniform vec2 uCell;
out vec4 oPress;
void main() {
  vec4 c = texture(uPress, vAt);
  vec2 sum = texture(uPress, vAt - vec2(uCell.x, 0)).xy + texture(uPress, vAt + vec2(uCell.x, 0)).xy
           + texture(uPress, vAt - vec2(0, uCell.y)).xy + texture(uPress, vAt + vec2(0, uCell.y)).xy;
  // Open at the sides and the top, closed by the floor.
  float open = step(uCell.x, min(vAt.x, 1.0 - vAt.x)) * step(vAt.y, 1.0 - uCell.y);
  oPress = vec4((sum - c.zw) * 0.25 * open, c.zw);
}`;

export const SETTLE = `${HEAD}
uniform sampler2D uFlow, uPress;
uniform vec2 uCell;
out vec4 oFlow;
void main() {
  vec2 x = texture(uPress, vAt + vec2(uCell.x, 0)).xy - texture(uPress, vAt - vec2(uCell.x, 0)).xy;
  vec2 y = texture(uPress, vAt + vec2(0, uCell.y)).xy - texture(uPress, vAt - vec2(0, uCell.y)).xy;
  float size = uCell.x * uBox.z;
  oFlow = texture(uFlow, vAt) - 0.5 * vec4(x.x, y.x, x.y, y.y) / size;
}`;

// Carries the four sheets of burning gas and burns them up, thin edges first.
export const CARRY = `${HEAD}
${GAS}
uniform sampler2D uSheets, uFlow;
uniform vec2 uCell;
uniform float uBurn, uLively;
out vec4 oSheets;
// Catmull-Rom in five reads, kept within what is there so it never rings.
vec4 sharp(vec2 at) {
  vec2 p = at / uCell - 0.5, i = floor(p) + 0.5, f = p - floor(p);
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w = w1 + w2, m = (i + w2 / w) * uCell, lo = (i - 1.0) * uCell, hi = (i + 2.0) * uCell;
  vec4 mid = texture(uSheets, m);
  vec4 west = texture(uSheets, vec2(lo.x, m.y)), east = texture(uSheets, vec2(hi.x, m.y));
  vec4 south = texture(uSheets, vec2(m.x, lo.y)), north = texture(uSheets, vec2(m.x, hi.y));
  vec4 c = mid * w.x * w.y + west * w0.x * w.y + east * w3.x * w.y + south * w.x * w0.y + north * w.x * w3.y;
  float sum = w.x * w.y + w0.x * w.y + w3.x * w.y + w.x * w0.y + w.x * w3.y;
  return clamp(c / sum, 0.0, 2.5);
}
void main() {
  vec2 p = uBox.xy + vAt * uBox.zw, per = uDt / uBox.zw;
  vec4 v = texture(uFlow, vAt);
  vec2 a = vAt - per * texture(uFlow, vAt - 0.5 * per * v.xy).xy;
  vec2 b = vAt - per * texture(uFlow, vAt - 0.5 * per * v.zw).zw;
  // Eddies too small for the air's own grid wrinkle the sheets, more the higher they get.
  float loose = uLively * smoothstep(0.07, 0.24, p.y);
  vec4 eddy = 0.40 * (grain(p * 42.0 - vec2(0.0, uTime * 32.0)) - 0.5)
            + 0.20 * (grain(p.yx * 118.0 - vec2(uTime * 94.0, 0.0)) - 0.5);
  a -= per * loose * eddy.xy;
  b -= per * loose * eddy.zw;
  vec4 here = vec4(0.0);
  here.xz = sharp(a).xz * inside(a);
  here.yw = sharp(b).yw * inside(b);
  // Where more air gets in, it burns up faster, and tears.
  vec4 air = 0.6 * grain(p * vec2(27.0, 12.0) - vec2(0.0, uTime * 9.6) + 20.0)
           + 0.4 * grain(p * vec2(80.0, 40.0) - vec2(0.0, uTime * 32.0));
  vec4 burn = uDt * uBurn * (0.25 + 2.1 * smoothstep(0.3, 0.8, air)) * (1.0 + 2.5 * smoothstep(0.20, 0.30, p.y) + 7.0 * smoothstep(0.28, 0.36, p.y));
  oSheets = max(max(here - burn, vec4(0.0)), gas(p, uBox.xy + a * uBox.zw, uBox.xy + b * uBox.zw, burn));
}`;

// The shutter stays open as long as one step takes, which also hides the steps.
export const SMEAR = `${HEAD}
uniform sampler2D uSheets, uFlow;
out vec4 oSheets;
void main() {
  vec4 way = texture(uFlow, vAt) * uDt / uBox.zwzw / 3.0;
  vec4 mid = texture(uSheets, vAt);
  vec4 a = texture(uSheets, vAt - way.xy) + texture(uSheets, vAt + way.xy);
  vec4 b = texture(uSheets, vAt - way.zw) + texture(uSheets, vAt + way.zw);
  oSheets = (mid + vec4(a.x, b.y, a.z, b.w)) / 3.0;
}`;

// The light of the glowing soot. A sheet is brightest where you look along it.
export const GLOW = `${HEAD}
${BED}
uniform sampler2D uSheets;
uniform vec2 uCell;
out vec4 oFire;
// Glowing soot: linear RGB of a black body from 1200 K (0) to 1900 K (1), brighter when hotter.
vec3 soot(float k) {
  vec3 c = mix(vec3(1.0, 0.115, 0.004), vec3(1.0, 0.27, 0.03), smoothstep(0.0, 0.5, k));
  c = mix(c, vec3(1.0, 0.44, 0.11), smoothstep(0.4, 1.0, k));
  return c * mix(0.42, 15.0, k * k * k * k);
}
void main() {
  vec2 p = uBox.xy + vAt * uBox.zw;
  vec4 c = texture(uSheets, vAt);
  if (max(max(c.x, c.y), max(c.z, c.w)) <= 0.0) {
    oFire = vec4(0.0);
    return;
  }
  vec4 x = texture(uSheets, vAt + vec2(uCell.x, 0)) - texture(uSheets, vAt - vec2(uCell.x, 0));
  vec4 y = texture(uSheets, vAt + vec2(0, uCell.y)) - texture(uSheets, vAt - vec2(0, uCell.y));
  vec4 slope2 = (x * x + y * y) / (4.0 * uCell.x * uCell.x * uBox.z * uBox.z);
  vec3 sum = vec3(0.0);
  float hide = 0.0;
  // Soot lies in streaks along the way the gas goes.
  vec4 streaks = 0.62 + 0.5 * grain(vec2(p.x * 62.0 + 3.0 * grain(p * 30.0 - vec2(0.0, uTime * 24.0)).x, p.y * 15.0 - uTime * 12.0))
    + 0.26 * grain(vec2(p.x * 170.0, p.y * 26.0 - uTime * 21.0));
  float ragged = 0.03 * grain(vec2(p.x * 55.0, p.y * 25.0 - uTime * 3.0)).x;
  for (int i = 0; i < 4; i++) {
    float h = c[i];
    // New gas burns blue and faint; soot forms, and glows, a little higher up.
    vec4 from = p.y < 0.2 ? bed(p.x, i) : vec4(0.0);
    float ripe = 1.0 - from.z * (1.0 - smoothstep(-0.012, 0.034, p.y - from.y - ragged));
    float edge = (1.0 - exp(-5.0 * h)) * smoothstep(0.0, 0.07, h) * ripe;
    // The sheet bulges toward you by its gas; this is the slant you see it at.
    float slant = min(2.0, sqrt(1.0 + 0.00045 * slope2[i] / (h + 0.14)));
    float k = (1.0 - exp(-1.9 * h)) * (0.5 + 0.5 * ripe) * (1.0 - 0.2 * smoothstep(0.14, 0.34, p.y));
    vec3 light = soot(k) * edge * (0.36 * slant - 0.08) * streaks[i];
    light += vec3(0.004, 0.010, 0.035) * smoothstep(0.1, 0.5, h) * ripe * (1.0 - ripe);
    // A sheet in front dims the ones behind it.
    sum = sum * (1.0 - 0.42 * edge) + light;
    hide = 1.0 - (1.0 - hide) * (1.0 - 0.32 * edge);
  }
  sum /= 1.0 + 0.07 * sum.r;
  vec2 side = smoothstep(vec2(0.0), vec2(0.05, 0.02), vAt) * smoothstep(0.0, 0.05, 1.0 - vAt.x);
  oFire = vec4(sum, hide) * side.x * side.y * (1.0 - smoothstep(0.315, 0.37, p.y));
}`;

// What the lens adds: a soft glare around the brightest parts.
export const GLARE = `${HEAD}
uniform sampler2D uFire; // with mips
uniform vec2 uCell;
out vec4 oFire;
vec3 wide(float level) {
  vec2 d = uCell * exp2(level) * 0.5;
  return 0.25 * (textureLod(uFire, vAt + d, level).rgb + textureLod(uFire, vAt - d, level).rgb
    + textureLod(uFire, vAt + vec2(d.x, -d.y), level).rgb + textureLod(uFire, vAt + vec2(-d.x, d.y), level).rgb);
}
void main() {
  vec4 fire = textureLod(uFire, vAt, 0.0);
  vec3 glare = wide(3.0) * 0.04 + wide(5.0) * 0.05 + wide(6.0) * 0.06 + wide(7.0) * 0.05;
  vec2 d = min(vAt, 1.0 - vAt);
  oFire = vec4(fire.rgb + glare * smoothstep(0.0, 0.16, d.x) * smoothstep(0.0, 0.16, min(d.y, vAt.y + 0.06)), fire.a);
}`;

// Embers: a quad each, stretched along the way it flew while the shutter was open.
export const EMBER_VERTEX = `#version 300 es
layout(location = 0) in vec4 aPlace; // x, y, smear x, smear y
layout(location = 1) in vec4 aLook;  // radius, blur, light, heat
uniform vec3 uView;
uniform float uPixel; // in units
out vec2 vAt;
flat out vec4 vLook; // half smear, radius, halo radius, sharpness
flat out vec3 vLight;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float far = length(aPlace.zw);
  vec2 along = far > 1e-5 ? aPlace.zw / far : vec2(0.0, 1.0);
  float radius = max(aLook.x + aLook.y, 0.75 * uPixel);
  float sharp = 1.0 - smoothstep(0.6, 2.5, aLook.y / aLook.x);
  float halo = radius * mix(1.4, 7.0, sharp);
  vec2 reach = vec2(far * 0.5 + halo, halo) * corner;
  vAt = reach;
  vLook = vec4(far * 0.5, radius, halo, sharp);
  // The same light over a larger spot is fainter; a little more is kept than is true.
  float spread = pow(aLook.x / radius, 1.25) * mix(1.0, sqrt(2.0 * radius / (2.0 * radius + far)), 0.7);
  vec3 c = mix(vec3(0.75, 0.10, 0.015), vec3(1.0, 0.42, 0.09), smoothstep(0.05, 0.5, aLook.w));
  c = mix(c, vec3(1.0, 0.80, 0.42), smoothstep(0.45, 0.95, aLook.w));
  vLight = c * aLook.z * spread * mix(0.9, 3.4, aLook.w);
  vec2 at = aPlace.xy + along * reach.x + vec2(-along.y, along.x) * reach.y;
  gl_Position = vec4(at.x / uView.x, (at.y + uView.z) / uView.y * 2.0 - 1.0, 0.0, 1.0);
}`;

export const EMBER_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vLook;
flat in vec3 vLight;
uniform float uPixel;
out vec4 oEmber;
void main() {
  // In focus a short line, out of focus a soft oval.
  float line = length(vec2(max(0.0, abs(vAt.x) - vLook.x), vAt.y));
  float oval = length(vec2(vAt.x * vLook.y / (vLook.x + vLook.y), vAt.y));
  float r = mix(oval, line, vLook.w);
  float soft = max(uPixel * 0.8, vLook.y * mix(0.3, 0.6, vLook.w));
  float end = 1.0 - smoothstep(0.0, 1.0, abs(vAt.x) / (vLook.x + vLook.y)) * min(1.0, 1.4 * vLook.x / vLook.y) * vLook.w;
  float body = smoothstep(vLook.y + soft, vLook.y - soft, r);
  float halo = max(0.0, 1.0 - r / vLook.z);
  oEmber = vec4(vLight * body * end + vLight * vec3(1.0, 0.55, 0.35) * 0.13 * halo * halo * halo * vLook.w, 0.0);
}`;
