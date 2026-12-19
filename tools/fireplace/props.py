"""The things in the room that grow, burn or were knitted: logs, fir, cones, stockings,
candles, a bow. Each returns a Build around its own origin. Metres."""
import numpy as np

from materials import ASSETS
from shapes import Build, ball, fbm, frames, height_map, lathe, noise, normals, sample, tube, xyz

TAU = 2 * np.pi


def log(seed, radius, length, splits=(), char=0.0, around=200, step=0.0032):
    """A log along x. `splits` are (angle, share of the radius) planes it was split on."""
    rng = np.random.default_rng(seed)
    b = Build()
    cols, rows = around, max(24, int(length / step))
    th = np.linspace(0, TAU, cols, endpoint=False)
    x = np.linspace(-length / 2, length / 2, rows)
    th2, x2 = np.meshgrid(th, x)
    # round, but not a lathe's round
    r = radius * (1 + 0.09 * noise(xyz(np.cos(th2) * 1.1, np.sin(th2) * 1.1, x2 * 5), seed) + 0.03 * noise(xyz(np.cos(th2) * 3, np.sin(th2) * 3, x2 * 14), seed + 1))
    bark = np.ones_like(r)
    for k, (angle, share) in enumerate(splits):
        c = np.cos(th2 - angle)
        wander = 1 + 0.10 * noise(xyz(x2 * 9, k * 5.1, 0.0), seed + 5)
        cut = np.where(c > 0.05, share * radius * wander / np.maximum(c, 0.05), 9)
        bark = np.where(cut < r, 0.0, bark)
        r = np.minimum(r, cut)
    bark_h = height_map(f"{ASSETS}/pine_bark/Displacement.png")
    wood_h = height_map(f"{ASSETS}/rough_wood/Displacement.png")
    # bark runs up the picture, so the log's length is the picture's v
    uv = np.stack([th2 * radius + seed * 0.21, x2 + seed * 0.37], -1)
    h_bark = sample(bark_h, uv[..., 0] * 3.0, uv[..., 1] * 3.0) - 0.5
    h_wood = sample(wood_h, uv[..., 0] * 2.2, uv[..., 1] * 2.2) - 0.5
    splinter = fbm(xyz(th2 * radius * 190, x2 * 9, 0.0), 3, seed + 9)
    r = r + np.where(bark > 0.5, 0.0135 * h_bark, 0.004 * h_wood + 0.0011 * splinter)
    r *= 1 - 0.10 * np.exp(-((length / 2 - np.abs(x2)) / 0.004) ** 2)
    wave = 0.012 * np.sin(x / length * 2.2 + seed) + 0.004 * np.sin(x * 23 + seed)
    pts = np.stack([x2, r * np.cos(th2) + wave[:, None], r * np.sin(th2)], -1)
    tone = 0.85 + 0.35 * fbm(xyz(th2 * radius * 40, x2 * 12, 0.0), 3, seed + 3)
    burnt = np.zeros_like(r)
    if char:
        edge = fbm(xyz(x2 * 13, np.cos(th2) * 1.4, np.sin(th2) * 1.4), 4, seed + 4)
        burnt = np.clip((char * 1.35 - np.abs(x2) / length * 1.5 + 0.8 * edge) * 2.2, 0, 1)
    # burnt wood is black, with grey ash on what stands out
    dust = np.clip(0.5 + 2.2 * (h_bark if not splits else h_wood) + 1.6 * fbm(xyz(x2 * 30, np.cos(th2) * 2.5, np.sin(th2) * 2.5), 4, seed + 7), 0, 1) ** 3
    cinder = np.array([0.0075, 0.0068, 0.0062]) + dust[..., None] * np.array([0.040, 0.036, 0.033])
    b.grid(pts, uv, 0, wrap=True, flip=True, bark=bark, paint=tone, char=burnt, cinder=cinder)

    for end in (-1, 1):
        last = 0 if end < 0 else -1
        rim = pts[last]
        centre = rim.mean(0)
        t = np.linspace(1, 0, 46)[:, None]
        wide = np.linalg.norm(rim - centre, axis=1)[None]
        yz = centre[None, None] + (rim - centre)[None] * t[..., None]
        rr = t * wide
        wobble = 0.0022 * fbm(xyz(yz[..., 1] * 60, yz[..., 2] * 60, end), 3, seed + 6)
        ring = 0.5 + 0.5 * np.sin((np.hypot(yz[..., 1], yz[..., 2]) + wobble) * TAU / 0.0034)
        ang = np.broadcast_to(th[None], rr.shape)
        cracks = np.zeros_like(rr)
        for _ in range(rng.integers(2, 5)):
            a0, reach = rng.uniform(0, TAU), rng.uniform(0.4, 1.0)
            off = np.abs((ang - a0 - 0.15 * np.sin(rr * 160) + np.pi) % TAU - np.pi) * rr
            cracks = np.maximum(cracks, np.clip(1 - off / (0.0008 * (0.2 + rr / radius)), 0, 1) * (rr > radius * (1 - reach)))
        saw = noise(xyz(yz[..., 1] * 330 + yz[..., 2] * 60, yz[..., 2] * 12, end), seed + 8)
        yz[..., 0] += end * (0.0007 * saw - 0.004 * cracks + 0.0012 * fbm(yz * 70, 2, seed))
        pale = np.array([0.50, 0.31, 0.165]) * (0.92 - 0.34 * ring[..., None] ** 2)
        heart = np.clip(1 - rr / (radius * 0.55), 0, 1)[..., None]
        pale = pale * (1 - 0.35 * heart) * (0.80 + 0.5 * (0.5 + 0.5 * fbm(yz * 45, 4, seed + 2)))[..., None]
        paint = pale * (1 - 0.6 * cracks[..., None])
        inner_bark = np.clip((t - 0.93) / 0.05, 0, 1)[..., None] * bark[last][None, :, None]
        paint = paint * (1 - inner_bark) + np.array([0.05, 0.03, 0.02]) * inner_bark
        if char:
            paint = paint * (1 - 0.93 * np.clip(burnt[last][None] * np.ones_like(rr) + 0.55, 0, 1))[..., None]
        b.grid(yz, None, 1, wrap=True, flip=end > 0, paint=paint)
    return b


