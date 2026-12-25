"""
Le Capitaine fantôme, the littoral's boss, and his wrecked galleon. He: a gaunt giant in a long
coat that ends in green flames (no legs), an upturned rowing boat for a hat, its stern lantern
still hanging, a beard of old rope, a ship's lamp burning in the hollow of his ribs, a notched
sabre in one hand, the other fist closed on a chain. The galleon: broken in two, its open hull
fallen into a ramp from the sand to the main deck, six guns on the beach's side, a stern castle,
crooked masts, rags of sails, and green light in every crack.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/boss/blender/capitaine_kit.py

writes src/assets/models/boss-capitaine.glb (himself, the crew, the fight's things),
boss-capitaine-galion.glb and boss-capitaine-galion-far.glb ; with PREVIEW=<file.png>, a render
(SHOW=cap, face, back, crew, ship, deck, stern, far).

Conventions: Blender front = -Y, up = +Z, its left = +X (glTF: +Z front, +Y up). Units: the
map's px. Rigid parts, each with its joint as its origin, none parented (capitaine-view.ts holds
them). The ship: X = s (from the ramp's foot to the stern), -Y = t (towards the beach), Z = 0 on
the sand (ghost-ship.ts gives the numbers: keep both alike).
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
    "wood": "#6d6178", "wood_low": "#40384f", "wood_top": "#93879a",
    "wood2": "#5c5470", "wood2_low": "#352f45", "wood2_top": "#7f7690",
    "wood3": "#7a6a72", "wood3_low": "#463b48", "wood3_top": "#a2929a",
    "deck": "#8d8090", "deck2": "#7c7084", "deck3": "#9d8f98", "dark": "#1d1a29",
    "moss": "#4f8a72", "moss_low": "#2d5a52", "moss_top": "#79b592",
    "iron": "#3d4656", "iron_low": "#262c3a", "iron_top": "#66738a",
    "gold": "#d9a441", "gold_low": "#94652c", "gold_top": "#ffdc7d",
    "sail": "#b7ccc4", "sail_low": "#7f9d9b", "sail_top": "#dcebe0",
    "coat": "#2f3f6b", "coat_low": "#1d2647", "coat_top": "#4a5f95",
    "lining": "#a03a56", "lining_low": "#6b2440", "lining_top": "#cf5f73",
    "bone": "#dfe3cf", "bone_low": "#a3ab98", "bone_top": "#f8f9e8",
    "rope": "#b49a6b", "rope_low": "#7d6646", "rope_top": "#d9c290",
    "hull": "#8a4f45", "hull_low": "#573037", "hull_top": "#b77762",
    "band": "#c2453f", "band_low": "#842c33", "band_top": "#e36b58",
    "steel": "#a9bccb", "steel_low": "#6d8092", "steel_top": "#e6f3f8",
    "glow": "#59f2a0", "glow_low": "#1fbf86", "glow_top": "#d5ffe0",
    "flame": "#36d592", "flame_low": "#148a72", "flame_top": "#8dffc0",
    "powder": "#7d3d38", "powder_low": "#502630", "powder_top": "#a65a48",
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


WOODS = [look("wood"), look("wood2"), look("wood3")]
IRON, GOLD, BONE, ROPE = look("iron"), look("gold"), look("bone"), look("rope")
COAT, LINING, GLOW, FLAME = look("coat"), look("lining"), look("glow"), look("flame")
SAIL, STEEL, MOSS, DARK = look("sail"), look("steel"), look("moss"), ("dark",) * 3


# ---- Himself --------------------------------------------------------------------------------

def ring(z, wide, deep, y=0.0, n=10, x=0.0, wave=0.0, seed=0):
    out = []
    for k in range(n):
        a = k / n * 2 * math.pi
        r = 1 + (wave * math.sin(k * 2.7 + seed) if wave else 0)
        out.append((x + math.sin(a) * wide * r, y - math.cos(a) * deep * r, z))
    return out


def captain():
    # ---- His coat's skirt: open in front, its hem in rags, green flames under it ----
    hips = Part("Capitaine_hips", (0, 0, 24))
    n = 15
    rings = []
    for z, wide, deep, wave in ((26, 6.4, 5.0, 0), (19, 8.6, 7.4, .03), (11, 11.0, 9.8, .06),
                                (6, 13.0, 11.8, .1)):
        row = []
        for k in range(n + 1):
            a = 0.42 + k / n * (2 * math.pi - 0.84)
            r = 1 + wave * math.sin(k * 2.7)
            drop = (4.5 if k % 3 == 1 else 0) if z == 6 else 0
            row.append((math.sin(a) * wide * r, -math.cos(a) * deep * r, z - drop))
        rings.append(row)
    hips.loft(COAT, rings, closed=False)
    hips.loft(LINING, [[(x * .94, y * .94, z) for x, y, z in row] for row in rings][::-1], closed=False)
    hips.loft(look("hull"), [ring(24.2, 7.0, 5.7), ring(27.4, 6.9, 5.6)])
    hips.beam(GOLD, (-2.4, -5.9, 25.8), (2.4, -5.9, 25.8), 1.0, 3.8)
    for s in (1, -1):
        hips.tube(GOLD, ((s * 3.0, -7.3, 20), (s * 4.4, -10.0, 9)), (.55, .55), 4)
    hips.done()
    # (what he floats on: tongues of green fire, no legs)
    for k, (x, y, h, r) in enumerate(((0, 1, 23, 6.0), (4.5, 3.4, 19, 4.2), (-4.4, 2.4, 20, 4.4))):
        tail = Part("Capitaine_tail%d" % k, (x, y, 24))
        tail.tube(FLAME, ((x, y, 24), (x * 1.2, y, 16), (x * 1.5, y + 1.6, 8), (x * 1.8, y + 5, 24 - h)),
                  (r * .8, r, r * .62, .1), 7)
        tail.done()

    # ---- His chest: ribs round the lamp, the coat thrown open, epaulettes like bollards ----
    torso = Part("Capitaine_torso", (0, 0, 27))
    torso.tube(BONE, ((0, 2.6, 26), (0, 3.4, 34), (0, 2.6, 44), (0, .6, 49)), (1.6, 1.7, 1.7, 1.5), 6)
    for z, w in ((31.0, 5.2), (34.6, 6.2), (38.2, 6.8), (41.8, 6.4)):
        for s in (1, -1):
            torso.tube(BONE, ((0, 3.4, z + 1.4), (s * w * .82, 2.0, z + .8), (s * w, -2.4, z - .4),
                              (s * w * .55, -5.8, z - 1.4), (s * 1.0, -6.4, z - 1.2)),
                       (.8, .85, .85, .75, .5), 5)
    back = []
    for z, wide, deep in ((26, 7.0, 5.6), (33, 8.6, 6.8), (41, 10.6, 7.6), (47, 10.2, 6.6), (50, 5.0, 4.4)):
        row = []
        for k in range(11):
            a = 0.86 + k / 10 * (2 * math.pi - 1.72)
            row.append((math.sin(a) * wide, 0.6 - math.cos(a) * deep, z))
        back.append(row)
    torso.loft(COAT, back, closed=False)
    torso.loft(LINING, [[(x * .93, (y - .6) * .93 + .6, z) for x, y, z in r] for r in back][::-1], closed=False)
    for s in (1, -1):
        # (lapels folded back, buttons, a collar standing like a sail)
        edge = [(row[0] if s > 0 else row[-1]) for row in back]
        for a, b in zip(edge[1:4], edge[2:5]):
            a, b = Vector(a), Vector(b)
            torso.face((a, b, b + Vector((s * 2.6, -1.6, 0)), a + Vector((s * 3.4, -1.8, 0)))[::s], LINING)
        for k in range(3):
            torso.lump(GOLD, (s * (8.9 + k * .4), -4.4, 31.5 + 4.6 * k), (.85, .7, .85), 40 + k, count=10)
        torso.lump(GOLD, (s * 11.2, .4, 48.0), (4.6, 4.4, 1.9), 50, ry(s * .3), 22)
        for k in range(5):
            a = -1.2 + k * .6
            foot = Vector((s * (11.6 + 3.6 * math.cos(a)), .4 + 4.0 * math.sin(a), 47.4))
            torso.spike(GOLD, foot, foot + Vector((s * .9, 0, -4.6)), .75, 4)
    collar = []
    for z, wide, deep in ((48.5, 5.8, 5.0), (56.5, 9.0, 7.6)):
        collar.append([(math.sin(a) * wide, 1.2 - math.cos(a) * deep, z - (3 if k in (0, 8) else 0))
                       for k, a in ((k, 1.15 + k / 8 * (2 * math.pi - 2.3)) for k in range(9))])
    torso.loft(LINING, collar, closed=False)
    torso.loft(COAT, [[(x * 1.06, y * 1.06, z) for x, y, z in r] for r in collar][::-1], closed=False)
    # (a cable slung across, a ship's bell on it)
    torso.tube(ROPE, ((9.4, -3.6, 47), (3.4, -8.0, 40), (-4.4, -8.0, 32), (-8, -3.2, 27)), (.95,) * 4, 5)
    torso.done()
    # (the lamp in his ribs)
    lamp = Part("Capitaine_lamp", (0, -1.4, 36))
    lamp.lump(GLOW, (0, -1.4, 36), (3.3, 3.0, 4.6), 61, count=20, tops=.5, rough=.05)
    lamp.done()

    # ---- His head: a long skull, a rope beard, the boat ----
    head = Part("Capitaine_head", (0, -.6, 50))
    head.lump(BONE, (0, -2.4, 56.4), (4.5, 5.0, 4.9), 71, count=34, rough=.05)
    head.lump(BONE, (0, -5.4, 52.2), (3.1, 2.9, 2.5), 72, count=20, rough=.05)
    head.beam(BONE, (-3.7, -6.9, 57.7), (3.7, -6.9, 57.7), 1.7, 1.3)
    for s in (1, -1):
        head.lump(DARK, (s * 2.0, -6.5, 55.8), (1.45, 1.2, 1.35), 73, count=12, rough=.04)
        head.lump(BONE, (s * 3.0, -5.6, 53.4), (1.5, 1.4, .9), 74, count=10)
    head.spike(DARK, (0, -7.4, 53.0), (0, -7.9, 55.0), .8, 4)
    for x, z in ((0, 0), (-1.2, .1), (1.2, .1)):
        head.beam(look("bone"), (x, -7.9, 51.8 + z), (x, -7.8, 50.4 + z), .9, .6)
    for k, (x, long) in enumerate(((0, 15), (2.3, 12.4), (-2.3, 13), (4.1, 8.6), (-4.1, 9.2))):
        y = -6.6 + abs(x) * .6
        head.tube(ROPE, ((x * .8, y, 50.8), (x, y - 1.6, 50.4 - long * .35), (x * 1.25, y - 1.1, 50.4 - long * .75),
                         (x * 1.1 + .6 * (-1) ** k, y - 1.9, 50.4 - long)), (1.25, 1.45, 1.15, .3), 5)
        head.tube(look("band"), ((x * 1.18, y - 1.3, 50.4 - long * .62), (x * 1.22, y - 1.2, 50.4 - long * .74)),
                  (1.62, 1.55), 5)
    # (the upturned boat, worn athwart: its keel on top, a hole in its side)
    rows, m = [], 9
    for k in range(m):
        f = -1 + 2 * k / (m - 1)
        x = f * 16.5
        body = max(0.0, 1 - abs(f) ** 2.3)
        lift = 59.2 + 4.4 * abs(f) ** 2.2
        wide, tall = .35 + 6.9 * body ** .8, .6 + 7.8 * body ** .55
        rows.append([(x, -2.0 + math.cos(a) * wide, lift + math.sin(a) * tall)
                     for a in (j / 6 * math.pi for j in range(7))])
    for j in range(6):
        head.loft(look("hull"), [[row[j], row[j + 1]] for row in rows], closed=False,
                  shade=1.0 if j % 2 else .82)
    head.loft(DARK, [[row[0], row[6]] for row in rows][::-1], closed=False)
    for j in (0, 6):
        head.tube(GOLD, [Vector(row[j]) for row in rows], (.75,) * m, 4)
    head.tube(WOODS[2], [Vector(row[3]) + Vector((0, 0, .5)) for row in rows], (1.0,) * m, 4)
    head.lump(DARK, (6.6, -7.2, 63.2), (2.4, 1.0, 1.9), 81, count=12)
    for a in (-.5, .7):
        head.beam(WOODS[0], (3.6, -8.5, 62.6 + a * 2), (9.8, -7.4, 63.6 - a * 2), .5, 1.2)
    head.lump(MOSS, (-7.6, -4.5, 66.4), (3.8, 3.0, 1.4), 82, ry(.32), 14)
    head.spike(MOSS, (-9.4, -7.2, 64.6), (-9.8, -8.0, 58.6), .8, 4)
    head.spike(MOSS, (-7.0, -8.3, 63.8), (-7.0, -9.1, 57.6), .8, 4)
    # (a stump of mast, a pennant in rags ; the lantern at the boat's end)
    head.tube(WOODS[2], ((1.6, -1.6, 66), (2.8, -1.0, 78)), (.9, .55), 5)
    for a, b, h in ((0, 5.4, 4.6), (5.4, 9.4, 3.0), (9.4, 14, .3)):
        head.face([(2.7 + a, -.7 + a * .22, 77.4 - a * .12), (2.7 + b, -.7 + b * .22, 77.4 - b * .16),
                   (2.7 + b, -.7 + b * .22, 77.4 - b * .16 - h), (2.7 + a, -.7 + a * .22, 71.8 + a * .28)], look("band"))
        head.face([(2.7 + a, -.6 + a * .22, 71.8 + a * .28), (2.7 + b, -.6 + b * .22, 77.4 - b * .16 - h),
                   (2.7 + b, -.6 + b * .22, 77.4 - b * .16), (2.7 + a, -.6 + a * .22, 77.4 - a * .12)], look("band"))
    head.tube(IRON, ((-16, -2, 63.8), (-18.6, -2.4, 64.2), (-19, -2.6, 61.4)), (.5, .5, .4), 4)
    head.loft(IRON, [ring(61.4, .5, .5, -2.6, 6, -19), ring(60.4, 2.1, 2.1, -2.6, 6, -19)])
    head.loft(IRON, [ring(56.2, 2.0, 2.0, -2.6, 6, -19), ring(55.2, 1.6, 1.6, -2.6, 6, -19)])
    head.done()
    eyes = Part("Capitaine_eyes", (0, -.6, 50))
    for s in (1, -1):
        eyes.lump(GLOW, (s * 2.0, -7.5, 55.8), (.95, .6, .9), 75, count=10, rough=.03)
    eyes.loft(GLOW, [ring(56.2, 1.5, 1.5, -2.6, 6, -19), ring(60.4, 1.6, 1.6, -2.6, 6, -19)])
    eyes.done()

    # ---- His arms ; the fists: the right holds the sabre, the left the chain ----
    for s, side in ((1, "L"), (-1, "R")):
        arm = Part("Capitaine_arm" + side, (s * 10.6, .4, 46))
        arm.tube(COAT, ((s * 10.4, .4, 47.0), (s * 12.6, .3, 41.0), (s * 14.0, 0, 34.6)), (3.2, 3.3, 2.7), 8)
        arm.done()
        fore = Part("Capitaine_fore" + side, (s * 14.0, 0, 35))
        fore.tube(COAT, ((s * 14.0, 0, 36), (s * 14.6, -1.6, 31), (s * 15.2, -3.4, 26.4)), (2.7, 3.2, 4.4), 8)
        fore.tube(LINING, ((s * 14.9, -2.5, 28.6), (s * 15.3, -3.7, 25.6)), (4.7, 5.0), 8)
        fore.tube(BONE, ((s * 15.1, -3.2, 27), (s * 15.6, -4.8, 22.6)), (1.3, 1.4), 5)
        hand = Vector((s * 15.8, -5.6, 21))
        fore.lump(BONE, hand, (2.3, 2.7, 2.2), 91, count=18)
        for k in range(3):
            y = -7.9 + k * 1.4
            fore.tube(BONE, ((s * 14.6, y, 22.0), (s * 15.4, y - 1.0, 19.4), (s * 17.2, y, 19.2)), (.8, .75, .6), 4)
        if s > 0:
            for k in range(3):
                fore.lump(IRON, (16 + .4 * k, -5.8, 18.6 - 3.2 * k), (1.7 - .7 * (k % 2), .8 + .9 * (k % 2), 2.1), 95 + k, count=10)
        fore.done()
    sabre = Part("Capitaine_sabre", (-15.8, -5.6, 21))
    sabre.tube(IRON, ((-15.8, -1.6, 21), (-15.8, -8.6, 21)), (.95, .95), 5)
    sabre.lump(GOLD, (-15.8, -1.0, 21), (1.5, 1.3, 1.5), 96, count=12)
    sabre.beam(GOLD, (-15.8, -9.0, 17.6), (-15.8, -9.0, 25.0), 2.4, 1.2, up=(0, 1, 0))
    sabre.tube(GOLD, ((-15.8, -9.0, 17.8), (-15.8, -5.4, 16.4), (-15.8, -1.4, 19)), (.6, .7, .5), 4)
    blade = [(-9.4, 19.3, 23.1), (-18, 18.7, 23.3), (-27, 19.2, 24.8), (-33, 20.4, 26.9), (-38, 23.0, 30.4), (-43.5, 29.6, 31.0)]
    rows = []
    for k, (y, z0, z1) in enumerate(blade):
        thick = .55 if k < 5 else .12
        mid = (z0 + z1) / 2
        rows.append([(-15.8 - thick, y, mid), (-15.8, y, z0), (-15.8 + thick, y, mid), (-15.8, y, z1)])
    sabre.loft(STEEL, rows)
    sabre.done()


# ---- His crew, his things -------------------------------------------------------------------

def crew():
    body = Part("Marin_body")
    body.lump(BONE, (0, 0, 9.4), (2.5, 1.9, 1.4), 1, count=14)
    body.tube(BONE, ((0, .5, 9), (0, .9, 13), (0, 0, 17.4)), (.8, .75, .7), 5)
    for z, w in ((12.2, 2.4), (14.0, 2.9), (15.8, 2.8)):
        body.tube(BONE, ((-w, .8, z), (-w * .8, -1.8, z - .3), (0, -2.4, z - .5), (w * .8, -1.8, z - .3), (w, .8, z)),
                  (.45, .55, .5, .55, .45), 4)
    body.beam(BONE, (-3.7, .3, 17.0), (3.7, .3, 17.0), 1.1, 1.0)
    body.lump(BONE, (0, -.6, 21.3), (2.9, 3.1, 2.8), 2, count=22, rough=.05)
    body.lump(BONE, (0, -2.4, 18.9), (1.9, 1.8, 1.2), 3, count=12, rough=.05)
    for s in (1, -1):
        body.lump(DARK, (s * 1.2, -3.3, 21.2), (.85, .7, .85), 4, count=9)
    band = look("band")
    body.loft(band, [ring(22.0, 3.2, 3.4, -.6, 9), ring(23.6, 3.0, 3.2, -.6, 9), ring(24.8, 1.5, 1.7, -.6, 9)])
    body.spike(band, (0, 2.6, 22.6), (1.5, 6.2, 20.4), .9, 4)
    body.spike(band, (0, 2.6, 22.6), (-1.6, 5.4, 19.2), .8, 4)
    body.done()
    for s, side in ((1, "L"), (-1, "R")):
        leg = Part("Marin_leg" + side, (s * 1.7, 0, 9.4))
        leg.tube(BONE, ((s * 1.7, 0, 9.4), (s * 2.1, -.9, 5), (s * 2.0, .3, 1)), (.75, .8, .6), 4)
        leg.lump(look("hull"), (s * 2.0, -.9, .9), (1.3, 2.4, 1.0), 6, count=12)
        leg.done()
        arm = Part("Marin_arm" + side, (s * 3.7, .2, 17))
        arm.tube(BONE, ((s * 3.7, .2, 17), (s * 4.5, -.6, 13.4), (s * 4.7, -3.6, 12.2)), (.65, .7, .6), 4)
        arm.lump(BONE, (s * 4.7, -4.4, 12.2), (.95, 1.1, .9), 7, count=10)
        if s < 0:
            arm.beam(GOLD, (-4.7, -5.4, 10.9), (-4.7, -5.4, 13.6), 1.0, .6, up=(0, 1, 0))
            rows = []
            for y, z0, z1 in ((-5.4, 11.6, 13.0), (-9.4, 11.5, 13.2), (-12.6, 12.4, 14.4), (-15.2, 14.6, 15.0)):
                rows.append([(-4.98, y, (z0 + z1) / 2), (-4.7, y, z0), (-4.42, y, (z0 + z1) / 2), (-4.7, y, z1)])
            arm.loft(STEEL, rows)
        arm.done()
    eyes = Part("Marin_eyes")
    for s in (1, -1):
        eyes.lump(GLOW, (s * 1.2, -3.75, 21.2), (.55, .4, .55), 8, count=8)
    eyes.done()
    heap = Part("Marin_heap")
    rnd = random.Random(4)
    for k in range(7):
        a = rnd.uniform(0, 6.28)
        c = Vector((rnd.uniform(-4.4, 4.4), rnd.uniform(-4.4, 4.4), .8 + .5 * (k % 3)))
        d = Vector((math.cos(a), math.sin(a), rnd.uniform(-.12, .3))) * 2.9
        heap.tube(BONE, (c - d, c + d), (.65, .6), 4)
    heap.lump(BONE, (.6, -1, 2.9), (2.9, 3.1, 2.7), 2, ry(.5), 20, rough=.05)
    heap.loft(band, [ring(4.2, 3.0, 3.2, -1, 8, .8), ring(5.9, 1.4, 1.6, -1, 8, 1.3)])
    heap.done()


def things():
    # ---- A powder keg (upright, its middle at the origin) ----
    keg = Part("Baril")
    n = 12
    prof = ((-8.4, 6.6), (-5.4, 7.9), (0, 8.7), (5.4, 7.9), (8.4, 6.6))
    for a, b in zip(prof, prof[1:]):
        for k in range(n):
            t0, t1 = k / n * 2 * math.pi, (k + 1) / n * 2 * math.pi
            keg.face([(math.cos(t0) * a[1], math.sin(t0) * a[1], a[0]), (math.cos(t1) * a[1], math.sin(t1) * a[1], a[0]),
                      (math.cos(t1) * b[1], math.sin(t1) * b[1], b[0]), (math.cos(t0) * b[1], math.sin(t0) * b[1], b[0])],
                     look("powder"), shade=1 if k % 2 else .8)
    for z, r in ((-5.4, 8.25), (5.4, 8.25)):
        keg.loft(IRON, [ring(z - 1, r, r, n=n), ring(z + 1, r, r, n=n)])
    keg.loft(look("powder"), [ring(8.0, 6.2, 6.2, n=n), ring(8.1, 6.0, 6.0, n=n)])
    keg.loft(look("powder"), [ring(-8.1, 6.0, 6.0, n=n), ring(-8.0, 6.2, 6.2, n=n)])
    keg.tube(ROPE, ((0, 0, 8), (.8, .3, 10.4), (2.4, .6, 11.6)), (.6, .55, .5), 4)
    # (a bone-white skull daubed on both sides)
    for s in (1, -1):
        keg.lump(BONE, (0, s * 8.5, 1.0), (3.1, .7, 2.9), 5, count=14, rough=.04)
        keg.beam(BONE, (-1.4, s * 8.5, -2.6), (1.4, s * 8.5, -2.6), .9, 1.8)
        for x in (1.15, -1.15):
            keg.lump(DARK, (x, s * 9.1, 1.1), (.85, .4, .9), 6, count=8)
    keg.done()
    ball = Part("Boulet")
    ball.lump(IRON, (0, 0, 0), (4.4, 4.4, 4.4), 9, count=26, rough=.02)
    ball.done()
    # ---- The anchor: its ring at the origin, its flukes along -Y (the front) ----
    anchor = Part("Ancre")
    anchor.tube(IRON, ((0, 0, 0), (0, -10, 0), (0, -25, 0)), (1.5, 1.7, 2.1), 7)
    anchor.beam(WOODS[2], (-8.4, -4.6, 0), (8.4, -4.6, 0), 2.4, 2.4)
    anchor.tube(IRON, [(math.cos(a) * 2.8, 2.0 + math.sin(a) * 2.8, 0) for a in (k / 8 * 2 * math.pi for k in range(9))],
                (.75,) * 9, 5)
    arc = [(math.sin(a) * 12.5, -13.6 - math.cos(a) * 12.5, 0) for a in (-1.35 + k * .45 for k in range(7))]
    anchor.tube(IRON, arc, (.9, 1.6, 2.1, 2.5, 2.1, 1.6, .9), 7)
    for s in (1, -1):
        tip = Vector((s * 12.4, -15.4, 0))
        anchor.loft(IRON, [[tip + Vector((s * 3.0, 1.2, 0)), tip + Vector((-s * .4, -.4, 1.1)), tip + Vector((-s * 3.6, 1.6, 0)),
                            tip + Vector((-s * .4, -.4, -1.1))],
                           [tip + Vector((-s * .5, 7.2, 0)), tip + Vector((-s * .6, 7.0, .1)), tip + Vector((-s * .7, 7.2, 0)),
                            tip + Vector((-s * .6, 7.0, -.1))]])
    anchor.lump(MOSS, (0, -25.4, 1.6), (4.6, 2.4, 1.3), 12, count=12)
    anchor.done()
    link = Part("Maillon")
    link.tube(IRON, [(math.cos(a) * 1.9, math.sin(a) * 3.6, 0) for a in (k / 8 * 2 * math.pi for k in range(9))],
              (.75,) * 9, 4, caps=(False, False))
    link.done()
    chip = Part("Eclat")
    chip.beam(look("wood"), (0, -1.5, 0), (.2, 1.5, .1), .8, .35, end=.5)
    chip.done()
    # ---- The spectral gate, athwart the ramp (x = t, z over the ramp), and its grin ----
    gate = Part("Grille")
    for k in range(13):
        x = -54 + k * 9
        gate.beam(GLOW, (x, 0, -2), (x, 0, 24 + 5 * math.sin(k * 1.9)), 1.7, 1.7, up=(0, 1, 0))
        gate.spike(GLOW, (x, 0, 24 + 5 * math.sin(k * 1.9)), (x, 0, 32 + 5 * math.sin(k * 1.9)), 2.2, 4)
    for z in (6, 16):
        gate.beam(GLOW, (-57, 0, z), (57, 0, z), 1.7, 1.7)
    gate.done()


# ---- The galleon ----------------------------------------------------------------------------

RAMP, DECK_END, STERN, HALF, HULL, DECK_Z, CASTLE = 150, 380, 435, 56, 66, 42, 74
PORTS, PORT_Z, SOFT = (172, 210, 248, 286, 324, 362), 25, .16


def deck_z(s):
    p, top = min(1, max(0, s / RAMP)), 1 - SOFT
    if p < SOFT:
        return DECK_Z * p * p / (2 * SOFT * top)
    if p > top:
        return DECK_Z * (1 - (1 - p) ** 2 / (2 * SOFT * top))
    return DECK_Z * (p - SOFT / 2) / top


def side_at(z, s=250):
    """The hull's half width at a height: full at the guns, drawn in above and below"""
    keys = ((-8, 46), (4, 57), (14, 63), (26, 65.5), (38, 64), (50, 61), (74, 57), (90, 54))
    for (z0, w0), (z1, w1) in zip(keys, keys[1:]):
        if z <= z1:
            w = w0 + (w1 - w0) * max(0, (z - z0) / (z1 - z0))
            break
    else:
        w = keys[-1][1]
    return w - (0 if s < 390 else (s - 390) * .11)


