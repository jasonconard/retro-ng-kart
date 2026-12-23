"""
L'épave du galion (îlots secrets), brisée en deux : sa coque ouverte à la proue et au flanc,
sa rampe, sa dunette, la cache du coffre ; sa proue couchée à côté.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/islets/galleon_kit.py

lit ses mesures dans src/app/engine/hub/islets/galleon.json (les murs du jeu, islets.ts, y lisent
les mêmes : ce qu'on voit est ce qui arrête), écrit src/assets/models/islet-galleon.glb,
design/islets/galleon.blend et, avec PREVIEW=<dossier>, des vues.

Repère de l'îlot : x = u (vers la poupe), y = v (bâbord), z = hauteur, en px du jeu. Matières
"wreck_<rôle>" : leurs couleurs sont dans islet-models.ts (WRECK_COLORS), celles d'ici servent
aux vues. À hauteur de kart, rien ne dépasse de plus de 3 px d'un mur (islets.spec.ts).
"""
import json
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."))
S = json.load(open(os.path.join(ROOT, "src/app/engine/hub/islets/galleon.json")))
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)

COLORS = {
    "plank0": "#7d5532", "plank1": "#6b4729", "plank2": "#8b6238", "dark": "#573a22",
    "pale": "#a07748", "red": "#8f2f2a", "gold": "#d9a53a", "glass": "#ffd06a",
    "sail": "#e9e0c9", "sail_dark": "#d8ccb0", "rock0": "#77727b", "rock1": "#6a6570",
    "rock2": "#85808a", "sand": "#ead493", "weed": "#4f7f4a", "iron": "#3b3d45",
}
bm = bmesh.new()
ROLES = list(COLORS)


def face(points, role):
    f = bm.faces.new([bm.verts.new(p) for p in points])
    f.material_index = ROLES.index(role)
    return f


def solid(rings, role, caps=True, roles=None):
    """Des anneaux de points reliés ; `roles` : une matière par tranche"""
    n = len(rings[0])
    mid = sum((Vector(p) for r in rings for p in r), Vector()) / (n * len(rings))
    faces = []
    for k, (a, b) in enumerate(zip(rings, rings[1:])):
        for s in range(n):
            t = (s + 1) % n
            faces.append(((a[s], a[t], b[t], b[s]), roles[k] if roles else role))
    if caps:
        faces += [(tuple(rings[0]), role), (tuple(rings[-1]), role)]
    for pts, r in faces:
        ps = [Vector(p) for p in pts]
        c = sum(ps, Vector()) / len(ps)
        normal = (ps[1] - ps[0]).cross(ps[2] - ps[0])
        near = min(rings, key=lambda ring: (sum((Vector(p) for p in ring), Vector()) / n - c).length)
        heart = sum((Vector(p) for p in near), Vector()) / n
        out = c - (heart if len(ps) == 4 and n != 4 else mid)
        face(ps if normal.dot(out) >= 0 else ps[::-1], r)


def box(at, size, role, turn=0.0, tilt=0.0):
    """Posée sur `at` (le milieu de son dessous)"""
    m = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(tilt, 4, "Y")
    x, y, z = size[0] / 2, size[1] / 2, size[2]
    ring = lambda h: [m @ Vector(p) for p in ((-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h))]
    solid([ring(0), ring(z)], role)


def pole(a, b, ra, rb, role, sides=8):
    a, b = Vector(a), Vector(b)
    way = (b - a).normalized()
    side = way.cross(Vector((0.21, 0.1, 0.97) if abs(way.z) < 0.9 else (1, 0, 0))).normalized()
    up = way.cross(side)
    ring = lambda c, r: [c + (side * math.cos(t) + up * math.sin(t)) * r
                         for t in (k / sides * 2 * math.pi for k in range(sides))]
    solid([ring(a, ra), ring(b, rb)], role)


# ---- Les formules d'islets.ts ----
def clamp(t):
    return min(1, max(0, t))