# ── fir ─────────────────────────────────────────────────────────────────────
def _shoot(b, start, direction, length, rng, fresh):
    """A twig with flat needles combed to both sides and forward."""
    direction = direction / np.linalg.norm(direction)
    s = np.linspace(0, 1, 9)
    sag = np.array([0, 0, -1.0]) * length * 0.10
    path = start + direction * (s[:, None] * length) + sag * (s[:, None] ** 2)
    tube(b, path, np.linspace(0.0014, 0.0007, 9), 6, 0, paint=(0.10, 0.055, 0.028))
    t, side, up = frames(path)
    count = int(length / 0.00068)
    at = np.linspace(0.02, 1.0, count) ** 0.95
    k = np.clip((at * 8).astype(int), 0, 7)
    f = (at * 8 - k)[:, None]
    base = path[k] * (1 - f) + path[k + 1] * f
    angle = np.where(np.arange(count) % 2, 1, -1) * rng.uniform(0.15, 1.25, count) * 1.25
    out = np.sin(angle)[:, None] * side[k] + np.cos(angle)[:, None] * up[k] * rng.choice([1.0, 1.0, -0.6], count)[:, None]
    lean = (0.55 + 0.9 * at**3 + rng.normal(0, 0.12, count))[:, None]
    d = out + t[k] * lean
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    long = (rng.uniform(0.017, 0.025, count) * (0.65 + 0.35 * np.sin(np.clip(at, 0.05, 1) * np.pi * 0.9 + 0.25)))[:, None]
    flat = np.cross(d, t[k])
    flat = np.cross(flat / np.linalg.norm(flat, axis=1, keepdims=True), d)
    flat = flat + rng.normal(0, 0.35, (count, 3))
    flat /= np.linalg.norm(flat, axis=1, keepdims=True)
    half = 0.00085
    bend = np.cross(d, flat) * long * rng.uniform(-0.12, 0.12, (count, 1)) + np.array([0, 0, 1.0]) * long * 0.06
    edges = []
    for q, w in ((0, 0.5), (0.3, 1.0), (0.75, 0.95), (1.0, 0.35)):
        mid = base + d * long * q + bend * q * q
        edges += [mid - flat * half * w, mid + flat * half * w]
    n0 = np.arange(count)[:, None] * 8
    quads = np.concatenate([n0 + np.array([2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2]) for i in range(3)])
    shade = rng.uniform(0.6, 1.25, (count, 1)) * np.array([[0.050, 0.118, 0.044]])
    young = np.clip((at - 0.8) * 5, 0, 1)[:, None] * fresh
    shade = shade * (1 - young) + np.array([[0.13, 0.22, 0.06]]) * young
    shade = np.where(rng.random((count, 1)) < 0.015, [[0.16, 0.085, 0.03]], shade)
    b.add(np.stack(edges, 1), quads, slot=1, paint=np.repeat(shade[:, None], 8, 1))


