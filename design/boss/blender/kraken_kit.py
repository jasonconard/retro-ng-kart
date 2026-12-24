"""
Le Kraken, le boss de la côte de basalte : une grosse tête ronde en bonnet, un seul œil
d'ambre sous ses paupières, une barre de bateau coincée sur le crâne, une vieille ancre ;
un tentacule droit (kraken-tentacles.ts le plie), un tonneau, un bout de coque, et le
fond de la mer où finit le combat. Création originale.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/boss/blender/kraken_kit.py

écrit src/assets/models/boss-kraken.glb (près), boss-kraken-far.glb (de loin, avant le
combat), boss-kraken-deep.glb (le fond), design/boss/kraken.blend et, avec PREVIEW=<dossier>
dans l'environnement, des rendus.

Conventions (comme bourbeux_kit.py) : l'origine à son pied, devant = -Y, haut = +Z. Unités :
le rayon de sa tête = 1 (HEAD_RADIUS px dans kraken-view.ts) ; le tentacule de z = 0 (sa
racine) à 1, son rayon 1 à la racine ; le fond en px de carte. Matières « kraken_<rôle> » ;
celles du tentacule et du fond deviennent des couleurs de sommets en jeu (un seul dessin).
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))
random.seed(14000)
bpy.ops.wm.read_factory_settings(use_empty=True)

COLORS = {
    "skin": (0.17, 0.07, 0.34), "skin_dark": (0.09, 0.035, 0.2), "spot": (0.36, 0.14, 0.52),
    "sucker": (0.95, 0.42, 0.36), "sucker_dark": (0.62, 0.17, 0.24),
    "eye": (1.0, 0.72, 0.1), "eye_ring": (0.95, 0.28, 0.03), "pupil": (0.01, 0.008, 0.02),
    "glint": (1, 1, 1), "lid": (0.24, 0.1, 0.44), "lid_rim": (0.07, 0.025, 0.16),
    "wood": (0.36, 0.17, 0.06), "wood_dark": (0.18, 0.08, 0.03), "iron": (0.12, 0.13, 0.16),
    "gold": (0.85, 0.5, 0.08), "barnacle": (0.75, 0.7, 0.58), "barnacle_dark": (0.2, 0.17, 0.17),
    # Le fond (déjà bleui par l'eau)
    "sand": (0.33, 0.46, 0.42), "sand_dark": (0.2, 0.34, 0.36), "basalt": (0.055, 0.09, 0.14),
    "basalt_top": (0.1, 0.17, 0.22), "coral_a": (0.85, 0.2, 0.27), "coral_b": (0.95, 0.48, 0.12),
    "coral_c": (0.55, 0.2, 0.62), "weed": (0.05, 0.32, 0.2), "vent": (0.13, 0.13, 0.17),
    "vent_glow": (0.35, 0.95, 0.9), "hull": (0.2, 0.15, 0.11), "hull_dark": (0.1, 0.08, 0.07),
}
MATERIALS = {}


def material(role):
    if role not in MATERIALS:
        m = bpy.data.materials.new("kraken_" + role)
        m.use_nodes = True
        node = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        node.inputs["Base Color"].default_value = (*COLORS[role], 1)
        node.inputs["Roughness"].default_value = 1
        MATERIALS[role] = m
    return MATERIALS[role]


class Part:
    """Un objet construit pièce par pièce, une matière par pièce"""

    def __init__(self, name):
        self.name, self.bm, self.roles = name, bmesh.new(), []

    def paint(self, faces, role, smooth=True):
        if role not in self.roles:
            self.roles.append(role)
        for f in faces:
            f.material_index = self.roles.index(role)
            f.smooth = smooth

    def ball(self, role, at, size, turn=None, segs=14, rings=9, smooth=True):
        m = Matrix.Translation(at) @ (turn or Matrix.Identity(4)) @ \
            Matrix.Diagonal((*size, 1))
        made = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=rings,
                                         radius=1, matrix=m)
        self.paint({f for v in made["verts"] for f in v.link_faces}, role, smooth)

    def box(self, role, matrix):
        made = bmesh.ops.create_cube(self.bm, size=1, matrix=matrix)
        self.paint({f for v in made["verts"] for f in v.link_faces}, role, False)

    def cone(self, role, matrix, r0, r1, depth, segs=8, top=None, smooth=False):
        made = bmesh.ops.create_cone(self.bm, cap_ends=True, segments=segs, radius1=r0,
                                     radius2=r1, depth=depth,
                                     matrix=matrix @ Matrix.Translation((0, 0, depth / 2)))
        faces = {f for v in made["verts"] for f in v.link_faces}
        self.paint(faces, role, smooth)
        if top:
            up = (matrix.to_3x3() @ Vector((0, 0, 1))).normalized()
            self.paint([f for f in faces if len(f.verts) > 4 and f.calc_center_median().dot(up) >
                        (matrix.translation + up * depth * 0.5).dot(up)], top, False)

    def tube(self, role, points, radii, segs=6, smooth=True):
        rings = []
        for k, p in enumerate(points):
            way = (points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]).normalized()
            side = way.cross(Vector((0.3, 0.9, 0.2))).normalized()
            up = way.cross(side)
            rings.append([self.bm.verts.new(p + (side * math.cos(a) + up * math.sin(a)) *
                                            radii[k])
                          for a in (s / segs * 2 * math.pi for s in range(segs))])
        faces = []
        for a, b in zip(rings, rings[1:]):
            faces += [self.bm.faces.new((a[s], a[(s + 1) % segs], b[(s + 1) % segs], b[s]))
                      for s in range(segs)]
        faces += [self.bm.faces.new(rings[0][::-1]), self.bm.faces.new(rings[-1])]
        self.paint(faces, role, smooth)

    def done(self, origin=None):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        if origin:
            bmesh.ops.translate(self.bm, verts=self.bm.verts, vec=-Vector(origin))
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        for role in self.roles:
            mesh.materials.append(material(role))
        obj = bpy.data.objects.new(self.name, mesh)
        if origin:
            obj.location = origin
        bpy.context.scene.collection.objects.link(obj)
        return obj


# ---- Sa tête ----
EYE = Vector((0, -0.7, 0.8))
EYE_SIZE = 0.48
# (de bas en haut : rayon, hauteur, recul vers l'arrière)
PROFILE = [(0.84, -0.5, 0), (0.82, -0.1, 0), (0.85, 0.2, 0), (0.93, 0.46, 0), (1.03, 0.74, 0.01),
           (1.1, 1.0, 0.04), (1.07, 1.25, 0.1), (0.92, 1.47, 0.19), (0.64, 1.63, 0.3),
           (0.3, 1.72, 0.4)]


def head(part, segs, step=1):
    rings = []
    for r, z, back in PROFILE[::step]:
        ring = []
        for s in range(segs):
            a = s / segs * 2 * math.pi
            wave = 1 + 0.03 * math.sin(a * 6) * max(0, 0.5 - z)
            ring.append(part.bm.verts.new((math.cos(a) * r * wave,
                                           math.sin(a) * r * wave * 0.95 + back, z)))
        rings.append(ring)
    faces = [part.bm.faces.new((a[s], a[(s + 1) % segs], b[(s + 1) % segs], b[s]))
             for a, b in zip(rings, rings[1:]) for s in range(segs)]
    tip = part.bm.verts.new((0, 0.44, 1.75))
    faces += [part.bm.faces.new((rings[-1][s], rings[-1][(s + 1) % segs], tip))
              for s in range(segs)]
    part.paint(faces, "skin")


def fins(part, segs=8):
    for side in (-1, 1):
        turn = Matrix.Rotation(side * 0.55, 4, "Y") @ Matrix.Rotation(0.35, 4, "X")
        part.ball("skin_dark", (side * 1.08, 0.26, 1.2), (0.5, 0.09, 0.3), turn, segs, 5)


def spots(part, count, segs=7):
    k = 0
    while k < count:
        a = random.uniform(0.75, 2 * math.pi - 0.75)
        z = random.uniform(0.3, 1.35)
        r = 0.9 + 0.16 * math.sin(min(1.35, z) / 1.35 * 2.4) if z < 1.15 else 0.98
        at = Vector((math.sin(a) * r, -math.cos(a) * r * 0.95 + (0.12 if z > 1.05 else 0), z))
        if abs(at.x) < 0.5 and at.y < 0:
            continue
        way = Vector((at.x, at.y, (z - 0.7) * 0.7)).normalized()
        turn = way.to_track_quat("Z", "Y").to_matrix().to_4x4()
        size = random.uniform(0.07, 0.17)
        part.ball("spot", at, (size, size, 0.035), turn, segs, 4)
        k += 1


body = Part("Kraken_body")
head(body, 26)
fins(body, 10)
spots(body, 15)
# (l'arcade : un bourrelet autour de l'œil)
ring = [EYE + Vector((math.cos(a) * 0.6, 0.1 * abs(math.cos(a)) + 0.04,
                      math.sin(a) * 0.59)) for a in (k / 18 * 2 * math.pi for k in range(19))]
body.tube("skin_dark", ring, [0.085] * 19, 6)
# (des balanes)
for a, z, size in ((2.2, 0.5, 0.13), (2.45, 0.62, 0.09), (2.05, 0.7, 0.08), (-1.7, 0.35, 0.12),
                   (-1.95, 0.42, 0.08), (3.4, 1.1, 0.11)):
    at = Vector((math.sin(a) * (0.9 + 0.1 * z), -math.cos(a) * (0.86 + 0.1 * z), z))
    turn = Matrix.Translation(at) @ Vector((at.x, at.y, 0)).to_track_quat("Z", "Y").to_matrix() \
        .to_4x4()
    body.cone("barnacle", turn, size, size * 0.5, size * 0.9, 7, "barnacle_dark")
body.done()

# ---- Son œil ----
eye = Part("Kraken_eye")
eye.ball("eye", EYE, (EYE_SIZE,) * 3, segs=20, rings=12)
eye.ball("eye_ring", EYE + Vector((0, 0.05 - EYE_SIZE, 0)), (0.31, 0.12, 0.31), segs=18, rings=8)
eye.ball("pupil", EYE + Vector((0, -0.02 - EYE_SIZE, 0)), (0.1, 0.07, 0.25), segs=12, rings=7)
eye.ball("glint", EYE + Vector((0.13, -0.03 - EYE_SIZE, 0.15)), (0.065, 0.05, 0.065), segs=8, rings=5)
eye.done()


def lid(name, top):
    """Une demi-coquille autour de l'œil, fermée au repos ; elle pivote sur son axe X"""
    part = Part(name)
    segs, rings = 16, 6
    size = EYE_SIZE + 0.12
    grid = []
    for j in range(rings + 1):
        # (du bord des paupières, devant, à l'arrière)
        tilt = (j / rings) * math.radians(100) * (1 if top else -1)
        row = []
        for s in range(segs + 1):
            a = -math.pi / 2 + s / segs * math.pi
            v = Vector((math.sin(a), -math.cos(a) * math.cos(tilt), math.cos(a) * math.sin(tilt)))
            row.append(part.bm.verts.new(EYE + v * size))
        grid.append(row)
    faces = [part.bm.faces.new((a[s], a[s + 1], b[s + 1], b[s]))
             for a, b in zip(grid, grid[1:]) for s in range(segs)]
    part.paint(faces, "lid")
    edge = [EYE + Vector((math.sin(a), -math.cos(a), 0)) * (size + 0.012)
            for a in (-math.pi / 2 + s / segs * math.pi for s in range(segs + 1))]
    part.tube("lid_rim", edge, [0.035] * (segs + 1), 5)
    return part.done(EYE)


