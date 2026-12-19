"""The fireplace room, path-traced by Blender as separate layers of light.

Lengths here are hearth units, as in src/looks/styles/fireplace/room.js: x from the
middle, y up from the floor of the hearth, z out of the wall toward you; 1 is the
window's height in landscape. Blender gets metres.

blender -b --factory-startup --disable-autoexec -P scene.py -- OUT.exr [options]
"""
import argparse
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import materials as M  # noqa: E402
import props as P  # noqa: E402
from shapes import Build, ball, fbm, height_map, lathe, noise, normals, sample, tube, xyz  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--width", type=int, default=2560)
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--crop", type=float, nargs=4, help="left bottom right top, units")
ap.add_argument("--over", choices=["picture", "wreath", "tall", "nothing"], default="picture", help="what hangs over the mantel")
ap.add_argument("--only", choices=["candles"], help="the candles alone, on nothing")
ap.add_argument("--bricks", required=True)
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1 :])

U = 1.8  # metres in a unit
EYE, AWAY = 0.5, 3.4  # the camera's height and distance
VIEW = (-1.25, -0.5, 1.25, 1.2)
HALF, SPRING, CROWN, DEEP, BACK = 0.3125, 0.300, 0.368, 0.27, 0.245
BREAST, SHELF, SHELF_LOW, SHELF_OUT = 0.75, 0.470, 0.402, 0.115
BRICK, COURSE = 0.125, 0.125 / 3
FLOOR = -0.030
HEARTH_OUT = 0.24
ASIDE = -0.17  # the wall beside the chimney breast
STRANDS, FIRST, STEP, BULB, LOWEST, BULBS = 24, 0.160, 0.0245, 0.0205, 0.486, 42

rng = np.random.default_rng(24)
scene = bpy.context.scene
for old in list(bpy.data.objects):
    bpy.data.objects.remove(old)

BEHIND, FIRESIDE, BEFORE, PRINT = (0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 1, 1)


def at(x, y, z):
    return Vector((x * U, -z * U, y * U))


def to_metres(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1) * U


def put(name, mesh, place=(0, 0, 0), turn=(0, 0, 0), size=1.0, cls=BEHIND, color=(1, 1, 1)):
    obj = bpy.data.objects.new(name, mesh)
    obj.location = at(*place)
    obj.rotation_euler = turn
    obj.scale = (size,) * 3 if np.isscalar(size) else size
    obj["cls"] = [float(v) for v in cls]
    obj.color = (*color, 1)
    scene.collection.objects.link(obj)
    return obj


# ── brickwork ───────────────────────────────────────────────────────────────
photos = json.load(open(args.bricks))
brick_height = height_map(f"{M.ASSETS}/red_brick_03/Displacement.png")
RELIEF = 0.034  # metres from black to white in the photo's height
JOINT = -0.011


def lay(b, corner, right, up, out, wide, high, bat=False, keep=None, soot=None, dull=1.0):
    """One brick with half its mortar all round: a photographed one, in relief.
    corner, right, up and out are in units; `keep(points)` says which faces stay."""
    u0, v0, u1, v1 = photos[rng.integers(len(photos))]
    if bat:
        u1 = u0 + (u1 - u0) * 0.52
    cols, rows = max(8, round(wide * U / 0.0032)), max(8, round(high * U / 0.0031))
    s, t = np.meshgrid(np.linspace(0, 1, cols), np.linspace(0, 1, rows))
    fs = 1 - s if rng.random() < 0.5 and not bat else s
    ft = 1 - t if rng.random() < 0.5 else t
    uv = np.stack([u0 + (u1 - u0) * fs, v0 + (v1 - v0) * ft], -1)
    h = sample(brick_height, uv[..., 0], uv[..., 1])
    h = (h - np.percentile(h, 80)) * RELIEF + rng.normal(0, 0.0011)
    h += (s - 0.5) * rng.normal(0, 0.0016) + (t - 0.5) * rng.normal(0, 0.0012)
    if bat:  # the cut end has no joint of its own
        h = np.minimum(h, np.interp(s, [0, 0.90, 0.965, 1], [1, 1, JOINT, JOINT]))
    rim = np.minimum(np.minimum(s, 1 - s) * wide, np.minimum(t, 1 - t) * high) * U
    h = np.where(rim < 0.004, JOINT + (np.maximum(h, JOINT * 1.4) - JOINT) * np.clip(rim / 0.004, 0, 1), h)
    corner, right, up, out = (np.asarray(v, float) for v in (corner, right, up, out))
    pts = corner + right * (s * wide)[..., None] + up * (t * high)[..., None] + out * (h / U)[..., None]
    # old bricks: some fired darker, some paler
    tint = np.array([1.50, 1.20, 0.98]) * dull * rng.choice([0.55, 0.8, 1.0, 1.0, 1.15, 1.35]) * rng.uniform(0.9, 1.1)
    tint = tint * (1 + rng.normal(0, 0.05, 3))
    mortar = np.clip((JOINT * 0.55 - h) / 0.003, 0, 1)[..., None]
    tint = tint * (1 - mortar) + np.array([0.92, 0.80, 0.66]) * mortar
    black = soot(pts) if soot else np.zeros(s.shape)
    idx = np.arange(rows * cols).reshape(rows, cols)
    faces = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    if keep is not None:
        ok = keep(pts).reshape(-1)
        faces = faces[ok[faces].all(1)]
        if not len(faces):
            return
    if np.cross(right, up) @ out < 0:
        faces = faces[:, ::-1]
    b.add(to_metres(pts), faces, uv, tint=tint, soot=black)


RISE = CROWN - SPRING
ARC = (HALF**2 + RISE**2) / (2 * RISE)
ARC_Y = CROWN - ARC
RING = 0.062


