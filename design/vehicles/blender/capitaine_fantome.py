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
short_neck(V, J, 0.7, 0.056)

# ---- le corps : de larges épaules, une taille mince, la redingote ouverte sur les côtes
T = Torso([
    (-0.062, 0.0, 0.07, 0.06, 0.06), (-0.05, 0.0, 0.135, 0.112, 0.122), (0.01, 0.0, 0.172, 0.138, 0.15), (0.1, 0.0, 0.17, 0.138, 0.146),
    (0.2, 0.004, 0.148, 0.12, 0.12), (0.29, 0.008, 0.162, 0.13, 0.122), (0.4, 0.012, 0.195, 0.146, 0.134), (0.475, 0.004, 0.2, 0.136, 0.134),
    (0.535, 0.0, 0.166, 0.106, 0.118), (0.58, 0.004, 0.106, 0.086, 0.094), (0.625, 0.01, 0.062, 0.06, 0.062), (0.74, 0.02, 0.05, 0.05, 0.052),
], J, stripe=0.045)
YS = (-0.062, -0.05, -0.015, 0.035, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.445, 0.49, 0.53, 0.57, 0.61, 0.74)


# ses couleurs
def zone(y, a):
    if y > 0.61:
        return "shade"
    return "bone" if 0.2 < y < 0.57 and min(a, 360 - a) < T.angle(y, 0.046) else "coat"


body = T.build(NAME, col, {k: M[k] for k in ("coat", "bone", "shade")}, zone, YS)


def cp(name, build, mat, at, bone="chest", **k):
    o = mesh_obj(name, build, mat, col, loc=at, **k)
    o["bone"] = bone
    return o


cube = lambda bm: bmesh.ops.create_cube(bm, size=1)
# les creux entre les côtes, les revers, les boutons, la ceinture et sa boucle
for k in range(5):
    y = 0.265 + k * 0.048
    for s in (-1, 1):
        torso_patch(T, "rib", M["dark"], col, [[(s * 0.007, -0.004), (s * 0.036, 0.004), (s * 0.034, 0.015), (s * 0.007, 0.009)][::s]], 0, y, lift=0.003)
for s in (-1, 1):
    torso_strip(T, "lapel", M["lapel"], col, [(s * 0.062, 0.205), (s * 0.064, 0.28), (s * 0.072, 0.35), (s * 0.086, 0.42), (s * 0.094, 0.48), (s * 0.08, 0.54)], 0.025, 0.012)
    for k in range(3):
        pad("button", M["gold"], col, T.at(0.265 + k * 0.075, math.degrees(math.atan2(s * 0.112, 0.13)), 0.006), (0.015, 0.012, 0.015), "chest", seg=8)
torso_panel(T, "belt", M["dark"], col, 0, 360, 0.17, 0.22, 0.012, na=24, ny=4)
at_ = T.at(0.195, 0, 0.014)
cp("buckle", soft_box((0.072, 0.016, 0.06), 0.005), M["gold"], at_, "spine")
cp("buckleIn", cube, M["dark"], at_ + Vector((0, -0.007, 0)), "spine", scale=(0.038, 0.006, 0.03))
torso_panel(T, "hem", M["coat"], col, 24, 336, 0.075, 0.172, 0.016, na=22, ny=4, edge=0.1)
# les épaulettes : un plateau d'or, sa frange
for s in (-1, 1):
    at = Vector((J["shoulder"].x * s, J["shoulder"].y, J["shoulder"].z))
    cp("pad", sphere(0.092, 14, 8), M["gold"], at + Vector((s * 0.01, 0, 0.045)), scale=(1.08, 0.95, 0.42))
    for k in range(6):
        a = (k / 5 - 0.5) * 2.6 + (0 if s > 0 else math.pi)
        cp("fringe", cyl(0.014, 0.01, 0.06, 5), M["gold"], at + Vector((s * 0.01 + math.cos(a) * 0.088, math.sin(a) * 0.078, 0.015)))
    # les manches à grands revers bordés d'or, les mains d'os, les bottes à rabat
    arm(s, J, col, {k: M[k] for k in ("coat", "lapel", "gold", "bone")},
        [(-0.6, 0.05), (-0.2, 0.075), (0.1, 0.08), (0.5, 0.069), (1.0, 0.06), (1.426, 0.055), (1.434, 0.072), (1.48, 0.075), (1.76, 0.079), (1.768, 0.03), (2.1, 0.024)],
        ring_steps(1.43, 1.48, 1.764, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 2.1)), lambda t, a: "coat" if t < 1.43 else "gold" if t < 1.48 else "lapel" if t < 1.764 else "bone")
    hand(s, J, col, M["bone"], k=1.12)
    leg(s, J, col, {k: M[k] for k in ("coat", "boot", "shade")},
        [(-0.5, 0.07), (0.0, 0.094), (0.5, 0.086), (1.0, 0.07), (1.216, 0.062), (1.224, 0.082), (1.4, 0.078), (1.406, 0.064), (1.8, 0.056), (2.05, 0.054)],
        ring_steps(1.22, 1.403, extra=(-0.5, -0.2, 0.1, 0.5, 0.85, 1.0, 1.7, 2.05)), lambda t, a: "coat" if t < 1.22 else "shade" if t < 1.4 else "boot")
    shoe(s, J, col, M["boot"], M["dark"], k=1.2)
