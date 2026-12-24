"""
Le Titan de lave, the volcano zone's boss: a mountain that sat up in its lake. Its crust is
broken into plates over a glowing core (the « veins » are the gaps between them); a low anvil
of a head sunk between the shoulders, a furnace for a mouth, basalt organs growing out of one
shoulder and its back, taller on the left: a lopsided silhouette read from far.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/boss/blender/titan_lave_kit.py

writes src/assets/models/boss-titan-lave.glb, boss-titan-lave-far.glb (coarser) and, with
PREVIEW=<file.png> in the environment, a render (SHOW=titan, face, fist, props).

Conventions: Blender front = -Y, up = +Z, its left = +X (glTF: +Z front, +Y up). Units: the
map's px. No skeleton: rigid parts, each turning round its own origin (titan-lave-view.ts).
Every part « X » has its glowing core « X_glow » as a child: two materials, colours on the
vertices (COLOR_0). Titan_torso > _head > _jaw ; _brow (his cracked forehead, at the end).
Titan_fist, Titan_rock (a link of his arms). The fight's things: Geyser, Dalle (a spring
slab), Eboulis_0..2 (the rubble), Bloc (a piece of the ledge falling), Bombe (an ember).
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))
FAR = False


def rgb(code):
    """An sRGB colour, linear"""
    c = [int(code[k:k + 2], 16) / 255 for k in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


COLORS = {k: rgb(v) for k, v in {
    "crust": "#3a3138", "crust_dark": "#282229", "crust_light": "#544850", "ash": "#7b6d6c",
    "edge": "#8e2f17", "column": "#453c48", "column_top": "#6a5e68",
    "core": "#ff6a14", "core_hot": "#ffc23a", "core_white": "#fff0a8", "core_low": "#d93a0c",
    "stone": "#8d8790", "stone_pale": "#cfd6d2", "mineral": "#7fd0c6", "sulfur": "#e4c652",
    "spring": "#ffb02e",
}.items()}


class Part:
    """A rigid part: its crust (or stone) and its glowing core, its origin set last"""

    def __init__(self, name, at=(0, 0, 0)):
        self.name, self.at = name, Vector(at)
        self.bm = {False: bmesh.new(), True: bmesh.new()}
        self.layer = {k: b.verts.layers.float_color.new("Color") for k, b in self.bm.items()}

    def vert(self, p, color, glow=False, shade=1.0):
        v = self.bm[glow].verts.new(p)
        c = COLORS[color] if isinstance(color, str) else color
        v[self.layer[glow]] = (*(min(1, x * shade) for x in c), 1)
        return v

    def shell(self, shape, plates, level=3, thick=3.0, gap=0.10, seed=1, core=True,
              hot=None):
        """A closed shape (`shape`: a unit direction -> a point) as cracked plates over a
        core. `thick`: the plates' (px); `gap`: the share of a plate given to the cracks;
        `hot`: a direction where the core is the hottest"""
        rng = random.Random(seed)
        if FAR:
            level, plates = level - 1, max(6, int(plates * 0.55))
        base = bmesh.new()
        bmesh.ops.create_icosphere(base, subdivisions=level, radius=1)
        ways = [v.co.normalized() for v in base.verts]
        at = [Vector(shape(w)) for w in ways]
        normals = []
        for v, w in zip(base.verts, ways):
            t = w.orthogonal().normalized()
            b = w.cross(t)
            e = 0.02
            n = (Vector(shape((w + t * e).normalized())) - Vector(shape((w - t * e).normalized()))
                 ).cross(Vector(shape((w + b * e).normalized())) -
                         Vector(shape((w - b * e).normalized())))
            normals.append(n.normalized() if n.length > 1e-9 else w)
        # (seeds spread evenly, then shaken: big and small plates)
        seeds = []
        for k in range(plates):
            z = 1 - 2 * (k + 0.5) / plates
            a = k * 2.399963 + rng.uniform(-0.55, 0.55)
            r = math.sqrt(1 - z * z)
            seeds.append((Vector((math.cos(a) * r, math.sin(a) * r, z)) +
                          Vector([rng.uniform(-0.16, 0.16) for _ in range(3)])).normalized())
        groups = {}
        for f in base.faces:
            c = sum((ways[v.index] for v in f.verts), Vector()).normalized()
            k = max(range(plates), key=lambda s: c.dot(seeds[s]))
            groups.setdefault(k, []).append([v.index for v in f.verts])
        for k, faces in groups.items():
            used = sorted({i for f in faces for i in f})
            middle = sum((at[i] for i in used), Vector()) / len(used)
            lift = thick * rng.uniform(0.55, 1.35)
            tint = rng.choice(("crust", "crust", "crust_dark", "crust_light"))
            shade = rng.uniform(0.85, 1.12)
            top, low = {}, {}
            for i in used:
                p = middle + (at[i] - middle) * (1 - gap)
                rough = noise.noise(at[i] * 0.09) * thick * 0.6
                top[i] = self.vert(p + normals[i] * (lift + rough),
                                   "ash" if normals[i].z > 0.86 and rng.random() < 0.6 else tint,
                                   shade=shade)
            edges = {}
            for a, b, c in faces:
                self.bm[False].faces.new((top[a], top[b], top[c]))
                for e in ((a, b), (b, c), (c, a)):
                    edges[e] = edges.get(e, 0) + 1
            rim = [e for e in edges if (e[1], e[0]) not in edges]
            for a, b in rim:
                for i in (a, b):
                    if i not in low:
                        p = middle + (at[i] - middle) * (1 - gap * 0.35)
                        low[i] = self.vert(p - normals[i] * thick * 0.35, "edge")
                self.bm[False].faces.new((top[b], top[a], low[a], low[b]))
        if core:
            verts = []
            for w, p, n in zip(ways, at, normals):
                heat = 0.5 + 0.5 * noise.noise(p * 0.06 + Vector((seed, 0, 0)))
                if hot is not None:
                    heat = max(heat, w.dot(Vector(hot).normalized()) * 1.3)
                c = [x + (y - x) * min(1, max(0, heat))
                     for x, y in zip(COLORS["core_low"], COLORS["core_hot"])]
                verts.append(self.vert(p + n * thick * 0.12, c, True))
            for f in base.faces:
                self.bm[True].faces.new([verts[v.index] for v in f.verts])
        base.free()

    def rock(self, at, size, color="crust", seed=1, turn=None, glow=False, level=1, rough=0.22,
             top=None):
        """A lone faceted stone"""
        rng = random.Random(seed)
        base = bmesh.new()
        bmesh.ops.create_icosphere(base, subdivisions=1 if FAR else level, radius=1)
        m = turn or Matrix.Identity(4)
        verts = []
        for v in base.verts:
            w = v.co * (1 + rng.uniform(-rough, rough))
            p = Vector(at) + m @ Vector((w.x * size[0], w.y * size[1], w.z * size[2]))
            c = top if top and v.co.z > 0.45 else color
            verts.append(self.vert(p, c, glow, rng.uniform(0.86, 1.12)))
        for f in base.faces:
            self.bm[glow].faces.new([verts[v.index] for v in f.verts])
        base.free()

    def column(self, foot, top, wide, color="column", cap="column_top", sides=6, glow=False):
        """A basalt organ: a prism, its cut top"""
        foot, top = Vector(foot), Vector(top)
        way = (top - foot).normalized()
        side = way.orthogonal().normalized()
        up = way.cross(side)
        rings = []
        for p, w, c in ((foot, wide * 1.08, color), (top, wide, color), (top, wide * 0.99, cap)):
            rings.append([self.vert(p + (side * math.cos(a) + up * math.sin(a)) * w, c, glow)
                          for a in (s / sides * 2 * math.pi for s in range(sides))])
        for s in range(sides):
            t = (s + 1) % sides
            self.bm[glow].faces.new((rings[0][s], rings[0][t], rings[1][t], rings[1][s]))
        self.bm[glow].faces.new(rings[2])

    def quad(self, points, color, glow=False):
        self.bm[glow].faces.new([self.vert(p, color, glow) for p in points])

    def done(self, parent=None):
        made = None
        for glow, bm in self.bm.items():
            if glow and not bm.faces:
                continue
            for v in bm.verts:
                v.co -= self.at
            mesh = bpy.data.meshes.new(self.name + ("_glow" if glow else ""))
            bm.to_mesh(mesh)
            for p in mesh.polygons:
                p.use_smooth = glow
            mesh.color_attributes.active_color_index = 0
            mesh.color_attributes.render_color_index = 0
            mesh.materials.append(MATERIALS[glow])
            obj = bpy.data.objects.new(mesh.name, mesh)
            bpy.context.scene.collection.objects.link(obj)
            if glow:
                obj.parent = made
            else:
                made = obj
                obj.location = self.at
                if parent:
                    obj.parent = parent
                    obj.location = self.at - Vector(parent["at"])
            obj["at"] = list(self.at)
        return made


def blob(at, size, squash=None):
    """An ellipsoid, its shape pushed by `squash(way) -> (x, y, z)` factors"""
    at = Vector(at)

    def shape(w):
        k = squash(w) if squash else (1, 1, 1)
        return at + Vector((w.x * size[0] * k[0], w.y * size[1] * k[1], w.z * size[2] * k[2]))
    return shape


def titan():
    # ---- His torso: a hill, wide at the shoulders, hunched forward ----
    torso = Part("Titan_torso")

    def chest(w):
        h = (w.z + 1) / 2
        wide = 0.74 + 0.38 * math.sin(min(1, h * 1.25) * math.pi * 0.62)
        return wide, 0.92 + 0.12 * h, 1
    torso.shell(blob((0, 4, 42), (62, 42, 60), chest), 46, 4, 4.6, 0.11, 3, hot=(0, -1, -0.5))
    # (his shoulders: two boulders of their own, the left one bigger)
    torso.shell(blob((-60, -2, 80), (28, 28, 25)), 16, 3, 3.6, 0.12, 5)
    torso.shell(blob((62, -2, 86), (33, 31, 29)), 18, 3, 3.9, 0.12, 6)
    # (the organs: out of his left shoulder and down his back, a broken crown of columns)
    rng = random.Random(8)
    for x, y, z, tall, wide in (
            (52, 6, 104, 44, 7.6), (66, 2, 106, 58, 8.4), (79, 8, 100, 36, 7), (60, 18, 98, 50, 7.8),
            (74, 20, 92, 28, 6.6), (45, 20, 92, 30, 6.6), (24, 34, 84, 40, 8), (6, 38, 84, 26, 7.4),
            (-14, 38, 82, 34, 7.8), (-34, 32, 82, 20, 7), (36, 40, 66, 28, 7),
            (-58, 12, 98, 18, 6.8), (-70, 6, 94, 12, 6)):
        lean = Vector((x * 0.0035 + rng.uniform(-0.05, 0.05), 0.24 + rng.uniform(-0.05, 0.08), 1))
        torso.column((x, y, z - 14), Vector((x, y, z - 14)) + lean * (tall + 14), wide)
    root = torso.done()

    # ---- His head: a low anvil, a heavy brow, a furnace under it ----
    neck = Vector((-2, -34, 92))
    head = Part("Titan_head", neck)
    middle = neck + Vector((0, -10, 12))

    def anvil(w):
        # (flat on top, wide at the brow, narrow at the back)
        return (1.12 if w.z > 0 else 0.9) + 0.1 * max(0, -w.y), 1, 0.72 if w.z > 0 else 0.86
    head.shell(blob(middle, (29, 25, 25), anvil), 20, 3, 3.4, 0.09, 11)
    # (his brow: one long slab, broken; his eyes under it)
    for s in (1, -1):
        head.rock(middle + Vector((s * 13.2, -24.5, 8.2)), (15.5, 7.5, 5.2), "crust_dark", 20 + s,
                  Matrix.Rotation(s * -0.27, 4, "Y"), top="ash")
        head.rock(middle + Vector((s * 13, -23.2, 1.6)), (8.2, 4.4, 2.9), "core_hot", 24 + s,
                  Matrix.Rotation(s * -0.3, 4, "Y"), True, 2, 0.04)
        head.rock(middle + Vector((s * 10.2, -26.6, 0.6)), (1.9, 1.6, 1.9), "core_white", 26 + s,
                  None, True, 2, 0.02)
        # (his cheeks: two plates closing on the mouth)
        head.rock(middle + Vector((s * 20.5, -16.5, -8)), (8.5, 8.5, 9.5), "crust", 30 + s)
    head.rock(middle + Vector((0, -27.5, -2.6)), (5.2, 5, 5.4), "crust_light", 33)
    # (the furnace: behind his teeth)
    head.rock(middle + Vector((0, -17.5, -11.5)), (15, 8.5, 6.5), "core_white", 34, None, True, 2,
              0.03)
    for x in (-10.5, -3.6, 3.6, 10.5):
        head.column(middle + Vector((x, -25.2 + abs(x) * 0.22, -6.5)),
                    middle + Vector((x * 0.97, -25.6 + abs(x) * 0.22, -12.2)), 2.5, "crust_light",
                    "ash", 5)
    # (a horn: one tall column, the other snapped off)
    head.column(middle + Vector((20, 3, 11)), middle + Vector((31, 12, 39)), 5.6)
    head.column(middle + Vector((13.5, 9, 13)), middle + Vector((20, 19, 30)), 4.8)
    head.column(middle + Vector((-20, 3, 11)), middle + Vector((-26.5, 8, 21)), 5.8)
    top = head.done(root)

    chin = neck + Vector((0, -12, 0))
    jaw = Part("Titan_jaw", chin)
    jaw.shell(blob(chin + Vector((0, -9, -7.5)), (20, 14.5, 9.5)), 9, 2, 2.7, 0.08, 14)
    for x in (-13, -6.6, 0, 6.6, 13):
        jaw.column(chin + Vector((x, -21 + abs(x) * 0.35, -4)),
                   chin + Vector((x * 0.95, -21.6 + abs(x) * 0.35, 3.4)), 2.4, "crust_light",
                   "ash", 5)
    jaw.done(top)

    # (his forehead split open, at the very end: where one jumps)
    brow = Part("Titan_brow", neck)
    line = [(-3, 15.5), (3.4, 11.6), (-2.2, 7), (4.2, 2.6), (-0.6, -2)]
    for (xa, a), (xb, b) in zip(line, line[1:]):
        for k, (w, c, y) in enumerate(((5.2, "core", 0), (2.4, "core_white", -0.9))):
            ya = -20.5 - 3.6 * (1 - a / 20) + y - 12
            yb = -20.5 - 3.6 * (1 - b / 20) + y - 12
            brow.quad([middle + Vector((xa - w, ya + 6.5, a)), middle + Vector((xb - w, yb + 6.5, b)),
                       middle + Vector((xb + w, yb + 6.5, b)), middle + Vector((xa + w, ya + 6.5, a))],
                      c, True)
    brow.rock(middle + Vector((0, -20, 16)), (0.4, 0.4, 0.4), "core", 1)
    brow.done(top)

    # ---- A fist: the knuckles down, the thumb across; the front the way it reaches ----
    fist = Part("Titan_fist")
    fist.shell(blob((0, 6, 21), (23, 19, 19)), 14, 3, 3.4, 0.11, 41)
    for k, x in enumerate((-16.5, -5.6, 5.6, 16.5)):
        tall = (12.6, 14, 13.6, 11.6)[k]
        fist.shell(blob((x, -13, 14), (6.6, 10.5, tall)), 7, 2, 2.2, 0.10, 50 + k)
        fist.rock((x, -17.5, 27 - abs(x) * 0.1), (5.4, 5.6, 4.6), "crust_light", 60 + k, top="ash")
    fist.shell(blob((-21, -9, 21), (6.5, 13, 7)), 7, 2, 2.1, 0.10, 57)
    fist.done()

    rock = Part("Titan_rock")
    rock.shell(blob((0, 0, 0), (13.5, 15.5, 12.5), lambda w: (1 + 0.12 * math.sin(w.y * 4), 1, 1)),
               9, 2, 2.8, 0.13, 71)
    rock.done()


def things():
    vent = Part("Geyser")
    for k in range(11):
        a = k / 11 * 2 * math.pi
        r = random.Random(90 + k)
        away = 13.5 + r.uniform(-1, 1)
        vent.rock((math.cos(a) * away, math.sin(a) * away, 0.6), (4.4, 3.6, 2.5 + r.uniform(0, 1.4)),
                  "stone" if k % 3 else "sulfur", 90 + k, Matrix.Rotation(a, 4, "Z"),
                  top="stone_pale")
    vent.rock((0, 0, -0.6), (11.5, 11.5, 1.3), "mineral", 7, None, False, 2, 0.05)
    vent.done()

    slab = Part("Dalle")
    slab.column((0, 0, 1.2), (0, 0, 4.6), 14.5, "column", "column_top", 6)
    slab.column((0, 0, 4.6), (0, 0, 5.2), 9.6, "spring", "spring", 3, True)
    slab.column((0, 0, -1), (0, 0, 1.4), 10, "core", "core_hot", 12, True)
    slab.done()

    for k, (w, d, h) in enumerate(((17, 14, 13), (13, 15, 17), (15, 12, 10))):
        heap = Part("Eboulis_%d" % k)
        heap.rock((0, 0, h * 0.55), (w, d, h), "crust", 110 + k, None, False, 2, 0.16, "crust_light")
        heap.rock((w * 0.75, -d * 0.5, h * 0.2), (w * 0.5, d * 0.45, h * 0.45), "crust_dark", 120 + k,
                  top="ash")
        heap.done()

    bit = Part("Bloc")
    bit.rock((0, 0, 0), (9, 8, 5.5), "crust", 130, None, False, 1, 0.2, "ash")
    bit.done()
    bomb = Part("Bombe")
    bomb.shell(blob((0, 0, 0), (6.5, 6.5, 6.5)), 7, 2, 1.5, 0.16, 140)
    bomb.done()


def fresh():
    global MATERIALS
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIALS = {}
    for glow, name in ((False, "titan_crust"), (True, "titan_glow")):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        tree = m.node_tree
        node = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
        node.inputs["Roughness"].default_value = 1
        color = tree.nodes.new("ShaderNodeVertexColor")
        color.layer_name = "Color"
        tree.links.new(color.outputs[0], node.inputs["Base Color"])
        if glow and os.environ.get("PREVIEW"):
            tree.links.new(color.outputs[0], node.inputs["Emission Color"])
            node.inputs["Emission Strength"].default_value = 1.0
        MATERIALS[glow] = m


for FAR, name in ((True, "boss-titan-lave-far"), (False, "boss-titan-lave")):
    fresh()
    titan()
    if not FAR:
        things()
    for o in bpy.data.objects:
        print("  %s: %d" % (o.name, sum(len(p.vertices) - 2 for p in o.data.polygons)))
    print("%s: %d triangles" % (name, sum(len(p.vertices) - 2 for o in bpy.data.objects
                                          for p in o.data.polygons)))
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "src/assets/models/%s.glb" % name),
                              export_format="GLB", export_yup=True, export_animations=False)

if os.environ.get("PREVIEW"):
    show = os.environ.get("SHOW", "titan")
    scene = bpy.context.scene
    obj = bpy.data.objects
    obj["Titan_brow"].hide_render = show != "face"
    obj["Titan_brow_glow"].hide_render = show != "face"
    spread = {"Titan_fist": (-128, -70, 0), "Titan_rock": (-92, -30, 44), "Geyser": (0, 0, 0),
              "Dalle": (44, 0, 0), "Eboulis_0": (88, 0, 0), "Eboulis_1": (128, 0, 0),
              "Eboulis_2": (168, 0, 0), "Bloc": (0, 40, 8), "Bombe": (44, 40, 8)}
    for name, at in spread.items():
        obj[name].location = Vector(at)
    for o in obj:
        if o.name.startswith("Titan") == (show == "props"):
            o.hide_render = True
    if show in ("titan", "far"):
        for k, at in enumerate(((-78, -22, 66), (-108, -52, 36))):
            for glow in ("", "_glow"):
                other = obj["Titan_rock" + glow].copy()
                scene.collection.objects.link(other)
                other.parent = None
                other.location = Vector(at)
                other.rotation_euler = (k, 1 + k, 2 * k)
    look, eye = {
        "face": (Vector((0, -30, 98)), Vector((38, -190, 96))),
        "props": (Vector((84, 10, 4)), Vector((60, -210, 120))),
        "fist": (Vector((-128, -70, 20)), Vector((-88, -190, 60))),
        "low": (Vector((0, 0, 70)), Vector((60, -300, 12))),
        "back": (Vector((0, 0, 70)), Vector((-150, 260, 120))),
    }.get(show, (Vector((-22, 0, 68)), Vector((90, -330, 105))))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.location = eye
    cam.data.clip_end = 2000
    cam.rotation_euler = (look - eye).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.4
    sun.rotation_euler = (0.7, 0.3, 0.4)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[
        0].default_value = (0.42, 0.45, 0.55, 1)
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "Standard"
    size = int(os.environ.get("SIZE", "560"))
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.film_transparent = os.environ.get("CLEAR") is not None
    scene.render.filepath = os.environ["PREVIEW"]
    bpy.ops.render.render(write_still=True)
