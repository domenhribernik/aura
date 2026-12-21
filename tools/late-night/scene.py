"""The desk at night, path-traced by Blender as separate layers of light.

Lengths are desk units, as in src/looks/styles/late-night/desk.js: x from the middle, y up
from the desk, z out of the screen toward you; 1 is the window's height in landscape.
Blender gets metres. Geometry and surfaces come from ../fireplace.

blender -b --factory-startup --disable-autoexec -P scene.py -- OUT.exr [options]
"""
import argparse
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../fireplace"))
import materials as M  # noqa: E402
from shapes import Build, ball, lathe, tube  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--dense", type=float, default=1024, help="pixels in a unit")
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--threads", type=int, default=12)
ap.add_argument("--screen", choices=["wide", "tall"], default="wide")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1 :])

# Also in desk.js.
U = 0.6  # metres in a unit
EYE, AWAY = 0.5, 1.5  # the camera's height and distance
FOOT = 0.125  # the screen's lower edge
LONG, SHORT = 1.08, 0.6075
WIDE = args.screen == "wide"
VIEW = (-1.25, -0.5, 1.25, 1.2) if WIDE else (-0.6, -0.4, 0.6, 1.55)
ACROSS, HIGH = (LONG, SHORT) if WIDE else (SHORT, LONG)
BEZEL = 0.011
GLASS = -0.52  # the window behind the desk
STOREY = 26.0  # metres down to the street

rng = np.random.default_rng(7)
scene = bpy.context.scene
for old in list(bpy.data.objects):
    bpy.data.objects.remove(old)


def at(x, y, z):
    return Vector((x * U, -z * U, y * U))


def link(name, mesh, group=None, seen=True):
    obj = bpy.data.objects.new(name, mesh)
    if group:
        obj.lightgroup = group
    obj.visible_camera = seen
    scene.collection.objects.link(obj)
    return obj


def box(name, low, high, material, round_=0.0, turn=0.0, segments=4):
    """From one corner to the other, in units, with rounded edges (metres)."""
    a, b = at(*low), at(*high)
    size = Vector([abs(p - q) for p, q in zip(a, b)])
    v = np.array([[i, j, k] for i in (-0.5, 0.5) for j in (-0.5, 0.5) for k in (-0.5, 0.5)]) * np.array(size)
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in v], [], f)
    mesh.materials.append(material)
    obj = link(name, mesh)
    obj.location = (a + b) / 2
    obj.rotation_euler[2] = turn
    if round_:
        m = obj.modifiers.new("round", "BEVEL")
        m.width, m.segments = round_, segments
        mesh.shade_smooth()
        obj.modifiers.new("even", "WEIGHTED_NORMAL")
    return obj


def light(name, group, strength, color=(1, 1, 1)):
    n = M.Nodes(name)
    e = n.new("ShaderNodeEmission")
    e.inputs["Strength"].default_value = strength
    e.inputs["Color"].default_value = (*color, 1)
    n.link(e.outputs[0], n.out.inputs[0])
    return n.mat


def bring(name, where, size=1.0, mirror=False, adjust=lambda name: Matrix()):
    """A Poly Haven model, standing at `where`. `adjust` may move single parts of it."""
    with bpy.data.libraries.load(f"{M.ASSETS}/{name}/{name}_2k.blend", link=False) as (src, dst):
        dst.objects = src.objects
    for o in dst.objects:
        scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    place = Matrix.Translation(at(*where)) @ Matrix.Diagonal((-size if mirror else size, size, size, 1))
    kept = [o for o in dst.objects if o.type == "MESH" and not o.name.startswith("wdg")]
    worlds = [(o, o.matrix_world.copy()) for o in kept]
    graph = bpy.context.evaluated_depsgraph_get()
    for o, world in worlds:
        mesh = bpy.data.meshes.new_from_object(o.evaluated_get(graph))
        link(o.name, mesh).matrix_world = place @ adjust(o.name) @ world
    for o in dst.objects:
        bpy.data.objects.remove(o)
    return place


