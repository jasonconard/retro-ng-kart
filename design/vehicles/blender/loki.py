"""
Loki (heavy): a stout viking. A red tunic with a white front edged in gold, a fur collar, a
broad leather belt, purple trousers, fur-topped boots, leather bracers, a rust cape; an angry
brow and a big grin in a ginger beard bound in gold, two plaits ringed in steel, a horned helmet.
"""
import math
from mathutils import Vector

ID, NAME = "loki", "Loki"
col = fresh(NAME)
M = palette(ID, {
    "tunic": "#d8443a", "trousers": "#6b5a8a", "leather": "#8a5426", "boot": "#5a3418", "skin": "#f4bd92",
    "hair": "#e06a22", "gold": "#f2c040", "steel": "#8ba5bd", "band": "#64809b", "horn": "#f6ecd2", "white": "#ffffff",
    "eye": "#1c1420", "fur": "#b88a5a", "cape": "#9a3a22", "lining": "#efe2c4", "mouth": "#5a1e22", "line": "#cf8a62", "iris": "#6a3c1c",
})
J = {
    "spine0": g(0, 0.14, 0), "spine1": g(0, 0.42, 0), "chest1": g(0, 0.66, 0), "head0": g(0, 0.66, 0.02), "head1": g(0, 0.98, 0.02),
    "shoulder": g(0.27, 0.55, 0.01), "elbow": g(0.31, 0.42, 0.19), "wrist": g(0.15, 0.49, 0.37), "hand": g(0.115, 0.5, 0.49),
    "hip": g(0.12, 0.08, 0.04), "knee": g(0.14, 0.1, 0.33), "ankle": g(0.15, -0.03, 0.46), "toe": g(0.15, -0.04, 0.6),
}

# ---- the body: a barrel, a round belly, huge shoulders
T = Torso([
    (-0.062, 0.0, 0.08, 0.075, 0.075), (-0.048, 0.0, 0.165, 0.138, 0.148), (0.01, 0.0, 0.205, 0.17, 0.176), (0.1, 0.002, 0.21, 0.184, 0.172),
    (0.21, 0.006, 0.212, 0.196, 0.158), (0.31, 0.01, 0.214, 0.192, 0.152), (0.42, 0.01, 0.222, 0.174, 0.154), (0.51, 0.004, 0.222, 0.154, 0.15),
    (0.575, 0.0, 0.186, 0.12, 0.13), (0.625, 0.004, 0.125, 0.1, 0.106), (0.67, 0.01, 0.094, 0.088, 0.092), (0.78, 0.02, 0.088, 0.084, 0.088),
], J)
YS = (-0.062, -0.048, -0.01, 0.04, 0.1, 0.155, 0.21, 0.265, 0.32, 0.375, 0.43, 0.48, 0.53, 0.575, 0.62, 0.66, 0.78)

# its colours
body = T.build(NAME, col, {k: M[k] for k in ("tunic", "trousers", "skin")}, lambda y, a: "skin" if y > 0.65 else "trousers" if y < 0.1 else "tunic", YS)
torso_panel(T, "skirt", M["tunic"], col, 9, 351, 0.06, 0.2, 0.018, na=26, ny=4, edge=0.1)
torso_panel(T, "skirtEdge", M["gold"], col, 9, 351, 0.05, 0.072, 0.021, na=26, ny=2)
torso_strip(T, "frontEdge", M["gold"], col, [(0, y) for y in (0.24, 0.32, 0.4, 0.48, 0.56)], 0.034, 0.006)
torso_strip(T, "front", M["white"], col, [(0, y) for y in (0.24, 0.32, 0.4, 0.48, 0.56)], 0.022, 0.01)
torso_panel(T, "belt", M["leather"], col, 0, 360, 0.175, 0.245, 0.02, na=26, ny=4)
at_ = T.at(0.21, 0, 0.022)
mesh_obj("buckle", soft_box((0.09, 0.02, 0.078), 0.007), M["gold"], col, loc=at_)["bone"] = "spine"
mesh_obj("buckleIn", soft_box((0.05, 0.01, 0.04), 0.003), M["boot"], col, loc=at_ + Vector((0, -0.009, 0)))["bone"] = "spine"
for a in (-34, 34):
    pad("stud", M["gold"], col, T.at(0.21, a, 0.02), (0.012, 0.012, 0.012), "spine", seg=6)