def in_opening(p, grow=0.0):
    x, y = p[..., 0], p[..., 1]
    return (np.abs(x) < HALF) & ((y < SPRING) | (np.hypot(x, y - ARC_Y) < ARC + grow))


def smoked(p):
    """Soot on the breast, licked out of the top of the opening."""
    x, y = p[..., 0], p[..., 1]
    over = np.exp(-np.maximum(0, np.hypot(x * 0.8, y - 0.30) - 0.06) / 0.05)
    side = np.abs(x) - HALF
    away = np.where(y < SPRING, side, np.maximum(side, np.hypot(x, y - ARC_Y) - ARC))
    lip = np.exp(-np.maximum(0, away) / 0.006)  # the very edge is blackest
    return np.clip(over * 0.85 * (y > 0.24) + 0.35 * np.exp(-np.maximum(0, side) / 0.015) * (y < 0.4) + lip, 0, 1)


def inside(p):
    y = p[..., 1]
    n = fbm(p * [9, 14, 9], 4, 3)
    middle = np.exp(-((p[..., 0] / 0.2) ** 2))
    lip = np.exp(np.minimum(0, p[..., 2]) / 0.012)
    return np.clip(0.93 + 0.12 * np.clip(y / 0.2, 0, 1) + 0.12 * middle + 0.42 * n + 0.5 * lip, 0.62, 1)


def course(b, corner, right, up, out, length, count, start=0, **more):
    """`count` rows of running bond over a flat wall."""
    corner, right, up = np.asarray(corner, float), np.asarray(right, float), np.asarray(up, float)
    for row in range(count):
        x = -BRICK / 2 if (row + start) % 2 else 0.0
        while x < length - 1e-6:
            left, end = max(x, 0.0), min(x + BRICK, length)
            lay(b, corner + right * left + up * row * COURSE, right, up, out, end - left, COURSE, bat=end - left < BRICK * 0.75, **more)
            x += BRICK


def walls():
    b = Build()
    keep = lambda p: ~in_opening(p, RING - 0.006)
    course(b, (-BREAST, FLOOR - 0.0117, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1), 2 * BREAST, 31, keep=keep, soot=smoked)
    # the arch: bricks on end, a little proud of the wall
    half_turn = math.asin(HALF / ARC)
    n = 15
    for i in range(n):
        a = -half_turn + (i + 0.5) / n * 2 * half_turn
        wide = 2 * half_turn / n * ARC * 1.035
        out = np.array([math.sin(a), math.cos(a), 0])
        side = np.array([math.cos(a), -math.sin(a), 0])
        foot = np.array([0, ARC_Y, 0.004]) + out * (ARC - 0.002)
        lay(b, foot - side * wide / 2, out, side, (0, 0, 1), RING, wide, bat=True, soot=smoked)
        lay(b, foot - side * wide / 2 + np.array([0, 0, 0.0]), (0, 0, -1), side, -out, 0.065, wide, bat=True, soot=inside)
    bed = Build()
    a, rr = np.meshgrid(np.linspace(-half_turn * 1.02, half_turn * 1.02, 300), np.linspace(ARC, ARC + RING, 24))
    z = -0.0035 + 0.0012 * fbm(xyz(a * 300, rr * 300), 3, 5)
    ring = np.stack([rr * np.sin(a), ARC_Y + rr * np.cos(a), z], -1)
    bed.grid(to_metres(ring), flip=True, paint=np.array([0.20, 0.165, 0.13]) * (1 - 0.8 * smoked(ring))[..., None])
    put("bed", bed.mesh("bed", [M.painted("mortar", 0.95, (400.0, 0.0012))]))
    # into the fireplace: splayed sides, back, floor
    d = np.array([BACK - HALF, 0, -DEEP])
    long = np.linalg.norm(d)
    for hand in (-1, 1):
        run = d * [-hand if hand < 0 else 1, 1, 1] / long if hand > 0 else d * [-1, 1, 1] / long
        out = np.array([-hand * DEEP, 0, BACK - HALF]) / long
        course(b, (hand * HALF, -0.012, 0), run, (0, 1, 0), out, long, 12, soot=inside, dull=0.8)
    course(b, (-BACK, -0.012, -DEEP), (1, 0, 0), (0, 1, 0), (0, 0, 1), 2 * BACK, 12, start=1, soot=inside, dull=0.8)
    # the breast's corners, back to the wall beside it
    for hand in (-1, 1):
        course(b, (hand * BREAST, FLOOR - 0.0117, 0), (0, 0, -1), (0, 1, 0), (hand, 0, 0), -ASIDE, 31)
    put("bricks", b.mesh("bricks", [M.brick()]))

    dark = Build()
    roof = xyz(*np.meshgrid(np.linspace(-0.34, 0.34, 8), [0.0]), 0)[0]
    front = np.stack([roof[:, 0], np.full(8, CROWN + 0.03), np.full(8, -0.05)], -1)
    back = np.stack([roof[:, 0], np.full(8, 0.50), np.full(8, -DEEP - 0.01)], -1)
    dark.grid(to_metres(np.stack([front, back])))
    put("throat", dark.mesh("throat", [M.plain("soot", (0.006, 0.005, 0.005), 0.95)]))