# ── the desk and what is on it ──────────────────────────────────────────────
def desk():
    n = M.Nodes("walnut")
    color, rough, bumps = M.scan(n, "natural_walnut_veneer", scale=(1.7, 1.7))
    color = n.mix(n.tone(color, sat=0.95, val=0.8), (1.0, 0.93, 0.86), 1.0, "MULTIPLY")
    smear = n.math("MULTIPLY", n.noise(6.0), 0.16)  # wiped, not polished
    wood = n.surface(color, n.math("ADD", n.math("ADD", n.math("MULTIPLY", rough, 0.45), 0.10), smear, clamp=True), n.normal_map(bumps, 0.22))
    top = Build()
    x, z = np.meshgrid(np.linspace(-2.4, 2.4, 40), np.linspace(-0.45, 1.0, 20))
    pts = np.stack([x * U, -z * U, np.zeros_like(x)], -1)
    top.grid(pts, np.stack([x * U / 1.0 + 0.3, -z * U / 1.0 + 0.2], -1), flip=True)
    link("desk", top.mesh("desk", [wood], smooth=False))
    box("edge", (-2.4, -0.055, -0.45), (2.4, -0.0005, 1.0), M.plain("edge", (0.05, 0.028, 0.016), 0.5))


def monitor():
    shell = M.plain("shell", (0.018, 0.018, 0.020), 0.42, (900.0, 0.00004))
    metal = M.plain("stand", (0.10, 0.10, 0.11), 0.34, (1200.0, 0.00003), Metallic=1.0)
    panel = M.plain("panel", (0.004, 0.004, 0.005), 0.12)
    half = ACROSS / 2
    top = FOOT + HIGH
    box("back", (-half - BEZEL, FOOT - BEZEL, -0.055), (half + BEZEL, top + BEZEL, -0.004), shell, 0.004)
    # the lip round the panel
    for low, high in (
        ((-half - BEZEL, FOOT - BEZEL, -0.02), (half + BEZEL, FOOT, 0.003)),
        ((-half - BEZEL, top, -0.02), (half + BEZEL, top + BEZEL, 0.003)),
        ((-half - BEZEL, FOOT - BEZEL, -0.02), (-half, top + BEZEL, 0.003)),
        ((half, FOOT - BEZEL, -0.02), (half + BEZEL, top + BEZEL, 0.003)),
    ):
        box("lip", low, high, shell, 0.0012)
    box("panel", (-half, FOOT, -0.006), (half, top, -0.001), panel)
    box("neck", (-0.048, 0.004, -0.115), (0.048, FOOT + 0.3, -0.075), metal, 0.006)
    box("base", (-0.20, 0.0, -0.19), (0.20, 0.013, 0.085), metal, 0.0035)
    # What it shows, as light: three upright strips, each a layer.
    for i, name in enumerate(("scrL", "scrC", "scrR")):
        a, b = -half + ACROSS * i / 3, -half + ACROSS * (i + 1) / 3
        strip = bpy.data.meshes.new(name)
        strip.from_pydata([tuple(at(x, y, 0.0)) for x, y in ((a, FOOT), (b, FOOT), (b, top), (a, top))], [], [(0, 1, 2, 3)])
        strip.materials.append(light(name, name, 3.0))
        link(name, strip, name, seen=False)


ROWS = [  # key widths, back row first; None is a gap
    [1, 0.25, 1, 1, 1, 1, 0.25, 1, 1, 1, 1, 0.25, 1, 1, 1, 1, 0.25, 1],
    [1] * 13 + [2, 1],
    [1.5] + [1] * 12 + [1.5, 1],
    [1.75] + [1] * 11 + [2.25, 1],
    [2.25] + [1] * 10 + [1.75, 1, 1],
    [1.25, 1.25, 1.25, 6.25, 1, 1, 1, 1, 1, 1],
]
GAPS = {0: {1, 6, 11, 16}}


