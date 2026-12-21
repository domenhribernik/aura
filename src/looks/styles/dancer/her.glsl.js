// She is drawn, not photographed: plain colours in two tones, and the wall of light at her edges.
import { CAMERA, HEAD, PRESS } from './light.glsl.js';

export const BONES = 61;

// All her colours are as they are to look on the screen. ON_FILM undoes what the film does to them.
const TOON = `${PRESS}
uniform vec4 uCam;
uniform vec3 uKeyAt;
uniform vec3 uBack[3];    // the wall: left, behind her, right
uniform vec3 uMood;       // what the room does to every colour
const vec3 BACK_AT[3] = vec3[3](normalize(vec3(-0.92, 0.28, -0.62)), normalize(vec3(0.0, 0.62, -0.9)), normalize(vec3(0.92, 0.28, -0.62)));

vec3 onFilm(vec3 c) {
  vec3 d = pow(clamp(c, 0.0, 0.965), vec3(2.2));
  vec3 a = 2.51 - 2.43 * d, b = 0.03 - 0.59 * d;
  return (-b + sqrt(b * b + 0.56 * a * d)) / (2.0 * a) / 1.15;
}
// base in the lamp's light, and in shade.
vec3 toon(vec3 base, vec3 shade, vec3 n, vec3 at, float hard) {
  float lamp = dot(n, normalize(uKeyAt - at));
  float day = smoothstep(-hard, hard, lamp - 0.12);
  vec3 c = mix(base * shade, base, day);
  return c * mix(0.93, 1.03, smoothstep(0.1, 0.8, lamp)) * uMood;
}
// The wall's light on whatever faces it, seen at her edges.
vec3 rim(vec3 n, vec3 v, float much) {
  vec3 c = vec3(0.0);
  float edge = 1.0 - max(dot(n, v), 0.0);
  for (int i = 0; i < 3; i++) c += uBack[i] * smoothstep(0.55, 0.85, edge) * smoothstep(0.0, 0.6, dot(n, BACK_AT[i]));
  c = c / (1.0 + c);
  return c * much;
}`;

export const BODY_VERTEX = `${HEAD}
layout(location = 0) in vec3 aAt;
layout(location = 1) in ivec4 aNormal; // and what it is made of
layout(location = 2) in vec2 aUv;
layout(location = 3) in uvec4 aBone;
layout(location = 4) in vec4 aWeight;
layout(location = 5) in vec4 aBlink;
uniform vec4 uBone[${BONES * 3}];
uniform float uBlink;
${CAMERA}
out vec3 vAt;
out vec3 vNormal;
out vec3 vCrown;
out vec3 vRest;
out float vTrunk;
out vec2 vUv;
flat out int vKind;
void main() {
  vec4 r0 = vec4(0.0), r1 = vec4(0.0), r2 = vec4(0.0);
  float all = 0.0;
  for (int i = 0; i < 4; i++) {
    int b = int(aBone[i]) * 3;
    r0 += uBone[b] * aWeight[i];
    r1 += uBone[b + 1] * aWeight[i];
    r2 += uBone[b + 2] * aWeight[i];
    all += aWeight[i];
  }
  vec3 n = normalize(vec3(aNormal.xyz));
  vKind = aNormal.w;
  // A drawn face is lit as if it were flat: no shadows in it but one, below.
  if (vKind == 3) n = normalize(mix(n, vec3(0.0, 0.1, 1.0), 0.62 * smoothstep(-0.02, 0.05, aAt.z)));
  vec4 q = vec4(aAt + aBlink.xyz * 0.05 * uBlink, 1.0);
  vAt = vec3(dot(r0, q), dot(r1, q), dot(r2, q)) / all;
  vNormal = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n));
  vCrown = vec3(r0.y, r1.y, r2.y);
  vUv = aUv;
  vRest = aAt;
  vTrunk = aBlink.w;
  gl_Position = seenAt(vAt);
}`;