def ground():
    # firebox floor under ash
    b = Build()
    x, z = np.meshgrid(np.linspace(-HALF, HALF, 420), np.linspace(-DEEP, 0.012, 190))
    heap = np.exp(-((x / 0.21) ** 4)) * np.exp(-(((z + 0.12) / 0.085) ** 2))
    rough = fbm(xyz(x * 42, z * 42), 5, 11)
    crumbs = np.clip(noise(xyz(x * 190, z * 190), 5) - 0.35, 0, 1)
    y = 0.003 + heap * (0.013 + 0.010 * rough) + 0.0035 * crumbs * (0.3 + heap) + 0.0012 * rough
    y *= np.clip((0.012 - z) / 0.02, 0.1, 1)
    grey = np.clip(0.5 + 0.9 * fbm(xyz(x * 17, z * 17), 4, 2), 0, 1)[..., None]
    ash = np.array([0.075, 0.068, 0.062]) * (1 - grey) + np.array([0.30, 0.275, 0.25]) * grey
    coal = np.clip((crumbs - 0.08) * 8, 0, 1)[..., None]
    b.grid(to_metres(np.stack([x, y, z], -1)), flip=True, paint=ash * (1 - coal) + 0.010 * coal)
    put("ash", b.mesh("ash", [M.painted("ash", 0.95, (300.0, 0.0012))]))
    lumps = Build()
    for _ in range(170):
        px, pz, r = rng.normal(0, 0.105), rng.normal(-0.115, 0.042), rng.uniform(0.004, 0.0125)
        a = np.linspace(-np.pi / 2, np.pi / 2, 12)
        th = np.linspace(0, 2 * np.pi, 16, endpoint=False)
        d = np.stack([np.cos(a)[:, None] * np.cos(th), np.cos(a)[:, None] * np.sin(th), np.repeat(np.sin(a)[:, None], 16, 1)], -1)
        size = 1 + 0.55 * noise(d * 1.7 + rng.uniform(0, 99, 3), 7)
        lumps.grid(d * size[..., None] * r * rng.uniform(0.6, 1.3, 3) * U / 1.8 * 1.7 + to_metres((np.clip(px, -0.24, 0.24), 0.016, np.clip(pz, -0.23, -0.02))), wrap=True)
    put("coals", lumps.mesh("coals", [M.plain("coals", (0.011, 0.010, 0.0095), 0.8, (220.0, 0.002))]))

    # the hearth: three old flags
    b = Build()
    edges = [-0.47, -0.168, 0.152, 0.47]
    for i, (l, r) in enumerate(zip(edges, edges[1:])):
        outline = []
        for zz, yy in [(0.0, 0.0)] + [(v, 0.0) for v in np.linspace(0, HEARTH_OUT - 0.006, 130)[1:]] + [(HEARTH_OUT - 0.003, -0.001), (HEARTH_OUT - 0.0005, -0.004)] + [(HEARTH_OUT, v) for v in np.linspace(-0.007, FLOOR, 14)]:
            outline.append((zz, yy))
        outline = np.array(outline)
        xs = np.linspace(l + 0.0016, r - 0.0016, 200)
        px, pz = np.meshgrid(xs, outline[:, 0])
        py = np.repeat(outline[:, 1:], 200, 1)
        lip = np.minimum(xs - xs[0], xs[-1] - xs)
        py = py - 0.0035 * np.exp(-lip / 0.0016) - 0.0009 * i
        pts = np.stack([px, py + 0.0012 * fbm(xyz(px * 14, pz * 14, i), 4, 8), pz + 0.0016 * fbm(xyz(px * 22, py * 60, i), 3, 4) * (pz > HEARTH_OUT - 0.01)], -1)
        uv = np.stack([px * 1.0 + i * 0.31, np.cumsum(np.r_[0, np.hypot(*np.diff(outline, axis=0).T)])[:, None] * np.ones_like(px)], -1)
        black = np.clip(0.75 * np.exp(-pz / 0.05) * np.clip(1.35 - np.abs(px) / 0.28, 0, 1) + 0.25 * fbm(xyz(px * 9, pz * 9), 3, 6) * np.exp(-pz / 0.1), 0, 0.8)
        b.grid(to_metres(pts), uv, flip=True, soot=black)
    put("hearth", b.mesh("hearth", [M.stone()]))

    b = Build()
    x, z = np.meshgrid(np.linspace(-2.4, 2.4, 700), np.linspace(ASIDE, 2.6, 420))
    planks = height_map(f"{M.ASSETS}/dark_wooden_planks/Displacement.png")
    uv = np.stack([x * 0.82, z * 0.82], -1)
    b.grid(to_metres(np.stack([x, FLOOR + 0.0022 * (sample(planks, uv[..., 0], uv[..., 1]) - 0.5), z], -1)), uv, flip=True)
    put("floor", b.mesh("floor", [M.wood("floor", "dark_wooden_planks", (1, 1), tint=(1.0, 0.66, 0.42), val=0.95, sat=1.1, rough=(0.55, 0.06))]))


def aside():
    """The plaster either side of the breast, its skirting board, and the far room."""
    b = Build()
    for hand in (-1, 1):
        x, y = np.meshgrid(np.linspace(hand * BREAST, hand * 2.4, 60), np.linspace(FLOOR, 1.7, 60))
        b.grid(to_metres(np.stack([x, y, np.full_like(x, ASIDE)], -1)), np.stack([x, y], -1), flip=hand < 0)
    put("plaster", b.mesh("plaster", [M.plaster()]))
    b = Build()
    profile = np.array([(0.0, FLOOR), (0.010, FLOOR), (0.010, 0.060), (0.0085, 0.064), (0.0065, 0.067), (0.0065, 0.074), (0.003, 0.078), (0.0, 0.079)])
    fine = np.concatenate([np.linspace(p, q, 6)[:-1] for p, q in zip(profile, profile[1:])] + [profile[-1:]])
    for hand in (-1, 1):
        x = np.linspace(BREAST, 2.4, 12) * hand
        pts = np.stack([np.repeat(x[None], len(fine), 0), np.repeat(fine[:, 1:], 12, 1), ASIDE + np.repeat(fine[:, :1], 12, 1)], -1)
        b.grid(to_metres(pts), flip=hand < 0)
    put("skirting", b.mesh("skirting", [M.plain("paint", (0.36, 0.31, 0.25), 0.42, (30.0, 0.0006))], smooth=False))


