"""Materials for scene.py. Every one also writes the object's `cls` to the pass "mask"."""
import os

import bpy

ASSETS = os.path.expanduser("~/.cache/aura-blender/assets")


class Nodes:
    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.tree = self.mat.node_tree
        self.tree.nodes.clear()
        self.out = self.new("ShaderNodeOutputMaterial")
        aov = self.new("ShaderNodeOutputAOV")
        aov.aov_name = "mask"
        self.link(self.new("ShaderNodeAttribute", attribute_type="OBJECT", attribute_name="cls").outputs["Vector"], aov.inputs["Color"])

    def new(self, kind, **props):
        node = self.tree.nodes.new(kind)
        for key, value in props.items():
            setattr(node, key, value)
        return node

    def link(self, a, b):
        self.tree.links.new(a, b)

    def put(self, socket, value):
        """A socket fed by another socket, or set to a plain value."""
        if isinstance(value, bpy.types.NodeSocket):
            self.link(value, socket)
        elif isinstance(value, (tuple, list)) and len(value) == 3 and socket.type == "RGBA":
            socket.default_value = (*value, 1)
        else:
            socket.default_value = value

    def attribute(self, name, output="Vector"):
        return self.new("ShaderNodeAttribute", attribute_name=name).outputs[output]

    def image(self, path, uv=None, scale=(1, 1), turn=0.0, data=False):
        tex = self.new("ShaderNodeTexImage", interpolation="Cubic")
        tex.image = bpy.data.images.load(path, check_existing=True)
        if data:
            tex.image.colorspace_settings.name = "Non-Color"
        mapping = self.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (scale[0], scale[1], 1)
        mapping.inputs["Rotation"].default_value[2] = turn
        self.link(uv or self.new("ShaderNodeUVMap").outputs[0], mapping.inputs[0])
        self.link(mapping.outputs[0], tex.inputs[0])
        return tex.outputs[0]

    def mix(self, a, b, fac=1.0, kind="MIX"):
        node = self.new("ShaderNodeMix", data_type="RGBA", blend_type=kind)
        self.put(node.inputs[0], fac)
        self.put(node.inputs[6], a)
        self.put(node.inputs[7], b)
        return node.outputs[2]

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        node = self.new("ShaderNodeMath", operation=op, use_clamp=clamp)
        for socket, value in zip(node.inputs, (a, b, c)):
            self.put(socket, value)
        return node.outputs[0]

    def noise(self, scale, detail=4.0, uv=None, out="Fac"):
        node = self.new("ShaderNodeTexNoise")
        node.inputs["Scale"].default_value = scale
        node.inputs["Detail"].default_value = detail
        self.link(uv or self.new("ShaderNodeTexCoord").outputs["Object"], node.inputs["Vector"])
        return node.outputs[out]

    def tone(self, color, hue=0.5, sat=1.0, val=1.0):
        node = self.new("ShaderNodeHueSaturation")
        node.inputs["Hue"].default_value = hue
        self.put(node.inputs["Saturation"], sat)
        self.put(node.inputs["Value"], val)
        self.put(node.inputs["Color"], color)
        return node.outputs[0]

    def surface(self, color, rough=0.6, normal=None, **inputs):
        bsdf = self.new("ShaderNodeBsdfPrincipled")
        self.put(bsdf.inputs["Base Color"], color)
        self.put(bsdf.inputs["Roughness"], rough)
        if normal:
            self.link(normal, bsdf.inputs["Normal"])
        for key, value in inputs.items():
            self.put(bsdf.inputs[key.replace("_", " ")], value)
        self.link(bsdf.outputs[0], self.out.inputs[0])
        return self.mat

    def normal_map(self, color, strength=1.0):
        node = self.new("ShaderNodeNormalMap")
        node.inputs["Strength"].default_value = strength
        self.link(color, node.inputs["Color"])
        return node.outputs[0]

    def bump(self, height, distance, strength=1.0, normal=None):
        node = self.new("ShaderNodeBump")
        node.inputs["Distance"].default_value = distance
        node.inputs["Strength"].default_value = strength
        self.link(height, node.inputs["Height"])
        if normal:
            self.link(normal, node.inputs["Normal"])
        return node.outputs[0]


def scan(n, name, **at):
    """The colour, roughness and normal of a photographed surface."""
    d = f"{ASSETS}/{name}/"
    return n.image(d + "Diffuse.jpg", **at), n.image(d + "Rough.jpg", data=True, **at), n.image(d + "nor_gl.jpg", data=True, **at)