def P(s, t, z):
    return Vector((s, -t, z))


def hull(ship, light, rnd):
    # ---- The deck and the ramp, board by board, over a dark floor ----
    step = 15 if not FAR else 50
    wide = 2 * HALF / 12 if not FAR else 2 * HALF / 4
    for k in range(int(round(2 * HALF / wide))):
        t0 = -HALF + k * wide
        s = rnd.uniform(-4, 16) if 0 < k else 6
        joint = s + rnd.uniform(25, 60)
        shade, tone = rnd.uniform(.86, 1.08), rnd.choice(("deck", "deck2", "deck3"))
        while s < DECK_END - 1:
            e = min(DECK_END, s + (step if s < RAMP else step * 3))
            if s < joint < e:
                e = joint
            low = .15 + (k % 3) * .12
            ship.face([P(s, t0 + .35, deck_z(s) - low), P(s, t0 + wide - .35, deck_z(s) - low),
                       P(e, t0 + wide - .35, deck_z(e) - low), P(e, t0 + .35, deck_z(e) - low)][::1], (tone,) * 3, shade)
            s = e
            if s >= joint:
                joint = s + rnd.uniform(35, 80)
                shade, tone = rnd.uniform(.84, 1.1), rnd.choice(("deck", "deck2", "deck3"))
    floor = [0, 12, 24, 60, 126, 138, 150, DECK_END]
    for a, b in zip(floor, floor[1:]):
        ship.face([P(a, -HULL + 2, deck_z(a) - 1.4), P(a, HULL - 2, deck_z(a) - 1.4),
                   P(b, HULL - 2, deck_z(b) - 1.4), P(b, -HULL + 2, deck_z(b) - 1.4)], DARK)
    # ---- Her sides: a dark shell, planks over it, some torn away with green light behind ----
    rows = [-6, 3, 11, 19.5, 31, 38.5, 45.5]
    for side in (1, -1):
        for s0 in range(30, STERN, 45):
            s1 = min(STERN, s0 + 45)
            top = [min(46, deck_z(s0)), min(46, deck_z(s1))]
            zs = [-6, 8, 20, 32, 46]
            ship.loft(DARK, [[P(s, side * (side_at(min(z, t), s) - 1.6), min(z, t)) for z in zs]
                             for s, t in ((s0, top[0]), (s1, top[1]))][::side], closed=False)
        for r, (z0, z1) in enumerate(zip(rows, rows[1:])):
            s = 26 + rnd.uniform(0, 18)
            while s < STERN - 2:
                e = min(STERN, s + (rnd.uniform(24, 58) if not FAR else 82))
                # (under the ramp, planks stop where its slope cuts them)
                if deck_z(e) + 4 < z1 or (s < RAMP and deck_z(s) + 1 < z0):
                    s = e if deck_z(e) + 4 >= z0 else s + 12
                    continue
                if any(abs(p - q) < 9 for p in PORTS for q in (s, e)) and side > 0 and 1 < r < 5:
                    e += 12
                gap = side > 0 and 1 < r < 5
                torn = rnd.random() < .07 and not FAR
                out = side_at((z0 + z1) / 2, (s + e) / 2)
                sag = rnd.uniform(-1.0, 1.0)
                tone, shade = rnd.choice(WOODS), rnd.uniform(.86, 1.1)
                if r < 2:
                    tone = rnd.choice((WOODS[1], MOSS))
                spans = [(s, e)]
                if gap:
                    # (cut round the gun ports)
                    for p in PORTS:
                        spans = [q for a, b in spans for q in
                                 ([(a, b)] if b < p - 8 or a > p + 8 else [(a, p - 8), (p + 8, b)]) if q[1] - q[0] > 2]
                for a, b in spans:
                    if torn:
                        light.face([P(a, side * (out - 1.2), z0 + 1), P(b, side * (out - 1.2), z0 + 1),
                                    P(b, side * (out - 1.2), z1 - 1), P(a, side * (out - 1.2), z1 - 1)][::side], GLOW)
                        continue
                    ship.loft(tone, [[P(x, side * (side_at(z0, x) + thick), z0 + .35 + d), P(x, side * (side_at(z1, x) + thick), z1 - .35 + d),
                                      P(x, side * (side_at(z1, x) - 1), z1 - .35 + d), P(x, side * (side_at(z0, x) - 1), z0 + .35 + d)]
                                     for x, d, thick in ((a, 0, .9), (b, sag * .4, .5))], shade=shade)
                s = e
        # ---- The bulwark: posts, a rail broken and mended, never lower than a kart's bumper ----
        s = 31
        while s < DECK_END:
            e = min(DECK_END, s + rnd.uniform(18, 36) * (2 if FAR else 1))
            h = rnd.choice((7, 10, 13, 13)) if s > 90 else 6 + rnd.uniform(-1, 1)
            ship.loft(rnd.choice(WOODS), [[P(x, side * (HALF + 1), deck_z(x) - 2), P(x, side * (HALF + 5), deck_z(x) - 2),
                                          P(x, side * (HALF + 5), deck_z(x) + h + d), P(x, side * (HALF + 1), deck_z(x) + h + d)]
                                         for x, d in ((s, 0), (e - .8, rnd.uniform(-2, 1)))], shade=rnd.uniform(.85, 1.05))
            if h > 9 and not FAR:
                ship.beam(WOODS[2], P(s - 1, side * (HALF + 3), DECK_Z + h + .8), P(e, side * (HALF + 3), DECK_Z + h + .5), 6.6, 1.8)
            s = e
        # ---- Along the ramp: her bare ribs, curling in, snapped at odd heights ----
        for k, s in enumerate(range(44, 168, 20)):
            tall = (24, 40, 30, 52, 36, 60, 44)[k] * (1 if side > 0 else 1.15)
            z = deck_z(s)
            lean = -3 + k * .5
            ship.tube(WOODS[k % 3], (P(s, side * 55, -5), P(s + lean * .3, side * 64, z * .5 + 4), P(s + lean, side * 66.5, z + tall * .5),
                                     P(s + lean * 2, side * (64 - tall * .06), z + tall)), (3.4, 3.2, 2.7, 1.2), 5)
    # ---- The guns, their ports lit from inside, their lids up ----
    for s in PORTS:
        w = side_at(PORT_Z)
        light.face([P(s - 7.6, w - 1, 19), P(s + 7.6, w - 1, 19), P(s + 7.6, w - 1, 32), P(s - 7.6, w - 1, 32)], GLOW)
        if FAR:
            continue
        for a, b in (((s - 8, 18.6), (s + 8, 18.6)), ((s - 8, 32), (s + 8, 32)), ((s - 8, 18), (s - 8, 32.6)), ((s + 8, 18), (s + 8, 32.6))):
            ship.beam(WOODS[2], P(a[0], w + .8, a[1]), P(b[0], w + .8, b[1]), 2.2, 2.2)
        ship.loft(look("band"), [[P(s - 7, w + 1, 33), P(s + 7, w + 1, 33)], [P(s - 7.4, w + 11, 37), P(s + 7.4, w + 11, 38.4)]], closed=False)
        ship.loft(look("wood"), [[P(s - 7.4, w + 11, 36.8), P(s + 7.4, w + 11, 38.2)], [P(s - 7, w + 1, 32.8), P(s + 7, w + 1, 32.8)]], closed=False)
        ship.tube(IRON, (P(s, w - 4, PORT_Z), P(s, w + 5, PORT_Z + .4), P(s, w + 12, PORT_Z + .8), P(s, w + 13, PORT_Z + .8), P(s, w + 15.4, PORT_Z + .9)),
                  (5.0, 4.6, 3.9, 5.0, 4.8), 9)
        ship.lump(DARK, P(s, w + 15.3, PORT_Z + .9), (3.2, .6, 3.2), 3, count=12)


