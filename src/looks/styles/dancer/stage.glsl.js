// The room round her: a dark stage, a wall of light that is the music, and a polished floor.
import { HEAD, PRESS } from './light.glsl.js';

const SEE = `
in vec2 vAt;
uniform vec4 uCam;
uniform vec4 uLens;
// Where the line of sight through a place in the window meets the floor.
vec3 floorAt(vec2 at) {
  vec2 s = at * 2.0 - 1.0 - uLens.zw;
  float w = -uCam.y * uLens.y / min(s.y, -1e-4);
  return vec3(uCam.x + s.x * w / uLens.x, 0.0, uCam.z * (1.0 - w));
}`;

export const ROOM_FRAGMENT = `${HEAD}${PRESS}
${SEE}
uniform sampler2D uWave;    // the curve, across the window
uniform sampler2D uHer;     // she, upside down under the floor
uniform vec4 uCrop;
uniform float uFoot;        // where the wall meets the floor, from the window's bottom
uniform float uTall;        // the highest the curve gets above that
uniform float uGlow;
uniform float uPool;        // the lamp's light on the floor
uniform vec3 uKey;
uniform vec3 uKeyAt;
uniform vec3 uTint[3];
uniform vec2 uSize;
uniform float uMid;         // where the bass is, across
uniform vec2 uShe;
uniform sampler2DShadow uShadow;
uniform vec4 uSun[3];
out vec4 oColor;

vec3 tint(float x) {
  float d = x < uMid ? (uMid - x) / uMid : (x - uMid) / (1.0 - uMid);
  return d < 0.3 ? mix(uTint[0], uTint[1], d / 0.3) : mix(uTint[1], uTint[2], (d - 0.3) / 0.7);
}

// The wall at a height above its foot. soft: how far out of focus.
vec3 wall(float x, float y, float soft) {
  float top = texture(uWave, vec2(x, 0.5)).r * uTall;
  vec3 c = tint(x);
  float in_ = smoothstep(soft, -soft, y - top);
  float up = clamp(y / max(uTall, 1e-3), 0.0, 1.0);
  float fill = in_ * mix(0.10, 0.62, smoothstep(0.0, 0.85, up / max(top / uTall, 0.05)) );
  float line = exp(-pow((y - top) / (soft * 0.8 + 0.0016), 2.0));
  float halo = exp(-max(y - top, 0.0) / 0.10) * (1.0 - in_) * 0.16 + exp(-max(y, 0.0) / 0.35) * 0.05;
  return c * (fill * 0.55 + line * 0.9 * (0.012 / (soft + 0.008)) + halo) * uGlow;
}

float shadowed(vec3 p) {
  vec4 q = vec4(p, 1.0);
  vec3 s = vec3(dot(uSun[0], q), dot(uSun[1], q), dot(uSun[2], q));
  if (any(greaterThan(abs(s - 0.5), vec3(0.499)))) return 1.0;
  float sum = 0.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.4;
    sum += texture(uShadow, vec3(s.xy + vec2(cos(a), sin(a)) * 0.0042 * sqrt(float(i) + 0.5), s.z - 0.002));
  }
  return sum / 12.0;
}

void main() {
  vec2 at = vAt;
  float y = at.y - uFoot;
  vec3 c;
  if (y > 0.0) {
    c = wall(at.x, y, 0.006) + tint(at.x) * 0.006;
  } else {
    vec3 p = floorAt(at);
    // A polished floor: the further below the wall's foot, the softer what it mirrors.
    float down = -y;
    c = wall(at.x, down * 0.9, 0.012 + down * 0.35) * mix(0.5, 0.12, smoothstep(0.0, uFoot, down));
    vec2 q = p.xz - uShe;
    float pool = exp(-dot(q, q) / 1.7);
    vec3 l = normalize(uKeyAt - p);
    c += uKey * uPool * pool * l.y * vec3(0.05, 0.047, 0.045) * mix(0.12, 1.0, shadowed(p));
    vec2 on = ((at * 2.0 - 1.0) * uCrop.xy + uCrop.zw) * 0.5 + 0.5;
    if (all(greaterThan(on, vec2(0.0))) && all(lessThan(on, vec2(1.0)))) {
      vec4 her = vec4(0.0);
      float far = clamp((p.z + 0.4) * 0.5, 0.0, 1.0);
      for (int i = -3; i <= 3; i++) {
        for (int j = -1; j <= 1; j++) her += texture(uHer, on + vec2(float(j) * 0.0022, float(i) * 0.004) * (0.4 + down * 7.0));
      }
      her /= 21.0;
      her.rgb = loose(her.rgb / max(her.a, 0.001)) * her.a;
      float fade = 0.42 * exp(-down * 2.2);
      c = c * (1.0 - her.a * fade) + her.rgb * fade * 0.75;
    }
  }
  oColor = vec4(c, 1.0);
}`;

// The room and her in one small picture, whose brightest parts will glow.
export const GLOW_FRAGMENT = `${HEAD}${PRESS}
in vec2 vAt;
uniform sampler2D uRoom;
uniform sampler2D uHer;
uniform vec4 uCrop;
out vec4 oColor;
void main() {
  vec3 c = texture(uRoom, vAt).rgb;
  vec2 on = ((vAt * 2.0 - 1.0) * uCrop.xy + uCrop.zw) * 0.5 + 0.5;
  if (all(greaterThan(on, vec2(0.0))) && all(lessThan(on, vec2(1.0)))) {
    c = behind(c, texture(uHer, on));
  }
  oColor = vec4(min(c, vec3(4.0)), 1.0);
}`;

export const FILM_FRAGMENT = `${HEAD}${PRESS}
in vec2 vAt;
uniform sampler2D uRoom;
uniform sampler2D uHer;
uniform sampler2D uGlowing;
uniform vec4 uCrop;
uniform vec2 uSize;
uniform vec4 uQuiet;  // where the words are: left, bottom, right, top
uniform float uTime;
out vec4 oColor;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 soft(float level) {
  vec2 o = exp2(level) * 4.0 / uSize;
  return (textureLod(uGlowing, vAt + o * vec2(0.5, 0.2), level).rgb + textureLod(uGlowing, vAt + o * vec2(-0.2, 0.5), level).rgb
        + textureLod(uGlowing, vAt + o * vec2(-0.5, -0.2), level).rgb + textureLod(uGlowing, vAt + o * vec2(0.2, -0.5), level).rgb) * 0.25;
}
void main() {
  vec3 c = texture(uRoom, vAt).rgb;
  vec2 on = ((vAt * 2.0 - 1.0) * uCrop.xy + uCrop.zw) * 0.5 + 0.5;
  if (all(greaterThan(on, vec2(0.0))) && all(lessThan(on, vec2(1.0)))) {
    c = behind(c, texture(uHer, on));
  }
  vec3 bloom = soft(1.5) * 0.4 + soft(3.0) * 0.35 + soft(4.5) * 0.25;
  c += bloom * 0.13; // the air on a stage is never quite clear
  vec2 off = vAt - 0.5;
  c *= 1.0 - 0.55 * smoothstep(0.35, 0.95, length(off * vec2(1.1, 1.0)) * 1.25);
  // Words need a calm ground.
  vec2 near = max(max(uQuiet.xy - vAt, vAt - uQuiet.zw), 0.0);
  c *= mix(0.42, 1.0, smoothstep(0.0, 0.16, length(near * vec2(uSize.x / uSize.y, 1.0))));
  // Film: bright parts roll off instead of clipping.
  c *= 1.15;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.014;
  oColor = vec4(c, 1.0);
}`;
