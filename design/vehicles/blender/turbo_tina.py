"""
Turbo Tina (light): a red racing suit with a white stripe and side panels, a black
belt, white gloves, navy boots; an open-face helmet, white with red and navy
stripes, the visor raised; brown pigtails with yellow ties.
"""
import math
from mathutils import Vector

ID, NAME = "turbo-tina", "TurboTina"
col = fresh(NAME)
M = palette(ID, {
    "suit": "#d42424", "white": "#fbf8f2", "belt": "#2a2a32", "glove": "#ffffff", "boot": "#1f2a44",
    "skin": "#f6cfb0", "hair": "#8a5230", "tie": "#f6c33a", "helmet": "#fbf8f2", "navy": "#1f2a44",
    "visor": "#6cc8ec", "eye": "#1c1420", "cheek": "#f4a0a0", "mouth": "#a83848", "iris": "#8a4a22",
    "tongue": "#ee7f86", "pad": "#2a2a38",
})
V, E, J = humanoid(w=0.95, h=1.0, belly=0.95, chest=0.98)
short_neck(V, J, 0.595, 0.068)
M["lit"] = M["white"]

# ---- the body: a fitted racing suit, a white band down the front, a belt
T = Torso([
    (-0.058, 0.0, 0.05, 0.05, 0.05), (-0.045, 0.0, 0.115, 0.098, 0.108), (0.01, 0.0, 0.15, 0.122, 0.132), (0.085, 0.0, 0.151, 0.122, 0.13),
    (0.175, 0.004, 0.126, 0.104, 0.106), (0.25, 0.008, 0.129, 0.108, 0.104), (0.35, 0.01, 0.149, 0.12, 0.11), (0.42, 0.004, 0.153, 0.112, 0.11),
    (0.475, 0.0, 0.13, 0.09, 0.096), (0.52, 0.004, 0.085, 0.068, 0.072), (0.56, 0.01, 0.064, 0.06, 0.062), (0.64, 0.02, 0.06, 0.058, 0.06),
], J, stripe=0.036)


def zone(y, a):
    if y > 0.575:
        return "skin"
    if 0.19 < y < 0.53 and min(a, 360 - a) < T.angle(y, 0.037):
        return "white"
    return "suit"


body = T.build(NAME, col, {k: M[k] for k in ("suit", "white", "skin")}, zone,
               (-0.058, -0.045, -0.015, 0.03, 0.085, 0.135, 0.19, 0.25, 0.31, 0.36, 0.41, 0.45, 0.485, 0.53, 0.575, 0.64))
torso_panel(T, "belt", M["belt"], col, 0, 360, 0.15, 0.192, 0.008, na=24, ny=4)
torso_patch(T, "buckle", M["tie"], col, [[(-0.022, -0.016), (0.022, -0.016), (0.022, 0.016), (-0.022, 0.016)]], 0, 0.171, lift=0.012)
torso_patch(T, "buckleIn", M["belt"], col, [[(-0.012, -0.007), (0.012, -0.007), (0.012, 0.007), (-0.012, 0.007)]], 0, 0.171, lift=0.0145)
# her sign: a yellow bolt on the heart, a big one in the back; the zip in the white band
torso_patch(T, "bolt", M["tie"], col, BOLT, 34, 0.405, lift=0.004, size=0.62)
torso_patch(T, "bolt", M["tie"], col, BOLT, 180, 0.34, lift=0.004, size=1.7)
torso_patch(T, "zip", M["navy"], col, [[(-0.0028, 0.2 + 0.045 * k - 0.36), (0.0028, 0.2 + 0.045 * k - 0.36), (0.0028, 0.245 + 0.045 * k - 0.36), (-0.0028, 0.245 + 0.045 * k - 0.36)] for k in range(7)], 0, 0.36, lift=0.003)