for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("tunic", "gold", "leather", "skin")},
        [(-0.6, 0.06), (-0.2, 0.092), (0.1, 0.1), (0.5, 0.088), (1.0, 0.077), (1.096, 0.077), (1.104, 0.079), (1.17, 0.077), (1.176, 0.069), (1.7, 0.058), (1.78, 0.062), (1.786, 0.036), (2.1, 0.03)],
        ring_steps(1.1, 1.173, 1.783, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.45, 1.7, 2.1)),
        lambda t, a: "tunic" if t < 1.1 else "gold" if t < 1.173 else "leather" if t < 1.783 else "skin")
    hand(s, J, col, M["skin"], k=1.3)
    leg(s, J, col, {k: M[k] for k in ("trousers", "fur", "boot")},
        [(-0.5, 0.08), (0.0, 0.106), (0.5, 0.098), (1.0, 0.083), (1.196, 0.077), (1.204, 0.097), (1.42, 0.094), (1.428, 0.078), (1.8, 0.07), (2.05, 0.066)],
        ring_steps(1.2, 1.424, extra=(-0.5, -0.2, 0.1, 0.5, 0.85, 1.0, 1.7, 2.05)), lambda t, a: "trousers" if t < 1.2 else "fur" if t < 1.424 else "boot")
    shoe(s, J, col, M["boot"], M["leather"], k=1.35)