def shelf():
    """A rough old beam."""
    grain = height_map(f"{M.ASSETS}/rough_wood/Displacement.png")
    wide, high, deep = 0.605, SHELF - SHELF_LOW, SHELF_OUT
    x = np.linspace(-wide, wide, 760)
    c, pts2 = 0.0045, []
    for (p, q, n) in [((0.0, SHELF_LOW), (deep - c, SHELF_LOW), 46), ((deep - c, SHELF_LOW), (deep, SHELF_LOW + c), 5), ((deep, SHELF_LOW + c), (deep, SHELF - c), 60), ((deep, SHELF - c), (deep - c, SHELF), 5), ((deep - c, SHELF), (0.0, SHELF), 60)]:
        pts2.append(np.linspace(p, q, n, endpoint=False))
    loop = np.concatenate(pts2 + [np.array([[0.0, SHELF]])])
    run = np.cumsum(np.r_[0, np.hypot(*np.diff(loop, axis=0).T)])
    px = np.repeat(x[None], len(loop), 0)
    pts = np.stack([px, np.repeat(loop[:, 1:], len(x), 1), np.repeat(loop[:, :1], len(x), 1)], -1)
    uv = np.stack([np.repeat(run[:, None], len(x), 1) * 1.35 + 0.13, px * 1.35], -1)
    n = normals(pts)
    h = 0.0050 * (sample(grain, uv[..., 0], uv[..., 1]) - 0.5) + 0.0040 * fbm(xyz(px * 5, run[:, None] * 26, 0), 3, 21)
    nick = np.clip(noise(xyz(px * 26, run[:, None] * 60, 3), 31) - 0.62, 0, 1) * 0.010
    pts = pts - n * (h - nick)[..., None] * -1
    b = Build()
    b.grid(to_metres(pts), uv, flip=False)
    for hand, col in ((-1, 0), (1, -1)):
        rim = pts[:, col]
        mid = rim.mean(0)
        t = np.linspace(1, 0, 30)[:, None, None]
        cap = mid + (rim - mid) * t
        cap[..., 0] += hand * (0.0018 * fbm(cap * [0, 90, 90], 4, 5) + 0.002 * (1 - t[..., 0]))
        b.grid(to_metres(cap), np.stack([cap[..., 2] * 3, cap[..., 1] * 0.8], -1), flip=hand < 0)
    put("beam", b.mesh("beam", [M.wood("beam", "rough_wood", (1, 1), tint=(1.0, 0.70, 0.44), val=0.92, sat=1.25, rough=(0.7, 0.18))]))


# ── the fire's wood ─────────────────────────────────────────────────────────
def hang(name, build, mats, place, axis=(1, 0, 0), roll=0.0, cls=BEHIND, size=1.0, color=(1, 1, 1)):
    """Places a thing that was made along x so that it runs along `axis` (units)."""
    d = at(*axis).normalized()
    turn = (Matrix.Rotation(0, 4, "X") @ Vector((1, 0, 0)).rotation_difference(d).to_matrix().to_4x4()) @ Matrix.Rotation(roll, 4, "X")
    mesh = build if isinstance(build, bpy.types.Mesh) else build.mesh(name, mats)
    return put(name, mesh, place, turn.to_euler(), size, cls, color)


def firewood():
    mats = [M.log_side(), M.painted("log end", 0.88, (260.0, 0.0012))]
    # in the fire, on an iron grate
    hang("front log", P.log(3, 0.054, 0.735, [], char=0.80), mats, (-0.012, 0.050, -0.052), (1, 0.012, 0.05), 0.3, FIRESIDE)
    hang("back log", P.log(8, 0.058, 0.78, [], char=0.95), mats, (0.018, 0.056, -0.175), (1, -0.01, -0.06), 1.0)
    hang("top log", P.log(12, 0.047, 0.66, [(0.4, 0.50)], char=0.88), mats, (0.020, 0.096, -0.108), (1, 0.055, 0.17), 1.4, (0.75, 0, 0))
    hang("branch", P.log(17, 0.026, 0.46, [], char=0.62, around=120), mats, (-0.085, 0.108, -0.098), (1, 0.16, -0.36), 0.4, (0.75, 0, 0))
    iron = M.plain("iron", (0.018, 0.017, 0.016), 0.52, (90.0, 0.0012), Metallic=0.75)
    b = Build()
    for z in (-0.035, -0.185):
        tube(b, to_metres([(-0.205, 0.020, z), (0.0, 0.0195, z), (0.205, 0.020, z)]), 0.0075, 12)
        for x in (-0.18, 0.18):
            tube(b, to_metres([(x, 0.020, z), (x * 1.02, 0.010, z), (x * 1.04, 0.002, z)]), 0.0075, 12)
    for x in np.linspace(-0.175, 0.175, 6):
        tube(b, to_metres([(x, 0.024, -0.205), (x, 0.023, -0.12), (x, 0.022, -0.035), (x, 0.024, -0.020), (x, 0.034, -0.012), (x, 0.046, -0.010)]), 0.0065, 12)
        ball(b, to_metres((x, 0.048, -0.010)), 0.0105, 20)
    put("grate", b.mesh("grate", [iron]), cls=FIRESIDE)

    # waiting beside it
    stack = [(0.532, 0.024), (0.592, 0.029), (0.655, 0.027), (0.711, 0.023), (0.561, 0.072), (0.622, 0.079), (0.683, 0.074), (0.592, 0.121), (0.654, 0.124), (0.624, 0.164)]
    cuts = [[], [(0.5, 0.35)], [(1.2, 0.3), (2.8, 0.3)], [], [(0.3, 0.3), (1.9, 0.25)], [(4.4, 0.4)], [], [(1.6, 0.2)], [(3.6, 0.3), (5.2, 0.3)], [(4.7, 0.25)]]
    for i, ((x, y), cut) in enumerate(zip(stack, cuts)):
        r = (0.0285 + 0.003 * math.sin(i * 2.4)) * (1.14 if cut else 1.0)
        place = (x, FLOOR + y + 0.004, 0.098 + 0.010 * math.sin(i * 5.1))
        hang(f"stack {i}", P.log(40 + i, r * U, (0.185 + 0.012 * math.sin(i * 3.3)) * U, cut), mats, place, (0.035 * math.sin(i * 1.9), 0.0, -1), 0.0)


