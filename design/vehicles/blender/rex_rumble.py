"""
Rex Rumble (heavy): a green dinosaur in an orange racing suit with white shoulders and stripes,
clawed hands, dark boots, a pale throat; a long snout full of teeth, small fierce eyes under
heavy brows; a full orange helmet striped white, a dark peak jutting out over the eyes; a thick
tail out behind the seat, curling to the side (it sways).
"""
import math
from mathutils import Vector

ID, NAME = "rex-rumble", "RexRumble"
col = fresh(NAME)
M = palette(ID, {
    "suit": "#f07a1a", "white": "#fff6ec", "scales": "#5fae36", "belly": "#d8d890", "boot": "#34323c",
    "helmet": "#f07a1a", "visor": "#3a4a5a", "tooth": "#fbfaf2", "eye": "#1c1420", "mouth": "#4a1c1e",
    "nostril": "#1e2a14", "ridge": "#2f6e22", "iris": "#6a4a12",
})
M["skin"] = M["scales"]
V, E, J = humanoid(w=1.22, h=1.08, belly=1.12, chest=1.08)
short_neck(V, J, 0.69, 0.1)

# ---- the body: heavy, a round belly
T = Torso([
    (-0.062, 0.0, 0.075, 0.068, 0.068), (-0.048, 0.0, 0.148, 0.125, 0.135), (0.01, 0.0, 0.188, 0.155, 0.162), (0.095, 0.0, 0.192, 0.168, 0.16),
    (0.2, 0.006, 0.19, 0.178, 0.142), (0.3, 0.01, 0.19, 0.17, 0.136), (0.4, 0.01, 0.196, 0.155, 0.138), (0.47, 0.004, 0.196, 0.14, 0.134),
    (0.53, 0.0, 0.164, 0.112, 0.118), (0.575, 0.004, 0.124, 0.1, 0.104), (0.62, 0.01, 0.104, 0.098, 0.102), (0.74, 0.02, 0.1, 0.096, 0.1),
], J)
YS = (-0.062, -0.048, -0.015, 0.035, 0.095, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.445, 0.49, 0.53, 0.57, 0.61, 0.74)

# its colours
body = T.build(NAME, col, {k: M[k] for k in ("suit", "scales", "belly")}, lambda y, a: "suit" if y < 0.6 else "belly" if a < 70 or a > 290 else "scales", YS)
for s in (-1, 1):
    torso_strip(T, "stripe", M["white"], col, [(s * 0.034, y) for y in (0.2, 0.28, 0.36, 0.44, 0.5, 0.545)], 0.014, 0.005)
torso_strip(T, "zip", M["visor"], col, [(0, y) for y in (0.2, 0.28, 0.36, 0.44, 0.5, 0.56)], 0.006, 0.005)
torso_panel(T, "belt", M["white"], col, 0, 360, 0.155, 0.205, 0.01, na=26, ny=4)
mesh_obj("buckle", soft_box((0.066, 0.016, 0.044), 0.005), M["visor"], col, loc=T.at(0.18, 0, 0.012))["bone"] = "spine"
turned("collar", [(0.115, -0.04), (0.136, -0.035), (0.13, 0.012), (0.122, 0.018), (0.108, 0.0)], M["suit"], col, g(0, 0.595, 0.008), "chest", seg=20)
for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("suit", "white", "scales")},
        [(-0.6, 0.055), (-0.2, 0.084), (0.1, 0.09), (0.5, 0.079), (1.0, 0.07), (1.6, 0.06), (1.75, 0.062), (1.756, 0.048), (1.9, 0.042), (2.1, 0.034)],
        ring_steps(0.32, 1.6, 1.753, extra=(-0.6, -0.3, -0.1, 0.1, 0.6, 0.85, 1.0, 1.15, 1.4, 1.9, 2.1)),
        lambda t, a: "white" if 1.6 < t < 1.753 or (t < 0.32 and (a < 72 or a > 288)) else "suit" if t < 1.6 else "scales")
    hand(s, J, col, M["scales"], k=1.18, tips=M["tooth"])
    leg(s, J, col, {k: M[k] for k in ("suit", "white", "boot")},
        [(-0.5, 0.072), (0.0, 0.097), (0.5, 0.09), (1.0, 0.076), (1.196, 0.069), (1.204, 0.081), (1.32, 0.08), (1.326, 0.074), (1.8, 0.064), (2.05, 0.06)],
        ring_steps(1.2, 1.323, extra=(-0.5, -0.2, 0.1, 0.5, 0.85, 1.0, 1.7, 2.05)), lambda t, a: "suit" if t < 1.2 else "white" if t < 1.323 else "boot")
    shoe(s, J, col, M["boot"], M["white"], k=1.25)

# the tail, behind the seat, curling to the left
spine = [g(0, 0.14, -0.08), g(-0.04, 0.12, -0.3), g(-0.18, 0.14, -0.46), g(-0.36, 0.2, -0.5)]  # from inside the hips
tail = chain_tube("tail", spine, [0.12, 0.09, 0.06, 0.02], col, [M["scales"]])

