"""
DJ Néon, Retro City's boss, on the roof of the Toit Néon. He: a hologram behind his decks, no
legs (a cone of light), a long jacket with a standing collar, a smoked helmet with a visor of
pixels, headphones as big as records and a crest of seven equaliser bars that move with the
beat. With him: his crescent booth and its two platters, his four speaker towers, the plugs
that fall from them, the giant records he rolls.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/boss/blender/dj_neon_kit.py

writes src/assets/models/boss-dj-neon.glb and boss-dj-neon-far.glb ; with PREVIEW=<file.png>, a
render (SHOW=dj, face, back, side, things, far).

Conventions: Blender front = -Y, up = +Z, its left = +X (glTF: +Z front, +Y up). Units: the
map's px, z = 0 on his stage. Rigid parts, each with its joint as its origin, none parented
(dj-neon-view.ts holds them); the pieces named « _glow » are drawn with no light on them.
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
    "coat": "#5b3fb8", "coat_low": "#33246f", "coat_top": "#8a6be6",
    "lining": "#e0408f", "lining_low": "#94286a", "lining_top": "#ff7dba",
    "shirt": "#262145", "shirt_low": "#191531", "shirt_top": "#3b3466",
    "helmet": "#2c2a52", "helmet_low": "#1b1938", "helmet_top": "#5a5a9c",
    "shell": "#eef0ff", "shell_low": "#a7a9d6", "shell_top": "#ffffff",
    "cup": "#3a3568", "cup_low": "#231f45", "cup_top": "#615aa0",
    "glove": "#f4f1ff", "glove_low": "#b3a8dd", "glove_top": "#ffffff",
    "desk": "#3d3578", "desk_low": "#231e4b", "desk_top": "#6358ad",
    "panel": "#2a2455", "panel_low": "#1a1638", "panel_top": "#443c82",
    "disc": "#2b2649", "disc_low": "#1d1934", "disc_top": "#3d3766",
    "metal": "#9da6d6", "metal_low": "#5f679c", "metal_top": "#d5dcff",
    "rubber": "#4a4370", "rubber_low": "#2f2a4d", "rubber_top": "#6d6596",
    "cyan": "#4be9ff", "cyan_low": "#1fa9dd", "cyan_top": "#b8f8ff",
    "pink": "#ff5fb4", "pink_low": "#d8328f", "pink_top": "#ffb0dc",
    "gold": "#ffd84a", "gold_low": "#e09a26", "gold_top": "#fff0a3",
    "holo": "#7d6bff", "holo_low": "#4d43cf", "holo_top": "#b4a8ff",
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


COAT, LINING, SHIRT, HELMET = look("coat"), look("lining"), look("shirt"), look("helmet")
SHELL, CUP, GLOVE, DESK = look("shell"), look("cup"), look("glove"), look("desk")
PANEL, DISC, METAL, RUBBER = look("panel"), look("disc"), look("metal"), look("rubber")
CYAN, PINK, GOLD, HOLO = look("cyan"), look("pink"), look("gold"), look("holo")


def ring(z, wide, deep, y=0.0, n=14, x=0.0):
    if FAR:
        n = max(7, n // 2)
    return [(x + math.sin(k / n * 2 * math.pi) * wide, y - math.cos(k / n * 2 * math.pi) * deep, z)
            for k in range(n)]


def wheel(part, tones, at, r, thick, axis="x", n=20, r2=None):
    """A disc round an axis, `thick` deep, its middle at `at` (r2: its other face's radius)"""
    if FAR:
        n = max(8, n // 2)
    at = Vector(at)
    r2 = r if r2 is None else r2
    rings = []
    for side, radius in ((-0.5, r), (0.5, r2)):
        row = []
        for k in range(n):
            a = k / n * 2 * math.pi
            c, s = math.cos(a) * radius, math.sin(a) * radius
            row.append(at + Vector({"x": (side * thick, c, s), "y": (c, side * thick, s),
                                    "z": (c, s, side * thick)}[axis]))
        rings.append(row)
    part.loft(tones, rings)


def hoop(part, tones, at, r, tube, axis="z", n=24, start=0.0, turn=2 * math.pi, sides=5):
    """A thin ring (or an arc) round an axis"""
    if FAR:
        n = max(8, n // 2)
    at = Vector(at)
    pts = []
    for k in range(n + 1):
        a = start + turn * k / n
        c, s = math.cos(a) * r, math.sin(a) * r
        pts.append(at + Vector({"x": (0, c, s), "y": (c, 0, s), "z": (c, s, 0)}[axis]))
    part.tube(tones, pts, [tube] * len(pts), sides, caps=(turn < 6.2, turn < 6.2))


# ---- Himself --------------------------------------------------------------------------------

def dj():
    # ---- No legs: rings of light, narrower and narrower, over his platter ----
    tail = Part("Neon_tail_glow", (0, 0, 26))
    for z, r, tones in ((22.5, 6.6, HOLO), (18.4, 5.5, PINK), (14.6, 4.3, HOLO), (11.2, 3.1, CYAN), (8.4, 1.9, HOLO)):
        tail.loft(tones, [ring(z, r * .9, r * .8, n=12), ring(z + 2.2, r, r * .88, n=12)])
    tail.done()

    # ---- His jacket: flared, open on a dark shirt, its collar standing ----
    torso = Part("Neon_torso", (0, 0, 26))
    torso.loft(SHIRT, [ring(25, 5.0, 4.0), ring(32, 6.4, 5.0), ring(41, 8.4, 5.4), ring(46, 5.4, 4.0)])
    glow = Part("Neon_torso_glow", (0, 0, 26))
    rows = []
    for z, wide, deep, gap in ((20.5, 10.6, 9.6, .62), (26, 8.0, 6.8, .5), (33, 8.8, 6.8, .46), (40, 11.4, 7.4, .5),
                               (44.5, 11.6, 6.6, .62), (47.5, 6.4, 4.8, .8)):
        n = 8 if FAR else 14
        rows.append([(math.sin(a) * wide, -math.cos(a) * deep, z) for a in
                     (gap + k / n * (2 * math.pi - 2 * gap) for k in range(n + 1))])
    torso.loft(COAT, rows, closed=False)
    torso.loft(LINING, [[(x * .93, y * .93, z) for x, y, z in r] for r in rows][::-1], closed=False)
    for s in (0, -1):
        # (piped with light, all along its edges and its hem)
        edge = [Vector(r[s]) + Vector((0, -.5, 0)) for r in rows]
        glow.tube(CYAN, edge, [.62] * len(edge), 4)
        # (lapels folded back)
        side = 1 if s == 0 else -1
        fold = [Vector(r[s]) for r in rows[2:]]
        out = [p + Vector((side * w, -1.2, d)) for p, w, d in zip(fold, (.6, 3.4, 5.0, 2.0), (0, .6, -.8, 1.0))]
        torso.loft(LINING, [fold, out][::side], closed=False)
    glow.tube(CYAN, [Vector(p) for p in rows[0]], [.62] * len(rows[0]), 4)
    collar = []
    for z, wide, deep in ((45.5, 6.6, 5.2), (50, 8.4, 6.6), (55.5, 10.6, 8.4)):
        n = 8 if FAR else 12
        collar.append([(math.sin(a) * wide, .6 - math.cos(a) * deep, z - (2.6 if k in (0, n) else 0)) for k, a in
                       ((k, 1.2 + k / n * (2 * math.pi - 2.4)) for k in range(n + 1))])
    torso.loft(LINING, collar, closed=False)
    torso.loft(COAT, [[(x * 1.07, y * 1.07, z) for x, y, z in r] for r in collar][::-1], closed=False)
    glow.tube(PINK, [Vector(p) for p in collar[-1]], [.7] * len(collar[-1]), 4)
    for s in (1, -1):
        torso.lump(COAT, (s * 11.6, 0, 43.2), (3.6, 4.0, 3.2), 5, count=26, rough=.04)
        for k in range(1 if FAR else 3):
            hoop(glow, PINK, (s * (12.4 + k * 1.1), 0, 43.6 - k * .9), 3.7 - k * .5, .38, "x", 12, .2, 2.7, 4)
    # (on his chest, three bars of a meter)
    for k, h in enumerate((2.2, 4.4, 3.2)):
        glow.beam(GOLD if k == 1 else CYAN, (-2.4 + k * 2.4, -5.9, 34.6), (-2.4 + k * 2.4, -6.1, 34.6 + h), 1.5, .5,
                  up=(0, 1, 0))
    torso.done()
    glow.done()

    # ---- His helmet: a smoked egg, a visor of light, headphones like records ----
    head, glow = Part("Neon_head", (0, 0, 47)), Part("Neon_head_glow", (0, 0, 47))
    n = 16
    head.loft(HELMET, [ring(46.5, 4.6, 4.4, n=n), ring(49, 7.4, 7.4, -.5, n), ring(53, 9.0, 9.2, -.7, n),
                       ring(58, 9.2, 9.4, -.4, n), ring(62, 7.8, 8.0, 0, n), ring(65.2, 4.8, 5.0, .3, n),
                       ring(66.6, 1.4, 1.6, .4, n)], tops=.62)
    # (a chin guard, white, and its slots)
    row = lambda z, r, y: [(math.sin(a) * r, y - math.cos(a) * (r + .5), z) for a in
                           (-1.15 + k / 8 * 2.3 for k in range(9))]
    head.loft(SHELL, [row(47.6, 7.9, -.6), row(50.0, 9.3, -.8), row(52.2, 9.9, -.8)], closed=False)
    head.loft(SHELL, [row(z, r, y) for z, r, y in ((52.2, 9.9, -.8), (52.4, 8.9, -.8))], closed=False)
    for k in (() if FAR else (-2, -1, 0, 1, 2)):
        a = k * .17
        head.beam(("shirt",) * 3, (math.sin(a) * 9.2, -1.2 - math.cos(a) * 9.4, 48.9),
                  (math.sin(a) * 9.8, -1.2 - math.cos(a) * 9.9, 51.0), .7, .8, up=(0, 1, 0))
    for s in (1, -1):
        wheel(head, CUP, (s * 10.4, .4, 55), 7.0, 3.2, "x", 20, 7.6 if s > 0 else 7.0)
        wheel(head, SHELL, (s * 12.3, .4, 55), 8.2 if s < 0 else 7.6, 1.6, "x", 24, 7.6 if s < 0 else 8.2)
        wheel(head, DISC, (s * 13.3, .4, 55), 6.6, .9, "x", 24)
        wheel(glow, PINK if s > 0 else CYAN, (s * 13.9, .4, 55), 2.9, .7, "x", 14)
        for r in ((5.4,) if FAR else (4.4, 5.8)):
            hoop(glow, CYAN if s > 0 else PINK, (s * 13.8, .4, 55), r, .22, "x", 22, sides=3)
    # (the band over his head, in two halves: his crest stands between)
    for y in (-2.6, 3.4):
        hoop(head, SHELL, (0, y, 55.4), 11.0, .95, "y", 16, .12, math.pi - .24, 5)
    head.done()
    glow.done()
    # Two eyes and a mouth of pixels, on the visor: moved apart (they blink, they frown)
    for s, name in ((1, "Neon_eyeL_glow"), (-1, "Neon_eyeR_glow")):
        eye = Part(name, (s * 3.9, -9.9, 57.2))
        for x, z in ((-1, 1), (0, 1), (1, 1), (-1, 0), (0, 0), (1, 0), (s, -1)):
            eye.beam(CYAN, (s * 3.9 + x * 1.35, -9.3 + abs(s * 3.9 + x * 1.35) * .22, 57.2 + z * 1.35),
                     (s * 3.9 + x * 1.35, -10.5 + abs(s * 3.9 + x * 1.35) * .22, 57.2 + z * 1.35), 1.15, 1.15)
        eye.done()
    # One bar of his crest: a unit tall from its foot (the view stretches it with the beat)
    crest = Part("Neon_crest_glow")
    crest.beam(PINK, (0, 0, 0), (0, 0, 1), 1.9, 1.15, up=(0, 1, 0))
    crest.done()

    # ---- His arms: sleeves, forearms, big white gloves ----
    for s, side in ((1, "L"), (-1, "R")):
        upper = Part("Neon_upper" + side, (s * 12.6, 0, 43))
        upper.tube(COAT, ((s * 12.2, 0, 43.4), (s * 15.4, -1.2, 38.6), (s * 17.2, -2.6, 34)), (3.0, 2.9, 2.5), 8)
        upper.done()
        fore = Part("Neon_fore" + side, (s * 17.2, -2.6, 34))
        fore.tube(COAT, ((s * 17.2, -2.6, 34), (s * 16.8, -7.0, 32), (s * 16, -12.4, 30)), (2.6, 3.1, 4.2), 8)
        fore.done()
        band = Part("Neon_fore%s_glow" % side, (s * 17.2, -2.6, 34))
        band.tube(CYAN if s > 0 else PINK, ((s * 16.1, -11.8, 30.2), (s * 15.9, -13.0, 29.8)), (4.45, 4.45), 8)
        band.done()
        hand = Part("Neon_hand" + side, (s * 16, -12.8, 29.8))
        hand.lump(GLOVE, (s * 15.8, -16.4, 28.8), (3.7, 4.2, 2.5), 11, count=30, rough=.04)
        for k in range(4):
            x = s * 15.8 + (k - 1.5) * 1.95
            hand.tube(GLOVE, ((x, -18.6, 29.2), (x + (k - 1.5) * .3, -22.2, 28.8), (x + (k - 1.5) * .4, -24.2, 27.2)),
                      (1.25, 1.2, .85), 6)
        hand.tube(GLOVE, ((s * 12.8, -15.2, 28.8), (s * 10.6, -18.4, 28.6), (s * 10.0, -20.4, 27.6)), (1.4, 1.3, .9), 6)
        hand.done()


# ---- His booth, his speakers, his plugs, his records ----------------------------------------

def booth():
    desk, glow = Part("Platine"), Part("Platine_glow")
    n, span = (10 if FAR else 22), 1.95
    arc = lambda r, z: [(math.sin(a) * r, -math.cos(a) * r, z) for a in
                        (-span + k / n * 2 * span for k in range(n + 1))]
    walls = [arc(33, 0), arc(35, 3), arc(36.5, 18), arc(37, 21.5), arc(18.5, 23.5), arc(18, 20), arc(20, 0)]
    desk.loft(DESK, walls[:4][::-1], closed=False)
    desk.loft(PANEL, walls[3:5][::-1], closed=False)
    desk.loft(DESK, walls[4:][::-1], closed=False)
    for end in (0, -1):
        points = [w[end] for w in walls]
        desk.face(points[::-1] if end == 0 else points, DESK)
    for r, z, tones in ((37.2, 21.6, CYAN), (35.4, 3.2, PINK)):
        pts = arc(r, z)
        glow.tube(tones, pts, [.75] * len(pts), 5)
    # (a front of bars, like a meter; buttons and sliders between the platters)
    for k in range(-6, 7):
        a = k * .2
        h = 4 + 6.5 * abs(math.sin(k * 1.9 + .7))
        foot = Vector((math.sin(a) * 36.4, -math.cos(a) * 36.4, 6))
        glow.beam((GOLD, PINK, CYAN)[abs(k) % 3], foot, foot + Vector((math.sin(a) * .9, -math.cos(a) * .9, h)), 3.0, .9,
                  up=(math.sin(a), -math.cos(a), 0))
    top = lambda r: 21.5 + (37 - r) / 18.5 * 2
    for k in range(3):
        x = (k - 1) * 3.4
        desk.beam(("shirt",) * 3, (x, -23, top(23) + .1), (x, -33, top(33) + .1), .7, .7)
        y = -25.5 - 2.3 * k
        desk.beam(SHELL, (x, y - .9, top(-y) + .7), (x, y + .9, top(-y) + .7), 2.4, 1.6)
    for s in (1, -1):
        wheel(desk, METAL, (s * 16.4, -23.4, 23.2), 10.2, 1.2, "z", 24)
        desk.tube(METAL, ((s * 27.4, -17.6, 23), (s * 27.4, -17.6, 27), (s * 25.6, -24.0, 26.2), (s * 21.2, -26.6, 25.4)),
                  (1.4, 1.1, .7, .8), 6)
    desk.done()
    glow.done()
    disc, label = Part("Platter"), Part("Platter_glow")
    wheel(disc, DISC, (0, 0, .5), 9.2, 1, "z", 28)
    for r in (() if FAR else (5.4, 7.4)):
        hoop(disc, CUP, (0, 0, 1.0), r, .16, "z", 26, sides=3)
    wheel(label, PINK, (0, 0, .9), 3.2, 1, "z", 14)
    label.beam(GOLD, (0, 0, 1.25), (0, 8.4, 1.25), .8, .5)
    disc.done()
    label.done()


def speaker():
    """A tower, its cones to -Y: a mute one hangs its head (the view tips it)"""
    box, glow = Part("Enceinte"), Part("Enceinte_glow")
    for z, w, d, h in ((0, 38, 30, 4), (4, 34, 26, 40), (44, 28, 23, 24)):
        box.beam(DESK if z else PANEL, (0, 2, z), (0, 2, z + h), w, d, up=(0, 1, 0), end=.94)
    for x in (-1, 1):
        box.tube(METAL, ((x * 9, 4, 67), (x * 9, 4, 72), (0, 4, 74)), (1.1, 1.1, 1.1), 5)
    for z, r, y in ((24, 13.2, -11.4), (56, 8.6, -9.8)):
        wheel(box, RUBBER, (0, y - .6, z), r, 2, "y", 22)
        hoop(glow, CYAN if r > 10 else PINK, (0, y - 1.8, z), r - .3, .9, "y", 26)
    for x in (-1, 1):
        glow.beam(PINK, (x * 16.6, -11.2, 6), (x * 15.8, -10.6, 42), 1.0, 1.0)
    box.done()
    glow.done()
    # Its cone: it beats (the view pushes it out), its middle its origin, its radius 1
    cone = Part("Enceinte_cone")
    k = 10 if FAR else 18
    circle = lambda r, y: [(math.cos(a / k * 2 * math.pi) * r, y, math.sin(a / k * 2 * math.pi) * r) for a in range(k)]
    cone.loft(DISC, [circle(.86, 0), circle(.4, .3), circle(.36, .1), circle(.2, -.06)], caps=(False, True))
    cone.done()


def plug():
    """A plug as big as a wheel, its two prongs to -Y, its cable's end at its back"""
    body, glow = Part("Prise"), Part("Prise_glow")
    body.tube(SHELL, ((0, -2, 9), (0, 3, 9), (0, 9, 9), (0, 11, 9)), (7.6, 8.2, 5.6, 3.2), 10, squash=.8)
    body.tube(RUBBER, ((0, 10, 9), (0, 15, 9)), (3.0, 2.4), 8)
    hoop(glow, GOLD, (0, 1.6, 9), 8.1, .8, "y", 18)
    for x in (-3.3, 3.3):
        body.beam(METAL, (x, -2, 9), (x, -10, 9), 1.7, 3.4)
    # (a bolt on its back)
    glow.face(((-1.6, 1.2, 16.2), (1.4, 1.6, 16.3), (.2, 4.4, 15.4), (2.2, 4.6, 15.3), (-1.4, 8.8, 13.9), (-.2, 5.6, 15.2),
               (-2.2, 5.4, 15.3)), GOLD)
    body.done()
    glow.done()


def record():
    """A giant record standing on its edge, its axis along X, its middle its origin, radius 1"""
    disc, glow = Part("Vinyle"), Part("Vinyle_glow")
    wheel(disc, DISC, (0, 0, 0), 1, .2, "x", 36)
    for s in (1, -1):
        for r in (() if FAR else (.6, .8)):
            hoop(disc, CUP, (s * .1, 0, 0), r, .016, "x", 24, sides=3)
        wheel(glow, PINK, (s * .1, 0, 0), .36, .04, "x", 18)
        # (a stripe across: it is seen to turn)
        glow.beam(GOLD, (s * .115, -.32, 0), (s * .115, .32, 0), .14, .04, up=(1, 0, 0))
        glow.beam(CYAN, (s * .108, .42, 0), (s * .108, .94, 0), .05, .03, up=(1, 0, 0))
    hoop(glow, PINK, (0, 0, 0), 1.0, .035, "x", 36, sides=4)
    disc.done()
    glow.done()


def fresh():
    global MATERIAL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIAL = bpy.data.materials.new("dj-neon")
    MATERIAL.use_nodes = True
    tree = MATERIAL.node_tree
    node = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Roughness"].default_value = 1
    color = tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    tree.links.new(color.outputs[0], node.inputs["Base Color"])


def near():
    dj()
    booth()
    speaker()
    plug()
    record()


SHOW = os.environ.get("SHOW", "dj")
KINDS = {"boss-dj-neon": (False, near), "boss-dj-neon-far": (True, near)}
last = "boss-dj-neon-far" if SHOW == "far" else "boss-dj-neon"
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
    # (the « _glow » pieces: drawn as they are in the game)
    light = bpy.data.materials.new("light")
    light.use_nodes = True
    tree = light.node_tree
    tree.nodes.clear()
    color, emit = tree.nodes.new("ShaderNodeVertexColor"), tree.nodes.new("ShaderNodeEmission")
    color.layer_name = "Color"
    tree.links.new(color.outputs[0], emit.inputs[0])
    tree.links.new(emit.outputs[0], tree.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    for o in list(obj):
        if o.name.endswith("_glow"):
            o.data.materials[0] = light
        if o.name.startswith("Platter"):
            o.location = (16.4, -23.4, 23.8)
            twin = o.copy()
            twin.location.x *= -1
            scene.collection.objects.link(twin)
        if o.name == "Neon_crest_glow":
            for k in range(7):
                bar = o.copy()
                bar.location = (0, -7.4 + k * 2.6, 63.4 + 2.2 * math.sin(k / 6 * math.pi))
                bar.scale = (1, 1, (6, 9, 12, 10, 13, 8, 5)[k])
                scene.collection.objects.link(bar)
            o.hide_render = True
    away = {"Enceinte": (80, 0, 0), "Enceinte_glow": (80, 0, 0), "Prise": (120, -10, 0), "Prise_glow": (120, -10, 0),
            "Vinyle": (160, 0, 33), "Vinyle_glow": (160, 0, 33), "Enceinte_cone": (80, -12, 24)}
    for o in list(obj):
        base = o.name.split(".")[0]
        if base in away:
            o.location = away[base]
            if base.startswith("Vinyle"):
                o.scale = (33, 33, 33)
            if base == "Enceinte_cone":
                o.scale = (12, 12, 12)
        o.hide_render = o.hide_render or (base in away) != (SHOW == "things")
    aim, eye = {
        "dj": (Vector((0, -4, 38)), Vector((80, -170, 78))), "face": (Vector((0, -4, 56)), Vector((22, -80, 62))),
        "back": (Vector((0, 0, 42)), Vector((-80, 140, 74))), "side": (Vector((0, -6, 44)), Vector((150, -30, 60))),
        "things": (Vector((118, 0, 32)), Vector((60, -210, 90))), "far": (Vector((0, -4, 38)), Vector((80, -170, 78))),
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
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (.3, .3, .48, 1)
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "Standard"
    size = int(os.environ.get("SIZE", "560"))
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.film_transparent = os.environ.get("CLEAR") is not None
    scene.render.filepath = os.environ["PREVIEW"]
    bpy.ops.render.render(write_still=True)