lid("Kraken_lid_top", True)
lid("Kraken_lid_low", False)

# ---- Ce qu'il porte : la barre d'un bateau, une ancre ----
gear = Part("Kraken_gear")
wheel = Matrix.Translation((0.2, 0.24, 1.68)) @ Matrix.Rotation(0.3, 4, "Y") @ \
    Matrix.Rotation(-0.2, 4, "X")
rim = [wheel @ Vector((math.cos(a) * 0.5, math.sin(a) * 0.5, 0))
       for a in (k / 16 * 2 * math.pi for k in range(17))]
gear.tube("wood", rim, [0.06] * 17, 6)
for k in range(8):
    a = k / 8 * 2 * math.pi
    way = Vector((math.cos(a), math.sin(a), 0))
    if k in (2, 3):
        continue  # (deux rayons cassés)
    gear.tube("wood_dark", [wheel @ (way * 0.1), wheel @ (way * 0.72)], [0.035, 0.045], 5)
gear.ball("gold", wheel @ Vector((0, 0, 0)), (0.13, 0.13, 0.1), segs=9, rings=6)
anchor = Matrix.Translation((-1.1, -0.05, 0.72)) @ Matrix.Rotation(0.25, 4, "X") @ \
    Matrix.Rotation(0.12, 4, "Y")
