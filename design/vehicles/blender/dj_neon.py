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
body = skin_body(NAME, V, E, col, sub=2, decimate=0.38)


def zone(x, y, z):
    arm = y > 0.26 and (abs(x) > 0.185 or (z > 0.13 and abs(x) > 0.04))
    if arm:
        return "glove" if z > 0.3 else "coat"
    if y > 0.58:
        return "shirt"
    if z > 0.34 and y < 0.1:
        return "sole" if y < -0.045 else "boot"
    if y < 0.17:
        return "trouser"
    if z > 0 and abs(x) < 0.05 + 0.16 * (y - 0.17):
        return "shirt"
    if z > 0 and abs(x) < 0.085 + 0.2 * (y - 0.17):
        return "lapel"
    return "coat"


cuts(body, ys=(0.17, 0.58), zs=(0.3, 0.34),
     planes=[((s * 0.05, 0, 0.17), (s, 0, -0.16)) for s in (-1, 1)] + [((s * 0.085, 0, 0.17), (s, 0, -0.2)) for s in (-1, 1)])
paint(body, {k: M[k] for k in ("coat", "lapel", "shirt", "trouser", "boot", "glove", "sole")}, zone)

cube = lambda bm: bmesh.ops.create_cube(bm, size=1)


def cp(name, build, mat, at, bone="chest", **k):
    o = mesh_obj(name, build, mat, col, loc=at, **k)
    o["bone"] = bone
    return o


# les trois barres du tee-shirt
for x, h, m in ((-0.04, 0.05, "cyan"), (0, 0.095, "gold"), (0.04, 0.065, "cyan")):
    cp("bar", cube, M[m], g(x, 0.3 + h / 2, 0.17), scale=(0.028, 0.016, h), smooth=False)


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
    side = "L" if s > 0 else "R"
    w = Vector((J["wrist"].x * s, J["wrist"].y, J["wrist"].z))
    e = Vector((J["elbow"].x * s, J["elbow"].y, J["elbow"].z))
    for t, r0, m in ((0.24, 0.066, "cyan" if s > 0 else "pink"), (0.4, 0.06, "coat")):
        o = cp("cuff", cyl(r0, r0 * 1.06, 0.045, 12), M[m], w.lerp(e, t), "forearm." + side)
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((e - w).normalized())

# ---- la tête : un casque lisse, plus large en haut, une visière noire
r = 0.185
HC = g(0, 0.8, 0.025)
head = mesh_obj("head", lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=r), M["helmet"], col, loc=HC)
head["bone"] = "head"
head.data.materials.append(M["face"])
for p in head.data.polygons:
    c = p.center
    if c.y < -r * 0.4 and -0.075 < c.z < 0.085:
        p.material_index = 1


def hp(name, build, mat, off, rot=(0, 0, 0), scale=(1, 1, 1), smooth=True):
    o = mesh_obj(name, build, mat, col, loc=HC + Vector(off), rot=rot, scale=scale, smooth=smooth)
    o["bone"] = "head"
    return o


def on_face(x, z, out=0.004):
    """Un point du casque, devant, et l'angle qui le suit"""
    y = math.sqrt(max(0, r * r - x * x - z * z))
    return (x, -y - out, z), (-math.asin(z / r) * 0.8, 0, math.asin(x / r))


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

finish(NAME, col, body, J, extra=chain_bones(spine))