def castle(ship, light, rnd):
    # ---- The stern castle: its front wall, a door, two lit windows ----
    for k in range(11 if not FAR else 3):
        w = 112 / (11 if not FAR else 3)
        t0 = -56 + k * w
        ship.loft(rnd.choice(WOODS), [[P(DECK_END - 1.6, t0 + .3, z), P(DECK_END - 1.6, t0 + w - .3, z), P(DECK_END + 1, t0 + w - .3, z), P(DECK_END + 1, t0 + .3, z)]
                                     for z in (DECK_Z - 2, CASTLE + rnd.uniform(-1, 1))], shade=rnd.uniform(.8, 1.05))
    ship.beam(look("gold"), P(DECK_END - 3, -58, CASTLE + .6), P(DECK_END - 3, 58, CASTLE + .6), 4, 3.4)
    for t in (-32, 32):
        light.face([P(DECK_END - 2, t - 8, 50), P(DECK_END - 2, t + 8, 50), P(DECK_END - 2, t + 8, 64), P(DECK_END - 2, t, 69), P(DECK_END - 2, t - 8, 64)], GLOW)
        for a, b in (((t - 9, 49), (t + 9, 49)), ((t - 9, 49), (t - 9, 65)), ((t + 9, 49), (t + 9, 65)), ((t - 9, 64), (t, 70)), ((t, 70), (t + 9, 64)), ((t, 49), (t, 69)), ((t - 8, 57), (t + 8, 57))):
            ship.beam(GOLD, P(DECK_END - 2.6, *a), P(DECK_END - 2.6, *b), 1.7, 1.7, up=(1, 0, 0))
    ship.face([P(DECK_END - 1.9, -9, DECK_Z), P(DECK_END - 1.9, 9, DECK_Z), P(DECK_END - 1.9, 9, 62), P(DECK_END - 1.9, 0, 67), P(DECK_END - 1.9, -9, 62)], look("hull"))
    for a, b in (((-10, 42), (-10, 62)), ((10, 42), (10, 62)), ((-10, 62), (0, 68)), ((0, 68), (10, 62))):
        ship.beam(GOLD, P(DECK_END - 2.6, *a), P(DECK_END - 2.6, *b), 2, 2, up=(1, 0, 0))
    # ---- Its deck, its sides, its rail ----
    for k in range(8 if not FAR else 1):
        w = 110 / (8 if not FAR else 1)
        ship.face([P(DECK_END, -55 + k * w, CASTLE), P(DECK_END, -55 + (k + 1) * w - .5, CASTLE), P(STERN, -52 + (k + 1) * w * .945 - .5, CASTLE), P(STERN, -52 + k * w * .945, CASTLE)],
                  (("deck", "deck2", "deck3")[k % 3],) * 3)
    for side in (1, -1):
        for z0, z1 in ((46, 53), (53, 61), (61, 68), (68, 75), (75, 80)):
            ship.loft(rnd.choice(WOODS), [[P(x, side * (side_at(z0, x) + .9), z0 + .3), P(x, side * (side_at(z1, x) + .9), z1 - .3),
                                          P(x, side * (side_at(z1, x) - 2), z1 - .3), P(x, side * (side_at(z0, x) - 2), z0 + .3)]
                                         for x in (DECK_END - 1, STERN)], shade=rnd.uniform(.85, 1.05))
        for s in (395, 415):
            light.face([P(s - 6, side * (side_at(60, s) + 1.4), 54), P(s + 6, side * (side_at(60, s) + 1.4), 54), P(s + 6, side * (side_at(66, s) + 1.4), 67), P(s - 6, side * (side_at(66, s) + 1.4), 67)][::side], GLOW)
            for a, b in (((s - 7, 53), (s + 7, 53)), ((s - 7, 68), (s + 7, 68)), ((s - 7, 53), (s - 7, 68)), ((s + 7, 53), (s + 7, 68)), ((s, 53), (s, 68))):
                w = side * (side_at(60, s) + 1.6)
                ship.beam(GOLD, P(a[0], w, a[1]), P(b[0], w, b[1]), 1.6, 1.6, up=(0, 1, 0))
        ship.beam(GOLD, P(DECK_END - 2, side * 57, 81), P(STERN + 3, side * 51, 88), 5, 2.4)
    # ---- Her transom: a great curved back, a row of lit windows, a carved moon ----
    rows = [(-6, 40), (14, 54), (30, 59), (50, 55), (76, 51), (90, 46), (99, 28)]
    for a, b in zip(rows, rows[1:]):
        ship.loft(rnd.choice(WOODS), [[P(STERN + 1 + z * .06, -w, z), P(STERN + 1 + z * .06, w, z), P(STERN - 3 + z * .06, w, z), P(STERN - 3 + z * .06, -w, z)] for z, w in (a, b)],
                  shade=rnd.uniform(.85, 1.05))
    for k in range(5):
        t = -36 + k * 18
        x = STERN + 6
        light.face([P(x, t + 6, 54), P(x, t - 6, 54), P(x + .8, t - 6, 68), P(x + .8, t + 6, 68)], GLOW)
        if not FAR:
            ship.beam(GOLD, P(x + .6, t - 7.4, 52.6), P(x + .6, t + 7.4, 52.6), 2, 2)
            ship.beam(GOLD, P(x + 1.2, t - 7.4, 69.4), P(x + 1.2, t + 7.4, 69.4), 2, 2)
            for d in (-7.4, 0, 7.4):
                ship.beam(GOLD, P(x + .6, t + d, 53), P(x + 1.2, t + d, 69), 1.4, 1.4)
    ship.tube(GOLD, [P(STERN + 7, math.cos(a) * 9, 86 + math.sin(a) * 8) for a in (.9 + k * .56 for k in range(9))], (.6, 1.6, 2.4, 3, 3.2, 3, 2.4, 1.6, .6), 5)
    # ---- The wheel, the three stern lanterns ----
    if not FAR:
        at = P(389, 0, 84)
        ship.tube(WOODS[2], [at + Vector((0, math.cos(a) * 6.4, math.sin(a) * 6.4)) for a in (k / 10 * 2 * math.pi for k in range(11))], (.9,) * 11, 4)
        for k in range(4):
            a = k / 4 * math.pi
            d = Vector((0, math.cos(a), math.sin(a)))
            ship.tube(WOODS[2], (at - d * 9, at + d * 9), (.6, .6), 4)
        ship.beam(WOODS[0], P(391, 0, CASTLE), P(391, 0, 85), 3, 3)
    for t, z in ((-38, 98), (0, 108), (38, 98)):
        ship.tube(IRON, (P(STERN, t, 84), P(STERN + 5, t, z)), (1.3, 1), 5)
        x = STERN + 5
        ship.loft(IRON, [[P(x + math.cos(a) * r, t + math.sin(a) * r, z + h) for a in (k / 6 * 2 * math.pi for k in range(6))] for h, r in ((0, 3), (1.6, 4.4))])
        light.loft(GLOW, [[P(x + math.cos(a) * r, t + math.sin(a) * r, z + h) for a in (k / 6 * 2 * math.pi for k in range(6))] for h, r in ((1.6, 3.6), (10, 4.6))])
        ship.loft(IRON, [[P(x + math.cos(a) * r, t + math.sin(a) * r, z + h) for a in (k / 6 * 2 * math.pi for k in range(6))] for h, r in ((10, 5.8), (14.5, .7))])


