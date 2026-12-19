"""Geometry and noise for scene.py: plain numpy in, Blender meshes out. Metres."""
import bpy
import numpy as np


# ── noise ───────────────────────────────────────────────────────────────────
def _hash(ix, iy, iz, seed):
    n = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / 0xFFFFFF


def noise(p, seed=0):
    """Smooth value noise at points (..., 3), -1..1."""
    p = np.asarray(p, float)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                out = out + w * _hash(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz, seed)
    return out * 2 - 1


def fbm(p, octaves=4, seed=0):
    p = np.asarray(p, float)
    return sum(noise(p * 2**o + 7.3 * o, seed + o) / 2**o for o in range(octaves)) / 2


def xyz(x, y, z=0.0):
    return np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)


# ── pictures as arrays ──────────────────────────────────────────────────────
_heights = {}


def height_map(path, size=2048):
    if path not in _heights:
        image = bpy.data.images.load(path)
        image.colorspace_settings.name = "Non-Color"
        image.scale(size, size)
        a = np.empty(size * size * 4, np.float32)
        image.pixels.foreach_get(a)
        bpy.data.images.remove(image)
        _heights[path] = a.reshape(size, size, 4)[..., 0].copy()
    return _heights[path]


def sample(a, u, v):
    """Bilinear and repeating; v runs up, like Blender's own pixels."""
    h, w = a.shape
    x = np.mod(u, 1) * w - 0.5
    y = np.mod(v, 1) * h - 0.5
    x0 = np.floor(x).astype(int)
    y0 = np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    g = lambda i, j: a[np.mod(j, h), np.mod(i, w)]
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy


# ── meshes ──────────────────────────────────────────────────────────────────
class Build:
    """Collects patches of points into one mesh, with uvs and named point colours."""

    def __init__(self):
        self.points, self.faces, self.uvs, self.slots = [], [], [], []
        self.extra = {}
        self.count = 0

    def add(self, points, faces, uv=None, slot=0, **extra):
        points = np.asarray(points, float).reshape(-1, 3)
        n = len(points)
        self.points.append(points)
        self.faces.append(np.asarray(faces, np.int64) + self.count)
        self.slots.append(np.full(len(faces), slot))
        self.uvs.append(np.zeros((n, 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2))
        for key in set(extra) | set(self.extra):
            have = self.extra.setdefault(key, [np.zeros((self.count, 3))] if self.count else [])
            value = extra.get(key, 0.0)
            value = np.asarray(value, float)
            if value.ndim == 0 or value.shape == (3,):
                value = np.broadcast_to(value, (n, 3))
            elif value.size == n:
                value = np.repeat(value.reshape(-1, 1), 3, 1)
            have.append(value.reshape(-1, 3))
        self.count += n

    def grid(self, points, uv=None, slot=0, wrap=False, flip=False, **extra):
        """A patch of rows × columns points; wrap joins the last column to the first."""
        rows, cols = points.shape[:2]
        i = np.arange(rows - 1)[:, None] * cols
        j = np.arange(cols if wrap else cols - 1)[None, :]
        k = (j + 1) % cols
        quad = [i + j, i + k, i + cols + k, i + cols + j]
        faces = np.stack(quad[::-1] if flip else quad, -1).reshape(-1, 4)
        self.add(points, faces, uv, slot, **extra)

    def mesh(self, name, materials, smooth=True):
        points = np.concatenate(self.points)
        faces = np.concatenate(self.faces)
        mesh = bpy.data.meshes.new(name)
        mesh.vertices.add(len(points))
        mesh.vertices.foreach_set("co", points.astype(np.float32).ravel())
        mesh.loops.add(faces.size)
        mesh.loops.foreach_set("vertex_index", faces.ravel().astype(np.int32))
        mesh.polygons.add(len(faces))
        mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, faces.shape[1], dtype=np.int32))
        mesh.polygons.foreach_set("material_index", np.concatenate(self.slots).astype(np.int32))
        mesh.polygons.foreach_set("use_smooth", np.full(len(faces), smooth))
        uv = mesh.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv", np.concatenate(self.uvs)[faces.ravel()].astype(np.float32).ravel())
        for key, parts in self.extra.items():
            layer = mesh.attributes.new(key, "FLOAT_VECTOR", "POINT")
            layer.data.foreach_set("vector", np.concatenate(parts).astype(np.float32).ravel())
        for m in materials:
            mesh.materials.append(m)
        mesh.update(calc_edges=True)
        mesh.validate()
        return mesh


def normals(points, wrap=False):
    """Of a grid of points, from its neighbours."""
    if wrap:
        du = np.roll(points, -1, 1) - np.roll(points, 1, 1)
    else:
        du = np.gradient(points, axis=1)
    dv = np.gradient(points, axis=0)
    n = np.cross(du, dv)
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-12)


def frames(path):
    """A direction and two sides for each point of a line, without twist."""
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    side = np.cross(t[0], [0.0, 0.0, 1.0])
    if np.linalg.norm(side) < 0.2:
        side = np.cross(t[0], [0.0, 1.0, 0.0])
    sides = []
    for d in t:
        side = side - d * (side @ d)
        side = side / np.linalg.norm(side)
        sides.append(side)
    sides = np.array(sides)
    return t, sides, np.cross(t, sides)


def tube(build, path, radius, sides=8, slot=0, **extra):
    path = np.asarray(path, float)
    _, a, b = frames(path)
    r = np.broadcast_to(np.asarray(radius, float), (len(path),))[:, None, None]
    th = np.linspace(0, 2 * np.pi, sides, endpoint=False)[None, :, None]
    build.grid(path[:, None] + r * (np.cos(th) * a[:, None] + np.sin(th) * b[:, None]), slot=slot, wrap=True, **extra)


def lathe(build, profile, sides=48, slot=0, centre=(0, 0, 0), **extra):
    """Turns [(radius, height)] about the vertical."""
    p = np.asarray(profile, float)
    th = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    pts = np.stack([p[:, :1] * np.cos(th), p[:, :1] * np.sin(th), np.repeat(p[:, 1:], sides, 1)], -1)
    build.grid(pts + np.asarray(centre, float), slot=slot, wrap=True, **extra)


def ball(build, centre, r, sides=32, slot=0, **extra):
    a = np.linspace(-np.pi / 2, np.pi / 2, sides // 2)
    lathe(build, np.stack([r * np.cos(a), r * np.sin(a)], 1), sides, slot, centre, **extra)