# le col relevé
turned("collar", [(0.088, -0.05), (0.118, -0.045), (0.134, 0.0), (0.146, 0.05), (0.136, 0.054), (0.108, 0.0)], {k: M[k] for k in ("coat", "lapel")}, col, g(0, 0.6, -0.012), "chest",
       key=lambda i: "coat" if i < 3 else "lapel", seg=18, scale=(1, 0.88, 1))

# ---- la tête : un crâne, large du haut, étroit de la mâchoire
r = 0.185
HC = g(0, 0.815, 0.035)
head, _ = sculpt_head(col, HC, M["bone"], [
    ball((0, 0.02, 0.045), (0.168, 0.172, 0.15)),
    ball((0, -0.05, -0.05), (0.108, 0.11, 0.08), 0.05),
    *both(ball, (0.09, -0.098, -0.034), (0.036, 0.04, 0.024), 0.03),  # les pommettes
    ball((0, -0.062, -0.12), (0.074, 0.086, 0.042), 0.03),  # la mâchoire
    *both(ball, (0.06, -0.14, 0.07), (0.056, 0.03, 0.017), 0.025),  # les arcades
], subs=[*both(ball, (0.068, -0.166, 0.012), (0.049, 0.062, 0.045), 0.012), ball((0, -0.172, -0.046), (0.014, 0.034, 0.021), 0.008)], budget=1100, hidden=lambda x, y, z: z > 0.12)


def hp(name, build, mat, off, rot=(0, 0, 0), scale=(1, 1, 1), smooth=True):
    o = mesh_obj(name, build, mat, col, loc=HC + Vector(off), rot=rot, scale=scale, smooth=smooth)
    o["bone"] = "head"
    return o


for s in (-1, 1):  # au fond des orbites, deux braises vertes sous des arcades froncées
    hp("socket", sphere(0.052, 14, 9, fine=not ECO), M["dark"], (s * 0.067, -0.1, 0.012), scale=(1.0, 0.62, 0.92))
    hp("eye", sphere(0.031, 12, 8, fine=not ECO), M["glow"], (s * 0.064, -0.128, 0.008), scale=(1, 0.6, 1.02))
    hp("core", sphere(0.013, 8, 6), M["core"], (s * 0.058, -0.146, 0.015), scale=(1, 0.5, 1))
    skin_patch("browbone", [(s * 0.014, 0.056), (s * 0.062, 0.088), (s * 0.118, 0.092)], [(s * 0.018, 0.034), (s * 0.064, 0.06), (s * 0.12, 0.07)], M["bone"], HC, col, lift=0.004, n=7, rows=4, puff=0.013)
hp("nose", cyl(0.018, 0.003, 0.04, 6), M["dark"], (0, -0.142, -0.046), scale=(1, 0.5, 1))
skin_patch("mouth", [(-0.06, -0.078), (0, -0.08), (0.06, -0.078)], [(-0.056, -0.112), (0, -0.118), (0.056, -0.112)], M["dark"], HC, col, lift=0.003, n=9, rows=3)
for k in range(5):
    x = (k - 2) * 0.0215
    hp("tooth", soft_box((0.0185, 0.014, 0.026), 0.003), M["bone"], tuple(on_skin(x, -0.088, 0.006)), rot=(0, 0, x * 5))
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
tail = chain_strip("cape", spine, [0.13, 0.17, 0.19, 0.2], col, [M["coat"], M["lapel"]], nu=6, hem=False)
outward(tail, M["coat"], M["lapel"], Vector((0, 1, 1)))

finish(NAME, col, body, J, extra=chain_bones(spine), ready=True)
