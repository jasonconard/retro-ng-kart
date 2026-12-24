"""
La Moissonneuse, the countryside's boss: a combine harvester as big as a barn, alive and bad
tempered as a bull. Her header is her jaw (its reel turns, its teeth are her blades, in three
thirds that break off one by one), her two headlamps glare under a steel brow, two bent
exhausts are her horns, straw makes her mane, her unloading auger is her tail, and under the
hood at her back burns her engine.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/boss/blender/moissonneuse_kit.py

writes src/assets/models/boss-moissonneuse.glb and boss-moissonneuse-far.glb ; with
PREVIEW=<file.png>, a render (SHOW=face, side, back, open, things, far).

Conventions: Blender front = -Y, up = +Z, its left = +X (glTF: +Z front, +Y up). Units: the
map's px. Rigid parts, each with its joint as its origin, none parented (moissonneuse-view.ts
holds them). moissonneuse.ts gives her size: keep both alike.
"""
import math
import os
import random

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
    "paint": "#2f7f8c", "paint_low": "#1b4f60", "paint_top": "#58aeb0",
    "worn": "#4d8f8f", "worn_low": "#2c5f69", "worn_top": "#86c0b4",
    "cream": "#e4d3a4", "cream_low": "#a89066", "cream_top": "#fbf0cc",
    "rust": "#a8532f", "rust_low": "#6d3226", "rust_top": "#d27c46",
    "iron": "#454b58", "iron_low": "#2a2d38", "iron_top": "#6f7887",
    "steel": "#a9b6c0", "steel_low": "#6c7a88", "steel_top": "#e8f1f4",
    "tyre": "#34313a", "tyre_low": "#211f27", "tyre_top": "#524d58",
    "straw": "#dba83f", "straw_low": "#a2702a", "straw_top": "#fbd673",
    "hay": "#e3b650", "hay_low": "#ad7d30", "hay_top": "#ffe08a",
    "rope": "#9c5a35", "rope_low": "#6d3b28", "rope_top": "#c27c4c",
    "glass": "#23384a", "glass_low": "#15222f", "glass_top": "#3d6076",
    "ember": "#ff8a2b", "ember_low": "#e0481c", "ember_top": "#ffd25e",
    "eye": "#ffd95a", "eye_low": "#ffa52e", "eye_top": "#fff6bf",
    "stone": "#9aa0a4", "stone_low": "#62697a", "stone_top": "#cfd3cb",
    "moss": "#7fa050", "moss_low": "#4f7440", "moss_top": "#a9c867",
    "crack": "#4a4656", "crack_low": "#322f3d", "crack_top": "#5f5a6b",
    "split": "#c08a5c", "split_low": "#86583f", "split_top": "#e4b584",
    "dark": "#1d1a24",
}.items()}


def look(name):
    return name, name + "_low", name + "_top"