def brick():
    n = Nodes("brick")
    color, rough, bumps = scan(n, "red_brick_03")
    color = n.mix(color, n.attribute("tint"), 1.0, "MULTIPLY")
    soot = n.math("MULTIPLY", n.attribute("soot", "Fac"), n.math("ADD", 0.78, n.math("MULTIPLY", n.noise(9.0), 0.5)), clamp=True)
    color = n.mix(n.tone(color, sat=0.84), (0.010, 0.0085, 0.0075), n.math("MULTIPLY", soot, 0.95))
    return n.surface(color, n.math("ADD", n.math("MULTIPLY", rough, 0.75), 0.2, clamp=True), n.normal_map(bumps, 0.9))


def wood(name, look, scale, turn=0.0, tint=(1, 1, 1), val=1.0, sat=1.0, rough=(0.8, 0.15), bump=1.0, extra=None, **inputs):
    n = Nodes(name)
    color, r, bumps = scan(n, look, scale=scale, turn=turn)
    color = n.mix(n.tone(color, sat=sat, val=val), tint, 1.0, "MULTIPLY")
    if extra:
        color = n.mix(color, n.attribute(extra), 1.0, "MULTIPLY")
    return n.surface(color, n.math("ADD", n.math("MULTIPLY", r, rough[0]), rough[1], clamp=True), n.normal_map(bumps, bump), **inputs)


def painted(name, rough=0.8, fine=None, **inputs):
    """Coloured point by point, by the geometry itself."""
    n = Nodes(name)
    normal = n.bump(n.noise(fine[0], 6.0), fine[1]) if fine else None
    return n.surface(n.attribute("paint"), rough, normal, **inputs)


def log_side():
    """Bark where the log is round, torn wood where it was split, and char over both."""
    n = Nodes("log side")
    bark, _, bark_bumps = scan(n, "pine_bark", scale=(3.0, 3.0))
    split, _, split_bumps = scan(n, "rough_wood", scale=(2.2, 2.2))
    fac = n.attribute("bark", "Fac")
    split = n.mix(n.tone(split, sat=1.5, val=1.5), (0.95, 0.66, 0.40), 1.0, "MULTIPLY")
    color = n.mix(n.mix(split, n.tone(bark, sat=0.9, val=0.95), fac), n.attribute("paint"), 1.0, "MULTIPLY")
    char = n.attribute("char", "Fac")
    color = n.mix(color, n.attribute("cinder"), char)
    bumps = n.mix(split_bumps, bark_bumps, fac)
    normal = n.bump(n.noise(140.0, 6.0), 0.0022, 0.8, n.normal_map(bumps, 1.0))
    return n.surface(color, n.math("SUBTRACT", 0.92, n.math("MULTIPLY", char, 0.25)), normal)


def plain(name, color, rough=0.5, fine=None, **inputs):
    n = Nodes(name)
    normal = n.bump(n.noise(fine[0], 6.0), fine[1]) if fine else None
    return n.surface(color, rough, normal, **inputs)


def stone():
    n = Nodes("stone")
    color, _, bumps = scan(n, "rock_surface", scale=(1.6, 1.6))
    color = n.mix(n.tone(color, sat=0.45, val=0.62), (0.95, 0.97, 1.0), 1.0, "MULTIPLY")
    color = n.mix(color, (0.015, 0.013, 0.012), n.attribute("soot", "Fac"))
    worn = n.math("ADD", 0.34, n.math("MULTIPLY", n.noise(7.0), 0.42))
    return n.surface(color, worn, n.normal_map(bumps, 0.7))


def plaster():
    n = Nodes("plaster")
    color, _, bumps = scan(n, "white_plaster_rough_01", scale=(0.7, 0.7))
    color = n.mix(n.tone(color, sat=0.4, val=0.75), (1.0, 0.95, 0.87), 1.0, "MULTIPLY")
    return n.surface(color, 0.9, n.normal_map(bumps, 0.8))


def glow(name, strength):
    n = Nodes(name)
    e = n.new("ShaderNodeEmission")
    e.inputs["Strength"].default_value = strength
    n.link(e.outputs[0], n.out.inputs[0])
    return n.mat


def wax():
    n = Nodes("wax")
    return n.surface((0.82, 0.70, 0.52), 0.42, n.bump(n.noise(55.0, 3.0), 0.0006),
                     Subsurface_Weight=0.85, Subsurface_Radius=(0.030, 0.014, 0.006), Subsurface_Scale=0.9, Coat_Weight=0.12)
