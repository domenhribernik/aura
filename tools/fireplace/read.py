"""Unpacks a layered EXR from scene.py into OUT.npz, which plain Python can read.
blender -b --factory-startup -P read.py -- IN.exr OUT.npz"""
import sys

import numpy as np
import OpenImageIO as oiio

source, out = sys.argv[sys.argv.index("--") + 1 :]
layers = {}
picture = oiio.ImageInput.open(source)
part = 0
while picture.seek_subimage(part, 0):
    spec = picture.spec()
    pixels = np.asarray(picture.read_image(part, 0, 0, spec.nchannels, oiio.FLOAT)).reshape(spec.height, spec.width, spec.nchannels)
    for i, channel in enumerate(spec.channelnames):
        name, letter = channel.rsplit(".", 1)
        layers.setdefault(name.split(".")[0], {})[letter] = pixels[..., i]
    part += 1
np.savez(out, **{k: np.stack([v[c] for c in "RGBA" if c in v] or list(v.values()), -1).astype(np.float32) for k, v in layers.items()})