def soft(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def fore(u):
    return max(0, -u - 40) / 110


def aft(u):
    return max(0, u - 60) / 105


def half(u):
    return S["half"] - S["fore"] * fore(u) ** 2 - S["aft"] * aft(u) ** 2


def rail(u):
    return S["rail"] + S["railAft"] * aft(u) - S["railFore"] * fore(u) ** 2


def hold(u):
    a, b = S["dry"]
    return S["deep"] + (S["hold"] - S["deep"]) * soft((u - a) / (b - a))


def ramp(u):
    a, b = S["ramp"]
    return S["hold"] + (S["poop"] - S["hold"]) * clamp((u - a) / (b - a))


BOW, STERN, NOOK, BULK = S["bow"], S["stern"], S["nook"], S["bulkhead"]
HULL, (B0, B1) = S["hull"], S["breach"]


# ---- Ses planchers ----
def floor(u0, u1, v0, v1, height, step=7):
    """Des planches en travers, un sillon sombre entre deux"""
    u, k = u0, 0
    while u < u1 - 0.01:
        e = min(u1, u + step)
        at = lambda x, v: Vector((x, max(-half(x) - 1, min(half(x) + 1, v)), height(x)))
        gap = min(0.5, (e - u) / 3)
        face([at(u, v0), at(e - gap, v0), at(e - gap, v1), at(u, v1)], "plank%d" % (k * 2 % 3))
        face([at(e - gap, v0), at(e, v0), at(e, v1), at(e - gap, v1)], "dark")
        u, k = e, k + 1


floor(-126, S["ramp"][0], -99, 99, hold)
floor(S["ramp"][0], BULK, NOOK, 99, hold)
floor(S["ramp"][0], BULK, -99, NOOK, ramp)
floor(BULK, STERN + 4, -99, 99, ramp)
# (le bout rompu de la cale : des planches cassées qui plongent)
for k in range(9):
    v = -36 + k * 9
    box((-131 - (k * 7 % 5) * 2, v, -8.4), (22, 7.6, 1.4), "plank%d" % (k % 3), 0.04 * (k % 3 - 1))
# (le flanc de la rampe, sa cloison, leurs montants)
u = S["ramp"][0] + 4
while u < BULK:
    e = min(BULK, u + 9)
    face([(u, NOOK, S["hold"]), (u, NOOK, ramp(u)), (e, NOOK, ramp(e)), (e, NOOK, S["hold"])], "dark")
    box((u, NOOK + 0.6, S["hold"]), (1.8, 1.4, ramp(u) - S["hold"]), "pale")
    u = e
wall = half(BULK)
for k in range(5):
    v0, v1 = NOOK + (wall - NOOK) * k / 5, NOOK + (wall - NOOK) * (k + 1) / 5
    box((BULK + 0.6, (v0 + v1) / 2, S["hold"]), (1.6, v1 - v0 - 0.4, S["poop"] - S["hold"] - 0.3),
        "plank%d" % (k % 3))
box((BULK - 0.4, (NOOK + wall) / 2, S["poop"] - 3), (2.6, wall - NOOK, 2.9), "pale")

# ---- Sa coque : des virures pleines, épaisses, d'un bout à l'autre ----
ROWS = [(-10, 0.0), (-2, 0.55), (6, 0.9), (13, 1.0), (20, 0.8), (26, 0.45)]
STRAKES = ["dark", "plank1", "plank0", "plank2", "red"]


def hull_run(side, u0, u1):
    count = max(1, round((u1 - u0) / 15))
    cols = [u0 + (u1 - u0) * k / count for k in range(count + 1)]

    def section(u):
        """Du dedans, en bas, au dehors, en bas : le contour de la muraille"""
        w, top = half(u), rail(u)
        scale = top / S["rail"]
        inner = [(u, side * w, z * (scale if z > 0 else 1)) for z, _ in ROWS] + [(u, side * w, top)]
        outer = [(u, side * (w + HULL + 1.6 * bulge - 0.8), z * (scale if z > 0 else 1))
                 for z, bulge in ROWS] + [(u, side * (w + HULL), top)]
        return inner, outer

    for k, (u, e) in enumerate(zip(cols, cols[1:])):
        (ai, ao), (bi, bo) = section(u), section(e)
        for r in range(len(ROWS)):
            role = STRAKES[r] if r < 5 else "pale"
            inside = ("dark", "plank1", "plank0", "plank1", "plank2", "plank0")[r]
            q = [ao[r], bo[r], bo[r + 1], ao[r + 1]]
            i = [ai[r], bi[r], bi[r + 1], ai[r + 1]]
            face(q if side < 0 else q[::-1], role)
            face(i if side > 0 else i[::-1], inside)
        t = [ai[-1], bi[-1], bo[-1], ao[-1]]
        face(t if side > 0 else t[::-1], "pale")
    for u, first in ((u0, True), (u1, False)):
        i, o = section(u)
        ring = o + i[::-1]
        face(ring if (side < 0) != first else ring[::-1], "dark")
    # (sa préceinte dorée au dehors, sa lisse)
    for u, e in zip(cols, cols[1:]):
        for z, out, thick, role in ((21.5, HULL + 0.2, 1.6, "gold"),):
            a = Vector((u, side * (half(u) + out + 0.6), z * rail(u) / S["rail"]))
            b = Vector((e, side * (half(e) + out + 0.6), z * rail(e) / S["rail"]))
            pole(a, b, thick / 2, thick / 2, role, 4)


hull_run(-1, BOW, STERN + 4)
hull_run(1, BOW, B0)
hull_run(1, B1, STERN + 4)

# (des éclats de planches aux cassures, au-dessus et en dehors du passage)
for side, u, way in ((-1, BOW, -1), (1, BOW, -1), (1, B0, 1), (1, B1, -1)):
    for k in range(4):
        z = 4 + k * 6.5
        if z > rail(u) - 3:
            break
        w = side * (half(u) + HULL / 2)
        long = (6, 3.5, 7, 4.5)[k] * (0.45 if abs(u) < 100 else 1)
        a, b = Vector((u, w, z)), Vector((u + way * long, w, z + 0.5))
        solid([[a + Vector(p) for p in ((0, -2.2, -2.6), (0, 2.2, -2.6), (0, 2.2, 2.6), (0, -2.2, 2.6))],
               [b + Vector(p) for p in ((0, -1, -0.6), (0, 1, -0.6), (0, 1, 0.8), (0, -1, 0.8))]],
              "plank%d" % (k % 3))

# (ses membrures, plaquées au bordé ; au-dessus de la lisse, elles se dressent, rompues)
for side in (-1, 1):
    for k, u in enumerate(range(-138, 56, 24)):
        if side > 0 and B0 - 5 < u < B1 + 5:
            continue
        w, top = half(u), rail(u)
        tall = (15, 7, 19, 10, 4, 16, 8, 12)[(k + (side > 0) * 3) % 8]
        box((u, side * (w - 0.7), hold(u) - 1), (3.2, 1.8, top - hold(u) + 1), "pale")
        pole((u, side * (w + 1.6), top - 1), (u, side * (w - 1 - tall * 0.22), top + tall), 1.9, 1.1,
             "pale", 5)
# (la brèche : deux montants, ronds comme leurs murs)
for u in (B0, B1):
    pole((u, half(u) + HULL / 2, -9), (u, half(u) + HULL / 2, rail(u) + 3), 3.4, 3, "pale", 8)

# (ses sabords au dehors : fermés, un cadre doré)
for side, spots in ((-1, (-96, -60, -4, 32, 68)), (1, (-96, -60, -24))):
    for u in spots:
        w = side * (half(u) + HULL + 0.8)
        box((u, w, 7), (10, 1.4, 9), "gold")
        box((u, w + side * 0.4, 8), (7.6, 1.4, 7), "dark")

# ---- Son tableau de poupe ----
back = half(STERN)
box((STERN + 2.4, 0, -10), (4.6, back * 2 + HULL, S["poop"] + 9.6), "plank0")
for z in (-1, 8, 23):
    box((STERN + 4.4, 0, z), (1.6, back * 2 + HULL, 1.5), "gold")
for v in (-27, -9, 9, 27):
    box((STERN + 4.6, v, 10.4), (1.4, 12, 11), "gold")
    box((STERN + 5, v, 11.6), (1.4, 9.4, 8.6), "glass")
# (son couronnement, ouvert au milieu : on saute par là)
gap = S["sternGap"]
for side in (-1, 1):
    v0, v1 = gap, back + HULL
    box((STERN + 2.4, side * (v0 + v1) / 2, S["poop"]), (4, v1 - v0, S["parapet"]), "plank1")
    box((STERN + 2.4, side * (v0 + v1) / 2, S["poop"] + S["parapet"]), (5.2, v1 - v0, 1.4), "gold")
    lamp = (STERN + 2.4, side * (back - 2))
    pole((*lamp, S["poop"] + 8), (*lamp, S["poop"] + 19), 1, 1, "iron", 5)
    pole((*lamp, S["poop"] + 19), (*lamp, S["poop"] + 26), 3.4, 2.6, "glass", 6)
    pole((*lamp, S["poop"] + 26), (*lamp, S["poop"] + 30), 3.6, 0.4, "gold", 6)

# ---- Ses mâts ----
m = S["mast"]
top = Vector((m["u"] - 4, m["v"], m["top"]))
foot = Vector((m["u"], m["v"], -4))
at = lambda z: foot.lerp(top, (z + 4) / (m["top"] + 4))
pole(foot, top, m["r"], m["r"] * 0.66, "plank1")
for z in (12, 40, 66):
    pole(at(z), at(z + 3), m["r"] + 0.5, m["r"] + 0.3, "iron")
pole(at(m["top"] - 1), at(m["top"] + 9), 2.6, 0.3, "plank0", 5)
yard = [at(80) + Vector((0, -40, -4)), at(80) + Vector((0, 38, 5))]
pole(yard[0], yard[1], 1.9, 1.7, "pale", 6)
# (sa voile en lambeaux, gonflée, plus haut que les karts)
cols = 9
RAGS = (30, 40, 24, 37, 20, 41, 27, 35, 16, 28)
grid = []
for k in range(cols + 1):
    head = yard[0].lerp(yard[1], 0.04 + 0.92 * k / cols)
    column = []
    for r in range(4):
        t = r / 3
        column.append(head + Vector((-1.5 - 9 * math.sin(t * 2.4) * math.sin(k / cols * math.pi), 0,
                                     -RAGS[k] * t)))
    grid.append(column)
for k in range(cols):
    for r in range(3):
        if (k, r) in ((2, 1), (6, 2)):
            continue
        face([grid[k][r], grid[k + 1][r], grid[k + 1][r + 1], grid[k][r + 1]],
             "sail" if (k + r) % 3 else "sail_dark")
# (la hune, ses haubans jusqu'à la lisse)
pole(at(52), at(55), 9, 11, "plank2", 8)
for side in (-1, 1):
    for u in (m["u"] + 34, m["u"] + 46):
        pole(at(54) + Vector((3, side * 7, 0)), (u, side * (half(u) + 3), rail(u)), 0.5, 0.5, "dark", 4)
f = S["fallen"]
a, b = Vector(f["a"]), Vector(f["b"])
pole(a + (a - b).normalized() * 9, b, f["r"] + 0.4, f["r"] - 0.6, "plank1")
for t in (0.3, 0.62):
    pole(a.lerp(b, t), a.lerp(b, t + 0.03), f["r"] + 0.7, f["r"] + 0.6, "iron")

# ---- Sa proue, rompue, couchée à côté ----
p = S["prow"]
turn = Matrix.Translation((p["u"], p["v"], 0)) @ Matrix.Rotation(p["turn"], 4, "Z")


def prow_half(t):
    return p["half"] * math.sqrt(max(0, 1 - (t / p["long"]) ** 2))


LEVELS = [(-9, 0.72), (0, 0.86), (8, 0.95), (15, 1), (p["deck"], 1), (p["deck"] + 6, 1.02)]
ts = [p["long"] * k for k in (0, 0.2, 0.4, 0.58, 0.74, 0.87, 0.96, 1)]
for side in (-1, 1):
    for k, (t, e) in enumerate(zip(ts, ts[1:])):
        for r, ((z0, w0), (z1, w1)) in enumerate(zip(LEVELS, LEVELS[1:])):
            rise = lambda x, z: z + (x / p["long"]) ** 2 * max(0, z) * 0.35
            q = [turn @ Vector((x, side * prow_half(x) * w, rise(x, z)))
                 for x, z, w in ((t, z0, w0), (e, z0, w0), (e, z1, w1), (t, z1, w1))]
            role = ("dark", "plank1", "plank0", "red", "pale")[r]
            face(q if side > 0 else q[::-1], role)
        face([turn @ Vector(c) for c in ((t, 0, p["deck"]), (e, 0, p["deck"]),
                                         (e, side * prow_half(e), p["deck"]),
                                         (t, side * prow_half(t), p["deck"]))][::side],
             "plank%d" % (k % 3))
# (la cassure : le noir de la cale, des bouts de planches)
face([turn @ Vector(c) for c in ((0, p["half"] * 0.72, -9), (0, p["half"], 15), (0, p["half"], p["deck"]),
                                 (0, -p["half"], p["deck"]), (0, -p["half"], 15),
                                 (0, -p["half"] * 0.72, -9))], "dark")
for k in range(6):
    v = -20 + k * 8
    pole(turn @ Vector((1, v, 2 + (k * 5 % 12))), turn @ Vector((-2 - (k * 3 % 4) * 0.6, v, 4 + (k * 5 % 12))),
         1.8, 0.7, "plank%d" % (k % 3), 4)
# (l'étrave, le beaupré vers le ciel, la figure de proue : un poisson d'or)
stem = p["long"]
pole(turn @ Vector((stem - 1, 0, -8)), turn @ Vector((stem + 1.5, 0, p["deck"] * 1.35 + 8)), 2.4, 2, "pale", 6)
pole(turn @ Vector((stem - 18, 0, p["deck"] + 2)), turn @ Vector((stem + 30, 0, p["deck"] + 37)), 2.8, 1.3,
     "plank1", 7)
fish = turn @ Matrix.Translation((stem + 6, 0, 24)) @ Matrix.Rotation(-0.7, 4, "Y")
body = [(-8, 0.6), (-4, 2.6), (1, 4), (6, 3.4), (9.5, 1)]
solid([[fish @ Vector((x, math.cos(t) * r * 0.62, math.sin(t) * r))
        for t in (s / 8 * 2 * math.pi for s in range(8))] for x, r in body], "gold")
for s in (-1, 1):
    face([fish @ Vector(c) for c in ((-7, 0, 0), (-14, 0, s * 6), (-10.5, 0, 0))], "gold")
    face([fish @ Vector(c) for c in ((3, s * 2.2, -1), (-3, s * 6, -2), (-1, s * 2, -1))], "gold")
face([fish @ Vector(c) for c in ((4, 0, 3.6), (-3, 0, 7.5), (-4, 0, 2.4))], "gold")

# ---- Ses tonneaux ----
for k, b in enumerate(S["barrels"]):
    base = ramp(b["u"]) if b["u"] > BULK else hold(b["u"])
    r, tall = b["r"], b["top"] - base
    ring = lambda z, w: [(b["u"] + math.cos(t) * w, b["v"] + math.sin(t) * w, base + z * tall)
                         for t in (s / 9 * 2 * math.pi for s in range(9))]
    solid([ring(0, r * 0.8), ring(0.2, r * 0.94), ring(0.28, r * 0.97), ring(0.72, r * 0.97),
           ring(0.8, r * 0.94), ring(1, r * 0.8)], "plank2",
          roles=["plank2", "iron", "plank0", "iron", "plank2"])

# ---- Ses rochers : des tables, on s'y pose ----
for k, rock in enumerate(S["rocks"]):
    n = 9
    jag = [random.uniform(0.9, 1.04) for _ in range(n)]
    ring = lambda z, w: [(rock["u"] + math.cos(s / n * 2 * math.pi + k) * rock["r"] * w * jag[s],
                          rock["v"] + math.sin(s / n * 2 * math.pi + k) * rock["r"] * w * jag[s], z)
                         for s in range(n)]
    solid([ring(-10, 1.1), ring(1, 1), ring(rock["top"] * 0.55, 0.94), ring(rock["top"], 0.8)],
          "rock%d" % k, roles=["rock1", "rock%d" % k, "rock2"])

# ---- Le sable qui descend de la brèche ----
out = half((B0 + B1) / 2)
cols = [B0 - 6 + (B1 - B0 + 12) * k / 6 for k in range(7)]
low = lambda s: S["hold"] - 0.3 * s
for k, (u, e) in enumerate(zip(cols, cols[1:])):
    for s0, s1 in ((-1, 12), (12, 24), (24, 38)):
        w0, w1 = 1 + s0 * 0.006, 1 + s1 * 0.006
        mid = (B0 + B1) / 2
        face([(mid + (u - mid) * w0, out + s0, low(s0)), (mid + (e - mid) * w0, out + s0, low(s0)),
              (mid + (e - mid) * w1, out + s1, low(s1)), (mid + (u - mid) * w1, out + s1, low(s1))], "sand")
# (des algues au pied de sa coque, hors du passage)
for k, u in enumerate(range(-140, 150, 13)):
    for side in (-1, 1):
        if side > 0 and B0 - 8 < u < B1 + 8:
            continue
        w = side * (half(u) + HULL + 0.9)
        tall = 5 + (k * 7 + side) % 6
        face([(u - 2.4, w, -4), (u + 2.4, w, -4), (u + (k % 3 - 1), w + side * 0.6, tall)], "weed")

mesh = bpy.data.meshes.new("galleon")
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(mesh)
for role, color in COLORS.items():
    made = bpy.data.materials.new("wreck_" + role)
    made.use_nodes = True
    made.use_backface_culling = False
    rgb = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    node = next(n for n in made.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Base Color"].default_value = (*[c ** 2.2 for c in rgb], 1)
    node.inputs["Roughness"].default_value = 1
    mesh.materials.append(made)
obj = bpy.data.objects.new("galleon", mesh)
bpy.context.scene.collection.objects.link(obj)
print("galion : %d triangles" % len(mesh.polygons))
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "src/assets/models/islet-galleon.glb"),
                          export_format="GLB", export_yup=True, export_animations=False,
                          export_normals=False, export_texcoords=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "design/islets/galleon.blend"))

