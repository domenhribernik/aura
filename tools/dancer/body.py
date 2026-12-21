"""Puts the dancer together from VRoid's open characters and packs her for the window.

python3 body.py OUT_FOLDER   writes body.bin (mesh, skeleton) and her.webp (all her pictures)
"""
import json
import struct
import sys

import numpy as np
from PIL import Image

from vrm import Vrm

# ── her bones ───────────────────────────────────────────────────────────────

VROID_FINGERS = {1: "Thumb", 2: "Index", 3: "Middle", 4: "Ring", 5: "Little"}
MIDDLE = [("hips", None, "Hips"), ("back", "hips", "Spine"), ("spine", "back", "Chest"), ("chest", "spine", "UpperChest"), ("neck", "chest", "Neck"), ("neck2", "neck", None), ("head", "neck2", "Head")]
SIDE = [
    ("clavicle", "chest", "Shoulder"), ("arm", "clavicle", "UpperArm"), ("arm2", "arm", None), ("fore", "arm2", "LowerArm"), ("fore2", "fore", None), ("hand", "fore2", "Hand"),
    *[(f"finger{f}-{k}", "hand" if k == 1 else f"finger{f}-{k - 1}", f"{n}{k}") for f, n in VROID_FINGERS.items() for k in (1, 2, 3)],
    ("thigh", "hips", "UpperLeg"), ("shin", "thigh", "LowerLeg"), ("foot", "shin", "Foot"), ("toe", "foot", "ToeBase"),
]
HALVES = {"arm": ("arm2", "fore"), "fore": ("fore2", "hand"), "neck": ("neck2", "head")}  # bones that share a turn along their length
TAIL = 4  # bones in the ponytail
TIE = np.array([0, 1.615, -0.098])  # where it is tied
TAIL_LONG = 0.34


def skeleton(who):
    j = who.joints
    at = {}
    for n, _, theirs in MIDDLE:
        if theirs:
            at[n] = j[f"J_Bip_C_{theirs}"]
    for s in "LR":
        for n, _, theirs in SIDE:
            if theirs:
                at[f"{n}.{s}"] = j[f"J_Bip_{s}_{theirs}"]
    for n, (half, end) in HALVES.items():
        for s in ("",) if n == "neck" else (".L", ".R"):
            at[half + s] = (at[n + s] + at[end + s]) / 2
    bones = [(n, p) for n, p, _ in MIDDLE]
    for s in "LR":
        bones += [(f"{n}.{s}", p if p in ("chest", "hips") else f"{p}.{s}") for n, p, _ in SIDE]
    for k in range(TAIL):
        bones.append((f"tail{k + 1}", f"tail{k}" if k else "head"))
        at[f"tail{k + 1}"] = TIE - [0, TAIL_LONG * k / TAIL, 0]
    return [(n, p, at[n]) for n, p in bones]


OWNER = {f"J_Bip_C_{t}": n for n, _, t in MIDDLE if t} | {f"J_Bip_{s}_{t}": f"{n}.{s}" for s in "LR" for n, _, t in SIDE if t}


def owner(joint):
    """Which of her bones carries what one of VRoid's joints carried."""
    if joint in OWNER:
        return OWNER[joint]
    for s in "LR":
        for part, bone in (("UpperArm", "arm"), ("LowerArm", "fore"), ("LowerSleeve", "fore"), ("TipSleeve", "hand"), ("UpperLeg", "thigh"), ("LowerLeg", "shin")):
            if joint.startswith(f"J_Sec_{s}_{part}"):
                return f"{bone}.{s}"
    return "chest" if "Bust" in joint else "hips" if "Skirt" in joint else "head"


def carried(place, names, weights, bones):
    index = {b[0]: i for i, b in enumerate(bones)}
    spot = {b[0]: b[2] for b in bones}
    w = np.zeros((len(place), len(bones)))
    for k in range(4):
        for joint in np.unique(names[:, k]):
            on = names[:, k] == joint
            np.add.at(w, (np.flatnonzero(on), index[owner(joint)]), weights[on, k])
    for n, (half, end) in HALVES.items():
        for s in ("",) if n == "neck" else (".L", ".R"):
            a, b = spot[n + s], spot[end + s]
            t = ((place - a) @ (b - a)) / ((b - a) @ (b - a))
            t = np.clip((t - 0.25) / 0.5, 0, 1)
            i, j = index[n + s], index[half + s]
            w[:, j], w[:, i] = w[:, i] * t, w[:, i] * (1 - t)
    return w / w.sum(1, keepdims=True)