export const BODY_FRAGMENT = `${HEAD}
in vec3 vAt;
in vec3 vNormal;
in vec3 vCrown;
in vec2 vUv;
in vec3 vRest;  // where this is on her as she stands
in float vTrunk; // 1 on her trunk, 0 on her arms, legs and head
flat in int vKind;
uniform float uMirror;
uniform sampler2D uHer;
uniform vec3 uDress;
uniform vec3 uHair[4]; // from its shadows to where it shines
uniform vec2 uFace; // how high her cheeks and her mouth are
uniform float uLift;
const vec3 WARM = vec3(1.05, 0.985, 0.95);
const vec4 BROWS = vec4(0.5, 0.75, 0.75, 0.8125); // where they are in her picture (body.py)
// Her hair was painted blonde, from dark to light (BLONDE in body.py). The same strokes in the
// colour she has now; for blonde that changes nothing.
const vec3 BLONDE = vec3(150.0, 98.0, 52.0) / 255.0;
const vec4 STEPS = vec4(0.392, 0.609, 0.767, 0.885); // how light its four colours are
vec3 hair(vec3 painted) {
  float light = dot(painted, vec3(1.0 / 3.0));
  if (light < STEPS.y) return uHair[0] + (uHair[1] - uHair[0]) * max(-1.0, (light - STEPS.x) / (STEPS.y - STEPS.x));
  if (light < STEPS.z) return mix(uHair[1], uHair[2], (light - STEPS.y) / (STEPS.z - STEPS.y));
  return mix(uHair[2], uHair[3], min(1.3, (light - STEPS.z) / (STEPS.w - STEPS.z)));
}
${TOON}
out vec4 oColor;
// More than 0 where the top of her dress is, in metres: dressed() in tools/dancer/body.py.
float dressed(vec3 p) {
  float side = abs(p.x), y = p.y - uLift;
  float back = 1.222 + 0.012 * smoothstep(0.03, 0.1, side);
  float front = 1.262 + 0.016 * smoothstep(0.02, 0.07, side) - 0.05 * smoothstep(0.1, 0.13, side);
  float top = mix(back, front, smoothstep(-0.02, 0.02, p.z)) - y;
  float strap = min(0.0085 - abs(side - (0.082 - 0.12 * max(0.0, y - 1.27))), y - 1.2);
  return min(min(max(top, strap), y - 0.74), (vTrunk - 0.45) * 0.08);
}
void main() {
  if (uMirror < 0.0 && vAt.y < 0.0) discard;
  vec3 v = normalize(uCam.xyz - vAt);
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec4 t = texture(uHer, vUv);
  t.rgb /= max(t.a, 0.004);
  if (vKind == 5) {
    if (t.a < 0.02) discard;
    if (all(greaterThan(vUv, BROWS.xy)) && all(lessThan(vUv, BROWS.zw))) t.rgb *= uHair[0] / BLONDE;
    oColor = vec4(pressed(onFilm(t.rgb * mix(vec3(1.0), uMood, 0.6))), 1.0) * t.a;
    return;
  }
  vec3 c;
  if (vKind == 0) {
    float edge = dressed(vRest);
    float bare = clamp(0.5 - edge / max(fwidth(edge), 1e-5), 0.0, 1.0);
    vec3 skin = toon(min(t.rgb * WARM, 1.0), vec3(0.83, 0.65, 0.66), n, vAt, 0.07);
    vec3 cloth = toon(uDress, vec3(0.62, 0.56, 0.72), n, vAt, 0.06);
    c = mix(cloth, skin, bare);
  } else if (vKind == 1) {
    if (t.a < 0.4) discard;
    c = toon(hair(t.rgb), vec3(0.80, 0.64, 0.62), n, vAt, 0.09);
    // The ring of light on her hair.
    vec3 h = normalize(v + normalize(uKeyAt - vAt));
    vec3 along = normalize(vCrown - n * dot(vCrown, n) + 1e-4);
    float ring = pow(max(0.0, 1.0 - abs(dot(along, h) - 0.12) * 3.2), 5.0) * smoothstep(0.1, 0.5, dot(n, v));
    c += vec3(0.16, 0.14, 0.10) * smoothstep(0.35, 0.6, ring) * uMood;
  } else if (vKind == 2) {
    if (t.a < 0.4) discard;
    c = toon(t.rgb * vec3(1.02, 0.99, 0.96), vec3(0.70, 0.62, 0.72), n, vAt, 0.06);
  } else if (vKind == 3) {
    // Her mouth and cheeks, a little redder than they were painted.
    vec3 face = t.rgb * WARM;
    face.gb *= 1.0 - 0.085 * smoothstep(0.032, 0.0, length((abs(vRest.xy - vec2(0.0, uFace.x)) - vec2(0.043, 0.0)) * vec2(1.0, 1.25)));
    face = mix(face, face * vec3(0.98, 0.72, 0.72), smoothstep(1.0, 0.5, length((vRest.xy - vec2(0.0, uFace.y)) / vec2(0.021, 0.0075))) * step(0.03, vRest.z));
    c = toon(min(face, 1.0), vec3(0.86, 0.68, 0.69), n, vAt, 0.08);
  } else {
    if (t.a < 0.4) discard;
    c = t.rgb * mix(vec3(1.0), uMood, 0.6);
  }
  if (vKind != 4) c = c + rim(n, v, vKind == 3 ? 0.25 : 0.55) * (1.0 - 0.5 * c);
  oColor = vec4(pressed(onFilm(c)), 1.0);
}`;

export const DRESS_VERTEX = `${HEAD}
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aNormal;
uniform vec2 uGrid; // points round, points down
${CAMERA}
out vec3 vAt;
out vec3 vNormal;
out vec2 vOn;
void main() {
  vAt = aAt;
  vNormal = aNormal;
  vOn = vec2(float(gl_VertexID % int(uGrid.x)), float(gl_VertexID / int(uGrid.x))) / (uGrid - 1.0);
  gl_Position = seenAt(vAt);
}`;

export const DRESS_FRAGMENT = `${HEAD}
in vec3 vAt;
in vec3 vNormal;
in vec2 vOn;
uniform vec3 uDress;
uniform float uMirror;
${TOON}
out vec4 oColor;
void main() {
  if (uMirror < 0.0 && vAt.y < 0.0) discard;
  vec3 v = normalize(uCam.xyz - vAt);
  vec3 n = normalize(vNormal);
  bool inside = dot(n, v) < 0.0;
  vec3 base = uDress * mix(0.94, 1.06, vOn.y);
  base *= 1.0 - 0.22 * smoothstep(0.045, 0.035, vOn.y);                 // a belt
  base = mix(base, base * 1.18, smoothstep(0.962, 0.97, vOn.y));         // and a hem
  vec3 c;
  if (inside) c = base * vec3(0.42, 0.36, 0.48) * uMood;
  else c = toon(base, vec3(0.62, 0.56, 0.72), n, vAt, 0.24) + rim(n, v, 0.55);
  oColor = vec4(pressed(onFilm(c)), 1.0);
}`;

export const SHADOW_FRAGMENT = `${HEAD}
void main() {}`;

// The same shapes as the lamp sees them.
export const forShadow = (source) =>
  source
    .replace(/vec4 seenAt\(vec3 p\) \{[\s\S]*?\n\}/, `uniform vec4 uSun[3];
vec4 seenAt(vec3 p) {
  vec4 q = vec4(p, 1.0);
  return vec4(vec3(dot(uSun[0], q), dot(uSun[1], q), dot(uSun[2], q)) * 2.0 - 1.0, 1.0);
}`);