def rigging(ship, light, rnd):
    """Crooked masts stepped against the seaward rail: nothing stands in the way on the deck"""
    # (foot s, t, z ; top s, t, z ; radius ; yards: share of the height, half length, brace)
    masts = (
        (P(196, -60, 34), P(206, -84, 236), 5.6, ((.46, 62, .75), (.78, 44, .55)), True),
        (P(316, -60, 34), P(300, -72, 196), 5.0, ((.55, 54, .6),), False),
        (P(420, -26, 72), P(436, -30, 188), 3.8, ((.6, 34, .7),), True),
    )
    k = 0
    for foot, top, r, yards, whole in masts:
        bent = foot.lerp(top, .55) + Vector((3, 1.5, 0))
        ship.tube(WOODS[0], (foot, bent, top), (r, r * .8, r * .45), 8)
        for z in (.2, .42):
            c = foot.lerp(bent, z)
            ship.tube(ROPE, (c, c + (top - foot).normalized() * 4), (r * 1.12, r * 1.12), 8)
        if not whole:
            # (snapped: its top hangs by a rope)
            ship.spike(WOODS[2], top - Vector((0, 0, 3)), top + Vector((3, 2, 12)), 2.0, 4)
            ship.spike(WOODS[2], top - Vector((0, 0, 3)), top + Vector((-3, -1, 8)), 1.6, 4)
        for share_, half, brace in yards:
            c = foot.lerp(top, share_) + Vector((2, -2, 0)) * 1.5
            d = Vector((math.sin(brace), -math.cos(brace), .12 * (-1) ** k)).normalized()
            ship.tube(WOODS[2], (c - d * half, c, c + d * half), (1.5, 2.6, 1.3), 6)
            sail(k, c, d, half * .94, (54, 38, 50, 38)[k % 4], rnd)
            k += 1
        if not FAR:
            for j in range(4):
                a = foot + Vector((-24 + 16 * j, 6, 16 if foot.z < 60 else 6))
                ship.tube(ROPE, (a, foot.lerp(top, .62)), (.55, .45), 3)
    # (the lookout's basket, a lantern in it)
    nest = P(204, -80, 200)
    ship.loft(WOODS[1], [[nest + Vector((math.cos(a) * r, math.sin(a) * r, z)) for a in (j / 8 * 2 * math.pi for j in range(8))] for z, r in ((0, 7), (9, 10))])
    light.lump(GLOW, nest + Vector((0, 0, 10)), (5.4, 5.4, 4), 3, count=14)
    # (the black flag at the main top: a boat's hat over a lamp)
    top = P(206, -84, 236)
    cloth = [[top + Vector((x, x * .25 + math.sin(x * .22) * 2.2, z - x * .1)) for z in (-2, -20 + (4 if j % 2 else 0) + x * .08)] for j, x in enumerate((0, 9, 18, 27, 36))]
    ship.loft(COAT, cloth, closed=False)
    ship.loft(COAT, [[a + Vector((0, .3, 0)), b + Vector((0, .3, 0))] for a, b in cloth][::-1], closed=False)
    if not FAR:
        mid = top + Vector((15, 1.6, -13))
        for y in (-1.1, 1.5):
            light.lump(GLOW, mid + Vector((0, y, -1)), (2.6, .5, 3.2), 5, count=10)
            ship.beam(BONE, mid + Vector((-6, y, 4)), mid + Vector((6, y, 4)), .8, 2.4, up=(0, 0, 1))