gear.tube("iron", [anchor @ Vector((0, 0, 0.42)), anchor @ Vector((0, 0, -0.42))], [0.05, 0.06], 6)
gear.tube("iron", [anchor @ Vector((0, -0.2, 0.28)), anchor @ Vector((0, 0.2, 0.28))], [0.04, 0.04],
          5)
gear.tube("iron", [anchor @ Vector((0, math.sin(a) * 0.34, -0.12 - math.cos(a) * 0.32))
                   for a in (k / 8 * 2.4 - 1.2 for k in range(9))],
          [0.02, 0.05, 0.055, 0.06, 0.06, 0.06, 0.055, 0.05, 0.02], 5)
gear.done()

# ---- Un tentacule, droit ----
T_RINGS, T_SEGS = 18, 9


def thick(t):
    return max(0.05, (1 - t) ** 0.62 * 0.9 + 0.1 * (1 - t))


arm = Part("Kraken_tentacle")
rings = []
for j in range(T_RINGS + 1):
    t = j / T_RINGS
    r = thick(t * 0.985)
    rings.append([arm.bm.verts.new((math.cos(a) * r, math.sin(a) * r * 0.92, t))
                  for a in (s / T_SEGS * 2 * math.pi + math.pi / 2 for s in range(T_SEGS))])
