// What the shaders of this scene share.
export const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
`;

// She is drawn in pressed light, 0 to 1. The samples of a pixel are averaged as they are drawn,
// and a bright edge on a dark room would stay a staircase in real light.
export const PRESS = `
vec3 pressed(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 loose(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.05); }
vec3 behind(vec3 room, vec4 her) { return loose(pressed(room) * (1.0 - her.a) + her.rgb); }
`;

export const CAMERA = `
uniform vec4 uCam;   // the eye: x, y, how far from the stage's middle
uniform vec4 uLens;  // from metres to the window: x, y, and where the middle is
uniform vec4 uCrop;  // the part of the window that is drawn: scale, shift
uniform float uMirror; // -1 under the floor
vec4 seenAt(vec3 p) {
  p.y *= uMirror;
  float w = (uCam.z - p.z) / uCam.z;
  vec2 at = (p.xy - uCam.xy) * uLens.xy + uLens.zw * w;
  return vec4(at * uCrop.xy + uCrop.zw * w, 1.2222 * w - 0.6667, w);
}`;