class Part:
    """An object built of faceted pieces, in the model's own coordinates; its origin set last"""

    def __init__(self, name, at=(0, 0, 0)):
        self.name, self.at, self.bm = name, Vector(at), bmesh.new()
        self.layer = self.bm.loops.layers.float_color.new("Color")

    def tint(self, faces, tones, tops=0.55, low=-0.35, shade=1.0):
        for f in faces:
            f.normal_update()
            z = f.normal.z
            c = COLORS[tones[2] if z > tops else tones[1] if z < low else tones[0]]
            for loop in f.loops:
                loop[self.layer] = (*(min(1, v * shade) for v in c), 1)

    def face(self, points, tones, shade=1.0):
        f = self.bm.faces.new([self.bm.verts.new(Vector(p)) for p in points])
        self.tint([f], tones, shade=shade)
        return f

    def lump(self, tones, at, size, seed, turn=None, count=26, tops=0.55, rough=0.12):
        rnd = random.Random(seed)
        n = max(9, count // 2) if FAR else count
        m = Matrix.Translation(at) @ (turn or Matrix.Identity(4))
        verts = []
        for k in range(n):
            z = 1 - 2 * (k + 0.5) / n
            a = k * 2.39996 + rnd.uniform(-0.3, 0.3)
            r = math.sqrt(1 - z * z)
            s = 1 + rnd.uniform(-rough, rough)
            verts.append(self.bm.verts.new(m @ Vector(
                (math.cos(a) * r * size[0] * s, math.sin(a) * r * size[1] * s, z * size[2] * s))))
        made = bmesh.ops.convex_hull(self.bm, input=verts)
        faces = [g for g in made["geom"] if isinstance(g, bmesh.types.BMFace)]
        loose = [v for v in verts if v.is_valid and not v.link_faces]
        bmesh.ops.delete(self.bm, geom=loose, context="VERTS")
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self.tint(faces, tones, tops)

    def loft(self, tones, rings, closed=True, caps=(True, True), shade=1.0, tops=0.55):
        """Rings of as many points each, joined"""
        made = [[self.bm.verts.new(Vector(p)) for p in ring] for ring in rings]
        n, faces = len(made[0]), []
        for a, b in zip(made, made[1:]):
            for k in range(n if closed else n - 1):
                j = (k + 1) % n
                faces.append(self.bm.faces.new((a[k], a[j], b[j], b[k])))
        if closed and caps[0]:
            faces.append(self.bm.faces.new(made[0][::-1]))
        if closed and caps[1]:
            faces.append(self.bm.faces.new(made[-1]))
        if closed:
            bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self.tint(faces, tones, tops, shade=shade)

    def tube(self, tones, points, radii, sides=6, caps=(True, True), squash=1.0, shade=1.0):
        """A limb, a mast, a rope: a tube along points; radii one each"""
        points = [Vector(p) for p in points]
        sides = max(3, sides - 2) if FAR else sides
        rings = []
        for k, p in enumerate(points):
            way = (points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]).normalized()
            side = way.cross(Vector((0.13, 1, 0.21)))
            side = side.normalized() if side.length > 0.05 else Vector((1, 0, 0))
            up = side.cross(way)
            r = max(radii[k], 0.02)
            rings.append([p + side * math.cos(a) * r + up * math.sin(a) * r * squash
                          for a in (s / sides * 2 * math.pi for s in range(sides))])
        self.loft(tones, rings, caps=caps, shade=shade)

    def beam(self, tones, a, b, wide, tall, up=(0, 0, 1), shade=1.0, end=1.0):
        """A squared timber from a to b (end: its section there, a share of the first)"""
        a, b = Vector(a), Vector(b)
        way = (b - a).normalized()
        side = way.cross(Vector(up))
        side = side.normalized() if side.length > 0.01 else Vector((1, 0, 0))
        up = side.cross(way)
        rings = []
        for p, k in ((a, 1.0), (b, end)):
            w, h = side * wide * k / 2, up * tall * k / 2
            rings.append([p - w - h, p + w - h, p + w + h, p - w + h])
        self.loft(tones, rings, shade=shade)

    def spike(self, tones, foot, tip, r, sides=5):
        self.tube(tones, (foot, tip), (r, 0.02), sides, caps=(True, False))

    def done(self):
        for v in self.bm.verts:
            v.co -= self.at
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        for p in mesh.polygons:
            p.use_smooth = False
        mesh.color_attributes.active_color_index = 0
        mesh.color_attributes.render_color_index = 0
        mesh.materials.append(MATERIAL)
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.location = self.at
        return obj


def ry(a):
    return Matrix.Rotation(a, 4, "Y")


def rx(a):
    return Matrix.Rotation(a, 4, "X")


def rz(a):
    return Matrix.Rotation(a, 4, "Z")


PAINT, WORN, CREAM, RUST = look("paint"), look("worn"), look("cream"), look("rust")
IRON, STEEL, TYRE, STRAW = look("iron"), look("steel"), look("tyre"), look("straw")
HAY, ROPE, GLASS, EMBER = look("hay"), look("rope"), look("glass"), look("ember")
EYE, STONE, MOSS, CRACK = look("eye"), look("stone"), look("moss"), look("crack")
SPLIT, DARK = look("split"), ("dark",) * 3


def box(part, tones, x, y, z, shade=1.0):
    """A box: its (from, to) on each axis"""
    (x0, x1), (y0, y1), (z0, z1) = x, y, z
    part.loft(tones, [[(x0, y0, h), (x1, y0, h), (x1, y1, h), (x0, y1, h)] for h in (z0, z1)],
              shade=shade)


def slab(part, tones, profile, half, shade=1.0, end=None):
    """A side's outline (y, z), as wide as 2 x half (end: narrower on its top points)"""
    n = len(profile)
    wide = end or [half] * n
    part.loft(tones, [[(-w, y, z) for (y, z), w in zip(profile, wide)],
                      [(w, y, z) for (y, z), w in zip(profile, wide)]], shade=shade)