side, under = [], []
for a, b in zip(rings, rings[1:]):
    for s in range(T_SEGS):
        f = arm.bm.faces.new((a[s], a[(s + 1) % T_SEGS], b[(s + 1) % T_SEGS], b[s]))
        # (le dessous : le côté -Y)
        (under if f.calc_center_median().y < -0.4 * thick(f.calc_center_median().z)
         else side).append(f)
side.append(arm.bm.faces.new(rings[-1]))
arm.paint(side, "skin")
arm.paint(under, "sucker")
for j in range(9):
    t = 0.07 + j / 9 * 0.8
    r = thick(t)
    for x in (-0.42, 0.42):
        turn = Matrix.Translation((x * r, -r * 0.86, t)) @ Matrix.Rotation(math.pi / 2, 4, "X") @ \
            Matrix.Diagonal((1, 0.055, 1, 1))
        arm.cone("sucker_dark", turn, 0.34 * r, 0.24 * r, 0.2 * r, 6)
for j in range(6):
    t = 0.12 + j * 0.13
    r = thick(t)
    arm.ball("spot", (0.3 * r * (-1) ** j, r * 0.82, t), (0.3 * r, 0.1 * r, 0.022), None, 6, 4)
arm.done()

# ---- Un tonneau, un bout de coque ----
barrel = Part("Kraken_barrel")
prof = [(0.62, -0.95), (0.86, -0.45), (0.92, 0), (0.86, 0.45), (0.62, 0.95)]
rings = [[barrel.bm.verts.new((math.cos(a) * r, math.sin(a) * r, z))
          for a in (s / 10 * 2 * math.pi for s in range(10))] for r, z in prof]