# the fur collar, in shaggy tufts
def furs(R0, R1, low, high, n):
    def build(bm):
        rows = []
        for r_, z, tuft in ((R0 * 0.8, high, 0), (R0, high + 0.014, 0), (R1 * 0.92, (low + high) / 2, 0.3), (R1, low, 1), (R1 * 0.85, low + 0.012, 0)):
            rows.append([])
            for j in range(2 * n):
                a, up = math.pi * j / n, tuft * (j % 2)
                k = r_ * (1 + 0.09 * up)
                rows[-1].append(bm.verts.new((math.sin(a) * k, -math.cos(a) * k * 0.82, z - 0.035 * up)))
        for p, q in zip(rows, rows[1:]):
            for j in range(2 * n):
                bm.faces.new((p[j], p[(j + 1) % (2 * n)], q[(j + 1) % (2 * n)], q[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return build


mesh_obj("furCollar", furs(0.125, 0.235, -0.055, 0.035, eco(13, 8)), M["fur"], col, loc=g(0, 0.625, -0.002))["bone"] = "chest"

# the cape, that flies behind
spine = [g(0, 0.63, -0.13), g(0, 0.48, -0.25), g(0, 0.4, -0.42), g(0, 0.373, -0.635), g(0, 0.38, -0.84)]
cape = chain_strip("cape", spine, [0.2, 0.27, 0.33, 0.37, 0.38], col, [M["cape"], M["lining"]], nu=6, hem=False)
outward(cape, M["cape"], M["lining"], Vector((0, 0.5, 1)))

# ---- the head: broad, a big nose, a fierce grin
r = 0.195
HC = g(0, 0.865, 0.035)
head, hp = sculpt_head(col, HC, M["skin"], [
    ball((0, 0.016, 0.04), (0.172, 0.174, 0.155)),
    ball((0, -0.02, -0.075), (0.142, 0.138, 0.112), 0.055),
    *both(ball, (0.088, -0.094, -0.034), (0.052, 0.052, 0.042), 0.045),
    stick((0, -0.158, 0.018), (0, -0.193, -0.028), 0.014, 0.03, 0.022),
    *both(ball, (0.026, -0.174, -0.036), (0.018, 0.02, 0.016), 0.015),
    *both(ball, (0.062, -0.146, 0.064), (0.052, 0.026, 0.016), 0.03),
], subs=both(ball, (0.068, -0.17, 0.02), (0.046, 0.034, 0.042), 0.018), budget=900, hidden=lambda x, y, z: z > 0.12 or z < -0.14)
for s in (-1, 1):
    eye(s, (0.068, -0.126, 0.02), 0.047, (0.96, 0.8, 0.98), HC, col, M, M["iris"], open_=(0.84, 0.62, 0.52), slant=(0.42, 0.42), yaw=0.3,
        look=(-0.06, 0.0), size=0.5, pupil=0.55, lash=0.12, glint=0.17)
    skin_patch("brow", [(s * 0.012, 0.052), (s * 0.06, 0.076), (s * 0.122, 0.082)], [(s * 0.018, 0.03), (s * 0.064, 0.05), (s * 0.128, 0.064)], M["hair"], HC, col, lift=0.004, n=9, rows=4, puff=0.01)
ears(M, 0.166, 0.01, -0.012, 1.1)
# the hair on the nape, the beard from ear to ear, its locks
head_shell("hair", M["hair"], HC, col, 74, 286, lambda a: -40, lambda a: 34, 0.02, na=20, ne=4)
lock = lambda a: abs(math.sin(math.radians(a * 5)))
head_shell("beard", M["hair"], HC, col, -92, 92, lambda a: -80,
           lambda a: float(np.interp(abs(a), [0, 20, 34, 48, 62, 92], [-41, -39, -30, -15, -4, 8])), lambda a, f: (0.062 - 0.036 * f) * (1 - (abs(a) / 92) ** 3 * 0.5) + 0.012 * lock(a), na=28, ne=6, fade=0.18)
# a big toothy grin under the moustache
skin_patch("mouth", [(-0.066, -0.064), (0, -0.07), (0.066, -0.064)], [(-0.058, -0.098), (0, -0.118), (0.058, -0.098)], M["mouth"], HC, col, lift=0.003, n=9, rows=4)
skin_patch("teeth", [(-0.058, -0.068), (0, -0.074), (0.058, -0.068)], [(-0.05, -0.088), (0, -0.102), (0.05, -0.088)], M["white"], HC, col, lift=0.007, n=9, rows=3)
for s in (-1, 1):
    Q = [(0.008, -0.062, 0.026, 0.012), (0.045, -0.064, 0.027, 0.012), (0.084, -0.074, 0.023, 0.012), (0.108, -0.096, 0.018, 0.016)]
    mo = skin_body("moustache", {k: (HC + on_skin(s * x, z, up_), w, w * 0.8) for k, (x, z, w, up_) in enumerate(Q)}, [(0, 1), (1, 2), (2, 3)], col, sub=1, decimate=0.8)
    mo.data.materials.append(M["hair"])
    mo["bone"] = "head"
# the plaits, ringed in steel, and the beard's tip bound in gold
for s in (-1, 1):
    for n in range(6):
        k = n / 5
        hp("link", sphere(0.033, 6, 4), M["hair"], (s * (0.12 + (0.013 if n % 2 else -0.004)), -0.158 - 0.03 * k, -0.1 - 0.215 * k), rot=(0, s * (0.6 if n % 2 else -0.6), 0), scale=(0.88, 0.85, 0.8))
    turned("plaitRing", [(0.023, -0.014), (0.028, -0.014), (0.028, 0.014), (0.023, 0.014)], M["steel"], col, HC + Vector((s * 0.122, -0.19, -0.342)), "head", seg=10)
    hp("plaitTuft", sphere(0.026, 8, 6), M["hair"], (s * 0.122, -0.191, -0.375), scale=(0.85, 0.8, 1.35))
hp("beardTip", sphere(0.07, 12, 8), M["hair"], (0, -0.125, -0.205), scale=(1.15, 0.8, 1.05))
turned("beardRing", [(0.034, -0.017), (0.042, -0.017), (0.042, 0.017), (0.034, 0.017)], M["gold"], col, HC + Vector((0, -0.145, -0.28)), "head", seg=12)
hp("beardTuft", sphere(0.036, 9, 7), M["hair"], (0, -0.147, -0.32), scale=(0.95, 0.85, 1.3))

# ---- the helmet: a dome, a studded band and crest, two horns
HAT, TIP = HC + Vector((0, 0.012, 0.106)), (-0.07, 0, 0)
turned("helmet", [(0.19, -0.03), (0.203, -0.028), (0.205, 0.028), (0.194, 0.032), (0.188, 0.034), (0.176, 0.09), (0.14, 0.142), (0.078, 0.176), (0.0, 0.186)], {k: M[k] for k in ("band", "steel")}, col, HAT, "head",
       key=lambda i: "band" if i < 4 else "steel", seg=26, rot=TIP, scale=(1, 1.02, 1))


def crest(bm):
    """The crest: a band over the dome, from the brow to the nape"""
    n, rows = eco(12, 8), []
    for i in range(n + 1):
        q = math.pi * i / n
        rows.append([bm.verts.new((x, -math.cos(q) * R_, 0.03 + math.sin(q) * (R_ - 0.03))) for x, R_ in ((-0.026, 0.182), (-0.022, 0.2), (0.022, 0.2), (0.026, 0.182))])
    for p, q in zip(rows, rows[1:]):
        for j in range(3):
            bm.faces.new((p[j], q[j], q[j + 1], p[j + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


o = mesh_obj("crest", crest, M["band"], col, loc=HAT, rot=TIP)
o["bone"] = "head"
turn = lambda p: HAT + Vector((p[0], p[1] * math.cos(-0.07) - p[2] * math.sin(-0.07), p[1] * math.sin(-0.07) + p[2] * math.cos(-0.07)))
for a in (-62, -31, 0, 31, 62):
    q = math.radians(a)
    pad("stud", M["gold"], col, turn((math.sin(q) * 0.205, -math.cos(q) * 0.209, 0)), (0.011, 0.011, 0.011), "head", seg=6)
for q in (0.8,):
    pad("stud", M["gold"], col, turn((0, -math.cos(q) * 0.2, 0.03 + math.sin(q) * 0.17)), (0.01, 0.01, 0.01), "head", seg=6)


# the horns
def horn(s):
    path = [((0.18, 0.0, 0.035), 0.05), ((0.25, 0.0, 0.05), 0.049), ((0.315, -0.006, 0.09), 0.043), ((0.355, -0.014, 0.16), 0.034), ((0.365, -0.022, 0.235), 0.022), ((0.35, -0.026, 0.305), 0.003)]

    def build(bm):
        n, rows = eco(10, 7), []
        P = [Vector((s * p[0], p[1], p[2])) for p, _ in path]
        for i, (_, w) in enumerate(path):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            u = Vector((0, 1, 0))
            v = d.cross(u).normalized()
            rows.append([bm.verts.new(P[i] + (u * math.cos(b) + v * math.sin(b)) * w) for b in (2 * math.pi * j / n for j in range(n))])
        for p, q in zip(rows, rows[1:]):
            for j in range(n):
                bm.faces.new((p[j], p[(j + 1) % n], q[(j + 1) % n], q[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return build


for s in (-1, 1):
    mesh_obj("horn", horn(s), M["horn"], col, loc=HAT)["bone"] = "head"
    turned("hornRing", [(0.05, -0.016), (0.061, -0.014), (0.061, 0.014), (0.05, 0.016)], M["gold"], col, HAT + Vector((s * 0.212, 0, 0.042)), "head", seg=14, rot=(0, s * 1.36, 0))

finish(NAME, col, body, J, extra=chain_bones(spine), ready=True)