if os.environ.get("PREVIEW"):
    scene = bpy.context.scene
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.7, 0.3, 0.4)
    scene.collection.objects.link(sun)
    sea = bpy.data.meshes.new("sea")
    sea.from_pydata([(-900, -900, -1), (900, -900, -1), (900, 900, -1), (-900, 900, -1)], [], [(0, 1, 2, 3)])
    blue = bpy.data.materials.new("sea")
    blue.use_nodes = True
    next(n for n in blue.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs[
        "Base Color"].default_value = (0.02, 0.12, 0.3, 1)
    sea.materials.append(blue)
    scene.collection.objects.link(bpy.data.objects.new("sea", sea))
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[
        0].default_value = (0.4, 0.5, 0.6, 1)
    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            pass
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 960, 600
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.clip_end = 4000
    scene.collection.objects.link(cam)
    scene.camera = cam
    for name, at, to in (("large", (-330, -330, 190), (-10, -20, 15)),
                         ("breche", (90, 330, 130), (20, 0, 15)),
                         ("entree", (-245, 10, 34), (0, 0, 12)),
                         ("cale", (-20, 22, 26), (110, 18, 10))):
        cam.location = at
        cam.rotation_euler = (Vector(to) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(os.environ["PREVIEW"], "galion-%s.png" % name)
        bpy.ops.render.render(write_still=True)
