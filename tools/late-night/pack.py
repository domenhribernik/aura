"""Turns the rendered layers (../fireplace/read.py's .npz files) into the pictures the window loads.
usage: python3 -I pack.py RENDERS_DIR ../../src/looks/styles/late-night/room

Light is stored as (x·s / (1 + x·s)) ^ (1 / 2.2), so eight bits hold both the dark room and
the bulb. The s of each layer is also in room.glsl.js."""
import os
import sys

import numpy as np
from PIL import Image

SCALE = {"screen": 8.0, "lamp": 2.0, "night": 6.0}
source, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)


def squeeze(x, s):
    x = np.maximum(x, 0) * s
    return (x / (1 + x)) ** (1 / 2.2)


def blur(a, r):
    k = np.exp(-0.5 * (np.arange(-3 * int(r + 1), 3 * int(r + 1) + 1) / r) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        a = np.apply_along_axis(lambda v: np.convolve(v, k, "same"), axis, a)
    return a


def glare(x, over, dense):
    """The lens's soft halo round what is brighter than the rest."""
    spill = np.minimum(np.maximum(x - over, 0), 3)
    return x + 0.10 * blur(spill, 0.006 * dense) + 0.05 * blur(spill, 0.03 * dense)


def shade(x):
    """Inside the lamp it is sixty times as bright as on the desk: brought closer, as film would."""
    return np.where(x > 1, 1 + np.log(np.maximum(x, 1)), x)


def save(a, name, quality):
    image = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    path = f"{out}/{name}.webp"
    image.save(path, quality=quality, method=6, use_sharp_yuv=True)
    print(f"{name:14} {image.width}x{image.height} {os.path.getsize(path) / 1024:.0f} KB")


for room, wide in (("wide", 2.5), ("tall", 1.2)):
    if not os.path.exists(f"{source}/{room}.npz"):
        continue
    layers = {k: v[..., :3] for k, v in np.load(f"{source}/{room}.npz").items()}
    dense = layers["lamp"].shape[1] / wide
    for name in ("scrL", "scrC", "scrR"):
        save(squeeze(layers[name], SCALE["screen"]), f"{room}-{name}", 86)
    save(squeeze(glare(shade(layers["lamp"]), 0.8, dense), SCALE["lamp"]), f"{room}-lamp", 88)
    save(squeeze(glare(layers["night"], 0.25, dense), SCALE["night"]), f"{room}-night", 90)
