"""
DJ Néon, jouable (moyen ; débloqué par sa défaite) : le boss de Retro City à la taille des
pilotes, avec des jambes cette fois. Une longue veste violette à grand col rose ouverte sur
un tee-shirt sombre où dansent trois barres, un casque fumé aux yeux de pixels, une
mâchoire claire à fentes, un casque audio à disques et une crête d'égaliseur rose.
"""
import math
from mathutils import Vector

ID, NAME = "dj-neon", "DjNeon"
col = fresh(NAME)
M = palette(ID, {
    "coat": "#5b3fb8", "lapel": "#e0408f", "shirt": "#262145", "trouser": "#2c2a52", "boot": "#eef0ff",
    "glove": "#f4f1ff", "helmet": "#2c2a52", "face": "#1b1938", "shell": "#dfe2fa", "cup": "#3a3568",
    "disc": "#1d1934", "cyan": "#4be9ff", "pink": "#ff5fb4", "gold": "#ffd84a", "sole": "#ff5fb4",
})
V, E, J = humanoid(w=1.04, h=1.08, belly=0.92, chest=1.05)
short_neck(V, J, 0.655, 0.066)

# ---- le corps : mince, une longue veste ouverte
T = Torso([
    (-0.06, 0.0, 0.06, 0.055, 0.055), (-0.047, 0.0, 0.12, 0.102, 0.112), (0.01, 0.0, 0.153, 0.127, 0.136), (0.09, 0.0, 0.152, 0.127, 0.132),
    (0.185, 0.004, 0.13, 0.108, 0.108), (0.27, 0.008, 0.142, 0.117, 0.108), (0.38, 0.01, 0.166, 0.129, 0.116), (0.455, 0.004, 0.17, 0.118, 0.116),
    (0.515, 0.0, 0.142, 0.095, 0.102), (0.56, 0.004, 0.092, 0.074, 0.078), (0.6, 0.01, 0.067, 0.063, 0.065), (0.7, 0.02, 0.062, 0.06, 0.062),
], J)
YS = (-0.06, -0.047, -0.015, 0.03, 0.09, 0.14, 0.185, 0.23, 0.28, 0.33, 0.385, 0.43, 0.47, 0.51, 0.55, 0.59, 0.7)
half = lambda y: 0.044 + 0.13 * (y - 0.14)


# ses couleurs
def zone(x, y, z):
    if y > 0.575:
        return "shirt"
    if y < 0.14:
        return "trouser"
    return "shirt" if z > 0 and abs(x) < half(y) else "coat"


body = T.build(NAME, col, {"coat": M["coat"]}, lambda y, a: "coat", YS)
cuts(body, planes=[((s * 0.044, 0, 0.14), (1, 0, -s * 0.13)) for s in (-1, 1)], where=lambda x, y, z: z > 0 and 0.14 < y < 0.56)
paint(body, {k: M[k] for k in ("coat", "shirt", "trouser")}, zone)
torso_panel(T, "hem", M["coat"], col, 24, 336, 0.095, 0.17, 0.014, na=22, ny=4, edge=0.1)
for s in (-1, 1):
    torso_strip(T, "lapel", M["lapel"], col, [(s * (half(y) + 0.012 + 0.03 * (y > 0.4)), y) for y in (0.12, 0.2, 0.28, 0.36, 0.43, 0.49)], 0.018, 0.012)

cube = lambda bm: bmesh.ops.create_cube(bm, size=1)


def cp(name, build, mat, at, bone="chest", **k):
    o = mesh_obj(name, build, mat, col, loc=at, **k)
    o["bone"] = bone
    return o


# les trois barres du tee-shirt
for x, h, m in ((-0.034, 0.055, "cyan"), (0, 0.1, "gold"), (0.034, 0.07, "cyan")):
    n = 3
    torso_patch(T, "bar", M[m], col, [[(x - 0.012, h * k / n), (x + 0.012, h * k / n), (x + 0.012, h * (k + 1) / n), (x - 0.012, h * (k + 1) / n)] for k in range(n)], 0, 0.29, lift=0.006)