def sprig(seed, length=0.115):
    """A small fir branch along x, its side shoots lying roughly flat."""
    rng = np.random.default_rng(seed)
    b = Build()
    _shoot(b, np.zeros(3), np.array([1.0, 0, 0.05]), length, rng, 0.5)
    for i in range(6):
        along = 0.10 + 0.125 * i + rng.uniform(-0.02, 0.02)
        hand = 1 if i % 2 else -1
        turn = rng.uniform(0.6, 0.95)
        d = np.array([np.cos(turn), hand * np.sin(turn), rng.uniform(-0.1, 0.3)])
        _shoot(b, np.array([along * length, 0, -0.1 * length * along**2]), d, length * (0.62 - 0.38 * along) * rng.uniform(0.8, 1.15), rng, 0.6)
    return b


def cone(seed, length=0.062, width=0.021):
    """A pine cone standing on its stalk end, scales in the usual spirals."""
    rng = np.random.default_rng(seed)
    b = Build()
    ball(b, (0, 0, length / 2), width * 0.55, 16, paint=(0.05, 0.028, 0.016))
    count = 105
    up = np.array([0, 0, 1.0])
    for i in range(count):
        s = i / count
        a = i * 2.39996 + rng.normal(0, 0.05)
        belly = np.sin(np.clip(0.18 + s * 0.86, 0, 1) * np.pi) ** 0.75
        out = width * (0.30 + 0.72 * belly)
        lift = -0.25 + 1.25 * s + rng.normal(0, 0.06)
        rad = np.array([np.cos(a), np.sin(a), 0.0])
        tan = np.array([-np.sin(a), np.cos(a), 0.0])
        d = rad * np.cos(lift) + up * np.sin(lift)
        nrm = up * np.cos(lift) - rad * np.sin(lift)
        p = np.linspace(0, 1, 7)[:, None, None]
        q = np.linspace(-1, 1, 7)[None, :, None]
        shape = 0.0075 * (0.45 + 0.6 * belly) * (0.35 + 0.65 * np.sin(np.clip(p * 0.62 + 0.08, 0, 1) * np.pi)) * np.sqrt(np.clip(1.02 - p**6, 0.02, 1))
        thick = 0.0015 * (0.4 + 1.6 * p**3)
        base = up * length * (0.04 + 0.90 * s) + rad * width * 0.12
        curl = nrm * (0.0035 * p**2 - 0.0016 * q**2)
        top = base + d * out * p + tan * q * shape + curl + nrm * thick
        low = base + d * out * p + tan * q * shape * 0.96 + curl - nrm * thick
        tip = np.clip((p - 0.72) / 0.28, 0, 1)
        col = np.array([0.085, 0.045, 0.024]) * (1 - tip) + np.array([0.27, 0.17, 0.095]) * tip
        col = np.broadcast_to(col * rng.uniform(0.75, 1.2), top.shape)
        b.grid(top, paint=col)
        b.grid(low, paint=col * 0.6, flip=True)
        edge = np.stack([top[-1], low[-1]])
        b.grid(edge, paint=np.broadcast_to(np.array([0.33, 0.22, 0.13]), edge.shape), flip=True)
    return b


