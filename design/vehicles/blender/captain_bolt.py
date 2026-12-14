"""
Captain Bolt (heavy): a big friendly robot. Blue shiny body, grey joints (rings at
the shoulders, elbows, wrists and knees), a dark chest panel with green lights and
a yellow lightning badge, grey mitts and boots; a rounded drum head, a yellow
visor band with two round eyes, chrome ear bolts, a speaker grille, an antenna.
"""
import math
from mathutils import Vector

ID, NAME = "captain-bolt", "CaptainBolt"
col = fresh(NAME)
M = palette(ID, {
    "body": "#2a7ad8", "joint": "#8a94a2", "panel": "#1c2a40", "light": "#40f0a0", "chrome": "#d0d6de",
    "visor": "#f6c62a", "bolt": "#f6c62a", "eye": "#1a2232", "white": "#ffffff", "dark": "#1a2232",
}, metals=("body", "joint", "chrome"))
V, E, J = humanoid(w=1.25, h=1.1, belly=1.05, chest=1.15)
body = skin_body(NAME, V, E, col, sub=1, decimate=1)  # sub 1: chunkier, more robotic


def zone(x, y, z):
    arm = y > 0.27 and (abs(x) > 0.22 or (z > 0.14 and abs(x) > 0.04 and (z > 0.28 or abs(x) > 0.08)))
    if arm:
        return "joint" if z > 0.33 else "body"
    if y > 0.62:
        return "joint"  # the neck
    if y < 0.08 and z > 0.38:
        return "joint"  # the boots
    if 0.3 < y < 0.5 and abs(x) < 0.12 and z > 0:
        return "panel"
    return "body"


cuts(body, xs=(-0.12, 0.12), ys=(0.08, 0.3, 0.5, 0.62), zs=(0.33,))
paint(body, {k: M[k] for k in ("body", "joint", "panel")}, zone)
# the chest lights and the lightning badge
for i in range(3):
    mesh_obj("lamp", sphere(0.017, 8, 6), M["light"], col, loc=g(-0.06 + i * 0.06, 0.46, 0.2))["bone"] = "chest"


def bolt(bm):
    pts = [(-0.02, 0.06), (0.03, 0.06), (0.005, 0.01), (0.035, 0.01), (-0.025, -0.07), (-0.005, -0.015), (-0.035, -0.015)]
    f = bm.faces.new([bm.verts.new((x, 0, z)) for x, z in pts])
    bmesh.ops.solidify(bm, geom=[f], thickness=0.012)


mesh_obj("badge", bolt, M["bolt"], col, loc=g(0, 0.37, 0.215), rot=(0.12, 0, 0), smooth=False)["bone"] = "chest"
# joint rings
J0 = {k: v for k, v in J.items()}
for s in (-1, 1):
    X = lambda k: Vector((J0[k].x * s, J0[k].y, J0[k].z))
    for key, rr, bone in (("shoulder", 0.085, "chest"), ("elbow", 0.065, "upperarm")):
        o = mesh_obj("ring", torus(rr, 0.02, 16, 6), M["joint"], col, loc=X(key))
        nxt = {"shoulder": "elbow", "elbow": "wrist", "wrist": "hand"}[key]
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((X(nxt) - X(key)).normalized())
        o["bone"] = bone if bone == "chest" else bone + (".L" if s > 0 else ".R")
    k = mesh_obj("kneeRing", torus(0.07, 0.02, 16, 6), M["joint"], col, loc=X("knee"), rot=(0.4, 0, 0))
    k["bone"] = "thigh." + ("L" if s > 0 else "R")
    mesh_obj("shoulderCap", sphere(0.1, 14, 8), M["body"], col, loc=X("shoulder") + Vector((s * 0.02, 0, 0.03)), scale=(1, 1, 0.8))["bone"] = "chest"

# ---- the head: a drum with rounded ends, the visor band, the eyes, bolts, antenna
r = 0.19
HC = g(0, 0.83, 0.03)


def drum(bm):
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=r)
    for v in bm.verts:
        z = v.co.z
        k = math.sqrt(max(0, 1 - (z / r) ** 2))
        if abs(z) < r * 0.8:  # straighten the sides into a drum
            v.co.x = v.co.x / max(k, 1e-3) * 0.98
            v.co.y = v.co.y / max(k, 1e-3) * 0.98
        v.co.z *= 0.9


head = mesh_obj("head", drum, M["body"], col, loc=HC)
head["bone"] = "head"
mesh_obj("neck", cyl(0.07, 0.08, 0.12, 12), M["joint"], col, loc=g(0, 0.67, 0.025))["bone"] = "head"
cuts(head, ys=(-0.03, 0.06))
head.data.materials.append(M["visor"])
for p in head.data.polygons:  # the visor band all round the front half
    if -0.03 < p.center.z < 0.06 and p.center.y < 0.02:
        p.material_index = 1


def hp(name, build, mat, off, rot=(0, 0, 0), scale=(1, 1, 1)):
    o = mesh_obj(name, build, mat, col, loc=HC + Vector(off), rot=rot, scale=scale)
    o["bone"] = "head"
    return o


for s in (-1, 1):
    hp("eye", sphere(0.03, 12, 8), M["eye"], (s * 0.06, -r * 0.98, 0.015), scale=(0.9, 0.3, 1.1))
    hp("eyeH", sphere(0.008, 8, 6), M["white"], (s * 0.052, -r * 1.02, 0.028), scale=(1, 0.3, 1))
    hp("earBolt", cyl(0.04, 0.04, 0.04, 8), M["chrome"], (s * r * 1.0, 0, 0.0), rot=(0, math.pi / 2, 0))
    hp("earNut", cyl(0.025, 0.025, 0.03, 6), M["chrome"], (s * (r * 1.0 + 0.03), 0, 0.0), rot=(0, math.pi / 2, 0))
for i in range(3):  # the speaker grille, a happy little slot pattern
    hp("grille", lambda bm: bmesh.ops.create_cube(bm, size=1), M["dark"], (0, -r * 0.97, -0.07 - i * 0.022), scale=(0.07 - abs(i - 1) * 0.015, 0.012, 0.008))
hp("antenna", cyl(0.008, 0.008, 0.12, 6), M["chrome"], (0, 0, r * 0.9 + 0.06))
hp("antennaBall", sphere(0.025, 10, 8), M["light"], (0, 0, r * 0.9 + 0.13))

finish(NAME, col, body, J)