# ── her pictures ────────────────────────────────────────────────────────────

ATLAS = 2048
PLACES = {  # left, top, width, height
    "skin": (0, 0, 1024, 1024), "face": (1024, 0, 1024, 1024), "scalp": (0, 1024, 512, 512), "shoe": (512, 1024, 512, 512),
    "hair": (1024, 1024, 256, 512), "white": (1280, 1024, 512, 256), "iris": (1280, 1280, 512, 256), "light": (0, 1536, 512, 256),
    "line": (512, 1536, 512, 128), "lash": (512, 1664, 512, 128), "brow": (1024, 1536, 512, 128), "mouth": (1024, 1664, 128, 128),
}


def ramp(picture, colours, low=0.0, high=1.0):
    """Repaints a grey picture: its darkest part in the first colour, its lightest in the last."""
    a = np.asarray(picture, float) / 255
    grey = np.clip((a[..., :3].mean(-1) - low) / (high - low), 0, 1)
    stops = np.linspace(0, 1, len(colours))
    rgb = np.stack([np.interp(grey, stops, [c[k] / 255 for c in colours]) for k in range(3)], -1)
    return Image.fromarray((np.concatenate([rgb, a[..., 3:]], -1) * 255).astype("u1"))


BLONDE = [(150, 98, 52), (214, 160, 92), (243, 206, 138), (255, 236, 186)]


def pictures(her, shoes, plain):
    shoe = np.asarray(shoes.picture("Shoes_01_CLOTH"), float)
    # The leather goes grey, to be dyed like the dress; the buckle stays gold.
    gold = (shoe[..., 0] - shoe[..., 2] > 70) & (shoe[..., 1] - shoe[..., 2] > 20)
    grey = shoe[..., :3].mean(-1, keepdims=True).clip(120, 240)
    shoe[..., :3] = np.where(gold[..., None], shoe[..., :3], grey)
    return {
        "skin": plain.picture("Body_00_SKIN"),
        "face": plain.picture("Face_00_SKIN"),
        "scalp": ramp(her.picture("HairBack_00_HAIR"), BLONDE, 0.35, 0.95),
        "hair": ramp(her.picture("_00_HAIR_01"), BLONDE, 0.66, 0.99),
        "shoe": Image.fromarray(shoe.astype("u1")),
        "white": plain.picture("EyeWhite_00_EYE"),
        "iris": shoes.picture("EyeIris_00_EYE"),
        "light": plain.picture("EyeHighlight_00_EYE"),
        "line": ramp(shoes.picture("FaceEyeline_00_FACE"), [(46, 24, 20), (96, 56, 40)]),
        "lash": ramp(shoes.picture("FaceEyelash_00_FACE"), [(46, 24, 20), (96, 56, 40)]),
        "brow": ramp(shoes.picture("FaceBrow_00_FACE"), [(128, 84, 48), (178, 126, 74)]),
        "mouth": plain.picture("FaceMouth_00_FACE"),
    }


def atlas(all_pictures):
    out = Image.new("RGBA", (ATLAS, ATLAS), (0, 0, 0, 0))
    for name, (x, y, w, h) in PLACES.items():
        p = np.asarray(all_pictures[name], float)
        # Clear parts take the colour beside them, so that no dark edge shows when it is drawn small.
        alpha = p[..., 3:] / 255
        if alpha.min() < 1 and name != "skin":
            blur = Image.fromarray((p[..., :3] * alpha).astype("u1")).resize((16, 16), Image.BOX).resize(p.shape[1::-1], Image.BICUBIC)
            weight = Image.fromarray((alpha[..., 0] * 255).astype("u1")).resize((16, 16), Image.BOX).resize(p.shape[1::-1], Image.BICUBIC)
            near = np.asarray(blur, float) / (np.asarray(weight, float)[..., None] / 255 + 1e-3)
            p = np.concatenate([np.where(alpha > 0.02, p[..., :3], near.clip(0, 255)), p[..., 3:]], -1)
        out.paste(Image.fromarray(p.astype("u1")).resize((w, h), Image.LANCZOS), (x, y))
    return out


# ── her shape ───────────────────────────────────────────────────────────────