# ── Christmas ───────────────────────────────────────────────────────────────
twigs = [P.sprig(100 + i, 0.105 + 0.02 * (i % 3)).mesh(f"sprig {i}", [M.painted("twig", 0.8), M.painted("needles", 0.36, Specular_IOR_Level=0.45)]) for i in range(8)]
cones = [P.cone(60 + i).mesh(f"cone {i}", [M.painted("cone", 0.62)]) for i in range(3)]
berry = Build()
ball(berry, (0, 0, 0), 0.0052, 20)
berry = berry.mesh("berry", [M.plain("berry", (0.42, 0.010, 0.012), 0.22, Coat_Weight=0.5)])
cap = M.plain("cap", (0.72, 0.50, 0.22), 0.28, Metallic=1.0)


def bauble(name, r, color, rough, metallic):
    b = Build()
    ball(b, (0, 0, 0), r, 64)
    lathe(b, [(0.0062, r - 0.0012), (0.0062, r + 0.0058), (0.0055, r + 0.0068), (0.0005, r + 0.0070)], 24, 1)
    ring = np.linspace(0, 2 * np.pi, 24)
    tube(b, np.stack([0.0038 * np.cos(ring), 0 * ring, r + 0.0098 + 0.0038 * np.sin(ring)], 1), 0.0006, 8, 1)
    return b.mesh(name, [M.plain(name, color, rough, Metallic=metallic, Coat_Weight=0.6 if rough < 0.3 else 0.0), cap])


baubles = [bauble("red glass", 0.027, (0.30, 0.008, 0.012), 0.10, 0.55), bauble("matt gold", 0.023, (0.66, 0.42, 0.16), 0.38, 1.0), bauble("matt red", 0.021, (0.26, 0.010, 0.014), 0.5, 0.2)]


def fir(place, direction, size, roll, cls=BEFORE):
    shade = rng.uniform(0.8, 1.2)
    hang("fir", twigs[rng.integers(len(twigs))], None, place, direction, roll, cls, size, (shade, shade, shade))


def berries(place, n, spread, cls=BEFORE):
    for _ in range(n):
        p = np.array(place) + rng.normal(0, spread, 3) * [1, 0.7, 0.6]
        put("berry", berry, p, size=rng.uniform(0.75, 1.15), cls=cls)


def garland():
    for i in range(330):
        x = -0.585 + 1.17 * (i + rng.uniform(-0.4, 0.4)) / 329
        middle = math.exp(-((x / 0.15) ** 4))
        outward = 1 if x > 0 else -1
        if rng.random() < 0.22:
            outward = -outward
        over = rng.random() < 0.42
        z = rng.uniform(0.090, 0.112) if over else rng.uniform(0.040, 0.100)
        y = SHELF + (0.006 if over else rng.uniform(0.004, 0.018 - 0.008 * middle))
        tilt = rng.uniform(-0.75, -0.15) if over else rng.uniform(0.0, 0.50 - 0.38 * middle)
        fir((x, y, z), (outward * 1.0, tilt, rng.uniform(0.2, 0.9) if over else rng.uniform(-0.35, 0.45)), rng.uniform(0.75, 1.08) * (1 - 0.22 * middle), rng.uniform(-0.7, 0.7))
    for hand in (-1, 1):  # its ends hang down
        for i in range(52):
            t = rng.random() ** 0.8
            fir((hand * (0.578 + 0.018 * rng.normal()), SHELF + 0.008 - 0.125 * t, 0.098 + 0.014 * rng.normal()), (hand * rng.normal(0.15, 0.45), -1.0, rng.uniform(-0.1, 0.5)), rng.uniform(0.65, 0.95) * (1.05 - 0.35 * t), rng.uniform(-3, 3))
    for x, k, turn in ((-0.505, 0, 0.5), (-0.312, 1, -0.6), (0.118, 2, 0.9), (0.352, 0, -0.3), (0.530, 1, 0.7)):
        put("cone", cones[k], (x, SHELF + 0.006, 0.118), Euler((1.25, 0.25 * turn, turn)), 1.12, BEFORE)
    for x, k, y, z in ((-0.415, 0, 0.012, 0.117), (-0.452, 1, 0.026, 0.108), (-0.120, 1, 0.002, 0.120), (0.238, 0, 0.006, 0.121), (0.278, 2, 0.020, 0.110), (0.458, 1, 0.010, 0.118), (-0.560, 2, -0.030, 0.120), (0.580, 0, -0.045, 0.118)):
        put("bauble", baubles[k], (x, SHELF + y, z), Euler((rng.uniform(-0.6, 0.2), rng.uniform(-0.7, 0.7), 0)), 1.0, BEFORE)
    for x in (-0.545, -0.36, -0.235, -0.04, 0.06, 0.175, 0.315, 0.415, 0.495):
        berries((x, SHELF + 0.014, 0.112), 6, 0.0075)