# ---- the head: a long snout full of teeth
r = 0.185
HC = g(0, 0.8, 0.02)
JAW = -0.034, 0.17  # the mouth: z = JAW[0] + JAW[1] * y, a grin rising towards the cheeks
head, hp = sculpt_head(col, HC, M["scales"], [
    ball((0, 0.02, 0.04), (0.152, 0.158, 0.138)),
    ball((0, 0.0, -0.06), (0.128, 0.128, 0.1), 0.05),
    stick((0, -0.12, -0.028), (0, -0.236, -0.04), 0.086, 0.064, 0.045),
    ball((0, -0.15, -0.098), (0.08, 0.126, 0.042), 0.025),
    *both(ball, (0.03, -0.278, 0.0), (0.02, 0.022, 0.018), 0.02),
    *both(ball, (0.074, -0.112, 0.074), (0.052, 0.046, 0.026), 0.03),
], subs=both(ball, (0.08, -0.152, 0.036), (0.04, 0.03, 0.036), 0.016), budget=1300, hidden=lambda x, y, z: z > 0.125 or (y > 0.06 and z > -0.03))
cuts(head, planes=[((0, 0, JAW[0] + d), (0, -JAW[1], 1)) for d in (0, -0.013)], where=lambda x, y, z: z > 0.02 and y < 0.0)
cuts(head, zs=(0.02, 0.085), where=lambda x, y, z: y < -0.03)
shaped_normals(head, SHAPE)
for m in ("belly", "mouth"):
    head.data.materials.append(M[m])
for p in head.data.polygons:
    p.use_smooth = True
    d = p.center.z - JAW[0] - JAW[1] * p.center.y
    if d < 0 and p.center.y < -0.02:
        p.material_index = 2 if d > -0.013 and p.center.y < -0.085 else 1 if d < -0.013 else 0


def beside(y, z):
    """The skin's x at (y, z), on its left"""
    x = np.linspace(0.2, 0.0, 120)
    d = SHAPE.dist(np.stack([x, np.full(120, y), np.full(120, z)], axis=1))
    return float(x[int(np.argmax(d < 0))])


rim = lambda y: JAW[0] + JAW[1] * y
for s in (-1, 1):
    hp("nostril", sphere(0.011, 8, 6), M["nostril"], (s * 0.03, -0.299, 0.003), scale=(1, 0.5, 0.75))
    for i, y in enumerate((-0.11, -0.146, -0.182, -0.216, -0.248, -0.274)):  # the teeth, from the upper jaw
        hp("tooth", cyl(0.0115, 0.0, 0.03, 5), M["tooth"], (s * (beside(y, rim(y)) - 0.001), y, rim(y) - 0.011), rot=(math.pi, 0, 0))
    hp("tooth", cyl(0.0105, 0.0, 0.027, 5), M["tooth"], (s * 0.018, on_skin(0.018, rim(-0.3), 0).y + 0.001, rim(-0.3) - 0.01), rot=(math.pi, 0, 0))
# the eyes, under heavy brows
for s in (-1, 1):
    eye(s, (0.076, -0.108, 0.036), 0.046, (0.94, 0.86, 1.02), HC, col, M, M["iris"], open_=(0.88, 0.7, 0.62), slant=(0.4, 0.42), yaw=0.42,
        look=(-0.14, 0.0), size=0.52, pupil=0.6, lash=0.13, glint=0.18)
    skin_patch("ridge", [(s * 0.024, 0.066), (s * 0.075, 0.098), (s * 0.125, 0.1)], [(s * 0.03, 0.044), (s * 0.078, 0.07), (s * 0.13, 0.078)], M["ridge"], HC, col, lift=0.004, n=8, rows=4, puff=0.011)
# the helmet: a full rounded shell down to the jaw, open over the face, white stripes, a peak
helm, _ = opening_shell("helmet", M["helmet"], HC, col, 0.196, (0.98, 1.04, 1.02), (0, -1, -0.22),
                        lambda a: 0.94 - 0.04 * math.sin(a) if math.sin(a) > 0 else 0.94 + 0.3 * math.sin(a) ** 2, -0.1, off=(0, 0.026, 0.018), rows=7, seg=30)
cuts(helm, xs=(-0.066, -0.04, -0.013, 0.013, 0.04, 0.066), where=lambda x, y, z: abs(x) < 0.12)
cuts(helm, ys=(0.05,), where=lambda x, y, z: abs(x) < 0.07)
helm.data.materials.append(M["white"])
for p in helm.data.polygons:
    p.use_smooth = True
    if p.center.z > 0.05 and (abs(p.center.x) < 0.013 or 0.04 < abs(p.center.x) < 0.066):
        p.material_index = 1
helm.modifiers.new("thick", "SOLIDIFY").thickness = 0.012


def peak(bm):
    """A curved brim round the helmet's front edge, drooping a little"""
    R0, R1, n = 0.19, 0.275, eco(12, 8)
    rows = []
    for R, dz in ((R0, 0.0), (R1, -0.025)):
        rows.append([bm.verts.new((math.sin(a) * R * (1.02 if R == R0 else 0.9), -math.cos(a) * R, dz))
                     for a in (math.radians(-62 + 124 * i / n) for i in range(n + 1))])
    for i in range(n):
        bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))


vz = hp("visor", peak, M["visor"], (0, 0.026, 0.14), rot=(0.05, 0, 0))
vz.modifiers.new("thick", "SOLIDIFY").thickness = 0.016
for s in (-1, 1):
    hp("rivet", cyl(0.024, 0.024, 0.02, 10), M["visor"], (s * 0.178, -0.05, 0.128), rot=(0, math.pi / 2, 0))

finish(NAME, col, body, J, extra=chain_bones(spine, parent="spine"), ready=True)