for s in (-1, 1):
    # sleeves with a white band edged in navy, gloves with a flared cuff
    def sleeve(t, a):
        return "white" if 0.42 < t < 0.6 else "navy" if 0.36 < t < 0.66 else "belt" if 1.52 < t < 1.6 else "glove" if t > 1.52 else "suit"
    arm(s, J, col, {k: M[k] for k in ("suit", "white", "navy", "belt", "glove")},
        [(-0.6, 0.045), (-0.2, 0.066), (0.1, 0.069), (0.5, 0.056), (1.0, 0.049), (1.5, 0.04), (1.516, 0.04), (1.524, 0.052), (1.6, 0.049), (2.0, 0.031), (2.1, 0.026)],
        ring_steps(1.52, extra=(-0.6, -0.3, -0.1, 0.1, 0.36, 0.42, 0.6, 0.66, 0.85, 1.0, 1.15, 1.6, 2.0, 2.1)), sleeve)
    hand(s, J, col, M["glove"], k=0.92)

    # trousers with a white side band, knee pads, boots with a folded top
    def trouser(t, a):
        return "boot" if t > 1.5 else "white" if 60 < a < 120 and t > -0.2 else "suit"
    leg(s, J, col, {k: M[k] for k in ("suit", "white", "boot")},
        [(-0.5, 0.06), (0.0, 0.081), (0.5, 0.075), (1.0, 0.063), (1.496, 0.05), (1.504, 0.06), (1.6, 0.057), (1.8, 0.047), (2.05, 0.045)],
        ring_steps(1.5, extra=(-0.5, -0.2, 0.1, 0.5, 0.85, 1.0, 1.15, 1.7, 2.05)), trouser)
    k0 = J["knee"]
    pad("kneePad", M["navy"], col, Vector((k0.x * s, k0.y - 0.018, k0.z + 0.034)), (0.042, 0.05, 0.034), "shin.L" if s > 0 else "shin.R", rot=(0.45, 0, 0))
    shoe(s, J, col, M["boot"], M["white"], cap=M["suit"])

# the racing suit's stand-up collar
collar = mesh_obj("collar", lambda bm: bmesh.ops.create_cone(bm, cap_ends=False, segments=20, radius1=0.088, radius2=0.084, depth=0.065), M["suit"], col, loc=g(0, 0.555, 0.01))
collar.modifiers.new("thick", "SOLIDIFY").thickness = 0.014
collar["bone"] = "chest"

# ---- the head: a round forehead, full cheeks, a small chin
r = 0.175
HC = g(0, 0.735, 0.03)
head, hp = sculpt_head(col, HC, M["skin"], [
    ball((0, 0.012, 0.035), (0.166, 0.166, 0.158)),
    ball((0, -0.03, -0.07), (0.122, 0.118, 0.094), 0.05),
    *both(ball, (0.078, -0.082, -0.062), (0.052, 0.05, 0.046), 0.045),
    ball((0, -0.098, -0.137), (0.036, 0.034, 0.026), 0.05),
    stick((0, -0.146, 0.0), (0, -0.166, -0.036), 0.008, 0.0135, 0.028),
], subs=both(ball, (0.063, -0.15, 0.012), (0.047, 0.036, 0.055), 0.018), budget=1250, hidden=lambda x, y, z: y > 0.05 and z > -0.09 or z > 0.13)
for s in (-1, 1):
    eye(s, (0.063, -0.112, 0.012), 0.05, (0.9, 0.78, 1.14), HC, col, M, M["iris"], open_=(0.8, 0.72, 0.62), yaw=0.3,
        look=(-0.08, 0.0), size=0.58, pupil=0.6, lash=0.17, glint=0.19, tip=0.22, soft=True)
    skin_disc("cheek", s * 0.1, -0.058, 0.022, 0.014, M["cheek"], HC, col)
    skin_patch("brow", [(s * 0.034, 0.088), (s * 0.066, 0.094), (s * 0.1, 0.076)], [(s * 0.034, 0.079), (s * 0.066, 0.084), (s * 0.1, 0.073)], M["hair"], HC, col, lift=0.003, n=7, rows=3, puff=0.004)
# an open smile: the mouth, the teeth, the tongue
skin_patch("mouth", [(-0.043, -0.074), (0, -0.082), (0.043, -0.074)], [(-0.043, -0.075), (-0.026, -0.103), (0, -0.112), (0.026, -0.103), (0.043, -0.075)], M["mouth"], HC, col, lift=0.003, n=11, rows=4)
skin_patch("teeth", [(-0.036, -0.077), (0, -0.0835), (0.036, -0.077)], [(-0.034, -0.082), (0, -0.0925), (0.034, -0.082)], M["white"], HC, col, lift=0.0055, n=9, rows=3)
skin_patch("tongue", [(-0.018, -0.105), (0, -0.099), (0.018, -0.105)], [(-0.018, -0.106), (0, -0.1105), (0.018, -0.106)], M["tongue"], HC, col, lift=0.0055, n=7, rows=3)
# the fringe, swept to one side in pointed locks
locks = [(-64, -6), (-54, 14), (-46, 27), (-32, 25), (-20, 36), (-8, 33), (8, 27), (18, 37), (32, 28), (46, 24), (54, 12), (64, -6)]
head_shell("fringe", M["hair"], HC, col, -64, 64, lambda a: float(np.interp(a, *zip(*locks))), lambda a: 66, 0.013, na=31, ne=5, fade=0.3)