# ── knitting ────────────────────────────────────────────────────────────────
def _stitches(u, v):
    """Height of stocking stitch: u counts columns, v rows. 0..1."""
    s = np.abs((u % 1) - 0.5) * 2
    round_ = np.sqrt(np.clip(1 - ((s - 0.5) / 0.52) ** 2, 0, 1))
    return round_ * (0.62 + 0.38 * np.cos(TAU * (v - 0.62 * s)))


def _rib(u, v):
    s = (u / 2) % 1
    knit = np.sqrt(np.clip(1 - ((s - 0.5) / 0.36) ** 2, 0, 1))
    return knit * (0.75 + 0.25 * np.cos(TAU * (v - np.abs(s - 0.5) * 1.4))) + 0.12 * np.cos(TAU * v)


def _relax(line, n):
    """Rounds a line's corners without moving its ends much."""
    k = np.ones(2 * n + 1) / (2 * n + 1)
    return np.stack([np.convolve(np.pad(c, n, mode="reflect", reflect_type="odd"), k, "valid") for c in line.T], 1)


def _skin(b, spine, half, deep, knit, stitch, seed, colour, folds, rows, cols=460, lift=0.0, rise=0.0021):
    """A limp knitted tube round a flat spine (x, z); half and deep are its radii."""
    s = np.linspace(0, 1, rows)
    at = np.linspace(0, 1, len(spine))
    path = _relax(np.stack([np.interp(s, at, spine[:, 0]), np.zeros(rows), np.interp(s, at, spine[:, 1])], 1), 15)
    t = np.gradient(path, axis=0)
    ds = np.linalg.norm(t, axis=1, keepdims=True)
    t /= ds
    side = np.stack([-t[:, 2], np.zeros(rows), t[:, 0]], 1)
    w = np.interp(s, np.linspace(0, 1, len(half)), half)[:, None]
    d = np.interp(s, np.linspace(0, 1, len(deep)), deep)[:, None]
    th = np.linspace(0, TAU, cols, endpoint=False)[None]
    c, n = np.cos(th), np.sin(th)
    flat = np.sign(n) * np.abs(n) ** 0.75
    pts = path[:, None] + side[:, None] * (w * c)[..., None] + np.array([0, -1.0, 0]) * (d * flat)[..., None]
    nrm = normals(pts, wrap=True)
    nrm *= np.sign((nrm * (pts - path[:, None])).sum(-1).mean())
    along = np.cumsum(ds[:, 0])
    columns = round(float(4 * np.hypot(w, d).mean() * 1.05) / stitch / 2) * 2
    u = th / TAU * columns
    v = (along / (stitch * 0.78))[:, None]
    u = u + 0.10 * noise(xyz(c * 4, v * 0.5, n * 4), seed)
    crease = fbm(xyz(c * 1.6, along[:, None] * 17, n * 1.2), 3, seed + 2) * folds
    sag = np.interp(s, [0, 0.45, 0.62, 0.8, 1], [0.15, 0.5, 1.0, 0.6, 0.2])[:, None]
    ripple = np.sin(along[:, None] * 165 + 3 * c + 2.5 * noise(xyz(c * 2, along[:, None] * 8, n), seed + 3)) * 0.35
    h = knit(u, v)
    move = lift + rise * h + crease * 0.011 * sag + ripple * 0.004 * folds * sag
    pts = pts + nrm * move[..., None]
    col = colour(s[:, None], v, u)
    col = col * (0.40 + 0.60 * h[..., None]) * (0.9 + 0.2 * noise(xyz(u * 3, v * 3, 1), seed + 4))[..., None]
    b.grid(pts, np.stack(np.broadcast_arrays(u, v), -1), 0, wrap=True, paint=col)
    return pts, nrm, col