faces = [barrel.bm.faces.new((a[s], a[(s + 1) % 10], b[(s + 1) % 10], b[s]))
         for a, b in zip(rings, rings[1:]) for s in range(10)]
barrel.paint(faces, "wood", False)
barrel.paint([barrel.bm.faces.new(rings[0][::-1]), barrel.bm.faces.new(rings[-1])], "wood_dark",
             False)
for z, r in ((-0.55, 0.84), (0.55, 0.84)):
    barrel.cone("iron", Matrix.Translation((0, 0, z - 0.08)), r + 0.04, r + 0.04, 0.16, 10)
barrel.done()

wreck = Part("Kraken_wreck")
for j in range(5):
    x = (j - 2) * 0.42
    curve = [Vector((x, math.sin(a) * 0.95, 0.35 - math.cos(a) * 0.7))
             for a in (k / 6 * 2.7 - 1.35 for k in range(7))]
    wreck.tube("wood_dark", curve, [0.05] + [0.075] * 5 + [0.05], 5, False)
for k in range(6):
    a = k / 5 * 2.2 - 1.1
    long = 2.1 - 0.35 * (k % 3)
    m = Matrix.Translation((0.12 * (-1) ** k, math.sin(a) * 1.0, 0.35 - math.cos(a) * 0.76)) @ \
        Matrix.Rotation(a, 4, "X") @ Matrix.Diagonal((long, 0.36, 0.07, 1))
    wreck.box("wood", m)
wreck.tube("wood_dark", [Vector((0.1, 0, -0.2)), Vector((0.45, 0.1, 1.3))], [0.1, 0.07], 6, False)
wreck.done()

near = [o for o in bpy.data.objects]

# ---- De loin : le même en gros, ses bras figés (un seul maillage par matière) ----
far = Part("KrakenFar")
head(far, 12, 2)
fins(far, 6)
far.ball("eye", EYE + Vector((0, -0.05, 0)), (0.46, 0.46, 0.46), segs=10, rings=6)
far.ball("pupil", EYE + Vector((0, -0.4, 0)), (0.11, 0.16, 0.24), segs=6, rings=4)
far.ball("lid", EYE + Vector((0, 0.0, 0.2)), (0.52, 0.54, 0.36), segs=10, rings=6)
for k in range(5):
    a = 0.75 + k / 4 * (2 * math.pi - 1.5)
    out = Vector((math.sin(a), -math.cos(a), 0))
    tall = 1.5 + 0.5 * (k % 2)
    pts = [out * (1.35 + 0.35 * math.sin(t * 5 + k)) + Vector((0, 0, -0.5 + tall * t))
           for t in (j / 7 for j in range(8))]
    far.tube("skin", pts, [0.2 * thick(j / 7) + 0.02 for j in range(8)], 5)
far.done()
distant = [o for o in bpy.data.objects if o not in near]

