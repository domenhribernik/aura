"""Reads VRoid's open characters: a VRM file is a glTF file with a skeleton that has fixed names."""
import io
import json
import os
import struct

import numpy as np
from PIL import Image

VROID = os.path.expanduser("~/.cache/aura-dancer/vroid")
KIND = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
ROUND = np.array([-1, 1, -1])  # they look away from us; ours looks at us


class Vrm:
    def __init__(self, name):
        b = open(f"{VROID}/{name}.vrm", "rb").read()
        n = struct.unpack("<I", b[12:16])[0]
        self.g, self.bin = json.loads(b[20 : 20 + n]), b[28 + n :]
        self.nodes = self.g["nodes"]
        up = {c: i for i, x in enumerate(self.nodes) for c in x.get("children", [])}
        place = {}

        def at(i):
            if i not in place:
                place[i] = np.array(self.nodes[i].get("translation", [0, 0, 0]), float) + (at(up[i]) if i in up else 0)
            return place[i]

        self.joints = {x["name"]: at(i) * ROUND for i, x in enumerate(self.nodes)}

    def numbers(self, i):
        a = self.g["accessors"][i]
        v = self.g["bufferViews"][a["bufferView"]]
        k = WIDE[a["type"]]
        start = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        r = np.frombuffer(self.bin, KIND[a["componentType"]], a["count"] * k, start)
        return r.reshape(-1, k) if k > 1 else r

    def picture(self, material):
        """The picture of a material, in its own colour."""
        m = next(m for m in self.g["materials"] if m["name"].endswith(material))["pbrMetallicRoughness"]
        v = self.g["bufferViews"][self.g["images"][self.g["textures"][m["baseColorTexture"]["index"]]["source"]]["bufferView"]]
        start = v.get("byteOffset", 0)
        return Image.open(io.BytesIO(self.bin[start : start + v["byteLength"]])).convert("RGBA")

    def pieces(self, mesh):
        """[(material, place, normal, uv, joint names, weights, triangles, { morph: by how much })]"""
        m = next(m for m in self.g["meshes"] if m["name"].startswith(mesh))
        node = next(x for x in self.nodes if x.get("mesh") is not None and self.g["meshes"][x["mesh"]] is m)
        names = np.array([self.nodes[j]["name"] for j in self.g["skins"][node["skin"]]["joints"]])
        out = []
        for p in m["primitives"]:
            a = p["attributes"]
            labels = (p.get("extras") or m.get("extras") or {}).get("targetNames", [])
            morphs = {n.split("Fcl_")[-1]: self.numbers(t["POSITION"]) * ROUND for n, t in zip(labels, p.get("targets", []))}
            out.append((
                self.g["materials"][p["material"]]["name"],
                self.numbers(a["POSITION"]) * ROUND,
                self.numbers(a["NORMAL"]) * ROUND,
                self.numbers(a["TEXCOORD_0"]),
                names[self.numbers(a["JOINTS_0"]).astype(int)],
                self.numbers(a["WEIGHTS_0"]),
                self.numbers(p["indices"]).reshape(-1, 3).astype(int),
                morphs,
            ))
        return out
