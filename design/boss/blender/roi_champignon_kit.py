"""
Le Roi champignon, the northern forests' boss: a stout old boletus, a drooping plum cap with
golden scales over a gilled skirt, a big nose, a beard of pale moss, root feet, a crown of
twisted bark set with amber (too big for him once he is tiny).

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/boss/blender/roi_champignon_kit.py

writes src/assets/models/boss-roi-champignon.glb, boss-roi-champignon-far.glb (fewer sides)
and, with PREVIEW=<file.png> in the environment, a render (SHOW=king, dazed, props, face).

Conventions: Blender front = -Y, up = +Z, its left = +X (glTF: +Z front, +Y up). Units: the
map's px at his own size. No skeleton: rigid parts, each turning round its own origin
(roi-champignon-view.ts): Roi_body > _cap > _crown ; _eyes, _shut ; _armL/R, _footL/R. And the
fight's things: Ronde_cap (a bouncy cap) ; Herbe_0..2 (the grass become a forest). One
material, its colours on the vertices (COLOR_0).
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
    "stalk": "#efe0bd", "stalk_low": "#cdb383", "belly": "#f8eed4", "nose": "#e3a884",
    "plum": "#6a3468", "plum_low": "#4a2350", "plum_top": "#8a4a80", "scale": "#e6b04a",
    "gill": "#e9c9a0", "gill_low": "#b98a68", "moss": "#b9cfa0", "moss_low": "#7fa06c",
    "bark": "#8a5a30", "bark_low": "#5d3a20", "gold": "#f4c542", "amber": "#ff9a2e",
    "eye": "#fff8e4", "pupil": "#241318", "glint": "#ffffff", "brow": "#8fae78",
    "mouth": "#5c2430", "teal": "#2f9c95", "teal_low": "#1f6b6c", "teal_top": "#5cc9b4",
    "blade": "#4f9a3a", "blade_low": "#2f6a2c", "blade_top": "#8cc750",
    "clover": "#3f8f4a", "clover_top": "#74bf62", "seed": "#f7f4e6", "straw": "#b9b05a",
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

    def lathe(self, colors, profile, segs=20, wobble=None):
        """A shape turned round the vertical: (radius, height) rows, a colour a row"""
        if FAR:
            segs = max(9, segs // 2)
        rings = []
        for k, (r, z) in enumerate(profile):
            ring = []
            for s in range(1 if r == 0 else segs):
                a = s / segs * 2 * math.pi
                m, dz = wobble(a, r, z) if wobble else (1, 0)
                ring.append(self.bm.verts.new(self.at + Vector(
                    (math.cos(a) * r * m, math.sin(a) * r * m, z + dz))))
            self.paint(ring, colors[k])
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for s in range(segs):
                t = (s + 1) % segs
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    self.bm.faces.new((a[0], b[t], b[s]))
                elif len(b) == 1:
                    self.bm.faces.new((a[s], a[t], b[0]))
                else:
                    self.bm.faces.new((a[s], a[t], b[t], b[s]))

    def leaf(self, color, tip_color, points, wides, thick=0.25):
        """A blade along points, its width at each"""
        points = [Vector(p) for p in points]
        rows = []
        for k, p in enumerate(points):
            way = (points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]).normalized()
            side = way.cross(Vector((0.35, -1, 0.05))).normalized()
            up = side.cross(way)
            w = wides[k] / 2
            row = [self.bm.verts.new(p + v) for v in
                   (-side * w, up * thick, side * w, -up * thick)]
            self.paint(row, tip_color if k >= len(points) - 1 else color)
            rows.append(row)
        for a, b in zip(rows, rows[1:]):
            for s in range(4):
                self.bm.faces.new((a[s], a[(s + 1) % 4], b[(s + 1) % 4], b[s]))
        self.bm.faces.new(rows[0][::-1])
        self.bm.faces.new(rows[-1])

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


def rx(a):
    return Matrix.Rotation(a, 4, "X")


def king():
    at = Vector((0, 0, 0))
    body = Part("Roi_body", at)
    body.lathe(["stalk_low", "stalk_low", "stalk", "stalk", "stalk", "belly", "stalk", "stalk"],
               [(0, 1.2), (8.2, 1.2), (11.2, 3.2), (12.2, 6.2), (11.4, 9.6), (9.4, 13.6),
                (8.2, 18), (0, 22)], 22,
               lambda a, r, z: (1 + 0.03 * math.sin(a * 5), 0))
    # (his belly, his nose, his moustache and beard of moss)
    body.ball("belly", (0, -3.2, 6.0), (8.4, 8.4, 4.8), segs=16, rings=9)
    body.ball("nose", (0, -10.6, 14.2), (2.5, 2.6, 2.1), segs=12, rings=8)
    for s in (1, -1):
        body.ball("moss", (s * 3.0, -10.6, 12.2), (3.4, 1.8, 1.5),
                  Matrix.Rotation(s * 0.35, 4, "Y"), 10, 6)
        body.ball("moss", (s * 6.1, -9.2, 11.0), (1.9, 1.3, 1.1),
                  Matrix.Rotation(s * 0.7, 4, "Y"), 8, 5)
    for x, y, z, w, long in ((0, -10.4, 11.4, 2.8, 8.6), (3.2, -10.0, 11.0, 2.3, 6.6),
                             (-3.2, -10.0, 11.0, 2.3, 6.6), (5.9, -8.8, 10.6, 1.8, 4.8),
                             (-5.9, -8.8, 10.6, 1.8, 4.8)):
        body.tube("moss", [(x, y, z), (x * 1.04, y - 2.0, z - long * 0.45),
                           (x * 0.9, y - 2.5, z - long * 0.8), (x * 0.72, y - 2.2, z - long)],
                  [w * 0.8, w, w * 0.6, 0.15], 7, 0.7)
    root = body.done()

    eyes = Part("Roi_eyes", at)
    shut = Part("Roi_shut", at)
    for s in (1, -1):
        p = Vector((s * 3.6, -8.5, 17.6))
        eyes.ball("eye", p, (2.05, 1.5, 2.3), segs=12, rings=8)
        eyes.ball("pupil", p + Vector((-s * 0.35, -1.2, -0.1)), (1.0, 0.6, 1.35), segs=10, rings=6)
        eyes.ball("glint", p + Vector((s * 0.1, -1.8, 0.6)), (0.36, 0.2, 0.36), segs=6, rings=4)
        # (thick brows: a grumpy old king)
        eyes.tube("brow", [p + Vector((-s * 2.0, -1.5, 1.6)), p + Vector((0, -1.9, 2.4)),
                           p + Vector((s * 2.3, -0.9, 2.7))], [0.55, 0.95, 0.3], 6)
        # (dazed: a cross)
        for t in (0.8, -0.8):
            w = Vector((math.cos(t) * 1.7, 0, math.sin(t) * 1.7))
            q = p + Vector((0, -1.2, 0))
            shut.tube("pupil", [q - w, q + w], [0.45, 0.45], 5)
    eyes.done(root)
    shut.done(root)

    # ---- His cap: drooping, wavy, golden scales ----
    neck = Vector((0, 1.0, 19.6))
    cap = Part("Roi_cap", neck)
    wave = lambda a, r, z: (1 + 0.035 * math.sin(a * 4 + 0.7) * (r / 18),
                            # (raised over his face, drooping behind)
                            (r / 18) ** 2 * (-2.6 * math.sin(a) - 0.5 * math.sin(a * 5)))
    cap.lathe(["gill_low", "gill", "gill", "plum_low", "plum_low", "plum", "plum", "plum", "plum_top",
               "plum_top"],
              [(6.5, 1.6), (11, 2.4), (15.4, 1.7), (17.4, 1.2), (17.9, 2.4), (16.9, 4.9),
               (14.3, 7.5), (10.2, 9.5), (5.4, 10.6), (0, 10.9)], 26, wave)
    # (gills)
    for k in range(0 if FAR else 26):
        a = k / 26 * 2 * math.pi
        d = Vector((math.cos(a), math.sin(a), 0))
        cap.leaf("gill_low", "gill_low", [neck + d * 7 + Vector((0, 0, 1.3 - 0.4 * d.y)),
                 neck + d * 11 + Vector((0, 0, 1.9 - 1.0 * d.y)),
                 neck + d * 15 + Vector((0, 0, 1.2 - 1.8 * d.y))],
                 [0.4, 0.4, 0.3], 0.5)
    random.seed(4)
    for ring, count, r, z, size in ((0, 9, 15.8, 6.3, 2.0), (1, 6, 11.3, 9.2, 1.6)):
        for k in range(count):
            a = (k + 0.5 * ring + random.uniform(-0.16, 0.16)) / count * 2 * math.pi
            d = Vector((math.cos(a), math.sin(a), 0))
            tilt = d.lerp(Vector((0, 0, 1)), 0.42 + 0.3 * ring).normalized()
            w = size * random.uniform(0.75, 1.15)
            cap.ball("scale", neck + d * (r - 0.4) + Vector((0, 0, z - 0.4 - 2.6 * (r / 18) ** 2 * d.y)), (w, w * 0.82, 0.55),
                     tilt.to_track_quat("Z", "Y").to_matrix().to_4x4(), 7, 4)
    hat = cap.done(root)

    # ---- His crown: twisted bark, golden points, amber ----
    top = neck + Vector((0, 0, 9.4))
    crown = Part("Roi_crown", top)
    turns = 10 if FAR else 22
    for k, (color, h) in enumerate((("bark", 0.4), ("bark_low", 1.2), ("bark", 2.0))):
        crown.tube(color, [top + Vector((math.cos(a) * 6.5, math.sin(a) * 6.5,
                                         h + 0.25 * math.sin(a * 5 + k * 2)))
                           for a in (s / turns * 2 * math.pi for s in range(turns + 1))],
                   [0.72] * (turns + 1), 5)
    for k in range(7):
        a = (k / 7) * 2 * math.pi - math.pi / 2
        d = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-d.y, d.x, 0))
        tall = 5.6 if k % 2 == 0 else 4.4
        crown.leaf("gold", "gold", [top + d * 6.6 + Vector((0, 0, 1.6)),
                   top + d * 7.2 + Vector((0, 0, 1.6 + tall * 0.55)),
                   top + d * 7.6 + side * 0.2 + Vector((0, 0, 1.6 + tall))], [3.6, 2.4, 0.3], 0.5)
        crown.ball("amber", top + d * 7.2 + Vector((0, 0, 1.4)), (0.95, 0.95, 1.05), segs=7, rings=5)
    crown.done(hat)

    # ---- His arms, his root feet ----
    for s, side in ((1, "L"), (-1, "R")):
        at = Vector((s * 11.2, -1.0, 9.2))
        arm = Part("Roi_arm" + side, at)
        arm.tube("stalk", [at, at + Vector((s * 2.6, -0.8, -1.6)), at + Vector((s * 3.6, -2.6, -3.6))],
                 [1.3, 1.25, 1.1], 7)
        arm.ball("stalk", at + Vector((s * 3.8, -3.1, -4.3)), (1.9, 1.9, 1.8), segs=10, rings=7)
        arm.ball("stalk", at + Vector((s * 2.4, -3.9, -4.0)), (0.75, 0.75, 1.0), segs=7, rings=5)
        arm.done(root)
        at = Vector((s * 5.4, -1.6, 2.4))
        foot = Part("Roi_foot" + side, at)
        foot.ball("bark", at + Vector((s * 0.5, -1.8, -0.9)), (3.4, 4.6, 1.7), segs=10, rings=6)
        for t in (-0.55, 0, 0.55):
            d = Vector((math.sin(t) + s * 0.1, -math.cos(t), 0))
            foot.tube("bark_low", [at + d * 4.2 + Vector((0, 0, -0.9)),
                                   at + d * 6.6 + Vector((0, 0, -1.5)),
                                   at + d * 7.9 + Vector((0, 0, -2.0))], [1.15, 0.8, 0.2], 6)
        foot.done(root)


def things():
    ring = Part("Ronde_cap", (0, 0, 0))
    ring.lathe(["stalk_low", "stalk", "stalk", "gill", "gill", "teal_low", "teal", "teal", "teal_top",
                "teal_top"],
               [(5.4, -6), (4.6, -2), (4.4, 0.6), (8, 1.4), (12, 0.9), (13, 1.5), (12.3, 3.4),
                (9.3, 5.0), (4.8, 5.9), (0, 6.1)], 18)
    for k in range(7):
        a = k / 7 * 2 * math.pi
        d = Vector((math.cos(a), math.sin(a), 0))
        tilt = d.lerp(Vector((0, 0, 1)), 0.75).normalized()
        ring.ball("scale", d * 9.4 + Vector((0, 0, 4.7)), (1.7, 1.5, 0.5),
                  tilt.to_track_quat("Z", "Y").to_matrix().to_4x4(), 7, 4)
    ring.ball("scale", (0, 0, 5.8), (2.3, 2.1, 0.6), segs=8, rings=4)
    ring.done()

    # ---- The grass become a forest (62 px high, its foot 2.6 px) ----
    grass = Part("Herbe_0", (0, 0, 0))
    # (a thin stalk where the kart and its camera pass, the blades fan out above)
    grass.tube("blade_low", [(0, 0, -1), (0.2, 0, 6), (0.5, 0.2, 16), (0.4, 0, 29)],
               [2.6, 1.6, 1.3, 1.1], 6)
    for a, lean, tall, wide in ((0.2, 9, 62, 5.0), (2.3, 14, 52, 4.4), (4.4, 15, 44, 4.0)):
        d = Vector((math.cos(a), math.sin(a), 0))
        grass.leaf("blade", "blade_top", [d * 0.4 + Vector((0, 0, 25)),
                   d * (1 + lean * 0.16) + Vector((0, 0, 25 + (tall - 25) * 0.4)),
                   d * (lean * 0.55) + Vector((0, 0, 25 + (tall - 25) * 0.76)),
                   d * lean + Vector((0, 0, tall * 0.95)),
                   d * (lean * 1.5) + Vector((0, 0, tall * 0.98))],
                   [1.4, wide, wide * 0.9, wide * 0.5, 0.2], 0.5)
    grass.done(smooth=False)
    clover = Part("Herbe_1", (0, 0, 0))
    clover.tube("blade_low", [(0, 0, -1), (0.6, 0.3, 16), (-0.6, 0.8, 33), (0, 0, 46)],
                [2.6, 1.5, 1.2, 1.0], 6)
    for k in range(3):
        a = k / 3 * 2 * math.pi + 0.3
        d = Vector((math.cos(a), math.sin(a), 0))
        clover.ball("clover", d * 8.2 + Vector((0, 0, 47)), (8, 6.8, 1.3),
                    Matrix.Rotation(a, 4, "Z") @ Matrix.Rotation(-0.22, 4, "Y"), 9, 5)
        clover.ball("clover_top", d * 7.6 + Vector((0, 0, 48.0)), (3.4, 2.4, 0.9),
                    Matrix.Rotation(a, 4, "Z") @ Matrix.Rotation(-0.22, 4, "Y"), 7, 4)
    clover.done(smooth=False)
    puff = Part("Herbe_2", (0, 0, 0))
    puff.tube("straw", [(0, 0, -1), (-0.6, 0, 18), (0.4, 0.5, 36), (0, 0, 52)],
              [2.5, 1.4, 1.1, 0.9], 6)
    puff.ball("straw", (0, 0, 53), (2.2, 2.2, 1.8), segs=7, rings=5)
    puff.ball("seed", (0, 0, 56), (7.6, 7.6, 7.0), segs=9, rings=6)
    puff.done(smooth=False)


def fresh():
    global MATERIAL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIAL = bpy.data.materials.new("roi_champignon")
    MATERIAL.use_nodes = True
    tree = MATERIAL.node_tree
    node = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Roughness"].default_value = 1
    color = tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    tree.links.new(color.outputs[0], node.inputs["Base Color"])


for FAR, name in ((True, "boss-roi-champignon-far"), (False, "boss-roi-champignon")):
    fresh()
    king()
    if not FAR:
        things()
    for o in bpy.data.objects:
        print("  %s: %d" % (o.name, sum(len(p.vertices) - 2 for p in o.data.polygons)))
    count = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
    print("%s: %d triangles" % (name, count))
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "src/assets/models/%s.glb" % name),
                              export_format="GLB", export_yup=True, export_animations=False)

if os.environ.get("PREVIEW"):
    show = os.environ.get("SHOW", "king")
    scene = bpy.context.scene
    obj = bpy.data.objects
    obj["Roi_eyes"].hide_render = show == "dazed"
    obj["Roi_shut"].hide_render = show != "dazed"
    spread = {"Ronde_cap": (0, 0, 0), "Herbe_0": (34, 0, 0), "Herbe_1": (62, 0, 0),
              "Herbe_2": (90, 0, 0)}
    for name, at in spread.items():
        obj[name].location = Vector(at)
    for o in obj:
        if o.name.startswith("Roi") == (show == "props"):
            o.hide_render = True
    look, eye = {"front": (Vector((0, 0, 17)), Vector((26, -92, 24))), "props": (Vector((45, 0, 26)), Vector((45, -190, 70))),
                 "face": (Vector((0, -1, 18.5)), Vector((17, -60, 22)))}.get(
        show, (Vector((0, 0, 15)), Vector((38, -84, 34))))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.location = eye
    cam.rotation_euler = (look - eye).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.7, 0.3, 0.4)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[
        0].default_value = (0.45, 0.5, 0.62, 1)
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "Standard"
    size = int(os.environ.get("SIZE", "620"))
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.film_transparent = os.environ.get("CLEAR") is not None
    scene.render.filepath = os.environ["PREVIEW"]
    bpy.ops.render.render(write_still=True)