def sail(k, c, d, half, tall, rnd):
    """Rags hanging from a yard: strips of unequal length, holes between, both faces"""
    part = Part("Voile_%d" % k, c)
    normal = d.cross(Vector((0, 0, 1))).normalized()
    strips = 3 if FAR else 7
    for j in range(strips):
        a, b = -1 + 2 * j / strips, -1 + 2 * (j + 1) / strips
        long = tall * rnd.uniform(.5, 1) * (1 if j % 3 else .8)
        rows = []
        for q in (0, .35, .7, 1):
            belly = math.sin(q * 2.6) * 7
            pinch = .08 * q
            rows.append([c + d * half * (a + pinch) + normal * belly - Vector((0, 0, 2 + long * q)),
                         c + d * half * (b - pinch - .02) + normal * belly * .9 - Vector((0, 0, 2 + long * q * (1 - .18 * (j % 2))))])
        shade = rnd.uniform(.82, 1.05)
        part.loft(SAIL, rows, closed=False, shade=shade)
        part.loft(SAIL, [[p + normal * .3 for p in r] for r in rows][::-1], closed=False, shade=shade * .85)
        if not FAR and j in (2, 5):
            q = c + d * half * (a + b) / 2 + normal * 7.4 - Vector((0, 0, long * .55))
            for off in (0, -1.4):
                part.face([q + normal * off + d * x + Vector((0, 0, z)) for x, z in ((-3, -4), (3.4, -3), (3, 4), (-3.4, 3))][::1 if off == 0 else -1], look("band"))
    part.done()