def stockings():
    knit = [M.painted("yarn", 0.95, Sheen_Weight=0.25), M.painted("fuzz", 1.0)]
    nail = M.plain("nail", (0.05, 0.045, 0.04), 0.4, Metallic=1.0)
    for x, hand, seed, look in ((-0.452, -1, 5, (P.RED, P.CREAM)), (0.452, 1, 9, (P.OAT, P.RED, P.CREAM))):
        b = P.stocking(seed, *look[:2], look[2] if len(look) > 2 else None)
        put("stocking", b.mesh("stocking", knit), (x, SHELF_LOW + 0.005, SHELF_OUT + 0.012), Euler((0.02, -0.035 * hand, 0.10 * hand)), (hand, 1, 1), BEFORE)
        hook = Build()
        hx = x - hand * 0.027
        tube(hook, to_metres([(hx, SHELF_LOW + 0.032, SHELF_OUT - 0.005), (hx, SHELF_LOW + 0.032, SHELF_OUT + 0.012), (hx, SHELF_LOW + 0.037, SHELF_OUT + 0.016)]), 0.0021, 10)
        put("hook", hook.mesh("hook", [nail]), cls=BEFORE)


# ── over the mantel ─────────────────────────────────────────────────────────
OUTER, RAIL, PRINT_IN = 0.262, 0.0175, 0.0085


def frame(OUTER=OUTER):
    """A plain walnut frame, leaning back against the bricks."""
    b = Build()
    rail = np.array([(0.0, 0.0), (0.0, 0.0105), (0.0012, 0.0125), (0.0035, 0.0135), (0.0090, 0.0122), (0.0135, 0.0095), (0.0150, 0.0072), (0.0165, 0.0070), (RAIL, 0.0050), (RAIL, 0.0)])
    half = OUTER / 2
    for k in range(4):
        s = np.linspace(-1, 1, 150)
        reach = half - rail[:, :1]
        run = s[None] * reach
        px, py = run, np.repeat(-reach, 150, 1)
        for _ in range(k):
            px, py = -py, px
        pz = np.repeat(rail[:, 1:], 150, 1) + 0.0002 * noise(xyz(run * 40, rail[:, :1] * 300, k), 4)
        edge = np.cumsum(np.r_[0, np.hypot(*np.diff(rail, axis=0).T)])[:, None]
        b.grid(np.stack([px, py, pz], -1) * U, np.stack([np.repeat(edge, 150, 1) * 2.2 + k * 0.23, run * 2.2], -1))
    r = half - RAIL + 0.001
    sheet = Build()
    q = np.linspace(-r, r, 24)
    gx, gy = np.meshgrid(q, q)
    sheet.grid(np.stack([gx, gy, np.full_like(gx, 0.0040)], -1) * U, np.stack([gx, gy], -1))
    lean = math.atan2(0.028, OUTER)
    centre = (0, SHELF + 0.002 + half * math.cos(lean), 0.046 - half * math.sin(lean))
    turn = Euler((math.pi / 2 - lean, 0, 0))
    put("frame", b.mesh("frame", [M.wood("walnut", "wood_table_worn", (1, 1), tint=(0.9, 0.72, 0.6), val=0.62, rough=(0.6, 0.08), Coat_Weight=0.25)]), centre, turn, cls=BEFORE)
    put("print", sheet.mesh("print", [M.plain("print", (0.8, 0.8, 0.8), 0.75)]), centre, turn, cls=PRINT)
    corners = []
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        x, y, z = sx * (half - RAIL), centre[1] + sy * (half - RAIL) * math.cos(lean), centre[2] - sy * (half - RAIL) * math.sin(lean)
        k = AWAY / (AWAY - z)
        corners.append([round(x * k, 5), round(EYE + (y - EYE) * k, 5)])
    print("PRINT", corners)


def wreath():
    centre, r = np.array([0.0, 0.612, 0.030]), 0.092
    core = Build()
    a = np.linspace(0, 2 * np.pi, 80)
    tube(core, to_metres(centre + np.stack([r * np.cos(a), r * np.sin(a), 0 * a], 1)), 0.012, 12, paint=(0.06, 0.035, 0.02))
    put("hoop", core.mesh("hoop", [M.painted("hoop", 0.9)]), cls=BEFORE)
    for i in range(190):
        a = 2 * np.pi * (i + rng.uniform(-0.4, 0.4)) / 190
        ring = rng.uniform(-1, 1)
        out, along = np.array([math.cos(a), math.sin(a), 0]), np.array([math.sin(a), -math.cos(a), 0])
        d = along + out * (0.75 * ring + rng.normal(0, 0.12)) + np.array([0, 0, rng.uniform(0.0, 0.65)])
        fir(centre + out * (r + 0.010 * ring), d, rng.uniform(0.55, 0.80), rng.uniform(-0.6, 0.6))
    for a, k in ((0.5, 0), (1.35, 1), (2.45, 2), (3.35, 0), (5.75, 1)):
        p = centre + np.array([math.cos(a) * r, math.sin(a) * r, 0.024])
        put("cone", cones[k], p, Euler((1.35, 0.5 * math.cos(a * 3), a)), 0.9, BEFORE)
    for a in (0.1, 0.95, 1.9, 2.9, 3.9, 5.35):
        berries(centre + np.array([math.cos(a) * r, math.sin(a) * r, 0.030]), 8, 0.0075)
    string = []
    for i in range(34):
        a, out = 2 * np.pi * (i + rng.uniform(-0.3, 0.3)) / 34, r + rng.uniform(-0.020, 0.022)
        string.append((centre + np.array([math.cos(a) * out, math.sin(a) * out, 0.044 + rng.uniform(-0.004, 0.006)]), 1.0))
    lamp("wreath string", "candles", string, 0.0010, 230.0, seen=True)
    put("bow", P.bow(0.050).mesh("bow", [M.painted("velvet", 0.7, Sheen_Weight=0.6, Sheen_Roughness=0.3)]), centre + np.array([0, -r, 0.040]), cls=BEFORE)


