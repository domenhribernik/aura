// One line of code, bent over the music: a strip as wide as a pane, whose lower edge is the line's
// foot at rest and whose upper edge is the top of its letters where the curve has lifted them.
export const LINE_VERTEX = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D uHeights;  // a row for every line, 0..1
uniform vec2 uSize;          // the canvas
uniform vec4 uStrip;         // from x, to x, foot, height of a line
uniform vec4 uCurve;         // line, points across, how high 1 is, the steps in a strip
out vec2 vAt;                // from the pane's left, and above the curve
out float vHigh;
out float vSlope;
out float vAcross;

float height(int i) {
  return texelFetch(uHeights, ivec2(clamp(i, 0, int(uCurve.y) - 1), int(uCurve.x)), 0).r;
}

void main() {
  float x = mix(uStrip.x, uStrip.y, float(gl_VertexID >> 1) / uCurve.w);
  float u = x / uSize.x * (uCurve.y - 1.0);
  int i = int(floor(u + 0.5));
  float t = u - float(i);
  float a = height(i - 1), b = height(i), c = height(i + 1);
  vHigh = a * 0.5 * (0.5 - t) * (0.5 - t) + b * (0.75 - t * t) + c * 0.5 * (0.5 + t) * (0.5 + t);
  vSlope = (-(0.5 - t) * a - 2.0 * t * b + (0.5 + t) * c) * uCurve.z * (uCurve.y - 1.0) / uSize.x;
  float lift = vHigh * uCurve.z;
  float above = (gl_VertexID & 1) == 0 ? -lift - 2.0 : uStrip.w;
  vAt = vec2(x - uStrip.x, above);
  vAcross = x / uSize.x;
  gl_Position = vec4(vec2(x, uStrip.z + lift + above) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;

export const LINE_FRAGMENT = `#version 300 es
precision highp float;

uniform sampler2D uSheet;    // the pane's code
uniform vec4 uStrip;
uniform vec4 uText;          // the line's top on the sheet, the sheet's size, how much of it is typed
uniform vec4 uLook;          // clearing 1 or painting 0, light of the flat code, of all, a hairline
uniform vec3 uC1, uC2, uC3;  // the song's colours, the bass first
in vec2 vAt;
in float vHigh;
in float vSlope;
in float vAcross;
out vec4 color;

void main() {
  float row = uStrip.w;
  // What is behind a line does not show through it.
  if (uLook.x > 0.5) {
    color = vec4(0.0, 0.0, 0.0, 1.0 - smoothstep(row * 0.62, row * 0.95, vAt.y));
    return;
  }
  float out3 = abs(vAcross - 0.5) * 2.0;
  vec3 hue = mix(mix(uC1, uC2, clamp(out3 / 0.6, 0.0, 1.0)), uC3, clamp((out3 - 0.6) / 0.4, 0.0, 1.0));
  float lit = smoothstep(0.01, 0.3, vHigh);

  vec4 ink = vec4(0.0);
  if (vAt.y > 0.0 && vAt.y < row && vAt.x < uText.w) {
    ink = texture(uSheet, vec2(vAt.x, uText.x + row - vAt.y) / uText.yz);
    ink.rgb = mix(ink.rgb, mix(hue, vec3(1.0), 0.35) * ink.a, 0.45 * lit);
    ink *= mix(uLook.y, 1.0, lit);
  }
  float off = abs(vAt.y) / sqrt(1.0 + vSlope * vSlope);
  float hair = (1.0 - smoothstep(uLook.w * 0.5 - 0.5, uLook.w * 0.5 + 0.5, off)) * 0.85 * lit;
  float under = vAt.y < 0.0 ? 0.34 * lit * exp(vAt.y / (row * 1.1)) : 0.0;

  vec4 light = vec4(hue, 1.0) * under;
  light = vec4(mix(hue, vec3(1.0), 0.3), 1.0) * hair + light * (1.0 - hair);
  color = (ink + light * (1.0 - ink.a)) * uLook.z;
}`;