# What a point is made of, for the shader (her.glsl.js).
SKIN, HAIR, SHOE, FACE, EYE, DRAWN = range(6)
LOOK = {  # by the end of VRoid's material name: picture, kind, how far in front it is drawn
    "Face_00_SKIN": ("face", FACE), "FaceMouth_00_FACE": ("mouth", EYE), "EyeWhite_00_EYE": ("white", EYE), "EyeIris_00_EYE": ("iris", EYE),
    "EyeHighlight_00_EYE": ("light", DRAWN), "FaceEyeline_00_FACE": ("line", DRAWN), "FaceEyelash_00_FACE": ("lash", DRAWN), "FaceBrow_00_FACE": ("brow", DRAWN),
    "Body_00_SKIN": ("skin", SKIN), "HairBack_00_HAIR": ("scalp", HAIR), "HAIR_01": ("hair", HAIR), "HAIR_02": ("hair", HAIR), "Shoes_01_CLOTH": ("shoe", SHOE),
}
ORDER = ["skin", "shoe", "face", "mouth", "white", "iris", "scalp", "hair", "brow", "line", "lash", "light"]
SOLID = ORDER.index("brow")  # from here on they are painted over the rest
SMILE = {"MTH_Fun": 0.45, "BRW_Fun": 0.3, "EYE_Joy": 0.08}
WAIST = 1.075  # where the skirt begins
FACE = [1.502, 1.4815]  # how high her cheeks and her lips are, for the colour the shader gives them
SOLE = 0.045  # the shoes' platform, as it was; it is made thinner
THIN = 0.35
ANKLE, HIP, LONGER, HEAD = 0.12, 0.91, 0.055, 0.9


def smaller_eyes(p, eyes):
    """Large eyes are a style of their own. Hers are nearer to a grown woman's."""
    p = p.copy()
    for c in eyes:
        off = p - c
        near = np.exp(-(((off[:, 0] / 0.034) ** 2 + (off[:, 1] / 0.03) ** 2) ** 2))
        p[:, 0] -= off[:, 0] * 0.06 * near
        p[:, 1] -= off[:, 1] * 0.17 * near
    return p


def build():
    her, shoes, plain = Vrm("AvatarSample_F"), Vrm("AvatarSample_G"), Vrm("HairSample_Female")
    bones = skeleton(her)
    spot = {b[0]: b[2] for b in bones}
    index = {b[0]: i for i, b in enumerate(bones)}
    parts = {n: [] for n in ORDER}

    def add(piece, place=None, weights=None, normal=None, blink=None):
        material, p, n, uv, names, w, tri, _ = piece
        look, kind = next(v for k, v in LOOK.items() if material.endswith(k))
        p = p if place is None else place
        n = n if normal is None else normal
        w = carried(p, names, w, bones) if weights is None else weights
        used = np.unique(tri)
        new = np.full(len(p), -1)
        new[used] = np.arange(len(used))
        parts[look].append((p[used], n[used], uv[used], w[used], np.full(len(used), kind), (blink if blink is not None else np.zeros_like(p))[used], new[tri]))

    eyes = [her.joints[f"J_Adj_{s}_FaceEye"] * [1, 1, 0] + [0, 0, 0.05] for s in "LR"]
    for piece in her.pieces("Face"):
        if piece[0].endswith("EyeExtra_01_EYE"):
            continue
        p, morphs = piece[1], piece[7]
        p = p + sum(morphs[m] * a for m, a in SMILE.items())
        shut = p + morphs["EYE_Close"] * 0.92
        small = smaller_eyes(p, eyes)
        add(piece, small, blink=smaller_eyes(shut, eyes) - small)
    for piece in her.pieces("Body"):
        if piece[0].endswith(("Body_00_SKIN", "HairBack_00_HAIR")):
            add(piece)
    for piece in shoes.pieces("Body"):
        if piece[0].endswith("Shoes_01_CLOTH"):
            p = piece[1].copy()
            for s, side in (("L", 1), ("R", -1)):
                on = p[:, 0] * side > 0
                p[on] += spot[f"foot.{s}"] - shoes.joints[f"J_Bip_{s}_Foot"]
            add(piece, p)

    # Her fringe and the hair on her head.
    for piece in her.pieces("Hair"):
        lock = piece[1][np.unique(piece[6])]
        loose = lock[:, 1].min() > 1.66  # two that stick up
        if not piece[0].endswith("HAIR_03") and not loose:
            add(piece, combed(piece[1]))
    # A ponytail: one of another character's two, moved to the middle and made longer.
    root = np.array([0.075, 1.6, -0.03])
    for piece in plain.pieces("Hair"):
        _, p, n, _, _, _, tri, _ = piece
        lock = p[np.unique(tri)]
        if lock[:, 0].max() < 0.13 or lock[:, 1].min() > 1.45:
            continue
        # It left sideways; it is to leave backwards.
        q, m = p - root, n
        q = np.stack([-q[:, 2] - 0.02, q[:, 1], -q[:, 0]], 1)
        m = np.stack([-m[:, 2], m[:, 1], -m[:, 0]], 1)
        down = np.clip(-q[:, 1] / 0.28, 0, 1.1)
        q[:, 1] = np.where(q[:, 1] < 0, q[:, 1] * TAIL_LONG / 0.28, q[:, 1])
        q[:, 0] *= 1.15
        w = np.zeros((len(p), len(bones)))
        along = down * TAIL - 0.5
        for k in range(TAIL):
            w[:, index[f"tail{k + 1}"]] = np.clip(1 - np.abs(np.clip(along, 0, TAIL - 1) - k), 0, 1)
        turned = (*piece[:6], tri[:, ::-1], piece[7])  # seen in a mirror, so its faces turn round
        add(turned, q + TIE, w / w.sum(1, keepdims=True), m)
    return bones, parts, pictures(her, shoes, plain)