# ---- Le fond de la mer (px de carte ; +Y : le nord du monde) ----
RADIUS = 300
deep = Part("KrakenDeep")
grid_r = [0, 26, 52, 78, 104, 130, 156, 182, 208, 234, 260, 290, 312, 330]
rings = []
SEGS = 48
for j, r in enumerate(grid_r):
    if r == 0:
        rings.append([deep.bm.verts.new((0, 0, 0))])
        continue
    ring = []
    for s in range(SEGS):
        a = (s + (j % 2) * 0.5) / SEGS * 2 * math.pi
        # (plat où l'on roule ; il remonte au bord)
        z = 0 if r <= 290 else (r - 290) * 0.35 + 5 * noise.noise(Vector((a * 3, r, 1)))
        ring.append(deep.bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
    rings.append(ring)
sands = {"sand": [], "sand_dark": []}
for a, b in zip(rings, rings[1:]):
    for s in range(SEGS):
        t = (s + 1) % SEGS
        faces = [(a[0], b[s], b[t])] if len(a) == 1 else [(a[s], b[s], b[t]), (a[s], b[t], a[t])]
        for f in faces:
            made = deep.bm.faces.new(f)
            c = made.calc_center_median()
            dark = noise.noise(Vector((c.x * 0.013, c.y * 0.03, 3))) > 0.12
            sands["sand_dark" if dark else "sand"].append(made)
for role, faces in sands.items():
    deep.paint(faces, role, False)
# Des étoiles de mer, des galets : à plat, on roule dessus
for k in range(40):
    a, r = random.uniform(0, 2 * math.pi), 45 + 235 * math.sqrt(random.random())
    at = Vector((math.cos(a) * r, math.sin(a) * r, 0))
    if k % 4 == 0:
        for j in range(5):
            b = j / 5 * 2 * math.pi + k
            way = Vector((math.cos(b), math.sin(b), 0))
            deep.tube("coral_b" if k % 8 else "coral_a", [at, at + way * 3, at + way * 5.5],
                      [1.3, 1, 0.3], 4, False)
    else:
        size = random.uniform(1.5, 4)
        deep.ball("basalt_top" if k % 2 else "sand_dark", at, (size, size * 0.8, 0.9),
                  None, 6, 4, False)
# Des orgues de basalte tout autour, de plus en plus hautes
for k in range(64):
    a = k / 64 * 2 * math.pi + random.uniform(-0.03, 0.03)
    r = 303 + random.uniform(0, 14)
    tall = 24 + 66 * abs(math.sin(a * 2.5 + 0.6)) * random.uniform(0.6, 1)
    at = Matrix.Translation((math.cos(a) * r, math.sin(a) * r, -2)) @ \
        Matrix.Rotation(random.uniform(0, 1), 4, "Z")
    deep.cone("basalt", at, random.uniform(11, 16), random.uniform(10, 14), tall, 6, "basalt_top")
# Des coraux, des algues au pied du bord (jamais là où l'on roule)
for k in range(46):
    a = k / 46 * 2 * math.pi + random.uniform(-0.05, 0.05)
    r = random.uniform(290, 299)
    at = Vector((math.cos(a) * r, math.sin(a) * r, 0.5))
    kind = k % 4
    if kind == 3:
        for j in range(3):
            tall = random.uniform(16, 34)
            off = Vector((random.uniform(-4, 4), random.uniform(-4, 4), 0))
            deep.tube("weed", [at + off, at + off + Vector((3, 1, tall * 0.5)),
                               at + off + Vector((-1, 2, tall))], [1.5, 1.8, 0.3], 4, False)
        continue
    role = ("coral_a", "coral_b", "coral_c")[kind]
    if kind == 1:
        deep.ball(role, at + Vector((0, 0, 2)), (10, 10, 8), None, 8, 5, False)
        continue
    for j in range(5):
        lean = Vector((math.cos(j * 1.3 + k), math.sin(j * 1.3 + k), 0)) * random.uniform(5, 12)
        tall = random.uniform(14, 30)
        deep.tube(role, [at, at + lean * 0.4 + Vector((0, 0, tall * 0.55)),
                         at + lean + Vector((0, 0, tall))], [3, 2.4, 1.6], 5, False)
# Les cheminées de bulles (kraken-sea.ts VENTS : (k + 0,5) / 3 de tour, 0,62 du rayon)
for k in range(3):
    a = (k + 0.5) / 3 * 2 * math.pi
    # (la carte : x = sin, y = cos vers le sud ; le monde : y vers le nord)
    at = Vector((math.sin(a) * RADIUS * 0.62, -math.cos(a) * RADIUS * 0.62, 0))
    for j in range(9):
        b = j / 9 * 2 * math.pi
        m = Matrix.Translation(at + Vector((math.cos(b) * 17, math.sin(b) * 17, -0.6)))
        deep.ball("vent", m.translation, (3.4, 3.4, 1.7 + (j % 3) * 0.5), None, 6, 4, False)
    deep.cone("vent_glow", Matrix.Translation(at + Vector((0, 0, -0.3))), 13, 12, 0.7, 12)
# Une vieille coque couchée contre le bord, hors du chemin
hull = Matrix.Translation((-222, 222, 6)) @ Matrix.Rotation(0.78, 4, "Z") @ \
    Matrix.Rotation(0.35, 4, "X")
for j in range(8):
    size = 1 - abs(j - 3.5) / 6
    curve = [hull @ Vector(((j - 3.5) * 13, math.sin(a) * 26 * size, 24 - math.cos(a) * 26 * size))
             for a in (k / 6 * 3 - 1.5 for k in range(7))]
    deep.tube("hull_dark", curve, [1.6] * 7, 4, False)
for k in range(5):
    a = k / 4 * 1.7 - 1.45
    m = hull @ Matrix.Translation((0, math.sin(a) * 24, 24 - math.cos(a) * 24)) @ \
        Matrix.Rotation(a, 4, "X") @ Matrix.Diagonal((78 - 9 * (k % 2), 9, 1.4, 1))
    deep.box("hull", m)
deep.done()
bottom = [o for o in bpy.data.objects if o not in near and o not in distant]


def export(objects, name):
    for o in bpy.data.objects:
        o.select_set(o in objects)
    count = sum(len(p.vertices) - 2 for o in objects for p in o.data.polygons)
    print("%s: %d triangles" % (name, count),
          {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objects})
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "src/assets/models", name),
                              export_format="GLB", export_yup=True, export_animations=False,
                              use_selection=True, export_texcoords=False)


