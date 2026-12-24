"""
Le Capitaine fantôme, jouable (lourd ; débloqué par sa défaite) : le boss du littoral à la
taille des pilotes. Un squelette en redingote marine à revers cramoisis, épaulettes et
boutons d'or, une barbe de cordages nouée de rouge, des orbites vertes, et sur le crâne sa
barque retournée, un fanion planté dans la quille et une lampe verte pendue à la proue.
"""
import math
from mathutils import Vector

ID, NAME = "capitaine-fantome", "CapitaineFantome"
col = fresh(NAME)
M = palette(ID, {
    "coat": "#27365c", "lapel": "#a3283a", "bone": "#e6dcc0", "shade": "#b9ab8a", "gold": "#e0aa3a",
    "rope": "#b98d52", "tie": "#c8382f", "hull": "#8a4f2a", "plank": "#a8683a", "dark": "#1a1f2a",
    "glow": "#46f0a0", "core": "#d8ffe8", "boot": "#2a2430", "flag": "#d0342c",
})
V, E, J = humanoid(w=1.2, h=1.12, belly=0.9, chest=1.12)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.3)


def zone(x, y, z):
    arm = y > 0.27 and (abs(x) > 0.2 or (z > 0.14 and abs(x) > 0.04))
    if arm:
        return "bone" if z > 0.36 else "lapel" if z > 0.3 else "coat"
    if y > 0.6 and abs(x) < 0.085 and abs(z) < 0.12:
        return "shade"  # le cou
    if y < 0.12 and z > 0.27:
        return "boot"
    if y > 0.16 and z > 0 and abs(x) < 0.05:
        return "bone"
    if y > 0.22 and z > 0 and abs(x) < 0.105:
        return "lapel"
    return "coat"


cuts(body, xs=(-0.105, -0.05, 0.05, 0.105), ys=(0.12, 0.6), zs=(0.3, 0.36), where=lambda x, y, z: z > 0)
paint(body, {k: M[k] for k in ("coat", "lapel", "bone", "shade", "boot")}, zone)


def cp(name, build, mat, at, bone="chest", **k):
    o = mesh_obj(name, build, mat, col, loc=at, **k)
    o["bone"] = bone
    return o


cube = lambda bm: bmesh.ops.create_cube(bm, size=1)
# les côtes dans l'ouverture, les boutons, la ceinture et sa boucle
for k in range(3):
    cp("rib", cube, M["dark"], g(0, 0.31 + k * 0.055, 0.176 - k * 0.012), scale=(0.075, 0.02, 0.014))
for s in (-1, 1):
    for k in range(3):
        cp("button", sphere(0.015, 8, 6), M["gold"], g(s * 0.085, 0.27 + k * 0.075, 0.186 - k * 0.012), scale=(1, 0.5, 1))
cp("belt", torus(0.185, 0.026, 20, 6), M["dark"], g(0, 0.17, 0.015), "spine", scale=(1.02, 0.88, 1.2))
cp("buckle", cube, M["gold"], g(0, 0.17, 0.192), "spine", scale=(0.07, 0.02, 0.06))
cp("buckleIn", cube, M["dark"], g(0, 0.17, 0.2), "spine", scale=(0.038, 0.016, 0.03))
# les épaulettes : un plateau d'or, sa frange
for s in (-1, 1):
    at = Vector((J["shoulder"].x * s, J["shoulder"].y, J["shoulder"].z))
    cp("pad", sphere(0.092, 14, 8), M["gold"], at + Vector((s * 0.01, 0, 0.045)), scale=(1.08, 0.95, 0.42))
    for k in range(6):
        a = (k / 5 - 0.5) * 2.6 + (0 if s > 0 else math.pi)
        cp("fringe", cyl(0.014, 0.01, 0.06, 5), M["gold"], at + Vector((s * 0.01 + math.cos(a) * 0.088, math.sin(a) * 0.078, 0.015)))
    # le revers des manches
    w = Vector((J["wrist"].x * s, J["wrist"].y, J["wrist"].z))
    e = Vector((J["elbow"].x * s, J["elbow"].y, J["elbow"].z))
    o = cp("cuff", cyl(0.062, 0.074, 0.05, 12), M["lapel"], w.lerp(e, 0.3), "forearm." + ("L" if s > 0 else "R"))
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((e - w).normalized())
    # la main d'os : trois doigts marqués
    h = Vector((J["hand"].x * s, J["hand"].y, J["hand"].z))
    for k in range(3):
        cp("knuckle", sphere(0.017, 8, 6), M["bone"], h + Vector((s * (0.026 - k * 0.026), -0.012, 0.03)), "hand." + ("L" if s > 0 else "R"))