def keyboard():
    """Seventy-five per cent, blank caps, and one in orange."""
    pitch = 0.01905
    case = M.plain("case", (0.030, 0.031, 0.036), 0.38, (900.0, 0.00003), Metallic=0.6)
    dark = M.plain("cap", (0.055, 0.058, 0.070), 0.58, (1500.0, 0.00004))
    pale = M.plain("pale cap", (0.33, 0.32, 0.31), 0.60, (1500.0, 0.00004))
    warm = M.plain("orange cap", (0.62, 0.155, 0.065), 0.55, (1500.0, 0.00004))
    wide, deep = 16 * pitch, 6.15 * pitch
    middle = 0.300 * U  # how far in front of the screen
    lean = math.radians(5)
    parts = []
    hw, hd = wide / 2 + 0.006, deep / 2 + 0.006
    parts.append((box("case", (-hw / U, 0, -hd / U), (hw / U, 0.017 / U, hd / U), case, 0.005), 0.0))
    for r, row in enumerate(ROWS):
        x = -wide / 2
        y = deep / 2 - pitch * (r + 0.5) - (0.15 * pitch if r else 0)
        for i, w in enumerate(row):
            if i in GAPS.get(r, ()):
                x += w * pitch
                continue
            mesh = bpy.data.meshes.new("key")
            a, b, h = w * pitch / 2 - 0.0006, pitch / 2 - 0.0006, 0.0088
            ta, tb = a - 0.0021, b - 0.0022
            v = [(-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0), (-ta, -tb, h), (ta, -tb, h), (ta, tb + 0.0008, h), (-ta, tb + 0.0008, h)]
            mesh.from_pydata(v, [], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
            accent = (r == 0 and i == 0) or (r == 3 and w == 2.25)
            edge = r > 0 and (i == 0 or i >= len(row) - 1 or w > 1.2) and w < 6
            mesh.materials.append(warm if r == 0 and i == 0 else pale if accent or (edge and w < 6) else dark)
            key = link("key", mesh)
            key.location = (x + w * pitch / 2, y, 0.0165 + 0.0007 * abs(r - 3))
            m = key.modifiers.new("round", "BEVEL")
            m.width, m.segments = 0.0013, 4
            mesh.shade_smooth()
            key.modifiers.new("even", "WEIGHTED_NORMAL")
            parts.append((key, 0.0))
            x += w * pitch
    bpy.context.view_layer.update()
    place = Matrix.Translation((0, -middle, 0.0045)) @ Matrix.Rotation(lean, 4, "X")
    for obj, _ in parts:
        obj.matrix_world = place @ obj.matrix_world


def mug(x, z):
    glaze = M.plain("glaze", (0.60, 0.57, 0.52), 0.28, (60.0, 0.0002), Coat_Weight=0.4)
    coffee = M.plain("coffee", (0.018, 0.008, 0.004), 0.06)
    r, h, t = 0.041, 0.092, 0.0036
    b = Build()
    profile = [(0.0, 0.002), (r - 0.010, 0.002), (r - 0.006, 0.0), (r - 0.002, 0.003), (r, 0.010), (r, h - 0.002), (r - t / 2, h), (r - t, h - 0.002), (r - t, 0.012), (r - 0.012, 0.006), (0.0, 0.006)]
    fine = np.array(profile)
    fine = np.concatenate([np.linspace(p, q, 6, endpoint=False) for p, q in zip(fine[:-1], fine[1:])] + [fine[-1:]])
    lathe(b, fine, 72, 0)
    a = np.linspace(-1.25, 1.25, 30)
    tube(b, np.stack([r - 0.004 + 0.029 * np.cos(a), np.zeros_like(a), h * 0.52 + 0.030 * np.sin(a)], 1), 0.0052, 14, 0)
    lathe(b, [(r - t, h - 0.020), (0.0, h - 0.020)], 48, 1)
    obj = link("mug", b.mesh("mug", [glaze, coffee]))
    obj.location = at(x, 0, z)
    obj.rotation_euler[2] = -0.55


def lamp():
    # Its head hangs further down than it was modelled, over the desk.
    neck = Vector((-0.079, -0.038, 0.604))
    nod = Matrix.Translation(neck) @ Matrix.Rotation(math.radians(34), 4, "X") @ Matrix.Translation(-neck)
    place = bring("desk_lamp_arm_01", (-1.075, 0.045, -0.36), 0.72, True, lambda name: nod if "lamp-head" in name or "top_wire" in name else Matrix())
    warm = Build()
    ball(warm, (0, 0, 0), 0.020, 24)
    obj = link("bulb", warm.mesh("bulb", [light("bulb", "lamp", 60.0)]), "lamp")
    obj.location = place @ nod @ Vector((-0.165, -0.112, 0.588))


# ── the window, the room and the sleeping town ──────────────────────────────
def room():
    wall = M.plain("wall", (0.30, 0.29, 0.29), 0.9, (40.0, 0.0005))
    frame = M.plain("frame", (0.020, 0.021, 0.024), 0.45)
    left, right, low, high, back = -3.2, 3.2, -1.25, 2.9, 4.2
    box("floor", (left, low - 0.1, GLASS), (right, low, back), M.plain("floor", (0.08, 0.05, 0.035), 0.5))
    box("ceiling", (left, high, GLASS - 0.2), (right, high + 0.1, back), wall)
    box("behind", (left, low, back), (right, high, back + 0.1), wall)
    box("left", (left - 0.1, low, GLASS - 0.2), (left, high, back), wall)
    box("right", (right, low, GLASS - 0.2), (right + 0.1, high, back), wall)
    box("under", (left, low, GLASS - 0.2), (right, 0.035, GLASS), wall)
    box("over", (left, 2.3, GLASS - 0.2), (right, high, GLASS), wall)
    box("sill", (left, 0.035, GLASS - 0.12), (right, 0.058, GLASS + 0.045), frame, 0.002)
    for x in (-3.1, -1.86, -0.62, 0.62, 1.86, 3.1):
        box("post", (x - 0.021, 0.05, GLASS - 0.06), (x + 0.021, 2.3, GLASS), frame, 0.002)
    box("transom", (left, 1.62, GLASS - 0.055), (right, 1.655, GLASS - 0.005), frame, 0.002)
    # No glass: the lamp's reflection in it, half behind the screen, looked like a mistake.


def facade():
    """Rows of windows, nearly all dark; the street lamps warm the lowest floors."""
    n = M.Nodes("facade")
    at_ = n.new("ShaderNodeSeparateXYZ")
    n.link(n.new("ShaderNodeUVMap").outputs[0], at_.inputs[0])
    u, v = at_.outputs[0], at_.outputs[1]
    cu, cv = n.math("DIVIDE", u, 3.1), n.math("DIVIDE", v, 2.9)
    fu, fv = n.math("FRACT", cu), n.math("FRACT", cv)
    inside = n.math("MULTIPLY", n.math("LESS_THAN", n.math("ABSOLUTE", n.math("SUBTRACT", fu, 0.5)), 0.24), n.math("LESS_THAN", n.math("ABSOLUTE", n.math("SUBTRACT", fv, 0.55)), 0.27))
    cell = n.new("ShaderNodeCombineXYZ")
    n.link(n.math("FLOOR", cu), cell.inputs[0])
    n.link(n.math("FLOOR", cv), cell.inputs[1])
    n.link(n.new("ShaderNodeObjectInfo").outputs["Random"], cell.inputs[2])
    dice = n.new("ShaderNodeTexWhiteNoise", noise_dimensions="4D")
    n.link(cell.outputs[0], dice.inputs["Vector"])
    n.link(n.math("MULTIPLY", cell.inputs[2].links[0].from_socket, 91.0), dice.inputs["W"])
    lit = n.math("MULTIPLY", n.math("LESS_THAN", dice.outputs[0], 0.045), inside)
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    for k, (stop, color) in enumerate(((0.0, (1.0, 0.50, 0.17)), (0.5, (1.0, 0.63, 0.30)), (0.82, (0.45, 0.62, 1.0)), (0.93, (1.0, 0.36, 0.12)))):
        e = ramp.color_ramp.elements[k] if k < 2 else ramp.color_ramp.elements.new(stop)
        e.position, e.color = stop, (*color, 1)
    n.link(n.math("FRACT", n.math("MULTIPLY", dice.outputs[0], 1777.0)), ramp.inputs[0])
    wall = n.mix(n.attribute("paint"), (0.01, 0.013, 0.02), n.math("MULTIPLY", inside, 0.85))
    street = n.math("MULTIPLY", n.math("EXPONENT", n.math("DIVIDE", v, -9.0)), 0.42)
    glow = n.mix(n.mix(wall, (1.0, 0.52, 0.20), 1.0, "MULTIPLY"), ramp.outputs[0], lit)
    power = n.math("ADD", n.math("MULTIPLY", lit, 1.15), n.math("MULTIPLY", street, n.math("SUBTRACT", 1.0, lit)))
    return n.surface(wall, 0.85, Emission_Color=glow, Emission_Strength=power)


def town():
    skin = facade()
    roof = M.plain("roof", (0.02, 0.02, 0.025), 0.9)

    def block(x, far, wide, deep, tall, turn, paint):
        b = Build()
        c, s = math.cos(turn), math.sin(turn)
        ground = np.array([(-wide, -deep), (wide, -deep), (wide, deep), (-wide, deep)]) / 2
        ground = np.stack([ground[:, 0] * c - ground[:, 1] * s + x, ground[:, 0] * s + ground[:, 1] * c + far], 1)
        along = rng.uniform(0, 40)
        for i in range(4):
            p, q = ground[i], ground[(i + 1) % 4]
            run = np.hypot(*(q - p))
            pts = [(*p, -STOREY), (*q, -STOREY), (*q, tall - STOREY), (*p, tall - STOREY)]
            b.add(pts, [(0, 1, 2, 3)], [(along, 0), (along + run, 0), (along + run, tall), (along, tall)], 0, paint=paint)
            along = math.ceil((along + run) / 3.1) * 3.1
        b.add([(*g, tall - STOREY) for g in ground], [(0, 1, 2, 3)], None, 1)
        link("block", b.mesh("block", [skin, roof], smooth=False), "night")

    for far, count, spread, tallest in ((92, 5, 95, 27), (125, 8, 150, 38), (170, 11, 220, 52), (270, 15, 360, 72), (430, 20, 600, 100)):
        for i in range(count):
            x = (i + 0.5 + rng.uniform(-0.3, 0.3)) / count * 2 * spread - spread
            tall = 2.9 * round(rng.uniform(0.45, 1.0) * tallest / 2.9) + 1.2
            shade = rng.uniform(0.10, 0.30)
            block(x, far * rng.uniform(0.92, 1.12), rng.uniform(14, 34), rng.uniform(11, 16), tall, rng.uniform(-0.35, 0.35), np.array([1.0, rng.uniform(0.86, 0.98), rng.uniform(0.74, 0.96)]) * shade)
    lamps = Build()
    for far, gap, spread in ((48, 17, 70), (84, 21, 110), (138, 26, 180), (220, 34, 280), (350, 46, 440)):
        for x in np.arange(-spread, spread, gap):
            ball(lamps, (x + rng.uniform(-4, 4), far + rng.uniform(-5, 5), 7.0 - STOREY), 0.34, 8)
    link("street lamps", lamps.mesh("street lamps", [light("sodium", "night", 7.0, (1.0, 0.47, 0.13))]), "night")
    ground = Build()
    g = np.array([(-900.0, 20.0, -STOREY), (900.0, 20.0, -STOREY), (900.0, 900.0, -STOREY), (-900.0, 900.0, -STOREY)])
    ground.add(g, [(0, 1, 2, 3)])
    link("ground", ground.mesh("ground", [M.plain("asphalt", (0.05, 0.05, 0.055), 0.6)]))


def sky():
    world = bpy.data.worlds.new("night")
    world.use_nodes = True
    world.lightgroup = "night"
    tree = world.node_tree
    way = tree.nodes.new("ShaderNodeSeparateXYZ")
    tree.links.new(tree.nodes.new("ShaderNodeTexCoord").outputs["Generated"], way.inputs[0])
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    stops = ((0.0, (0.052, 0.046, 0.060)), (0.10, (0.030, 0.038, 0.066)), (0.35, (0.013, 0.021, 0.046)), (1.0, (0.007, 0.012, 0.028)))
    for k, (stop, color) in enumerate(stops):
        e = ramp.color_ramp.elements[k] if k < 2 else ramp.color_ramp.elements.new(stop)
        e.position, e.color = stop, (*color, 1)
    tree.links.new(way.outputs[2], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], tree.nodes["Background"].inputs[0])
    scene.world = world