# the open-face helmet: the face cut out along a clean curve, stripes, a dark padded rim
R = r * 1.16
helm, rim = opening_shell("helmet", M["helmet"], HC, col, R + 0.012, (1, 1.02, 1.03), (0, -1, -0.16),
                          lambda a: 0.86 - 0.02 * math.sin(a) if math.sin(a) > 0 else 0.86 + 0.24 * math.sin(a) ** 2, -0.118, off=(0, 0.014, 0.012), rows=7, seg=30)
cuts(helm, xs=(-0.062, -0.045, -0.028, 0.028, 0.045, 0.062), where=lambda x, y, z: abs(x) < 0.12)
helm.data.materials.append(M["suit"])
helm.data.materials.append(M["navy"])
for p in helm.data.polygons:
    x = abs(p.center.x)
    if p.center.z > -0.02 or p.center.y > 0:
        p.material_index = 1 if x < 0.028 else 2 if 0.045 < x < 0.062 else 0
ring_ = [p for p in rim if p.z > -0.125]
k0 = next(i for i, p in enumerate(rim) if p.z > -0.125 and rim[i - 1].z <= -0.125)
ring_ = [rim[(k0 + i) % len(rim)] for i in range(len(ring_))]


def pad(bm):
    """The padding along the opening"""
    np_ = eco(6, 4)
    rows = []
    for i, p in enumerate(ring_):
        t = (ring_[min(i + 1, len(ring_) - 1)] - ring_[max(i - 1, 0)]).normalized()
        n = (p - Vector((0, 0.014, 0.012))).normalized()
        b = t.cross(n).normalized()
        rows.append([bm.verts.new(p + n * -0.004 + (n * math.cos(q) + b * math.sin(q)) * 0.0125) for q in (2 * math.pi * k / np_ for k in range(np_))])
    for u, w in zip(rows, rows[1:]):
        for k in range(np_):
            bm.faces.new((u[k], u[(k + 1) % np_], w[(k + 1) % np_], w[k]))
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


hp("pad", pad, M["pad"], (0, 0, 0))


def visor(bm):
    """The raised visor: a band over the brow, its corners rounded, down to its two screws"""
    rows = []
    nv, nw = eco(18, 10), 2 if ECO else 4
    for i in range(nw + 1):
        row = []
        for j in range(nv + 1):
            a = math.radians(-84 + 168 * j / nv)
            w = min(1, (1 - abs(a) / math.radians(84)) * 1.7 + 0.1) ** 0.7
            e = math.radians(52 - 26 * (abs(a) / 1.47) ** 2 + (i / nw - 0.5) * 40 * w)
            d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
            row.append(bm.verts.new(Vector((d.x, d.y * 1.02, d.z * 1.03)) * (R + 0.026) + Vector((0, 0.014, 0.012))))
        rows.append(row)
    for u, w in zip(rows, rows[1:]):
        for j in range(nv):
            bm.faces.new((u[j], u[j + 1], w[j + 1], w[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


v = hp("visor", visor, M["visor"], (0, 0, 0))
v.modifiers.new("thick", "SOLIDIFY").thickness = 0.01
for s in (-1, 1):
    hp("screw", cyl(0.02, 0.018, 0.014, 10), M["pad"], (s * (R * 0.92 + 0.018), 0.014, 0.092), rot=(0, s * 1.2, 0))

# pigtails out of the helmet's back, tied in yellow
for s in (-1, 1):
    P = {
        "a": (HC + Vector((s * 0.14, 0.1, -0.02)), 0.04, 0.04),
        "b": (HC + Vector((s * 0.2, 0.16, -0.08)), 0.045, 0.045),
        "c": (HC + Vector((s * 0.22, 0.18, -0.17)), 0.038, 0.038),
        "d": (HC + Vector((s * 0.21, 0.16, -0.25)), 0.015, 0.015),
    }
    pig = skin_body("pigtail", P, [("a", "b"), ("b", "c"), ("c", "d")], col, sub=1, decimate=1)
    pig.data.materials.append(M["hair"])
    pig["bone"] = "head"
    hp("tie", torus(0.035, 0.012, 12, 6), M["tie"], (s * 0.165, 0.125, -0.04), rot=(0.4, s * 0.9, 0))

finish(NAME, col, body, J, ready=True)
