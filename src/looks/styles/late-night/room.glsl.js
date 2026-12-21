// The room as a shader: the rendered layers of light (tools/late-night), each as bright as its
// light is right now, added up as real light and developed like film at the very end.
import { ROOMS } from './desk.js';

const f = (v) => v.toFixed(5);
const box = ({ left, bottom, right, top }) => `vec4(${[left, bottom, right - left, top - bottom].map(f).join(', ')})`;

export const ROOM_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
uniform vec3 uView;      // half width, height and the desk's height in the window
uniform float uUpright;  // which room
uniform vec4 uGlass;     // the screen: left, bottom, right, top
uniform vec3 uShine[3];  // what its left, middle and right give off
uniform vec2 uOthers;    // the lamp, the night
uniform float uTime;
uniform sampler2D uL, uC, uR, uLamp, uNight;
out vec4 oColor;
const vec4 WIDE = ${box(ROOMS.wide.view)};
const vec4 TALL = ${box(ROOMS.tall.view)};
const vec3 WARM = vec3(1.0, 0.56, 0.25);

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Undoes what pack.py did to fit light into eight bits.
vec3 light(sampler2D t, vec2 at, float scale) {
  vec3 c = min(pow(texture(t, at).rgb, vec3(2.2)), 0.996);
  return c / ((1.0 - c) * scale);
}

vec3 film(vec3 v) {
  v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v;
  v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
  v = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v;
  return pow(clamp(v, 0.0, 1.0), vec3(1.0 / 2.2));
}

void main() {
  vec2 p = vec2((vAt.x * 2.0 - 1.0) * uView.x, vAt.y * uView.y - uView.z);
  vec4 view = mix(WIDE, TALL, uUpright);
  vec2 at = (p - view.xy) / view.zw;
  at.y = 1.0 - at.y;

  vec3 color = light(uL, at, 8.0) * uShine[0] + light(uC, at, 8.0) * uShine[1] + light(uR, at, 8.0) * uShine[2];
  color += light(uLamp, at, 2.0) * WARM * uOthers.x;
  color += light(uNight, at, 6.0) * uOthers.y;

  // The lens blooms round a bright screen, in the colour of the part that is near.
  vec2 away = max(max(uGlass.xy - p, p - uGlass.zw), 0.0);
  float far = length(away);
  float along = clamp((p.x - uGlass.x) / (uGlass.z - uGlass.x), 0.0, 1.0) * 2.0;
  vec3 near = along < 1.0 ? mix(uShine[0], uShine[1], along) : mix(uShine[1], uShine[2], along - 1.0);
  color += near * (0.012 * exp(-far / 0.016) + 0.007 * exp(-far / 0.10));

  // Past what was rendered it is simply dark.
  color *= 1.0 - smoothstep(0.82, 1.0, abs(p.x) / (0.5 * view.z)) * step(0.5 * view.z, uView.x);
  float corner = length(vec2(p.x / max(uView.x, 0.8), (p.y - 0.4) / 0.8));
  color *= 1.0 - 0.32 * smoothstep(0.6, 1.4, corner);

  vec3 seen = film(color);
  float grain = hash(gl_FragCoord.xy + fract(floor(uTime * 24.0) * 0.137) * 61.0) - 0.5;
  oColor = vec4(seen + grain * 0.020 * (1.0 - 0.6 * seen.g), 1.0);
}`;