# ── light ───────────────────────────────────────────────────────────────────
def lamp(name, group, places, radius, strength, seen=False):
    b = Build()
    for p, stretch in places:
        e = Build()
        ball(e, (0, 0, 0), radius * U, 12 if len(places) > 20 else 24)
        b.add(np.concatenate(e.points) * [1, 1, stretch] + to_metres(p), np.concatenate(e.faces))
    obj = put(name, b.mesh(name, [M.glow(name, strength)]))
    obj.lightgroup = group
    obj.visible_camera = seen
    obj.visible_shadow = False
    return obj


def sway(strand, hand, y):
    """How a hanging wire strays from straight. The same sum is in room.js."""
    k = strand + (0 if hand < 0 else 40)
    return 0.0022 * np.sin(y * 9.0 + k * 1.7) + 0.0011 * np.sin(y * 23.0 + k * 4.1)


def bulb_height(strand, hand, k):
    """Each wire has its own spacing, so that no rows show. Also in room.js."""
    s = strand + (0 if hand < 0 else 40)
    return LOWEST + (k + (s * 0.618034) % 1) * BULB * (0.88 + 0.24 * ((s * 0.754878) % 1)) + 0.0042 * math.sin(s * 12.9 + k * 7.2)


def curtain():
    """Fine wires with a bulb every few centimetres: one wire a band."""
    wire, glass, lit = Build(), Build(), []
    for hand in (-1, 1):
        for i in range(STRANDS):
            y = np.linspace(LOWEST - 0.012, 1.62, 260)
            x = hand * (FIRST + i * STEP) + sway(i, hand, y)
            z = 0.0072 + 0.0016 * np.sin(y * 13 + i * 2.2 + hand)
            tube(wire, to_metres(np.stack([x, y, z], 1)), 0.00045, 5)
            for k in range(BULBS):
                by = bulb_height(i, hand, k)
                if by > 1.235:
                    break
                bx = hand * (FIRST + i * STEP) + sway(i, hand, by)
                bz = 0.0078 + 0.0016 * math.sin(by * 13 + i * 2.2 + hand)
                lit.append(((bx, by, bz + 0.0012), 1.0))
                ball(glass, to_metres((bx, by, bz)), 0.0017, 10)
    put("wires", wire.mesh("wires", [M.plain("copper", (0.30, 0.17, 0.09), 0.35, Metallic=1.0)]))
    put("bulbs", glass.mesh("bulbs", [M.plain("bulb", (0.55, 0.50, 0.42), 0.15, Coat_Weight=1.0)]))
    lamp("fairy", "fairy", lit, 0.0011, 260.0)


def lights():
    for name, hand in (("fireL", -1), ("fireR", 1)):
        flames = [((hand * x, y, z), s) for x, y, z, s in ((0.035, 0.175, -0.10, 2.6), (0.085, 0.150, -0.13, 2.3), (0.130, 0.165, -0.09, 1.9), (0.060, 0.155, -0.020, 1.5), (0.120, 0.030, -0.115, 0.5))]
        lamp(name, name, flames, 0.019, 24.0)
        # what of the flames leans out of the opening and lights the room's side of it
        lamp(name + " out", name, [((hand * 0.10, 0.20, 0.10), 1.8), ((hand * 0.17, 0.10, 0.13), 1.2)], 0.024, 20.0)
    lamp("candlelight", "candles", [((hand * 0.236, 0.621, 0.060), 2.2) for hand in (-1, 1)], 0.0042, 60.0)
    lamp("lantern light", "candles", [((-0.625, 0.080, 0.115), 2.2)], 0.0046, 260.0, seen=True)
    # a string of steady little lights wound through the garland
    string = []
    for i in range(76):
        x = -0.57 + 1.14 * (i + rng.uniform(-0.3, 0.3)) / 75
        string.append(((x, SHELF + 0.004 + 0.016 * math.sin(i * 1.9) + rng.uniform(-0.004, 0.006), 0.128 + rng.uniform(0, 0.012)), 1.0))
    for hand in (-1, 1):
        string += [((hand * (0.58 + rng.uniform(-0.02, 0.02)), SHELF - 0.016 * k, 0.128 + rng.uniform(0, 0.01)), 1.0) for k in range(1, 8)]
    lamp("string", "candles", string, 0.0010, 190.0, seen=True)
    # a window's worth of night from the left, behind you, and its echo off the ceiling
    for place, size, power, look in (((-2.1, 1.3, 2.4), (1.5, 1.6), 60.0, (0.2, 0.35, 0.0)), ((0.6, 2.3, 1.6), (3.2, 2.4), 34.0, (0, 0.2, 0))):
        light = bpy.data.lights.new("night", "AREA")
        light.shape, light.size, light.size_y, light.energy = "RECTANGLE", size[0] * U, size[1] * U, power
        obj = bpy.data.objects.new("night", light)
        obj.location = at(*place)
        obj.rotation_euler = (at(*look) - at(*place)).to_track_quat("-Z", "Y").to_euler()
        obj.lightgroup = "night"
        obj.visible_camera = False
        scene.collection.objects.link(obj)