def prow(ship, light, rnd):
    """Her lost bow, half sunk in the sand on the seaward side, its figurehead: a heron"""
    base = P(62, -138, -4)
    way = Vector((-.86, .5, .16)).normalized()
    side = way.cross(Vector((0, 0, 1))).normalized()
    up = side.cross(way)
    n = 6
    for s in (1, -1):
        for j, (z0, z1) in enumerate(((0, 9), (9, 18), (18, 27), (27, 35))):
            if s < 0 and j > 2:
                continue
            rows = []
            for k in range(n):
                f = k / (n - 1)
                w = 30 * (1 - f) ** .7
                x = f * 66 + z0 * .35 - (0 if k else rnd.uniform(0, 14))
                rows.append([base + way * x + side * s * (w * (.6 + z * .012)) + up * z for z in (z0 + .4, z1 - .4)])
            shade = rnd.uniform(.85, 1.05)
            tone = rnd.choice(WOODS)
            ship.loft(tone, rows[::s], closed=False, shade=shade)
            ship.loft(DARK, [[p - side * s * 1.2 for p in r] for r in rows][::-s], closed=False)
    tip = base + way * 74 + up * 24
    ship.tube(WOODS[2], (base + way * 40 + up * 30, tip + way * 40 + up * 20), (3.4, 1.4), 6)
    ship.tube(GOLD, (tip - way * 5 - up * 12, tip + up * 1 + way * 4, tip + way * 10 + up * 9, tip + way * 7 + up * 19), (5.4, 6, 2.6, 2.2), 7)
    ship.lump(GOLD, tip + way * 8.6 + up * 20, (3.4, 3.4, 3), 4, count=14)
    ship.spike(GOLD, tip + way * 11 + up * 20, tip + way * 25 + up * 16, 1.5, 5)
    for s in (1, -1):
        ship.face([tip + side * s * 4 + up * 1, tip - way * 20 + side * s * 13 + up * 13, tip - way * 24 + side * s * 12 - up * 1, tip - way * 6 + side * s * 5 - up * 9][::s], GOLD)
    if not FAR:
        for k in range(5):
            at = P(rnd.uniform(0, 160), -rnd.uniform(84, 110), .5)
            a = rnd.uniform(0, 3.1)
            ship.beam(rnd.choice(WOODS), at, at + Vector((math.cos(a) * 16, math.sin(a) * 16, rnd.uniform(0, 5))), 3.4, 1.4)