# le col relevé
collar = cp("collar", torus(0.115, 0.03, 18, 6), M["coat"], g(0, 0.595, -0.005), scale=(1.1, 0.95, 1.5))

# ---- la tête : un crâne, large du haut, étroit de la mâchoire
r = 0.185
HC = g(0, 0.83, 0.035)
head = mesh_obj("head", lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=13, radius=r), M["bone"], col, loc=HC)
bm = bmesh.new()
bm.from_mesh(head.data)
for v in bm.verts:
    if v.co.z < -0.2 * r:
        k = min(1, (-0.2 * r - v.co.z) / (0.8 * r))
        v.co.x *= 1 - 0.34 * k
        v.co.y *= 1 - 0.16 * k
bm.to_mesh(head.data)
bm.free()
head["bone"] = "head"


def hp(name, build, mat, off, rot=(0, 0, 0), scale=(1, 1, 1), smooth=True):
    o = mesh_obj(name, build, mat, col, loc=HC + Vector(off), rot=rot, scale=scale, smooth=smooth)
    o["bone"] = "head"
    return o


for s in (-1, 1):
    hp("socket", sphere(0.056, 14, 9, fine=True), M["dark"], (s * 0.07, -r * 0.86, 0.012), rot=(0, s * 0.18, s * 0.3), scale=(1.05, 0.4, 1.0))
    hp("eye", sphere(0.031, 12, 8, fine=True), M["glow"], (s * 0.068, -r * 0.965, 0.008), scale=(1, 0.45, 1.05))
    hp("core", sphere(0.012, 8, 6), M["core"], (s * 0.062, -r * 1.035, 0.015), scale=(1, 0.5, 1))
    # (l'arcade, froncée)
    hp("browbone", sphere(0.045, 10, 7), M["bone"], (s * 0.068, -r * 0.94, 0.06), rot=(0, -s * 0.42, s * 0.25), scale=(1.25, 0.5, 0.38))
    hp("cheek", sphere(0.036, 9, 7), M["bone"], (s * 0.098, -r * 0.78, -0.055), scale=(1, 0.7, 0.6))
hp("nose", cyl(0.02, 0.002, 0.04, 3), M["dark"], (0, -r * 0.985, -0.04), rot=(0, 0, math.pi / 2), scale=(1, 0.35, 1))
for k in range(5):
    hp("tooth", cube, M["bone"], ((k - 2) * 0.021, -r * 0.93 + abs(k - 2) * 0.006, -0.086), scale=(0.018, 0.022, 0.028), smooth=False)
hp("mouth", cube, M["dark"], (0, -r * 0.88, -0.1), scale=(0.11, 0.03, 0.03))
# la barbe : cinq cordages qui tombent sur le torse, noués de rouge
for k in range(5):
    x = (k - 2) * 0.047
    long = 0.21 - abs(k - 2) * 0.042
    y = -r * 0.86 + abs(k - 2) * 0.022
    top = -0.115 + abs(k - 2) * 0.026
    for n in range(3):
        z = top - long * (n + 0.5) / 3
        hp("rope", sphere(0.029, 7, 5), M["rope"], (x * (1 - n * 0.06), y - 0.012 - 0.006 * n, z), rot=(0, 0.5 if n % 2 else -0.5, 0), scale=(0.92, 0.85, long / 3 / 0.029 * 0.62))
    hp("knot", torus(0.022, 0.009, 10, 5), M["tie"], (x * 0.82, y - 0.03, top - long * 0.86))
    hp("tuft", cyl(0.012, 0.026, 0.045, 6), M["rope"], (x * 0.82, y - 0.03, top - long - 0.012))