def _fuzz(b, skin, count, rng, long=0.006):
    pts, nrm, col = skin
    r, c = rng.integers(0, pts.shape[0], count), rng.integers(0, pts.shape[1], count)
    p, n = pts[r, c], nrm[r, c]
    away = rng.normal(0, 1, (count, 3))
    d1 = n * 0.7 + away * 0.55
    d2 = n * 0.2 + away * 0.9 + rng.normal(0, 0.5, (count, 3)) - np.array([0, 0, 0.3])
    long = rng.uniform(0.4, 1.0, (count, 1)) * long
    flat = np.cross(d1, d2)
    flat *= 0.00007 / np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-9)
    a, m, e = p - n * 0.0005, p + d1 * long * 0.5, p + (d1 + d2) * long * 0.5
    n0 = np.arange(count)[:, None] * 6
    b.add(np.stack([a - flat, a + flat, m - flat, m + flat, e - flat, e + flat], 1), np.concatenate([n0 + [0, 1, 3, 2], n0 + [2, 3, 5, 4]]), slot=1, paint=np.repeat(col[r, c][:, None] * 1.5, 6, 1))


RED, CREAM, OAT = (np.array(c) for c in ((0.36, 0.018, 0.016), (0.68, 0.58, 0.44), (0.46, 0.35, 0.235)))


def stocking(seed, body, trim, stripes=None):
    """Hangs from the origin, toe toward +x."""
    rng = np.random.default_rng(seed)
    b = Build()
    spine = np.array([(0, 0.0), (0.0, -0.05), (0.0, -0.10), (0.001, -0.15), (0.004, -0.195), (0.016, -0.232), (0.044, -0.254), (0.082, -0.262), (0.122, -0.268), (0.166, -0.276)])
    half = [0.062, 0.061, 0.060, 0.059, 0.060, 0.064, 0.068, 0.063, 0.054, 0.050, 0.049, 0.047, 0.040, 0.003]
    deep = [0.017, 0.019, 0.021, 0.022, 0.023, 0.025, 0.026, 0.026, 0.026, 0.026, 0.025, 0.023, 0.017, 0.002]

    def colour(s, v, u):
        shape = np.broadcast(s, u).shape
        c = np.broadcast_to(body, (*shape, 3))
        if stripes is not None:
            c = np.where(np.broadcast_to(np.floor(v / 4) % 4 == 1, shape)[..., None], stripes, c)
        return np.where(np.broadcast_to(s > 0.865, shape)[..., None], trim, c)

    _fuzz(b, _skin(b, spine, half, deep, _stitches, 0.0082, seed, colour, 1.0, 560), 22000, rng)
    cuff = np.array([(0, 0.004), (0, -0.03), (0.001, -0.062)])
    top = _skin(b, cuff, [0.062, 0.066, 0.0655, 0.064], [0.019, 0.023, 0.0235, 0.021], _rib, 0.0078, seed + 1,
                lambda s, v, u: np.broadcast_to(trim, (*np.broadcast(s, u).shape, 3)), 0.35, 150, lift=0.006, rise=0.0042)
    _fuzz(b, top, 14000, rng, 0.008)
    # a loop of the same yarn at the back corner
    a = np.linspace(0, 1, 40)
    tube(b, np.stack([-0.048 + 0.010 * np.sin(a * TAU), np.zeros(40), -0.006 + 0.042 * np.sin(a * np.pi)], 1), 0.0024, 10, 0, paint=trim * 0.8)
    return b


