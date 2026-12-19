"""Turns the rendered layers (read.py's .npz files) into the pictures the window loads.
usage: python3 -I pack.py RENDERS_DIR ../../src/looks/styles/fireplace/room

Light is stored as (x·s / (1 + x·s)) ^ (1 / 2.2), so eight bits hold both the dark wall and
a bulb. The s of each layer is also in room.glsl.js."""
import os
import sys

import numpy as np
from PIL import Image

SCALE = {"fireL": 4.0, "fireR": 4.0, "candles": 14.0, "fairy": 1.0, "night": 8.0}
CELLS = ["fireL", "fireR", "candles", "fairy", "night", "mask"]
QUALITY = {"fireL": 84, "fireR": 84, "candles": 84, "fairy": 86, "night": 80, "mask": 90}
source, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)


def load(name):
    return {k: v for k, v in np.load(f"{source}/{name}.npz").items()}


def squeeze(x, layer):
    x = np.maximum(x[..., :3], 0) * SCALE[layer]
    return (x / (1 + x)) ** (1 / 2.2)


def blur(a, r):
    k = np.exp(-0.5 * (np.arange(-3 * int(r + 1), 3 * int(r + 1) + 1) / r) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        a = np.apply_along_axis(lambda v: np.convolve(v, k, "same"), axis, a)
    return a


def glare(x):
    """The lens's soft halo round the little lights, which are too small to bloom live."""
    spill = np.maximum(x[..., :3] - 1.2, 0)
    return x[..., :3] + 0.45 * blur(spill, 2.0) + 0.35 * blur(spill, 6.0)


def picture(data, layer):
    if layer == "mask":
        return np.clip(data["mask"][..., :3], 0, 1)
    return squeeze(glare(data[layer]) if layer == "candles" else data[layer], layer)


def save(a, name, quality):
    image = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    path = f"{out}/{name}.webp"
    image.save(path, quality=quality, method=6)
    print(f"{name:14} {image.width}x{image.height} {os.path.getsize(path) / 1024:.0f} KB")


room = load("room")
for layer in CELLS:
    save(picture(room, layer), layer, QUALITY[layer])

# What else can hang over the mantel: its six pictures side by side in one, 3 × 2.
for name in ("tall", "wreath"):
    part = load(name)
    cells = [picture(part, layer) for layer in CELLS]
    save(np.concatenate([np.concatenate(cells[:3], 1), np.concatenate(cells[3:], 1)]), name, 88)

# The candles: one row each, with the fire, its own flame, the bulbs, the night, its shape.
rows = []
for name in ("candleL", "candleR"):
    part = load(name)
    alpha = np.repeat(part["alpha"][..., :1], 3, 2)
    lit = [squeeze(part["fireL"] + part["fireR"], "fireL")] + [squeeze(part[k], k) for k in ("candles", "fairy", "night")]
    rows.append(np.concatenate(lit + [alpha], 1))
save(np.concatenate(rows), "candle", 92)