export(near, "boss-kraken.glb")
export(distant, "boss-kraken-far.glb")
export(bottom, "boss-kraken-deep.glb")
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "design/boss/kraken.blend"))

folder = os.environ.get("PREVIEW")
if folder:
    scene = bpy.context.scene
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.clip_end = 3000
    scene.collection.objects.link(cam)
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.7, 0.3, 0.4)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[
        0].default_value = (0.35, 0.45, 0.5, 1)
    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            pass
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = 480

    def shoot(name, objects, at, look):
        for o in near + distant + bottom:
            o.hide_render = o not in objects
        cam.location = at
        cam.rotation_euler = (Vector(look) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(folder, name)
        bpy.ops.render.render(write_still=True)

    by = bpy.data.objects
    parts = [by["Kraken_" + n] for n in ("body", "eye", "lid_top", "lid_low", "gear")]
    by["Kraken_lid_top"].rotation_euler.x = math.radians(-62)
    by["Kraken_lid_low"].rotation_euler.x = math.radians(38)
    shoot("kr_open.png", parts, (1.6, -4.4, 1.6), (0, 0, 0.7))
    by["Kraken_lid_top"].rotation_euler.x = by["Kraken_lid_low"].rotation_euler.x = 0
    shoot("kr_closed.png", parts, (-1.8, -4.2, 1.9), (0, 0, 0.7))
    by["Kraken_tentacle"].scale = (0.12, 0.12, 2)
    by["Kraken_barrel"].location = (1, 0, 0.4)
    by["Kraken_barrel"].scale = (0.4,) * 3
    by["Kraken_wreck"].location = (2.4, 0, 0.8)
    by["Kraken_wreck"].scale = (0.7,) * 3
    shoot("kr_arm.png", [by["Kraken_" + n] for n in ("tentacle", "barrel", "wreck")],
          (1.8, -5, 1.6), (1.2, 0, 0.9))
    shoot("kr_far.png", distant, (1.6, -5, 1.6), (0, 0, 0.6))
    shoot("kr_deep.png", bottom, (0, -270, 60), (0, 60, 0))