CANDLES, CANDLE_TALL, CANDLE_WIDE = ((-0.236, 0.060), (0.236, 0.060)), 0.135, 0.0195


def holders():
    brass = M.plain("brass", (0.62, 0.42, 0.18), 0.30, (40.0, 0.0006), Metallic=1.0)
    for x, z in CANDLES:
        put("holder", P.saucer(CANDLE_WIDE * U).mesh("holder", [brass]), (x, SHELF, z), cls=BEFORE)


def candles():
    """On their own film: the room still lights them, but only they are seen."""
    for obj in scene.objects:
        obj.visible_camera = False
    scene.render.film_transparent = True
    mats = [M.wax(), M.plain("wick", (0.012, 0.010, 0.009), 0.9)]
    for k, (x, z) in enumerate(CANDLES):
        put("candle", P.candle(CANDLE_WIDE * U, CANDLE_TALL * U, 3 + k).mesh("candle", mats), (x, SHELF + 0.002, z), (0, 0, 2.0 * k))


def chair():
    """Seen in wide windows only."""
    path = f"{M.ASSETS}/Rockingchair_01/Rockingchair_01_2k.blend"
    bring(path, Matrix.Translation(at(1.13, FLOOR, 0.42)) @ Matrix.Rotation(-0.85, 4, "Z"))


def lantern():
    path = f"{M.ASSETS}/wooden_lantern_01/wooden_lantern_01_2k.blend"
    bring(path, Matrix.Translation(at(-0.625, FLOOR, 0.115)) @ Matrix.Rotation(0.5, 4, "Z") @ Matrix.Scale(1.05, 4))


def bring(path, where):
    """Everything in a downloaded file, its lowest point put at `where`."""
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = src.objects
    things = [o for o in dst.objects if o and o.type == "MESH"]
    for o in things:
        scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    low = min((o.matrix_world @ Vector(c)).z for o in things for c in o.bound_box)
    for o in things:
        o.matrix_world = where @ Matrix.Translation((0, 0, -low)) @ o.matrix_world


# ── the picture itself ──────────────────────────────────────────────────────
def camera():
    data = bpy.data.cameras.new("eye")
    obj = bpy.data.objects.new("eye", data)
    scene.collection.objects.link(obj)
    scene.camera = obj
    obj.location = at(0, EYE, AWAY)
    obj.rotation_euler = (math.pi / 2, 0, 0)
    wide, tall = VIEW[2] - VIEW[0], VIEW[3] - VIEW[1]
    data.sensor_width = 36
    data.lens = 36 * AWAY / wide
    data.shift_y = ((VIEW[1] + VIEW[3]) / 2 - EYE) / wide
    data.dof.use_dof = True
    data.dof.focus_distance = (AWAY - 0.04) * U
    data.dof.aperture_fstop = 5.6
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = args.width, round(args.width * tall / wide), 100
    if args.crop:
        l, b, right, t = args.crop
        r.use_border = r.use_crop_to_border = True
        r.border_min_x, r.border_max_x = (l - VIEW[0]) / wide, (right - VIEW[0]) / wide
        r.border_min_y, r.border_max_y = (b - VIEW[1]) / tall, (t - VIEW[1]) / tall


LAYERS = ["fireL", "fireR", "candles", "fairy", "night"]


def render():
    scene.render.engine = "CYCLES"
    c = scene.cycles
    c.device = "CPU"
    c.samples = args.samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.008
    c.use_denoising = False
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces = 10, 6, 5, 8
    c.sample_clamp_indirect = 6.0
    c.caustics_reflective = c.caustics_refractive = False
    c.blur_glossy = 1.0
    c.use_light_tree = True
    scene.render.threads_mode, scene.render.threads = "FIXED", 12
    scene.render.use_persistent_data = False
    scene.view_settings.view_transform = "Raw"
    world = bpy.data.worlds.new("dark")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0, 0, 0, 1)
    scene.world = world
    layer = bpy.context.view_layer
    layer.cycles.denoising_store_passes = True
    layer.aovs.add().name = "mask"
    for name in LAYERS:
        layer.lightgroups.add(name=name)

    scene.use_nodes = True
    t = scene.node_tree
    t.nodes.clear()
    rl = t.nodes.new("CompositorNodeRLayers")
    out = t.nodes.new("CompositorNodeOutputFile")
    folder, stem = os.path.split(os.path.abspath(args.out))
    out.base_path = os.path.join(folder, stem.removesuffix(".exr") + "-")
    out.format.file_format = "OPEN_EXR_MULTILAYER"
    out.format.color_depth = "16"
    out.file_slots.clear()
    for name in LAYERS:
        d = t.nodes.new("CompositorNodeDenoise")
        d.prefilter = "ACCURATE"
        t.links.new(rl.outputs[f"Combined_{name}"], d.inputs["Image"])
        t.links.new(rl.outputs["Denoising Normal"], d.inputs["Normal"])
        t.links.new(rl.outputs["Denoising Albedo"], d.inputs["Albedo"])
        out.file_slots.new(name)
        t.links.new(d.outputs[0], out.inputs[name])
    for name, socket in (("mask", "mask"), ("alpha", "Alpha")):
        out.file_slots.new(name)
        t.links.new(rl.outputs[socket], out.inputs[name])
    bpy.ops.render.render(write_still=False)


walls()
ground()
aside()
shelf()
firewood()
garland()
stockings()
holders()
lantern()
chair()
curtain()
lights()
if args.over == "picture":
    frame()
elif args.over == "tall":
    frame(0.43)
elif args.over == "wreath":
    wreath()
if args.only == "candles":
    candles()
camera()
render()
