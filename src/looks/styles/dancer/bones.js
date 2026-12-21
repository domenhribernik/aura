// Turns, as quaternions [x, y, z, w] in flat arrays, and what a body does with them.

export const turn = {
  // out = a after b (first b, then a)
  mul(out, o, a, i, b, j) {
    const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3];
    const bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
    out[o] = aw * bx + ax * bw + ay * bz - az * by;
    out[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
    out[o + 2] = aw * bz + ax * by - ay * bx + az * bw;
    out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
  },
  // out = the inverse of a, after b
  unmul(out, o, a, i, b, j) {
    const ax = -a[i], ay = -a[i + 1], az = -a[i + 2], aw = a[i + 3];
    const bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
    out[o] = aw * bx + ax * bw + ay * bz - az * by;
    out[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
    out[o + 2] = aw * bz + ax * by - ay * bx + az * bw;
    out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
  },
  // Between two turns, the short way round.
  mix(out, o, a, i, b, j, t) {
    const near = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -t : t;
    let long = 0;
    for (let k = 0; k < 4; k++) {
      out[o + k] = a[i + k] * (1 - t) + b[j + k] * near;
      long += out[o + k] ** 2;
    }
    long = Math.sqrt(long);
    for (let k = 0; k < 4; k++) out[o + k] /= long;
  },
  // A turn as axis times angle, and back.
  log(q, i = 0) {
    const s = q[i + 3] < 0 ? -1 : 1;
    const long = Math.hypot(q[i], q[i + 1], q[i + 2]);
    if (long < 1e-7) return [0, 0, 0];
    const k = (s * 2 * Math.atan2(long, s * q[i + 3])) / long;
    return [q[i] * k, q[i + 1] * k, q[i + 2] * k];
  },
  exp([x, y, z]) {
    const angle = Math.hypot(x, y, z);
    if (angle < 1e-7) return [0, 0, 0, 1];
    const k = Math.sin(angle / 2) / angle;
    return [x * k, y * k, z * k, Math.cos(angle / 2)];
  },
  apply(q, i, [x, y, z]) {
    const qx = q[i], qy = q[i + 1], qz = q[i + 2], qw = q[i + 3];
    const tx = 2 * (qy * z - qz * y);
    const ty = 2 * (qz * x - qx * z);
    const tz = 2 * (qx * y - qy * x);
    return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx];
  },
  // The part of a turn that goes round an axis.
  about(q, i, [x, y, z]) {
    const d = q[i] * x + q[i + 1] * y + q[i + 2] * z;
    const long = Math.hypot(d, q[i + 3]) || 1;
    return [(x * d) / long, (y * d) / long, (z * d) / long, q[i + 3] / long];
  },
};

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};

// The shortest turn from one direction to another.
export function toward(a, b) {
  const w = 1 + dot(a, b);
  if (w < 1e-6) return [0, 0, 1, 0];
  const c = cross(a, b);
  const long = Math.hypot(...c, w);
  return [c[0] / long, c[1] / long, c[2] / long, w / long];
}

// The turn that takes one direction to another, and a side of it to another side as well. All
// four are unit vectors, a square to b and c to d.
export function framed(a, b, c, d) {
  const e = cross(a, b);
  const f = cross(c, d);
  const m = (r, k) => c[r] * a[k] + d[r] * b[k] + f[r] * e[k];
  const [xx, yy, zz] = [m(0, 0), m(1, 1), m(2, 2)];
  // The largest of the four numbers is found first, so that none is ever divided by nearly 0.
  let q;
  if (xx + yy + zz > 0) q = [m(2, 1) - m(1, 2), m(0, 2) - m(2, 0), m(1, 0) - m(0, 1), 1 + xx + yy + zz];
  else if (xx > yy && xx > zz) q = [1 + xx - yy - zz, m(0, 1) + m(1, 0), m(0, 2) + m(2, 0), m(2, 1) - m(1, 2)];
  else if (yy > zz) q = [m(0, 1) + m(1, 0), 1 - xx + yy - zz, m(1, 2) + m(2, 1), m(0, 2) - m(2, 0)];
  else q = [m(0, 2) + m(2, 0), m(1, 2) + m(2, 1), 1 - xx - yy + zz, m(1, 0) - m(0, 1)];
  const long = Math.hypot(...q);
  return q.map((v) => v / long);
}

const read = (buffer) => {
  const long = new DataView(buffer).getUint32(0, true);
  return [JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, long))), 4 + long];
};

// body.bin, written by tools/dancer/body.py.
export function readBody(buffer) {
  const [head, start] = read(buffer);
  const n = head.count;
  let at = start;
  const next = (Kind, count) => {
    const part = new Kind(buffer, at, count);
    at += part.byteLength;
    return part;
  };
  const points = next(Float32Array, n * 3);
  const normals = next(Int8Array, n * 4);
  const uvs = next(Uint16Array, n * 2);
  const joints = next(Uint8Array, n * 4);
  const weights = next(Uint8Array, n * 4);
  const blinks = next(Int16Array, n * 4); // where a point is with her eyes shut, from where it is now
  const triangles = new Uint16Array(buffer, at);
  // What a point is made of: 0 skin or dress, 1 hair, 2 shoe, 3 face, 4 eye, 5 drawn on the face.
  const kinds = (i) => normals[i * 4 + 3];
  return { ...head, points, normals, uvs, joints, weights, blinks, triangles, kinds };
}
