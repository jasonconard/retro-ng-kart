"""
La Carpe céleste, the sakura hills' boss: a giant koi that swims in the sky. Cream and
vermilion, a ridge of golden scales on her back, long veils for fins and a tail like a
banner in the wind.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/boss/blender/carpe_celeste_kit.py

writes src/assets/models/boss-carpe-celeste.glb and boss-carpe-celeste-far.glb ; with
PREVIEW=<file.png>, a render (SHOW=side, face, top, far, portrait ; BEND=1: swimming).

Conventions: Blender front = -Y, up = +Z (glTF: +Z front, +Y up). Units: the map's px. Her
snout at y = 0, the end of her tail at y = 210: carpe-view.ts bends her along the way her head
has swum (its spine: a bone every so many px of y, no armature here). Her pectoral fin
(« Carpe_nageoire », her left one, +X) has its joint as its origin; « Carpe_ecaille »: a
golden scale to tear off, facing +X.
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))
FAR = False


def rgb(code):
    """An sRGB colour, linear"""
    c = [int(code[k:k + 2], 16) / 255 for k in (1, 3, 5)]
    return Vector([v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c])


C = {k: rgb(v) for k, v in {
    "cream": "#fff3e0", "belly": "#ffe2c4", "red": "#f2502b", "deep": "#c9301f",
    "gold": "#ffc93c", "gold_low": "#d98a1c", "gold_top": "#fff0a0", "ink": "#2b2f55",
    "veil": "#ffb08a", "veil_tip": "#fff0e6", "ray": "#f4752f", "eye": "#1b1730",
    "white": "#ffffff", "lip": "#ff9a7a", "gill": "#d85a3a",
}.items()}

#: Her body: y, half width, half height, the middle's height
BODY = [(0.0, 3.2, 2.6, -1.2), (2.5, 6.6, 5.6, -0.8), (8, 10.4, 9.6, 0), (16, 13.6, 13.4, 0.6),
        (27, 15.8, 16.4, 1.0), (40, 16.8, 18.0, 1.2), (55, 16.6, 18.2, 1.2), (72, 15.2, 16.8, 1.0),
        (90, 12.8, 14.4, 0.8), (107, 10.0, 11.6, 0.6), (123, 7.4, 9.0, 0.4), (137, 5.2, 7.2, 0.2),
        (148, 3.8, 6.6, 0.0), (156, 2.6, 6.6, 0.0)]


def body_at(y):
    """Her section at y: half width, half height, middle"""
    for (a, *p), (b, *q) in zip(BODY, BODY[1:]):
        if a <= y <= b:
            t = (y - a) / (b - a)
            t = t * t * (3 - 2 * t) * 0.4 + t * 0.6
            return [u + (v - u) * t for u, v in zip(p, q)]
    return BODY[-1][1:] if y > 0 else BODY[0][1:]


class Mesh:
    def __init__(self, name, at=(0, 0, 0)):
        self.name, self.at, self.bm = name, Vector(at), bmesh.new()
        self.layer = self.bm.loops.layers.float_color.new("Color")

    def face(self, verts, colors, smooth=True):
        f = self.bm.faces.new(verts)
        f.smooth = smooth
        for loop, c in zip(f.loops, colors):
            loop[self.layer] = (*(min(1, v) for v in c), 1)
        return f

    def grid(self, rows, colors, smooth=True, closed=False):
        """Rows of points, joined; a colour each"""
        made = [[self.bm.verts.new(p) for p in row] for row in rows]
        n = len(rows[0])
        for j in range(len(rows) - 1):
            for k in range(n if closed else n - 1):
                i = (k + 1) % n
                self.face([made[j][k], made[j][i], made[j + 1][i], made[j + 1][k]],
                          [colors[j][k], colors[j][i], colors[j + 1][i], colors[j + 1][k]], smooth)
        return made

    def ball(self, at, size, color, rings=6, sides=10):
        rows, tints = [], []
        for j in range(rings + 1):
            b = math.pi * j / rings
            rows.append([Vector(at) + Vector((math.sin(b) * math.cos(a) * size[0],
                                              math.sin(b) * math.sin(a) * size[1],
                                              math.cos(b) * size[2]))
                         for a in (2 * math.pi * k / sides for k in range(sides))])
            tints.append([color] * sides)
        self.grid(rows, tints, closed=True)

    def done(self):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=0.001)
        for v in self.bm.verts:
            v.co -= self.at
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        obj.location = self.at
        bpy.context.scene.collection.objects.link(obj)
        mat = bpy.data.materials.get("paint") or bpy.data.materials.new("paint")
        mat.use_nodes = True
        if not mat.node_tree.nodes.get("tint"):
            node = mat.node_tree.nodes.new("ShaderNodeVertexColor")
            node.name, node.layer_name = "tint", "Color"
            shade = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            mat.node_tree.links.new(node.outputs[0], shade.inputs["Base Color"])
            shade.inputs["Roughness"].default_value = 0.75
        mesh.materials.append(mat)
        return obj


def coat(y, a):
    """Her colour at y, a: the angle round her (0 her left, 90 her back)"""
    up = math.sin(a)
    base = C["cream"].lerp(C["belly"], min(1, max(0, -up * 1.3)))
    # (three great vermilion saddles, their edges torn)
    n = noise.noise(Vector((math.cos(a) * 1.3, up * 1.1, y / 26 + 5.1)))
    m = noise.noise(Vector((math.cos(a) * 3, up * 3, y / 9))) * 0.25
    saddle = math.cos((y - 45) / 46 * 2 * math.pi) * 0.62 + n * 1.0 + m + up * 0.62 - 0.32
    head = 1.1 - math.hypot((y - 13) / 9.0, (a - math.pi / 2) / 0.72)
    k = max(saddle * 5 if y > 25 else -1, head * 5)
    out = base.lerp(C["red"].lerp(C["deep"], max(0, up - 0.6)), min(1, max(0, k)))
    return out


def body():
    m = Mesh("Carpe_corps")
    sides = 10 if FAR else 32
    ys = [0, 5, 14, 27, 45, 66, 90, 114, 137, 156] if FAR else \
        [0, 1, 2.5, 5, 8, 12, 16, 21] + [26 + 4.2 * k for k in range(31)] + [156]
    rows, tints = [], []
    for y in ys:
        w, t, z = body_at(y)
        row, tint = [], []
        for k in range(sides):
            a = 2 * math.pi * k / sides
            # (a back a little sharper than her belly)
            c, s = math.cos(a), math.sin(a)
            pinch = 1 - 0.13 * max(0, s) ** 2 * (1 if y > 20 else 0)
            row.append(Vector((c * w * pinch, y, z + s * t)))
            c = coat(y, a if a <= math.pi * 1.5 else a - 2 * math.pi)
            # (her scales: a net of lozenges, golden in their hollows)
            if not FAR and 27 < y < 150 and s > -0.75 and k % 2 == 0 and (k // 2 + len(rows)) % 2:
                c = c.lerp(C["gold_low"], 0.55) * 0.88
            tint.append(c)
        rows.append(row)
        tints.append(tint)
    m.grid(rows, tints, closed=True)
    nose = m.bm.verts.new((0, -1.4, -1.4))
    ring = [m.bm.verts.new(p) for p in rows[0]]
    for k in range(sides):
        m.face([ring[(k + 1) % sides], ring[k], nose], [C["lip"]] * 3)
    if not FAR:
        head(m)
    ridge(m)
    fins(m)
    return m.done()


def head(m):
    for side in (1, -1):
        # Her eyes: white, a gold ring, a wide pupil, a spark
        m.ball((side * 9.3, 11.6, 4.2), (3.4, 3.9, 3.9), C["cream"], 7, 12)
        m.ball((side * 11.0, 11.2, 4.5), (2.1, 2.95, 2.95), C["gold"], 6, 12)
        m.ball((side * 11.9, 10.9, 4.7), (1.45, 2.1, 2.1), C["eye"], 6, 10)
        m.ball((side * 13.1, 10.1, 5.6), (0.42, 0.7, 0.7), C["white"], 4, 6)
        # Her gills: a curved ridge
        rows, tints = [], []
        for k in range(9):
            b = math.radians(-62 + 124 * k / 8)
            w, t, z = body_at(25.5)
            for_y = 25.5 - 4.6 * (1 - math.cos(b)) * 1.3
            w, t, z = body_at(for_y)
            p = Vector((side * math.cos(b) * w, for_y, z + math.sin(b) * t))
            out = Vector((side * math.cos(b), 0, math.sin(b)))
            rows.append([p + out * 0.1 + Vector((0, -1.8, 0)), p + out * 1.25,
                         p + out * 0.1 + Vector((0, 1.7, 0))])
            tints.append([C["cream"], C["gold"], C["gill"]])
        m.grid(rows, tints)
        # Her barbels: two a side, thin, curling back
        for (x, z0, long, drop) in ((4.6, -3.2, 21, 8), (6.2, -0.6, 13, 3)):
            rows, tints = [], []
            for k in range(8):
                t = k / 7
                at = Vector((side * (x + 7.5 * math.sin(t * 2.2)), 2 + long * t * t * 0.9 - 3.4 * math.sin(t * 3.1),
                             z0 - drop * math.sin(t * 2.4)))
                r = 0.95 * (1 - t) + 0.16
                rows.append([at + Vector((math.cos(a) * r, 0.0, math.sin(a) * r))
                             for a in (2 * math.pi * s / 5 for s in range(5))])
                tints.append([C["gold"].lerp(C["gold_top"], t)] * 5)
            m.grid(rows, tints, closed=True)
    # Her mouth: a round lip
    rows, tints = [], []
    for k in range(13):
        a = 2 * math.pi * k / 12
        mid = Vector((math.cos(a) * 3.3, -0.6, -1.3 + math.sin(a) * 2.6))
        out = Vector((math.cos(a), 0, math.sin(a)))
        rows.append([mid + out * 1.0 * math.cos(b) + Vector((0, -1.1 * math.sin(b), 0))
                     for b in (math.pi * j / 4 for j in range(5))])
        tints.append([C["lip"]] * 5)
    m.grid(rows, tints)


def ridge(m):
    """A row of golden scales along her back, their tips up"""
    if FAR:
        return
    for k in range(13):
        y = 27 + k * 8.6
        w, t, z = body_at(y)
        size = 4.6 - 0.16 * k
        top = z + t
        for side in (1, -1):
            pts = [Vector((0, y - size * 0.7, top - 0.5)), Vector((side * size * 0.62, y + size * 0.3, top - 1.9)),
                   Vector((0, y + size * 1.25, top + size * 0.62))]
            vs = [m.bm.verts.new(p) for p in (pts if side > 0 else pts[::-1])]
            cs = [C["gold_low"], C["gold"], C["gold_top"]]
            m.face(vs, cs if side > 0 else cs[::-1], smooth=False)


def veil(m, root, tip, folds, rows=7, wave=1.6, side=Vector((1, 0, 0)), rays=True, seed=1):
    """A fin: from a line of points to another, rippled, its rays darker"""
    n = len(root)
    grid, tints = [], []
    rows = 3 if FAR else rows
    for j in range(rows + 1):
        t = j / rows
        row, tint = [], []
        for k in range(n):
            a, b = Vector(root[k]), Vector(tip[k])
            at = a.lerp(b, t)
            at += side * math.sin(k * folds + t * 3.2 + seed) * wave * t * t
            row.append(at)
            c = C["red"].lerp(C["veil"], min(1, t * 1.9)).lerp(C["veil_tip"], max(0, t * 1.7 - 0.7))
            if rays and k % 2 == 0:
                c = c.lerp(C["ray"], 0.55 * (1 - t))
            if j == rows:
                c = C["gold_top"].lerp(C["veil_tip"], 0.35)
            tint.append(c)
        grid.append(row)
        tints.append(tint)
    m.grid(grid, tints)


def fins(m):
    step = 2 if FAR else 1
    # Her dorsal: a long sail leaning back
    ks = range(0, 15, step)
    root, tip = [], []
    for k in ks:
        t = k / 14
        y = 38 + 62 * t
        _, r, z = body_at(y)
        root.append((0, y, z + r - 0.8))
        tall = 25 * math.sin(min(1, t * 2.4 + 0.16) * math.pi / 2) * (1 - 0.62 * t)
        tip.append((0, y + 17 + 18 * t, z + r + tall))
    veil(m, root, tip, 1.1, 5, 1.7)
    # Under her: two small ones, an anal one
    for y0, long, side in ((74, 20, 1), (74, 20, -1), (112, 17, 0)):
        root, tip = [], []
        for k in range(0, 7, step):
            t = k / 6
            y = y0 + 11 * t
            w, r, z = body_at(y)
            root.append((side * w * 0.5, y, z - r * 0.82))
            tip.append((side * (w * 0.5 + long * 0.62), y + long * (1.2 - 0.2 * t), z - r - long * (0.86 - 0.5 * t)))
        veil(m, root, tip, 1.3, 4, 1.4, seed=side + 3)
    # Her tail: two great lobes and a veil between them, to y = 210
    root, tip = [], []
    for k in range(0, 25, step):
        t = k / 12 - 1
        _, r, z = body_at(154)
        root.append((0, 153 + 1.8 * abs(t), z + t * 6.4))
        long = 34 + 27 * abs(t) ** 1.5
        tip.append((0, 153 + long * math.cos(t * 0.92) * 1.24 * (1 - 0.10 * abs(t)), z + math.sin(t * 0.98) * 47 * (0.72 + 0.28 * abs(t))))
    veil(m, root, tip, 0.9, 10, 4.2)


def pectoral():
    """Her left fin: a wide veil, spread like a wing"""
    m = Mesh("Carpe_nageoire", (13.5, 31, -5))
    root, tip = [], []
    for k in range(0, 15, 3 if FAR else 1):
        t = k / 14
        root.append((13.2 + 0.8 * t, 28 + 9 * t, -4 - 4 * t))
        a = math.radians(-8 + 86 * t)
        long = 54 - 16 * t + 3.5 * math.sin(k * 1.6)
        tip.append((13.5 + math.cos(a) * long, 30 + math.sin(a) * long, -8 - 7 * t))
    veil(m, root, tip, 0.95, 7, 2.3, Vector((0, 0, 1)), seed=2)
    return m.done()


def scale():
    """A golden scale to tear off: a wide rounded shield, a ridge down it, facing +X"""
    m = Mesh("Carpe_ecaille")
    n = 7 if FAR else 14
    edge = []
    for k in range(n):
        a = 2 * math.pi * k / n
        c, s = math.cos(a), math.sin(a)
        edge.append(Vector((0, c * 8.2 * (1 - 0.16 * max(0, -s)), s * 9.6 + (2.6 * abs(c) ** 3 if s > 0 else 0) * 0.4)))
    mid = Vector((4.2, 0, 1.2))
    inner = [mid.lerp(p + Vector((2.6, 0, 0)), 0.62) for p in edge]
    ev, iv = [m.bm.verts.new(p) for p in edge], [m.bm.verts.new(p) for p in inner]
    top = m.bm.verts.new(mid)
    for k in range(n):
        j = (k + 1) % n
        m.face([ev[k], ev[j], iv[j], iv[k]], [C["gold_low"]] * 2 + [C["gold"]] * 2, smooth=False)
        m.face([iv[k], iv[j], top], [C["gold"], C["gold"], C["gold_top"]], smooth=False)
    return m.done()


def fresh():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for data in (bpy.data.meshes, bpy.data.materials):
        for one in list(data):
            data.remove(one)


SHOW = os.environ.get("SHOW", "side")
for FAR in ((False, True) if not os.environ.get("PREVIEW") else (SHOW == "far",)):
    fresh()
    random.seed(7)
    made = [body(), pectoral(), scale()]
    count = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in made)
    print("CARPE", "far" if FAR else "near", count, "triangles", [round(v, 1) for v in made[0].dimensions])
    if not os.environ.get("PREVIEW"):
        name = "boss-carpe-celeste" + ("-far" if FAR else "")
        bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "src/assets/models/%s.glb" % name),
                                  export_format="GLB", export_yup=True, export_animations=False)

if os.environ.get("PREVIEW"):
    scene = bpy.context.scene
    corps, fin, ecaille = made
    other = fin.copy()
    scene.collection.objects.link(other)
    other.scale.x = -1
    other.location.x *= -1
    fin.rotation_euler.y, other.rotation_euler.y = 0.35, -0.35
    ecaille.location = (17, 60, 2)
    if os.environ.get("BEND"):
        for v in corps.data.vertices:
            v.co.x += math.sin(v.co.y / 34) * 0.10 * v.co.y
    aim, eye = {
        "side": (Vector((0, 88, 0)), Vector((190, -30, 80))), "far": (Vector((0, 88, 0)), Vector((190, -30, 80))),
        "face": (Vector((0, 16, 0)), Vector((48, -78, 26))), "top": (Vector((0, 95, 0)), Vector((60, 60, 250))),
        "portrait": (Vector((6, 30, 5)), Vector((62, -88, 30))),
    }[SHOW]
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.data.clip_end = 3000
    cam.data.lens = 40
    cam.location = eye
    cam.rotation_euler = (aim - eye).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.2
    sun.rotation_euler = (0.7, 0.35, 0.6)
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    back = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    back.inputs[0].default_value = (0.30, 0.45, 0.62, 1)
    back.inputs[1].default_value = 0.9
    scene.world = world
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 640, 440
    scene.render.film_transparent = os.environ.get("CLEAR") is not None
    scene.render.filepath = os.environ["PREVIEW"]
    bpy.ops.render.render(write_still=True)