def tuft(part, at, way, long, seed, count=5, r=1.0):
    """A handful of straws, stiff"""
    rnd = random.Random(seed)
    for _ in range(max(2, count // 2) if FAR else count):
        tip = Vector(at) + Vector(way) * long * rnd.uniform(0.7, 1.1) + Vector(
            [rnd.uniform(-1, 1) * long * 0.28 for _ in range(3)])
        part.spike(STRAW if rnd.random() < 0.6 else HAY, at, tip, r, 3 if FAR else 4)


# ---- Herself --------------------------------------------------------------------------------

def body():
    b = Part("Corps")
    # The hull: a bull's shoulders high in front, its rump lower
    slab(b, PAINT, [(-34, 17), (-37, 34), (-30, 53), (4, 57), (27, 50), (30, 44), (30, 19),
                    (20, 14), (-24, 13)], 21, end=[19, 20, 18, 18, 17, 19, 19, 17, 17])
    # A cream band along each flank, its rust, its rivets
    for s in (-1, 1):
        b.beam(CREAM, (s * 20.6, -33, 33), (s * 19.8, 29, 31), 1.6, 5)
        b.beam(RUST, (s * 19.6, -26, 17), (s * 19.4, 24, 17), 2.4, 4)
        # Her side panels, dented
        b.beam(WORN, (s * 19.8, -20, 44), (s * 19, 3, 45), 2.4, 10)
        b.beam(WORN, (s * 19.2, 8, 43), (s * 18.6, 26, 41), 2.4, 9)
        b.beam(RUST, (s * 20.8, -8, 41), (s * 20.4, -2, 47), 1.4, 3)
        if not FAR:
            for k in range(7):
                b.lump(STEEL, (s * 21.6, -28 + k * 9, 33), (0.7, 0.9, 0.9), k, count=8)
            # Ventilation slits
            for k in range(4):
                b.beam(DARK, (s * 19.9, 11 + k * 4, 39), (s * 19.6, 12 + k * 4, 46), 1.4, 1.4)
            # A patch, badly riveted
            b.beam(CREAM, (s * 20.9, -17, 24), (s * 20.8, -9, 25), 1.2, 6, shade=0.86)
        # Her mudguards, over the front wheels
        b.tube(PAINT, [(s * 24, -30 + 17 * math.cos(a), 17 + 17 * math.sin(a) + 1)
                       for a in (math.radians(d) for d in range(10, 171, 32))], [5.4] * 6, 4,
               squash=0.5)
        b.beam(IRON, (s * 14, -18, 17), (s * 27, -18, 17), 5, 5, up=(0, 1, 0))
        b.beam(IRON, (s * 12, 24, 11), (s * 25, 24, 11), 4, 4, up=(0, 1, 0))
    # The grain bin on her back: a flared hopper brimming with grain
    b.loft(WORN, [[(-15, -8, 55), (15, -8, 55), (15, 21, 51), (-15, 21, 51)],
                  [(-21, -13, 66), (21, -13, 66), (21, 26, 63), (-21, 26, 63)]])
    b.loft(RUST, [[(-21.8, -13.8, 65), (21.8, -13.8, 65), (21.8, 26.8, 62), (-21.8, 26.8, 62)],
                  [(-21.8, -13.8, 67.4), (21.8, -13.8, 67.4), (21.8, 26.8, 64.4),
                   (-21.8, 26.8, 64.4)]])
    b.lump(HAY, (0, 6, 64), (18, 16, 8), 4, count=30)
    # Her head: the cab, leaning forward, its dark windscreen as a brow's shadow
    slab(b, PAINT, [(-31, 50), (-41, 55), (-39, 70), (-33, 74), (-15, 73), (-13, 54)], 15,
         end=[15, 14, 14, 13, 13, 15])
    b.loft(GLASS, [[(-11.5, -41.6, 57), (11.5, -41.6, 57), (11, -40, 69), (-11, -40, 69)],
                   [(-11.5, -40, 57), (11.5, -40, 57), (11, -38, 69), (-11, -38, 69)]])
    for s in (-1, 1):
        b.beam(GLASS, (s * 14.4, -34, 63), (s * 14.2, -20, 63), 1.2, 11)
        b.beam(IRON, (s * 5, -42.4, 57), (s * 3.4, -40.6, 69.4), 1, 1)
    # Its roof, a hard hat of steel, scratched
    slab(b, CREAM, [(-45, 71), (-44, 75), (-30, 79), (-14, 77), (-11, 73)], 17,
         end=[15, 14, 15, 15, 16])
    b.beam(RUST, (-9, -37, 77.4), (-3, -23, 79), 3, 1.2)
    # Her muzzle: the feeder's throat, down to the header
    b.loft(IRON, [[(-13, -31, 43), (13, -31, 43), (13, -31, 19), (-13, -31, 19)],
                  [(-14, -47, 28), (14, -47, 28), (14, -45, 8), (-14, -45, 8)]])
    b.beam(PAINT, (-14.6, -36, 41), (-14.6, -47, 30), 2.4, 6)
    b.beam(PAINT, (14.6, -36, 41), (14.6, -47, 30), 2.4, 6)
    # Her nostrils (two vents) and the grille between her eyes
    for s in (-1, 1):
        b.lump(DARK, (s * 6.5, -42.6, 33.5), (2.8, 1.6, 2), 3, count=12)
        # The sockets of her eyes, on the shoulders, turned in
        b.tube(IRON, [(s * 13, -33, 47), (s * 13.6, -42, 46.6)], [7.8, 8.6], 10)
        # Her horns: the exhausts, bent out and forward, their tips burnt
        b.tube(IRON, [(s * 14, -20, 60), (s * 23, -21, 68), (s * 29, -25, 77), (s * 28, -33, 84)],
               [4.2, 4, 3.4, 2.7], 7)
        b.tube(RUST, [(s * 28.3, -31, 82), (s * 27.4, -36, 87)], [3.2, 2.5], 7)
        b.tube(STEEL, [(s * 16.6, -20.3, 62.4), (s * 19, -20.6, 64.6)], [4.9, 4.9], 7)
    for k in range(0 if FAR else 4):
        b.beam(CREAM, (-5.6 + k * 0.5, -37.4 - k * 0.9, 51 - k * 2.9),
               (5.6 - k * 0.5, -37.4 - k * 0.9, 51 - k * 2.9), 1.4, 1.4)
    # Her mane of straw, from her brow to her shoulders
    for k in range(7 if FAR else 12):
        a = (k + 0.5) / (7 if FAR else 12) * 2 - 1
        tuft(b, (a * 14, -14 + abs(a) * 3, 73 - abs(a) * 5), (a * 0.8, 0.35, 0.8), 13, k)
        tuft(b, (a * 17, -10, 66 - abs(a) * 4), (a, 0.5, 0.35), 12, k + 40, 4)
    # A ladder on one side, never straight again
    if not FAR:
        for y in (-12, -5):
            b.tube(STEEL, [(23, y, 20), (22, y + 1.4, 43)], [0.8, 0.8], 4)
        for k in range(5):
            b.tube(STEEL, [(23 - k * 0.2, -12 + k * 0.3, 23 + k * 4.4),
                           (23 - k * 0.2, -5 + k * 0.3, 23 + k * 4.4)], [0.7, 0.7], 4)
    # The straw caught under her, and at her back the engine's bay, black
    for k in range(3 if FAR else 7):
        tuft(b, (-14 + k * 4.6, 28, 16), (0.1 * (k - 3), 0.8, -0.5), 9, k + 90, 4, 0.8)
    box(b, DARK, (-14.6, 14.6), (28, 31), (20, 43))
    b.beam(IRON, (-17, 31, 18), (17, 31, 18), 4, 4)
    b.done()


def header():
    """Her jaw: the trough, its two cheeks, its auger, its bent dividers"""
    b = Part("Barre", (0, -40, 14))
    b.loft(PAINT, [[(-33, -47, 27), (33, -47, 27), (33, -44, 27), (-33, -44, 27)],
                   [(-33, -46, 8), (33, -46, 8), (33, -42, 8), (-33, -42, 8)],
                   [(-33, -58, 3), (33, -58, 3), (33, -56, 1.6), (-33, -56, 1.6)]])
    b.beam(CREAM, (-33, -45.6, 27.6), (33, -45.6, 27.6), 4.6, 2.4)
    for s in (-1, 1):
        slab_at(b, PAINT, [(-44, 28), (-53, 24), (-64, 9), (-71, 3), (-62, 1), (-43, 3)], s * 33.6, 1.8)
        slab_at(b, CREAM, [(-50, 21), (-58, 11), (-62, 5), (-50, 5)], s * 35.2, 0.6)
        b.spike(STEEL, (s * 33.6, -63, 5), (s * 33.6, -77, 4), 3)
    # The auger in its throat
    b.tube(STEEL, [(-32, -50.5, 9), (32, -50.5, 9)], [2.2, 2.2], 6)
    for k in range(0 if FAR else 12):
        x = -30 + k * 5.4
        b.tube(RUST, [(x, -50.5, 9), (x + 1.4, -50.5, 9)], [4.6, 4.6], 7)
    b.done()


def slab_at(part, tones, profile, x, half, shade=1.0):
    part.loft(tones, [[(x - half, y, z) for y, z in profile],
                      [(x + half, y, z) for y, z in profile]], shade=shade)


def blades():
    """Her teeth: three thirds, each its own part, each its own bar (the view hides them)"""
    for k in range(3):
        x0 = -31.5 + k * 21
        b = Part("Lames%d" % k, (x0 + 10.5, -58, 3))
        b.beam(RUST, (x0 + 0.5, -58.6, 3.4), (x0 + 20.5, -58.6, 3.4), 2.6, 3)
        for n in range(3 if FAR else 5):
            x = x0 + (3.5 + n * 7 if FAR else 2.4 + n * 4.05)
            w = 3.3 if FAR else 1.9
            b.loft(STEEL, [[(x - w, -58, 2.4), (x + w, -58, 2.4), (x + w, -58, 5.2), (x - w, -58, 5.2)],
                           [(x - 0.2, -72, 5.6), (x + 0.2, -72, 5.6), (x + 0.2, -72, 6.2),
                            (x - 0.2, -72, 6.2)]])
        b.done()


def reel():
    """Her upper jaw: the reel, six bats round its axle (it turns round X)"""
    at = Vector((0, -57, 22))
    b = Part("Rabatteur", at)
    n = 5
    b.tube(IRON, [(-31, *at.yz), (31, *at.yz)], [1.8, 1.8], 6)
    for k in range(n):
        a = k / n * 2 * math.pi
        way = Vector((0, math.cos(a), math.sin(a)))
        p = at + way * 11
        b.beam(CREAM if k % 2 else RUST, p + Vector((-31, 0, 0)), p + Vector((31, 0, 0)), 1.6, 3.6,
               up=way)
        for x in (-29, 0, 29):
            b.beam(IRON, at + Vector((x, 0, 0)), p + Vector((x, 0, 0)), 1.6, 1.6, up=(1, 0, 0))
        for t in range(0 if FAR else 8):
            foot = p + Vector((-27 + t * 7.7, 0, 0))
            b.spike(STEEL, foot, foot + way * 5 + Vector((0, 0.6, -0.6)), 0.7, 3)
    b.done()


def hood():
    """The engine's hood, hinged at its top (it opens upward)"""
    b = Part("Capot", (0, 30, 45))
    slab(b, PAINT, [(30, 46), (36, 45), (41, 38), (41, 21), (31, 18), (31, 21), (38, 23), (38, 37),
                    (34, 42), (30, 43)], 17, end=[16, 16, 15, 15, 16, 16, 15, 15, 16, 16])
    for s in (-1, 1):
        slab_at(b, WORN, [(30, 45), (36, 44), (40.4, 38), (40.4, 21), (31, 19)], s * 16.2, 1)
    for k in range(2 if FAR else 5):
        b.beam(CREAM, (-10, 41.6, 25 + k * (6 if FAR else 3)), (10, 41.6, 25 + k * (6 if FAR else 3)),
               1.4, 1.5)
    b.beam(RUST, (-12, 41.4, 40), (-4, 41.2, 40.6), 1.2, 3)
    # A branded number, painted by hand
    b.done()


def engine():
    """What burns in there: a red-hot block, its fan, its pipes; all of it glows"""
    b = Part("Moteur", (0, 31, 30))
    box(b, EMBER, (-9, 9), (30, 37), (22, 39))
    for k in range(4):
        b.tube(EMBER, [(-7.2 + k * 4.8, 33, 38), (-7.2 + k * 4.8, 33, 42.4)], [1.9, 1.6], 6)
    for s in (-1, 1):
        b.tube(EMBER, [(s * 8, 33, 35), (s * 13, 34.6, 33), (s * 12.4, 34, 24), (s * 8, 33, 23)],
               [1.7, 1.7, 1.7, 1.7], 5)
    b.tube(EYE, [(0, 36.4, 30), (0, 38, 30)], [6.6, 6], 10)
    b.done()
    b = Part("Ventilateur", (0, 38.4, 30))
    b.lump(IRON, (0, 38.6, 30), (1.8, 1, 1.8), 2, count=12)
    for k in range(5):
        a = k / 5 * 2 * math.pi
        u, v = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
        c = Vector((0, 38.4, 30))
        b.loft(IRON, [[c + u * 1.4 - v * 0.8, c + u * 1.4 + v * 0.8, c + u * 1.4 + v * 0.8 + Vector((0, 0.5, 0)),
                       c + u * 1.4 - v * 0.8 + Vector((0, 0.5, 0))],
                      [c + u * 6 - v * 1.6, c + u * 6 + v * 1.6, c + u * 6 + v * 1.6 + Vector((0, 0.9, 0)),
                       c + u * 6 - v * 1.6 + Vector((0, 0.9, 0))]])
    b.done()


def wheel(name, at, r, wide, lugs):
    b = Part(name, at)
    x, y, z = at
    n = 10 if FAR else 18

    def disc(dx, k):
        return [(x + dx, y + math.cos(a) * r * k, z + math.sin(a) * r * k)
                for a in (s / n * 2 * math.pi for s in range(n))]

    w = wide / 2
    b.loft(TYRE, [disc(-w, 0.62), disc(-w, 0.86), disc(-w * 0.7, 0.95), disc(w * 0.7, 0.95),
                  disc(w, 0.86), disc(w, 0.62)])
    for k in range(0 if FAR else lugs):
        a = k / lugs * 2 * math.pi
        for s in (-1, 1):
            c = Vector((0, math.cos(a + s * 0.09), math.sin(a + s * 0.09)))
            d = Vector((0, math.cos(a - s * 0.06), math.sin(a - s * 0.06)))
            at_ = Vector(at)
            b.beam(TYRE, at_ + Vector((s * 0.6, 0, 0)) + d * r * 0.965,
                   at_ + Vector((s * w * 0.96, 0, 0)) + c * r * 0.93, 1.9, 2.2, up=d)
    for s in (-1, 1):
        b.loft(CREAM, [disc(s * w * 0.8, 0.6), disc(s * w * 1.04, 0.5), disc(s * w * 0.9, 0.2)])
        b.lump(RUST, (x + s * w * 1.0, y, z), (1.6, r * 0.17, r * 0.17), 5, count=14)
        for k in range(0 if FAR else 5):
            a = k / 5 * 2 * math.pi
            b.lump(IRON, (x + s * w * 1.02, y + math.cos(a) * r * 0.36, z + math.sin(a) * r * 0.36),
                   (0.7, 1.1, 1.1), k, count=8)
    b.done()


def tail():
    """Her tail: the unloading auger, folded along her back; its mouth throws the bales"""
    b = Part("Vis", (0, 20, 60))
    b.tube(PAINT, [(0, 20, 56), (0, 21, 68)], [6, 5.4], 8)
    b.tube(WORN, [(0, 20, 68), (0, 32, 75), (0, 52, 80)], [5.4, 5, 5], 8)
    b.tube(CREAM, [(0, 33, 75.3), (0, 37, 76.3)], [5.8, 5.8], 8)
    b.tube(RUST, [(0, 48, 79), (0, 59, 78.6)], [5.8, 7.4], 8)
    b.tube(DARK, [(0, 58, 78.6), (0, 59.4, 78.5)], [6.2, 6.2], 8)
    for k in range(3 if FAR else 6):
        a = k / (3 if FAR else 6) * 2 * math.pi
        tuft(b, (math.cos(a) * 5, 58, 78.6 + math.sin(a) * 5), (math.cos(a) * 0.5, 0.9, math.sin(a) * 0.4 - 0.3),
             9, k + 200, 3, 0.8)
    b.done()


def eyes():
    for s, name in ((-1, "Oeil_d"), (1, "Oeil_g")):
        b = Part(name, (s * 13.6, -42, 46.6))
        b.lump(EYE, (s * 13.6, -42.4, 46.6), (6.8, 2.8, 6.8), 2, count=24, rough=0.02)
        b.done()
        # The pupil, a burnt filament, and the brow that closes on it
        b = Part("Pupille_" + name[-1], (s * 13.6, -42, 46.6))
        b.tube(GLASS, [(s * 12.6, -44, 45.6), (s * 12.5, -45.8, 45.5)], [2.8, 2.2], 8)
        b.done()
        b = Part("Visiere_" + name[-1], (s * 13.6, -42, 46.6))
        # (its arc leans in: she always frowns)
        arc = [math.radians(d) for d in range(12, 169, 26)]
        lean = 0.42 * s

        def lid(r, y):
            return [(s * 13.6 + math.cos(a + lean) * r, y, 46.6 + math.sin(a + lean) * r) for a in arc]

        b.loft(IRON, [lid(7.2, -39), lid(9.6, -47.4)], closed=False)
        b.loft(IRON, [lid(9.6, -47.4), lid(8.2, -48)], closed=False)
        b.loft(PAINT, [lid(8.2, -48), [
            Vector(q).lerp(Vector((s * 13.6, -46.4, 46.6 + 1.6)), 0.55) for q in lid(8.2, -47)]],
            closed=False)
        b.done()


# ---- The fight's things ---------------------------------------------------------------------

def bale():
    """A round bale lying on its side (it rolls round X)"""
    b = Part("Botte")
    n = 9 if FAR else 14

    def disc(x, r):
        return [(x, math.cos(a) * r, math.sin(a) * r) for a in (s / n * 2 * math.pi for s in range(n))]

    b.loft(HAY, [disc(-12, 12.4), disc(-11, 13.8), disc(11, 13.8), disc(12, 12.4)])
    for x in (-6.5, 0, 6.5):
        b.loft(ROPE, [disc(x - 0.7, 14.2), disc(x + 0.7, 14.2)], caps=(False, False))
    for s in (-1, 1):
        for k, r in enumerate(() if FAR else (9.4, 6, 2.8)):
            b.loft(STRAW if k % 2 else ROPE, [disc(s * (12 + k * 0.4), r), disc(s * (12.4 + k * 0.4), r * 0.94)])
    for k in range(0 if FAR else 9):
        a = k * 2.4
        tuft(b, (-10 + k * 2.4, math.cos(a) * 13.2, math.sin(a) * 13.2), (0, math.cos(a), math.sin(a)), 5, k, 3, 0.7)
    b.done()


def rocks():
    """The boulders of the close: whole (mossy, one block), cracked (split in two, ochre inside)"""
    b = Part("Roc")
    b.lump(STONE, (0, 0, 13), (19, 18, 22), 11, count=34, rough=0.09)
    b.lump(STONE, (12, -9, 6), (10, 9, 10), 12, count=20)
    b.lump(STONE, (-13, 8, 5), (9, 9, 9), 13, count=18)
    b.lump(MOSS, (-3, 3, 27), (12, 11, 8.6), 14, count=20)
    b.lump(MOSS, (13, -9, 12.6), (6, 5, 3.8), 15, count=14)
    b.done()
    b = Part("Roc_fendu")
    for s in (-1, 1):
        # Two halves of the same boulder, fallen apart, their broken faces bright
        rnd = random.Random(20 + s)
        turn = Matrix.Translation((s * 2.2, s * 1.5, 0)) @ ry(s * 0.2)
        pts = []
        for k in range(20 if FAR else 44):
            z = 1 - 2 * (k + 0.5) / (20 if FAR else 44)
            a, r = k * 2.39996, math.sqrt(1 - z * z)
            x, y = math.cos(a) * r, math.sin(a) * r
            if x * s > 0.12:
                q = rnd.uniform(0.92, 1.06)
                pts.append((x * 18 * q, y * 17 * q, 11 + z * 19 * q))
        for k in range(7):
            a = k / 7 * 2 * math.pi
            q = rnd.uniform(0.9, 1.04)
            pts.append((s * 0.6, math.cos(a) * 16 * q, 11 + math.sin(a) * 18 * q))
        verts = [b.bm.verts.new(turn @ Vector(p)) for p in pts]
        made = bmesh.ops.convex_hull(b.bm, input=verts)
        faces = [g for g in made["geom"] if isinstance(g, bmesh.types.BMFace)]
        bmesh.ops.delete(b.bm, geom=[v for v in verts if v.is_valid and not v.link_faces],
                         context="VERTS")
        bmesh.ops.recalc_face_normals(b.bm, faces=faces)
        b.tint(faces, STONE)
        b.tint([f for f in faces if f.normal.x * s < -0.8], SPLIT, tops=2, low=-2)
    b.lump(SPLIT, (3, -19, 2), (5, 4, 4), 21, count=14)
    b.lump(STONE, (-14, -15, 2), (6, 5, 5), 22, count=14)
    b.lump(SPLIT, (9, 18, 1.6), (4, 4, 3.4), 23, count=12)
    b.done()
    b = Part("Gravat")
    b.lump(SPLIT, (0, 0, 0), (3.4, 2.8, 2.6), 31, count=11, rough=0.2)
    b.done()
    b = Part("Brin")
    b.beam(HAY, (-0.5, -4, 0), (0.5, 4, 0.4), 0.9, 0.5)
    b.done()
    b = Part("Dent")
    b.loft(STEEL, [[(-1.9, 0, -1.2), (1.9, 0, -1.2), (1.9, 0, 1.2), (-1.9, 0, 1.2)],
                   [(-0.2, -13, 0), (0.2, -13, 0), (0.2, -13, 0.4), (-0.2, -13, 0.4)]])
    b.done()
    b = Part("Flamme")
    for r, h, tones, turn in ((7, 21, EMBER, 0), (4.4, 14, EYE, 0.5)):
        n = 5
        b.loft(tones, [[(math.cos(k / n * 2 * math.pi + turn) * q, math.sin(k / n * 2 * math.pi + turn) * q, z)
                        for k in range(n)] for q, z in ((r * 0.7, 0), (r, h * 0.26), (r * 0.55, h * 0.62),
                                                        (0.2, h))], tops=2)
    b.done()


def fresh():
    global MATERIAL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIAL = bpy.data.materials.new("moissonneuse")
    MATERIAL.use_nodes = True
    tree = MATERIAL.node_tree
    node = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Roughness"].default_value = 1
    color = tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    tree.links.new(color.outputs[0], node.inputs["Base Color"])


FRONT, BACK = (27, -21, 18), (23, 24, 11)


def herself():
    for build in (body, header, blades, reel, hood, engine, tail, eyes, bale, rocks):
        build()
    wheel("Roue_avant", FRONT, 18, 11, 16)
    wheel("Roue_arriere", BACK, 11, 8, 12)


SHOW = os.environ.get("SHOW", "face")
THINGS = ("Botte", "Roc", "Roc_fendu", "Gravat", "Brin", "Dent", "Flamme")
KINDS = {"boss-moissonneuse": False, "boss-moissonneuse-far": True}
last = "boss-moissonneuse-far" if SHOW == "far" else "boss-moissonneuse"
for name in sorted(KINDS, key=lambda one: one == last):
    FAR = KINDS[name]
    fresh()
    herself()
    count = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
    print("%s: %d triangles" % (name, sum(count(o) for o in bpy.data.objects)))
    print("   ", ", ".join("%s %d" % (o.name, count(o)) for o in bpy.data.objects))
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "src/assets/models/%s.glb" % name),
                              export_format="GLB", export_yup=True, export_animations=False)

