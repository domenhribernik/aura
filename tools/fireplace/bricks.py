"""Finds every whole brick in a photographed wall (Poly Haven red_brick_03), so scene.py
can give each modelled brick the face of a real one.
usage: python3 -I bricks.py ASSETS_DIR OUT.json"""
import json
import sys

import numpy as np
from PIL import Image

ROWS = 14
SIZE = 1024

assets, out = sys.argv[1:3]
height = np.asarray(Image.open(f"{assets}/red_brick_03/Displacement.png").convert("RGB").resize((SIZE, SIZE)))[..., 0] / 255.0


def lows(line, least, gap):
    """Places where the line dips, deepest first, at least `gap` apart."""
    found = []
    for i in np.argsort(line):
        if line[i] > least:
            break
        if all(abs(i - j) > gap for j in found):
            found.append(int(i))
    return sorted(found)


def smooth(a, n):
    return np.convolve(np.pad(a, n, mode="wrap"), np.ones(n) / n, "same")[n:-n]


rows = height.mean(1)
joints = lows(rows - smooth(rows, SIZE // ROWS), -0.04, SIZE / ROWS * 0.7)
bricks = []
for top, bottom in zip(joints, joints[1:]):
    inside = height[top + 12 : bottom - 12].mean(0)
    heads = lows(smooth(inside, 5) - smooth(inside, 90), -0.05, 90)
    for left, right in zip(heads, heads[1:]):
        if 140 < right - left < 235:
            bricks.append([left / SIZE, 1 - bottom / SIZE, right / SIZE, 1 - top / SIZE])
json.dump(bricks, open(out, "w"))
print(len(joints), "joints,", len(bricks), "bricks")