# ── ribbon, wax, brass ──────────────────────────────────────────────────────
def ribbon(b, path, width, across, paint, seed=0):
    """A soft band along `path`; `across` is which way its width lies."""
    path = np.asarray(path, float)
    n = 160
    s, at = np.linspace(0, 1, n), np.linspace(0, 1, len(path))
    p = _relax(np.stack([np.interp(s, at, path[:, c]) for c in range(3)], 1), 12)
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    a = np.asarray(across, float)
    a = a - t * (t @ a)[:, None]
    a /= np.linalg.norm(a, axis=1, keepdims=True)
    w = np.interp(s, np.linspace(0, 1, len(width)), width)[:, None, None]
    q = np.linspace(-1, 1, 15)[None, :, None]
    up = np.cross(t, a)[:, None]
    pts = p[:, None] + a[:, None] * w * q + up * (0.0016 * np.sin(q * 5 + s[:, None, None] * 9) - 0.0022 * q * q)
    b.grid(pts + up * 0.0015 * noise(pts * 60, seed)[..., None], paint=paint)


def bow(size=0.06):
    b = Build()
    red = (0.30, 0.012, 0.014)
    for hand in (-1, 1):
        loop = [(0, -0.004, 0), (0.35 * hand, -0.016, 0.30), (0.85 * hand, -0.022, 0.42), (1.15 * hand, -0.016, 0.15), (0.95 * hand, -0.008, -0.12), (0.45 * hand, -0.004, -0.10), (0, 0.0, 0)]
        ribbon(b, np.array(loop) * [size, 1, size], [0.007, 0.015, 0.019, 0.018, 0.015, 0.007], (0.12 * hand, -0.93, 0.25), red, 3 + hand)
        tail = [(0, -0.006, 0), (0.22 * hand, -0.012, -0.5), (0.40 * hand, -0.016, -1.05), (0.66 * hand, -0.010, -1.6)]
        ribbon(b, np.array(tail) * [size, 1, size], [0.006, 0.013, 0.015, 0.016], (0.95, -0.3 * hand, 0.1), red, 9 + hand)
    ball(b, (0, -0.013, 0.002), 0.011, 24, paint=red)
    return b


def candle(radius, height, seed=1):
    """A pillar that has been lit before: a soft rim, a pool, a little run of wax."""
    th = np.linspace(0, TAU, 128, endpoint=False)
    body = [(radius * (1.006 if z < 0.003 else 1), z) for z in np.linspace(0, height - 0.004, 90)]
    rim = [(0.99, 0.0018), (0.95, 0.0002), (0.89, 0.0006), (0.82, 0.0035), (0.68, 0.0068), (0.4, 0.0082), (0.01, 0.0084)]
    p = np.array(body + [(radius * share, height - below) for share, below in rim])
    r, z = p[:, :1], p[:, 1:]
    top = np.clip((z - height + 0.02) / 0.02, 0, 1)
    z = z + top * 0.0022 * noise(xyz(np.cos(th) * 1.3, np.sin(th) * 1.3, 0.0), seed)
    for t0, drop, thick in ((4.2, 0.034, 0.0016), (5.2, 0.018, 0.0014)):
        away = (th - t0 + np.pi) % TAU - np.pi
        r = r + thick * np.exp(-((away / 0.13) ** 2)) * np.clip((z - height + drop) / 0.006, 0, 1) * np.clip((height - z) / 0.003, 0, 1)
    r = r + 0.00035 * noise(xyz(np.cos(th) * 3, np.sin(th) * 3, z * 40), seed)
    b = Build()
    b.grid(np.stack([r * np.cos(th), r * np.sin(th), np.broadcast_to(z, r.shape)], -1), wrap=True)
    s = np.linspace(0, 1, 12)
    tube(b, np.stack([0.0016 * np.sin(s * 2), 0 * s, height - 0.009 + 0.0135 * s], 1), np.linspace(0.0011, 0.0008, 12), 10, 1)
    return b


def saucer(radius):
    b = Build()
    lathe(b, [(0.0, 0.003), (radius * 0.9, 0.003), (radius * 1.16, 0.006), (radius * 1.30, 0.012), (radius * 1.33, 0.0135), (radius * 1.34, 0.0125), (radius * 1.22, 0.004), (radius * 1.0, 0.0), (0.0, 0.0)], 96)
    return b