def ease(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def combed(p):
    """The hair at the back lies close to her head, gathered to where it is tied."""
    p = p.copy()
    back = ease(-p[:, 2], -0.005, 0.045)
    under = ease(1.63 - p[:, 1], 0, 0.1)
    slim = 1 - back * (0.2 * under + 0.3 * ease(1.55 - p[:, 1], 0, 0.06))
    p[:, 0] *= slim
    p[:, 2] = -0.02 + (p[:, 2] + 0.02) * slim
    low = p[:, 1] < 1.52
    p[:, 1] = np.where(low, p[:, 1] + (1.52 - p[:, 1]) * 0.6 * back, p[:, 1])
    p[:, 0] *= 1 - 0.07 * ease(np.abs(p[:, 0]), 0.06, 0.11)
    return p


# ── her dress ───────────────────────────────────────────────────────────────

def dressed(p):
    """More than 0 where the top of her dress is, in metres from its edge. The skirt is dress.js.
    The same lines are in her.glsl.js, which draws the edge itself: change both."""
    side, y, z = np.abs(p[:, 0]), p[:, 1] - (HIP - ANKLE) * LONGER, p[:, 2]
    front = ease(z, -0.02, 0.02)
    top = (1.222 + 0.012 * ease(side, 0.03, 0.1)) * (1 - front) + (1.262 + 0.016 * ease(side, 0.02, 0.07) - 0.05 * ease(side, 0.1, 0.13)) * front
    body = top - y
    strap = np.minimum(0.0085 - np.abs(side - (0.082 - 0.12 * np.maximum(0, y - 1.27))), y - 1.2)
    return np.minimum(np.maximum(body, strap), y - 0.74)


def smooth_under(p, tri, cloth, times=30):
    """Cloth spans the hollows of a body, so under it hers is made smoother, but not thinner:
    every step in is followed by one out."""
    keys, same = np.unique(p.round(5), axis=0, return_inverse=True)
    same = same.ravel()
    pairs = np.unique(np.sort(np.concatenate([same[tri[:, [0, 1]]], same[tri[:, [1, 2]]], same[tri[:, [2, 0]]]]), axis=1), axis=0)
    pairs = np.concatenate([pairs, pairs[:, ::-1]])
    v, amount = keys.astype(float), np.zeros(len(keys))
    np.maximum.at(amount, same, cloth)
    count = np.bincount(pairs[:, 0], minlength=len(v)).clip(1)
    for step in [0.55, -0.565] * times:
        mean = np.stack([np.bincount(pairs[:, 0], v[pairs[:, 1], k], len(v)) for k in range(3)], 1) / count[:, None]
        v += (mean - v) * amount[:, None] * step
    flat = np.cross(v[same[tri[:, 1]]] - v[same[tri[:, 0]]], v[same[tri[:, 2]]] - v[same[tri[:, 0]]])
    normal = np.zeros_like(v)
    for k in range(3):
        np.add.at(normal, same[tri[:, k]], flat)
    normal /= np.linalg.norm(normal, axis=1, keepdims=True).clip(1e-12)
    return v[same], normal[same]


def dress(picture, p, uv, trunk, tri):
    """Paints her dress into the picture of her skin. Clear means cloth: the window dyes it."""
    a = np.asarray(picture.resize(PLACES["skin"][2:], Image.LANCZOS)).copy()
    h, w = a.shape[:2]
    far = np.full((h, w), -9.0)
    q = uv * [w, h] - 0.5
    for t in tri[(np.where(trunk > 0.05, dressed(p), -1)[tri].max(1) > -0.08)]:
        x, y = q[t].T
        x0, x1, y0, y1 = int(x.min()) - 1, int(x.max()) + 2, int(y.min()) - 1, int(y.max()) + 2
        gy, gx = np.mgrid[max(0, y0) : min(h, y1 + 1), max(0, x0) : min(w, x1 + 1)]
        d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(d) < 1e-9 or not gx.size:
            continue
        l0 = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / d
        l1 = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / d
        l = np.stack([l0, l1, 1 - l0 - l1], -1)
        tall = abs(d) / max(np.hypot(x - np.roll(x, 1), y - np.roll(y, 1)).max(), 1e-6)
        near = l.min(-1) * tall > -1.5  # and a pixel and a half around it
        at = dressed((l[near] @ p[t]).reshape(-1, 3)) if near.any() else []
        at = np.minimum(at, (l[near] @ trunk[t] - 0.45) * 0.08)  # never on her arms
        far[gy[near], gx[near]] = np.maximum(far[gy[near], gx[near]], at)
    # A little smaller than the dress, so that at its edge there is always skin to draw.
    cloth = np.clip((far - 0.004) / 0.0016, 0, 1)[..., None]
    a[..., 3] = (255 * (1 - cloth[..., 0])).astype("u1")
    return Image.fromarray(a)


def grown(p, head):
    """From a drawing's proportions to a grown woman's: thin soles, longer legs, a smaller head."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    y = np.where(y < SOLE, y * THIN, y - SOLE * (1 - THIN))
    y = np.where(y < HIP, y + (y - ANKLE).clip(0) * LONGER, y + (HIP - ANKLE) * LONGER)
    base = head[1] - SOLE * (1 - THIN) + (HIP - ANKLE) * LONGER
    part = ease(y, base - 0.045, base + 0.01)  # her neck passes from one size to the other
    size = 1 - (1 - HEAD) * part
    return np.stack([head[0] + (x - head[0]) * size, np.where(y > base - 0.045, base + (y - base) * size, y), head[2] + (z - head[2]) * size], -1)


def thick(p, y, reach=0.02):
    """How wide and deep she is at a height: (half as wide, front, back)."""
    q = p[np.abs(p[:, 1] - y) < reach]
    return np.abs(q[:, 0]).max(), q[:, 2].max(), q[:, 2].min()


def solid(trunk, bones):
    """What her arms may not go through: lying capsules, one over the other, as [bone, from, to, radius, radius].
    Below her waist they are as wide as the skirt."""
    spot = {b[0]: b[2] for b in bones}
    out = []
    hip = spot["thigh.L"][1] + 0.02
    for y in np.arange(0.78, spot["neck"][1] - 0.03, 0.055):
        wide, front, back = thick(trunk, max(y, hip))
        skirt = 0.36 * max(0, WAIST - y)
        r = (front - back) / 2 + skirt
        x = max(0.001, min(wide, 0.15) + skirt - r)
        z = (front + back) / 2
        bone = "chest" if y > spot["chest"][1] else "spine" if y > spot["spine"][1] else "back" if y > spot["back"][1] else "hips"
        out.append([bone, [-x, y, z], [x, y, z], r, r])
    out.append(["head", [0, spot["head"][1] + 0.06, 0.0], [0, spot["head"][1] + 0.13, 0.0], 0.115, 0.115])
    return [[b, *[[round(float(v), 4) for v in p] for p in (a, c)], round(float(r), 4), round(float(s), 4)] for b, a, c, r, s in out]


def main(out):
    bones, parts, drawn = build()
    throat = next(at for n, _, at in bones if n == "head")
    bones = [(n, p, grown(at, throat)) for n, p, at in bones]
    index = {b[0]: i for i, b in enumerate(bones)}
    # The top of her dress.
    limbs = [i for n, i in index.items() if n.split(".")[0] in ("arm", "arm2", "fore", "fore2", "hand", "shin", "foot", "toe", "head", "neck2") or n.startswith(("finger", "tail"))]
    body, start = [], 0
    for p, n, uv, w, kind, blink, tri in parts["skin"]:
        body.append((grown(p, throat), n, uv, w, kind, blink, tri + start))
        start += len(p)
    p, n, uv, w, kind, blink, tri = (np.concatenate(x) for x in zip(*body))
    trunk = 1 - w[:, limbs].sum(1)
    cloth = np.where(trunk > 0.35, ease(dressed(p), 0.004, 0.03), 0)[:, None]
    p, n = smooth_under(p, tri, cloth[:, 0])
    # The bodice is lit as one round shape: two tones would draw every bump under it.
    round_ = np.stack([p[:, 0] / 0.13**2, np.zeros(len(p)), (p[:, 2] + 0.01) / 0.1**2], 1)
    n = n * (1 - 0.85 * cloth) + 0.85 * cloth * round_ / np.linalg.norm(round_, axis=1, keepdims=True).clip(1e-9)
    drawn["skin"] = dress(drawn["skin"], p, uv, trunk, tri)
    parts["skin"] = [(p, n, uv, w, kind, blink, tri)]
    parts = {k: v if k == "skin" else [(grown(q[0], throat), *q[1:4], q[4], q[5] * HEAD, q[6]) for q in v] for k, v in parts.items()}

    P, N, UV, B, W, K, BL, T, sizes, start = [], [], [], [], [], [], [], [], {}, 0
    for name in ORDER:
        x, y, w, h = PLACES[name]
        sizes[name] = [sum(len(t) for t in T) * 3, 0]
        for p, n, uv, weight, kind, blink, tri in parts[name]:
            P.append(p)
            N.append(n / np.linalg.norm(n, axis=1, keepdims=True).clip(1e-9))
            # Half a pixel from the edge of its place in the picture.
            inside = np.clip(uv, 0.5 / np.array([w, h]), 1 - 0.5 / np.array([w, h]))
            UV.append((np.array([x, y]) + inside * [w, h]) / ATLAS)
            top = np.argsort(-weight, axis=1)[:, :4]
            part = np.take_along_axis(weight, top, 1)
            B.append(top)
            W.append(part / part.sum(1, keepdims=True))
            K.append(kind)
            BL.append(blink)
            T.append(tri + start)
            start += len(p)
        sizes[name][1] = sum(len(t) for t in T) * 3 - sizes[name][0]
    P, N, UV, B, W, K, BL, T = (np.concatenate(a) for a in (P, N, UV, B, W, K, BL, T))
    trunk = np.where(K == SKIN, 1 - np.where(np.isin(B, limbs), W, 0).sum(1), 0)
    head = {
        "count": len(P),
        "bones": [{"name": n, "parent": index.get(p, -1), "at": [round(float(c), 5) for c in at]} for n, p, at in bones],
        "parts": {"solid": [0, sizes[ORDER[SOLID]][0]], "drawn": [sizes[ORDER[SOLID]][0], len(T) * 3 - sizes[ORDER[SOLID]][0]]},
        "waist": WAIST,
        "face": FACE,
        "lift": round((HIP - ANKLE) * LONGER, 5),
        "round": solid(P[(K == SKIN) & (trunk > 0.5)], bones),
    }
    blob = [
        P.astype("<f4").tobytes(),
        np.concatenate([np.round(N * 127), K[:, None]], 1).astype("i1").tobytes(),
        np.round(UV * 65535).astype("<u2").tobytes(),
        B.astype("u1").tobytes(),
        np.round(W * 255).astype("u1").tobytes(),
        np.round(np.concatenate([BL / 0.05, trunk[:, None]], 1).clip(-1, 1) * 32767).astype("<i2").tobytes(),
        T.astype("<u2").tobytes(),
    ]
    text = json.dumps(head, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    open(f"{out}/body.bin", "wb").write(struct.pack("<I", len(text)) + text + b"".join(blob))
    atlas(drawn).save(f"{out}/her.webp", quality=90, method=6)
    print(len(P), "points", len(T), "triangles", len(bones), "bones", "height", round(float(P[:, 1].max()), 3), "floor", round(float(P[:, 1].min()), 4), sizes)
    return P, N, UV, T, atlas(drawn), sizes


if __name__ == "__main__":
    main(sys.argv[1])