# le grand col : deux pans qui montent derrière les joues
def wing(s):
    def build(bm):
        pts = [(0.05, 0.44, 0.15), (0.17, 0.52, 0.1), (0.215, 0.7, -0.03), (0.16, 0.69, -0.13), (0.1, 0.57, -0.11), (0.075, 0.56, 0.05)]
        f = bm.faces.new([bm.verts.new(g(s * x, y, z)) for x, y, z in (pts if s > 0 else pts[::-1])])
        made = bmesh.ops.triangulate(bm, faces=[f])["faces"]
        bmesh.ops.solidify(bm, geom=made, thickness=0.02)
    return build


for s in (-1, 1):
    cp("collar", wing(s), M["lapel"], (0, 0, 0), smooth=False)
    # l'épaule : trois traits clairs, la manchette d'un néon (rose à droite, cyan à gauche)
    for k in range(3):
        at = Vector((J["shoulder"].x * s, J["shoulder"].y, J["shoulder"].z))
        cp("stud", cube, M["pink"], at + Vector((s * (0.0 + k * 0.026), 0, 0.071 - k * 0.012)), rot=(0, s * 0.5, 0), scale=(0.013, 0.085, 0.012), smooth=False)
    neon = "cyan" if s > 0 else "pink"
    arm(s, J, col, {k: M[k] for k in ("coat", neon, "glove")},
        [(-0.6, 0.047), (-0.2, 0.069), (0.1, 0.075), (0.5, 0.066), (1.0, 0.06), (1.446, 0.055), (1.454, 0.064), (1.55, 0.068), (1.596, 0.068), (1.604, 0.073), (1.77, 0.073), (1.776, 0.036), (2.1, 0.028)],
        ring_steps(1.45, 1.6, 1.773, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 2.1)), lambda t, a: "coat" if t < 1.6 else neon if t < 1.773 else "glove")
    hand(s, J, col, M["glove"], k=1.05)
    # le pantalon à bande lumineuse, de grosses baskets
    leg(s, J, col, {k: M[k] for k in ("trouser", neon, "boot")},
        [(-0.5, 0.06), (0.0, 0.083), (0.5, 0.077), (1.0, 0.065), (1.426, 0.056), (1.434, 0.07), (1.54, 0.071), (1.8, 0.06), (2.05, 0.058)],
        ring_steps(1.43, extra=(-0.5, -0.2, 0.1, 0.5, 0.85, 1.0, 1.15, 1.56, 1.8, 2.05)), lambda t, a: "boot" if t > 1.43 else neon if 72 < a < 108 and t > -0.2 else "trouser")
    shoe(s, J, col, M["boot"], M["sole"], k=1.2, cap=M["shell"])

# ---- la tête : un casque lisse, plus large en haut, une visière noire
r = 0.185
HC = g(0, 0.79, 0.025)
head = mesh_obj("head", lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=eco(24, 16), v_segments=eco(14, 10), radius=r), M["helmet"], col, loc=HC)
head["bone"] = "head"
SHAPE = Shape([ball((0, 0, 0), r)], ())
# la visière noire, bombée, et son reflet
head_shell("visor", M["face"], HC, col, -76, 76, lambda a: -24 + 8 * (abs(a) / 76) ** 3, lambda a: 29 - 8 * (abs(a) / 76) ** 3, 0.007, na=20, ne=7, fade=0.12)
head_shell("shine", M["cup"], HC, col, 26, 60, lambda a: 17 - 5 * ((a - 43) / 17) ** 2, lambda a: 23 - 9 * ((a - 43) / 17) ** 2, 0.0095, na=6, ne=3, fade=0.1)


def hp(name, build, mat, off, rot=(0, 0, 0), scale=(1, 1, 1), smooth=True):
    o = mesh_obj(name, build, mat, col, loc=HC + Vector(off), rot=rot, scale=scale, smooth=smooth)
    o["bone"] = "head"
    return o


def on_face(x, z, out=0.004):
    """Un point du casque, devant, et l'angle qui le suit"""
    y = math.sqrt(max(0, r * r - x * x - z * z))
    return (x, -y - out - 0.006, z), (-math.asin(z / r) * 0.8, 0, math.asin(x / r))