# ---- la barque retournée : une coque en lattes, la quille en l'air
LONG, WIDE, HIGH = 0.4, 0.205, 0.175


def section(u):
    """À la distance u (-1…1) du milieu : la demi-largeur, la hauteur de la quille et la
    chute du bord : les deux bouts sont pointus et retombent"""
    k = abs(u)
    return WIDE * (1 - k ** 2.2) + 0.003, HIGH * (1 - 0.3 * k ** 2), -0.075 * k ** 2.4


def boat(bm):
    rings = []
    N, R = 10, 8
    for i in range(N + 1):
        u = i / N * 2 - 1
        half, rise, drop = section(u)
        row = []
        for j in range(R + 1):
            a = math.pi * j / R
            c = math.cos(a)
            row.append(bm.verts.new((u * LONG, -math.copysign(abs(c) ** 0.85, c) * half, math.sin(a) ** 0.9 * (rise - drop) + drop)))
        rings.append(row)
    for i in range(N):
        for j in range(R):
            f = bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1]))
            f.material_index = (j if j < R / 2 else R - 1 - j) % 2  # une latte sur deux
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.014)


def ridge(bm):
    """La quille : une lame qui suit la coque d'une pointe à l'autre"""
    N, w = 8, 0.013
    rows = []
    for i in range(N + 1):
        u = (i / N * 2 - 1) * 1.03
        z = section(max(-1, min(1, u)))[1]
        rows.append([bm.verts.new((u * LONG, y, z + h)) for y, h in ((-w, -0.02), (-w, 0.03), (w, 0.03), (w, -0.02))])
    for a, b in zip(rows, rows[1:]):
        for j in range(4):
            bm.faces.new((a[j], b[j], b[(j + 1) % 4], a[(j + 1) % 4]))
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


HAT = (0, 0.012, 0.115)
TILT = (0.03, 0.1, 0.0)
hull = hp("boat", boat, M["hull"], HAT, rot=TILT, smooth=False)
hull.data.materials.append(M["plank"])
tilt = lambda x, y, z: Vector(HAT) + Vector((x * math.cos(0.1) + z * math.sin(0.1), y, z * math.cos(0.1) - x * math.sin(0.1)))
hp("keel", ridge, M["dark"], HAT, rot=TILT, smooth=False)
hp("band", cyl(0.176, 0.182, 0.045, 18), M["lapel"], (0, 0.004, 0.092))
# le fanion, déchiré, planté dans la quille
hp("mast", cyl(0.008, 0.006, 0.18, 6), M["dark"], tilt(-0.03, 0, HIGH + 0.09))


def pennant(bm):
    pts = [(0, 0.05), (0.09, 0.038), (0.075, 0.012), (0.135, -0.005), (0.07, -0.02), (0.085, -0.036), (0, -0.045)]
    f = bm.faces.new([bm.verts.new((x, math.sin(x * 30) * 0.008, z)) for x, z in pts])
    bmesh.ops.solidify(bm, geom=[f], thickness=0.008)


hp("flag", pennant, M["flag"], tilt(-0.028, 0, HIGH + 0.135), smooth=False)
# la lampe, sous la proue
prow = tilt(-LONG * 0.93, 0, -0.05)
hp("hook", cyl(0.004, 0.004, 0.05, 4), M["dark"], prow + Vector((0, 0, -0.02)))
hp("lampTop", cyl(0.028, 0.006, 0.022, 6), M["gold"], prow + Vector((0, 0, -0.052)))
hp("lamp", cyl(0.022, 0.022, 0.046, 6), M["glow"], prow + Vector((0, 0, -0.086)))
hp("lampFoot", cyl(0.028, 0.028, 0.012, 6), M["gold"], prow + Vector((0, 0, -0.114)))

# ---- les basques de la redingote : elles battent au vent
spine = [g(0, 0.44, -0.16), g(0, 0.33, -0.25), g(0, 0.23, -0.36), g(0, 0.16, -0.48)]
tail = chain_strip("cape", spine, [0.13, 0.17, 0.19, 0.2], col, [M["coat"], M["lapel"]], nu=6)
outward(tail, M["coat"], M["lapel"], Vector((0, 1, 1)))

finish(NAME, col, body, J, extra=chain_bones(spine))
