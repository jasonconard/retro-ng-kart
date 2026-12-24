"""
L'Aigle des cimes, the mountains' boss: a giant golden eagle, dark brown, its nape golden
as the island's small ones (hub-wildlife.ts), a white ruff, heavy brows over amber eyes, a
hooked beak that opens, wings in three jointed parts with fingered tips, big talons.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/boss/blender/aigle_kit.py

writes src/assets/models/boss-aigle.glb, boss-aigle-far.glb (fewer feathers, fewer sides) and,
with PREVIEW=<file.png> in the environment, a render (POSE=fly, perch or dive).

Conventions: Blender front = -Y, up = +Z, its left = +X (glTF: +Z front, +Y up). Units: the
map's px. No skeleton: rigid parts, each turning round its own origin (aigle-view.ts):
Aigle_body > _head > _jaw ; _tail ; _wingL > _foreL > _tipL (and R) ; _legL, _legR. At rest:
flying, its wings spread. One material, its colours on the vertices (COLOR_0).
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))
FAR = False


def rgb(code):
    """An sRGB colour, linear"""
    c = [int(code[k:k + 2], 16) / 255 for k in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


COLORS = {k: rgb(v) for k, v in {
    "brown": "#6d4324", "dark": "#472a18", "deep": "#33201a", "warm": "#8a5a2e",
    "gold": "#d9973a", "pale": "#f0c168", "snow": "#f4f1e6", "cream": "#dccfb4",
    "beak": "#f2b234", "hook": "#3b3436", "skin": "#f0a92c", "claw": "#2a2629",
    "amber": "#ffc21f", "pupil": "#120d0c", "glint": "#ffffff", "mouth": "#7a1f28",
    "tongue": "#e8606a",
}.items()}


class Part:
    """An object built piece by piece, in the model's own coordinates; its origin set last"""

    def __init__(self, name, at):
        self.name, self.at, self.bm = name, Vector(at), bmesh.new()
        self.layer = self.bm.verts.layers.float_color.new("Color")

    def paint(self, verts, color):
        for v in verts:
            v[self.layer] = (*COLORS[color], 1)

    def ball(self, color, at, size, turn=None, segs=12, rings=8):
        if FAR:
            segs, rings = max(6, segs // 2 + 1), max(4, rings // 2 + 1)
        m = Matrix.Translation(at) @ (turn or Matrix.Identity(4)) @ Matrix.Diagonal((*size, 1))
        made = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=rings, radius=1,
                                         matrix=m)
        self.paint(made["verts"], color)
        return made["verts"]

    def tube(self, color, points, radii, segs=7, flat=1.0):
        if FAR:
            segs = max(4, segs - 3)
        points = [Vector(p) for p in points]
        rings = []
        for k, p in enumerate(points):
            way = (points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]).normalized()
            side = way.cross(Vector((0, 0, 1)))
            side = side.normalized() if side.length > 0.05 else Vector((1, 0, 0))
            up = side.cross(way)
            rings.append([self.bm.verts.new(p + side * math.cos(a) * radii[k] +
                                            up * math.sin(a) * radii[k] * flat)
                          for a in (s / segs * 2 * math.pi for s in range(segs))])
        for a, b in zip(rings, rings[1:]):
            for s in range(segs):
                self.bm.faces.new((a[s], a[(s + 1) % segs], b[(s + 1) % segs], b[s]))
        self.bm.faces.new(rings[0][::-1])
        self.bm.faces.new(rings[-1])
        self.paint([v for r in rings for v in r], color)

    def feather(self, color, tip_color, root, tip, wide, up=(0, 0, 1), thick=0.35, bend=0.0):
        """A blade from root to tip, its widest past the middle, a rounded end; own vertices
        for the tip's colour"""
        root, tip, up = Vector(root), Vector(tip), Vector(up).normalized()
        way = tip - root
        side = way.normalized().cross(up).normalized()
        up = side.cross(way.normalized())
        spots = [(0, 0.45), (0.55, 1.0), (0.84, 0.82), (1.0, 0.16)]
        rows = []
        for t, w in spots:
            c = root + way * t + up * bend * math.sin(t * math.pi)
            rows.append([c - side * wide * w * 0.5, c + up * thick * (1.1 - t),
                         c + side * wide * w * 0.5, c - up * thick * (1.1 - t)])
        for k in range(3):
            shade = tip_color if k == 2 else color
            a = [self.bm.verts.new(p) for p in rows[k]]
            b = [self.bm.verts.new(p) for p in rows[k + 1]]
            self.paint(a + b, shade)
            for s in range(4):
                self.bm.faces.new((a[s], a[(s + 1) % 4], b[(s + 1) % 4], b[s]))
            if k == 2:
                self.bm.faces.new(b)

    def done(self, parent=None, smooth=True):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        for v in self.bm.verts:
            v.co -= self.at
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        for p in mesh.polygons:
            p.use_smooth = smooth
        mesh.color_attributes.active_color_index = 0
        mesh.color_attributes.render_color_index = 0
        mesh.materials.append(MATERIAL)
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.location = self.at
        if parent:
            obj.parent = parent
            obj.location = self.at - Vector(parent["at"])
        obj["at"] = list(self.at)
        return obj