# ── the picture itself ──────────────────────────────────────────────────────
def camera():
    data = bpy.data.cameras.new("eye")
    obj = bpy.data.objects.new("eye", data)
    scene.collection.objects.link(obj)
    scene.camera = obj
    obj.location = at(0, EYE, AWAY)
    obj.rotation_euler = (math.pi / 2, 0, 0)
    wide, tall = VIEW[2] - VIEW[0], VIEW[3] - VIEW[1]
    data.sensor_fit, data.sensor_width = "HORIZONTAL", 36
    data.lens = 36 * AWAY / wide
    data.shift_y = ((VIEW[1] + VIEW[3]) / 2 - EYE) / wide
    data.clip_end = 2000
    data.dof.use_dof = True
    data.dof.focus_distance = (AWAY - 0.03) * U
    data.dof.aperture_fstop = data.lens / 7.5  # 7.5 mm wide, whatever the view
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = round(args.dense * wide), round(args.dense * tall), 100


LAYERS = ["scrL", "scrC", "scrR", "lamp", "night"]


def render():
    scene.render.engine = "CYCLES"
    c = scene.cycles
    c.device = "CPU"
    c.samples = args.samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.006
    c.use_denoising = False
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = 8, 5, 5, 8
    c.sample_clamp_indirect = 4.0
    c.caustics_reflective = c.caustics_refractive = False
    c.blur_glossy = 0.5
    c.use_light_tree = True
    scene.render.threads_mode, scene.render.threads = "FIXED", args.threads
    scene.view_settings.view_transform = "Raw"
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
    bpy.ops.render.render(write_still=False)


desk()
monitor()
keyboard()
mug(0.625, 0.17)
bring("potted_plant_04", (0.815, 0, 0.02), 0.8)
lamp()
room()
town()
sky()
camera()
render()