def dressing(ship, light, rnd):
    """Weed, nets, mussels, chains: what the sea left on her"""
    if FAR:
        return
    for k in range(22):
        s, side = rnd.uniform(120, 430), 1 if k % 3 else -1
        z = rnd.uniform(6, 16)
        w = side_at(z, s) + 1
        ship.lump(MOSS, P(s, side * w, z), (rnd.uniform(4, 9), 1.8, rnd.uniform(2, 4)), k, count=12)
        ship.spike(MOSS, P(s, side * (w + .6), z), P(s + rnd.uniform(-2, 2), side * (w - 1), z - rnd.uniform(6, 11)), 1.3, 4)
    for s in (150, 266, 372):
        for d in range(3):
            ship.spike(MOSS, P(s + d * 5, 62, DECK_Z + 9), P(s + d * 5.4, 67.4, DECK_Z - rnd.uniform(4, 14)), 1.2, 4)
    # (the sand banked against her)
    for k in range(9):
        s = 60 + k * 44
        ship.lump(("rope_top", "rope", "rope_top"), P(s, 60 + 4 * (k % 2), -3.4), (28, 9, 5.4), 60 + k, count=16)
        ship.lump(("rope_top", "rope", "rope_top"), P(s, -62, -3.4), (28, 10, 5.4), 80 + k, count=14)
    # (kegs and coils along the castle's wall, clear of the lanes)
    for t in (-51, 51):
        ship.tube(look("powder"), (P(374, t, 42), P(374, t, 47), P(374, t, 52)), (3.6, 4.4, 3.6), 8)