def build():
    random.seed(11)
    body = Part("Aigle_body", (0, 0, 0))
    # Its chest full, its back flat, toward the tail
    body.tube("brown", [(0, -10, 2.2), (0, -8.5, 1.3), (0, -4, 0.2), (0, 2, 0), (0, 8, 0.6),
                        (0, 12.5, 1.2)], [3.4, 5.6, 7.0, 6.4, 4.4, 2.2], 14, 0.92)
    # Its belly's and back's feathers, in rows
    for row, (y, r, n) in enumerate([(-6.5, 6.4, 7), (-3, 7.0, 8), (1, 6.6, 8), (5, 5.4, 7)]):
        for k in range(n if not FAR else n // 2):
            a = (k + 0.5 * (row % 2)) / (n if not FAR else n // 2) * 2 * math.pi
            out = Vector((math.cos(a), 0, math.sin(a)))
            at = out * r * 0.93 + Vector((0, y, 0.5))
            under = math.sin(a) < -0.2
            body.feather("warm" if under else "brown", "pale" if under else "warm", at,
                         at + Vector((0, 6.2, 0)) + out * 0.7, 4.6, out, 0.3)
    # Its breast, in scales
    for row, (z, y, n) in enumerate([(-1.2, -9.4, 3), (-3.6, -7.4, 4), (-5.4, -4.6, 5)]):
        for k in range(n):
            x = (k - (n - 1) / 2) * 2.7
            root = Vector((x, y, z))
            out = Vector((x * 0.12, -0.5 + row * 0.12, -0.8))
            body.feather("warm", "pale", root + out * 0.4, root + out * 0.9 + Vector((0, 4.6, -2.0)), 3.2, out, 0.3)
    # Its ruff, round the foot of its neck
    for row, (at, r, long, color, tip) in enumerate([
            ((0, -8.2, 2.6), 5.6, 7.6, "cream", "snow"),
            ((0, -10.0, 3.9), 5.0, 6.8, "snow", "snow")]):
        n = 7 if FAR else 13
        axis = Vector((0, -0.82, 0.57))
        turn = axis.to_track_quat("Z", "Y").to_matrix()
        for k in range(n):
            a = (k + 0.5 * row) / n * 2 * math.pi
            out = turn @ Vector((math.cos(a), math.sin(a), 0))
            root = Vector(at) + out * r * 0.85
            body.feather(color, tip, root, root - axis * long * 0.72 + out * long * 0.62, 3.0,
                         out, 0.35)
    body = body.done()

    # Its head: turned to look at the kart
    neck = (0, -9.5, 3.2)
    head = Part("Aigle_head", neck)
    head.tube("brown", [(0, -8, 2.4), (0, -11.5, 4.6), (0, -14, 7.0)], [5.0, 4.4, 4.0], 12)
    head.ball("gold", (0, -15.2, 8.4), (4.5, 5.2, 4.4), segs=14, rings=9)
    # Its golden crest, swept back
    crest = [(0, 11.9, 9), (-1.7, 11.4, 8), (1.7, 11.4, 8), (-3.2, 10.0, 7.2), (3.2, 10.0, 7.2)]
    if not FAR:
        crest += [(-0.9, 12.3, 5.6), (0.9, 12.3, 5.6), (-4.0, 7.8, 6.6), (4.0, 7.8, 6.6)]
    for x, z, long in crest:
        root = Vector((x * 0.9, -14.4, z))
        head.feather("gold", "pale", root, root + Vector((x * 0.35, long, 1.4 - abs(x) * 0.5)),
                     2.6, (x * 0.3, 0, 1), 0.5, 0.6)
    # Its beak: thick, hooked
    head.tube("beak", [(0, -18.6, 8.3), (0, -20.8, 8.4), (0, -23.0, 7.8), (0, -24.4, 6.3)],
              [2.3, 2.0, 1.45, 0.8], 9)
    head.tube("hook", [(0, -24.1, 6.8), (0, -24.75, 5.4), (0, -24.3, 3.9)], [0.95, 0.65, 0.08], 7)
    for s in (-1, 1):
        turn = Matrix.Rotation(s * 0.5, 4, "Z")
        head.ball("deep", (s * 3.05, -17.5, 9.2), (1.35, 1.9, 1.75), turn, 10, 7)
        head.ball("amber", (s * 3.45, -17.95, 9.1), (1.15, 1.45, 1.35), turn, 10, 7)
        head.ball("pupil", (s * 3.98, -18.55, 9.1), (0.6, 0.75, 0.85), turn, 8, 6)
        if not FAR:
            head.ball("glint", (s * 4.2, -19.1, 9.65), (0.3, 0.3, 0.32), None, 6, 4)
        # (the brow, heavy, low toward the beak: proud)
        head.feather("dark", "dark", (s * 1.2, -20.2, 9.7), (s * 4.7, -14.6, 11.6), 2.6,
                     (s * 0.25, -0.35, 1), 0.75)
    head = head.done(body)

    jaw = Part("Aigle_jaw", (0, -17.6, 6.6))
    jaw.tube("beak", [(0, -17.4, 6.3), (0, -20.2, 6.2), (0, -22.6, 6.0)], [1.7, 1.35, 0.35], 7,
             0.55)
    jaw.ball("mouth", (0, -18.7, 6.85), (1.35, 2.2, 0.35), None, 8, 5)
    jaw.ball("tongue", (0, -19.9, 7.05), (0.6, 1.7, 0.3), None, 8, 5)
    jaw.done(head)

    tail = Part("Aigle_tail", (0, 11, 1))
    n = 5 if FAR else 9
    for k in range(n):
        t = k / (n - 1) * 2 - 1
        a = t * 0.62
        root = Vector((t * 1.6, 10.5, 1.0 - abs(t) * 0.4))
        tail.feather("cream" if abs(t) < 0.99 else "brown", "dark", root,
                     root + Vector((math.sin(a), math.cos(a), -0.05)) * (16 - 2.2 * t * t),
                     5.6 if FAR else 4.4, (0, 0, 1), 0.4)
    for k in range(3 if FAR else 5):
        t = k / (2 if FAR else 4) * 2 - 1
        root = Vector((t * 2, 9, 1.9))
        tail.feather("brown", "warm", root, root + Vector((t * 2.2, 8.5, 0)), 3.8, (0, 0, 1),
                     0.4)
    tail.done(body)

    for s, side in ((1, "L"), (-1, "R")):
        x0, x1, x2 = 5.0, 21.0, 36.0
        wing = Part("Aigle_wing" + side, (s * x0, -5.2, 2.8))
        wing.tube("brown", [(s * 3.2, -4.6, 2.4), (s * 9, -6.6, 3.2), (s * 16, -8.2, 3.6),
                            (s * 22.2, -8.6, 3.6)], [3.0, 2.7, 2.2, 1.8], 8, 0.75)
        rows(wing, s, x0 - 0.8, x1, -4.4, -6.4, 15.5, 17.0, 5 if FAR else 8, 0.03)
        inner = wing.done(body)

        fore = Part("Aigle_fore" + side, (s * x1, -8.2, 3.6))
        fore.tube("brown", [(s * 20.6, -8.5, 3.6), (s * 27, -9.8, 3.8), (s * 33, -9.4, 3.8),
                            (s * 37, -7.8, 3.7)], [1.9, 1.8, 1.55, 1.1], 8, 0.75)
        rows(fore, s, x1 - 0.6, x2, -6.4, -6.2, 17.0, 17.5, 4 if FAR else 7, 0.16)
        outer = fore.done(inner)

        tip = Part("Aigle_tip" + side, (s * x2, -8.0, 3.7))
        fingers = 5 if FAR else 7
        for k in range(fingers):
            t = k / (fingers - 1)
            a = 0.08 + t * 1.05
            root = Vector((s * (x2 - 0.5 - t * 1.6), -8.4 + t * 4.0, 3.7 - t * 0.25))
            long = 17.5 - 3.4 * abs(t - 0.3)
            tip.feather("dark", "deep", root,
                        root + Vector((s * math.cos(a), math.sin(a), 0.1 - 0.05 * t)) * long,
                        3.5, (0, 0, 1), 0.36, 0.8)
        for k in range(2 if FAR else 4):
            t = k / (1 if FAR else 3)
            a = 0.25 + t * 0.95
            root = Vector((s * (x2 - 1.4), -8.6 + t * 3.0, 4.1))
            tip.feather("warm", "gold", root,
                        root + Vector((s * math.cos(a), math.sin(a), 0)) * 7.4, 3.3,
                        (0, 0, 1), 0.36)
        tip.done(outer)

        leg = Part("Aigle_leg" + side, (s * 3.4, 3.0, -3.0))
        leg.ball("warm", (s * 3.6, 3.2, -5.4), (2.9, 3.4, 4.4), None, 10, 7)
        for k in range(3 if FAR else 6):
            a = k / (3 if FAR else 6) * 2 * math.pi
            out = Vector((math.cos(a), math.sin(a), 0))
            root = Vector((s * 3.6, 3.2, -6.4)) + out * 2.2
            leg.feather("warm", "pale", root, root + Vector((0, 0, -4.6)) - out * 0.8, 2.8, out,
                        0.35)
        leg.tube("skin", [(s * 3.6, 3.2, -9), (s * 3.6, 3.0, -13.2)], [1.25, 1.1], 7)
        for a, long in ((-0.55, 4.6), (0, 5.2), (0.55, 4.6), (math.pi, 3.4)):
            way = Vector((math.sin(a), -math.cos(a), 0))
            foot = Vector((s * 3.6, 3.0, -13.2))
            leg.tube("skin", [foot, foot + way * long * 0.6 + Vector((0, 0, 0.2)),
                              foot + way * long + Vector((0, 0, -0.7))], [1.05, 0.95, 0.7], 6)
            leg.tube("claw", [foot + way * long * 0.93 + Vector((0, 0, -0.4)),
                              foot + way * (long + 1.5) + Vector((0, 0, -0.5)),
                              foot + way * (long + 2.2) + Vector((0, 0, -2.0))],
                     [0.72, 0.55, 0.06], 5)
        leg.done(body)
    return body


def rows(part, s, x0, x1, y0, y1, long0, long1, count, sweep):
    """A wing part's feathers: the long ones, over them two rows of coverts"""
    for k in range(count):
        t = (k + 0.5) / count
        x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        a = sweep * (0.4 + t)
        way = Vector((s * math.sin(a), math.cos(a), -0.04))
        wide = (x1 - x0) / count * 1.5
        root = Vector((s * x, y - 1, 2.9))
        part.feather("dark", "deep", root, root + way * (long0 + (long1 - long0) * t), wide,
                     (0, 0, 1), 0.36)
        root = Vector((s * x, y - 1.6, 3.6))
        part.feather("brown", "warm", root, root + way * 10.2, wide * 1.02, (0, 0, 1), 0.36)
        if not FAR:
            root = Vector((s * (x + 0.8), y - 2.2, 4.3))
            part.feather("warm", "gold", root, root + way * 6.0, wide * 1.02, (0, 0, 1), 0.36)


POSES = {
    # (wing: sweep back, roll down, droop ; fore ; tip) degrees, body pitch
    "fly": dict(wing=(0, 0, 14), fore=(0, 0, -8), tip=(0, 0, -6), body=0, head=0, leg=70),
    "perch": dict(wing=(-86, 74, 0), fore=(-8, 4, 0), tip=(8, 0, 0), body=46, head=-46,
                  leg=-46),
    "dive": dict(wing=(-48, 14, 8), fore=(-26, 0, 0), tip=(-14, 0, 0), body=-32, head=10,
                 leg=40),
}


def pose(name):
    p = POSES[name]
    obj = bpy.data.objects
    r = math.radians
    obj["Aigle_body"].rotation_euler = (r(-p["body"]), 0, 0)
    obj["Aigle_head"].rotation_euler = (r(-p["head"]), 0, 0)
    for s, side in ((1, "L"), (-1, "R")):
        for part in ("wing", "fore", "tip"):
            sweep, roll, lift = p[part]
            obj["Aigle_" + part + side].rotation_euler = (
                Matrix.Rotation(-s * r(lift), 3, "Y") @ Matrix.Rotation(-s * r(sweep), 3, "Z") @
                Matrix.Rotation(r(roll), 3, "X")).to_euler()
        obj["Aigle_leg" + side].rotation_euler = (r(-p["leg"]), 0, 0)


def fresh():
    global MATERIAL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIAL = bpy.data.materials.new("aigle")
    MATERIAL.use_nodes = True
    tree = MATERIAL.node_tree
    node = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Roughness"].default_value = 1
    color = tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    tree.links.new(color.outputs[0], node.inputs["Base Color"])


for FAR, name in ((True, "boss-aigle-far"), (False, "boss-aigle")):
    fresh()
    build()
    count = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
    print("%s: %d triangles" % (name, count))
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "src/assets/models/%s.glb" % name),
                              export_format="GLB", export_yup=True, export_animations=False)

if os.environ.get("PREVIEW"):
    pose(os.environ.get("POSE", "fly"))
    scene = bpy.context.scene
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    far = 1.0 if os.environ.get("POSE") == "perch" else 1.75
    cam.location = Vector((38, -72, 22)) * far
    cam.rotation_euler = (Vector((0, 0, 2)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.7, 0.3, 0.4)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[
        0].default_value = (0.5, 0.62, 0.75, 1)
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 620, 520
    scene.render.filepath = os.environ["PREVIEW"]
    bpy.ops.render.render(write_still=True)