if os.environ.get("PREVIEW"):
    scene, obj = bpy.context.scene, bpy.data.objects
    lying = {"Botte": (-40, 0, 14), "Roc": (0, 0, 0), "Roc_fendu": (48, 0, 0), "Gravat": (-14, -34, 3),
             "Brin": (0, -36, 2), "Dent": (14, -30, 2), "Flamme": (34, -34, 0)}
    for o in list(obj):
        thing = o.name in THINGS
        o.hide_render = thing != (SHOW == "things")
        if thing:
            o.location = lying[o.name]
        if o.name.startswith("Roue"):
            twin = o.copy()
            scene.collection.objects.link(twin)
            twin.location.x *= -1
    if SHOW == "open":
        obj["Capot"].rotation_euler.x = 1.9
        obj["Lames0"].hide_render = obj["Lames2"].hide_render = True
    aim, eye = {
        "face": (Vector((0, -20, 40)), Vector((95, -200, 85))), "front": (Vector((0, -20, 38)), Vector((0, -240, 50))),
        "side": (Vector((0, -8, 38)), Vector((250, -40, 70))),
        "back": (Vector((0, 10, 40)), Vector((-110, 200, 100))), "open": (Vector((0, 10, 40)), Vector((-60, 210, 80))),
        "things": (Vector((4, -6, 8)), Vector((40, -170, 90))), "far": (Vector((0, -20, 40)), Vector((95, -200, 85))),
    }[SHOW]
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.data.clip_end = 3000
    cam.location = eye
    cam.rotation_euler = (aim - eye).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.7, 0.3, 0.4) if SHOW not in ("back", "open") else (-0.7, -0.3, 0.4)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (.45, .5, .62, 1)
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "Standard"
    size = int(os.environ.get("SIZE", "560"))
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.film_transparent = os.environ.get("CLEAR") is not None
    scene.render.filepath = os.environ["PREVIEW"]
    bpy.ops.render.render(write_still=True)