def galleon():
    rnd = random.Random(1719)
    ship, light = Part("Galion"), Part("Galion_lueur")
    hull(ship, light, rnd)
    castle(ship, light, rnd)
    rigging(ship, light, rnd)
    prow(ship, light, rnd)
    dressing(ship, light, rnd)
    ship.done()
    light.done()


def fresh():
    global MATERIAL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIAL = bpy.data.materials.new("capitaine")
    MATERIAL.use_nodes = True
    tree = MATERIAL.node_tree
    node = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Roughness"].default_value = 1
    color = tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    tree.links.new(color.outputs[0], node.inputs["Base Color"])


def himself():
    captain()
    crew()
    things()


SHOW = os.environ.get("SHOW", "cap")
KINDS = {"boss-capitaine": (False, himself), "boss-capitaine-galion": (False, galleon),
         "boss-capitaine-galion-far": (True, galleon)}
last = ("boss-capitaine-galion-far" if SHOW == "far" else
        "boss-capitaine-galion" if SHOW in ("ship", "deck", "stern", "sea", "ramp") else "boss-capitaine")
for name in sorted(KINDS, key=lambda one: one == last):
    FAR, build = KINDS[name]
    fresh()
    build()
    count = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
    print("%s: %d triangles" % (name, sum(count(o) for o in bpy.data.objects)))
    print("   ", ", ".join("%s %d" % (o.name, count(o)) for o in bpy.data.objects))
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "src/assets/models/%s.glb" % name),
                              export_format="GLB", export_yup=True, export_animations=False)

if os.environ.get("PREVIEW"):
    scene, obj = bpy.context.scene, bpy.data.objects
    things_at = {"Baril": (70, 0, 9), "Boulet": (92, 0, 5), "Ancre": (120, 12, 6), "Maillon": (146, 0, 2),
                 "Eclat": (152, 0, 2), "Marin_heap": (40, 0, 0), "Grille": (75, 60, 0)}
    if last == "boss-capitaine":
        for o in obj:
            mine = o.name.startswith("Capitaine")
            o.hide_render = mine != (SHOW != "crew")
            if o.name in things_at:
                o.location = Vector(things_at[o.name])
    aim, eye = {
        "cap": (Vector((0, -4, 38)), Vector((70, -190, 62))), "face": (Vector((0, -4, 56)), Vector((26, -88, 62))),
        "back": (Vector((0, 0, 38)), Vector((-90, 170, 70))), "crew": (Vector((76, 0, 12)), Vector((90, -190, 80))),
        "ship": (P(210, 0, 70), P(80, 560, 210)), "far": (P(210, 0, 70), P(80, 560, 210)),
        "deck": (P(300, 0, 60), P(60, 0, 118)), "stern": (P(400, 0, 70), P(640, 300, 150)),
        "sea": (P(200, 0, 70), P(-20, -560, 190)), "ramp": (P(150, 0, 40), P(-170, 120, 90)),
    }[SHOW]
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.data.clip_end = 3000
    cam.location = eye
    cam.rotation_euler = (aim - eye).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.7, 0.3, 0.4)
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