# les yeux : des pixels, le regard fâché (la rangée du bas ne garde que l'intérieur)
for s in (-1, 1):
    for row, z in enumerate((0.05, 0.024, -0.002)):
        for k in range(3):
            if row == 2 and k > 0:
                continue
            if row == 0 and k == 0:
                continue
            at, turn = on_face(s * (0.036 + k * 0.027), z)
            hp("pixel", cube, M["cyan"], at, rot=turn, scale=(0.0245, 0.012, 0.0225), smooth=False)


# la mâchoire : une bande claire, courbe, cinq fentes
def jaw(bm):
    N = 12
    rows = []
    for i in range(N + 1):
        a = (i / N - 0.5) * 2.5
        row = []
        for z, k in ((-0.062, 0.99), (-0.058, 1.09), (-0.125, 1.02), (-0.135, 0.9)):
            q = math.sqrt(r * r - min(z * z, r * r * 0.7)) * k
            row.append(bm.verts.new((math.sin(a) * q, -math.cos(a) * q, z)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for j in range(4):
            bm.faces.new((a[j], b[j], b[(j + 1) % 4], a[(j + 1) % 4]))
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


hp("jaw", jaw, M["shell"], (0, 0, 0), smooth=False)
for k in range(5):
    a = (k - 2) * 0.17
    hp("slot", cube, M["face"], (math.sin(a) * 0.176, -math.cos(a) * 0.176, -0.092), rot=(0.25, 0, a), scale=(0.011, 0.02, 0.042), smooth=False)


# ---- le casque audio : l'arceau, deux oreillettes grandes comme des disques
def arch(bm):
    N, R = 14, 0.212
    rows = []
    for i in range(N + 1):
        a = math.pi * i / N
        row = []
        for w, d in ((-0.024, 0), (0.024, 0), (0.024, 0.02), (-0.024, 0.02)):
            row.append(bm.verts.new((math.cos(a) * (R + d), w, math.sin(a) * (R + d))))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for j in range(4):
            bm.faces.new((a[j], b[j], b[(j + 1) % 4], a[(j + 1) % 4]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


hp("arch", arch, M["shell"], (0, 0.012, 0))
for s in (-1, 1):
    turn = (0, s * math.pi / 2, 0)
    hp("cushion", cyl(0.088, 0.1, 0.05, 16), M["cup"], (s * 0.19, 0.012, 0), rot=turn)
    hp("cup", cyl(0.122, 0.112, 0.032, 18), M["shell"], (s * 0.226, 0.012, 0), rot=turn)
    hp("record", cyl(0.1, 0.1, 0.01, 18), M["disc"], (s * 0.244, 0.012, 0), rot=turn)
    hp("groove", torus(0.074, 0.005, 18, 4), M["cyan"], (s * 0.25, 0.012, 0), rot=turn)
    hp("label", cyl(0.036, 0.036, 0.012, 12), M["pink"], (s * 0.248, 0.012, 0), rot=turn)

# ---- la crête : sept barres d'égaliseur, de l'avant à l'arrière du crâne
for k, h in enumerate((0.05, 0.085, 0.135, 0.17, 0.14, 0.1, 0.06)):
    a = -0.72 + k * 0.27
    base = r + 0.018
    hp("crest", cube, M["pink"], (0, math.sin(a) * (base + h / 2), math.cos(a) * (base + h / 2)), rot=(-a, 0, 0), scale=(0.034, 0.046, h), smooth=False)

# ---- les basques de la veste : elles battent au vent
spine = [g(0, 0.42, -0.15), g(0, 0.32, -0.24), g(0, 0.23, -0.35), g(0, 0.17, -0.47)]
tail = chain_strip("cape", spine, [0.12, 0.16, 0.17, 0.13], col, [M["coat"], M["lapel"]], nu=6, hem=False)
outward(tail, M["coat"], M["lapel"], Vector((0, 1, 1)))

finish(NAME, col, body, J, extra=chain_bones(spine), ready=True)
