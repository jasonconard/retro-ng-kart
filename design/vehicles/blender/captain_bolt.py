"""
Captain Bolt (heavy): a big friendly robot. Blue shiny armour, grey ringed joints, striped
shoulder balls (red and white), a dark chest panel with green lights and a yellow bolt, grey
mitts and boots; a drum head with a yellow band and two shiny eyes, chrome ear bolts, a
grinning speaker, an antenna with a green light.
"""
import math
from mathutils import Vector

ID, NAME = "captain-bolt", "CaptainBolt"
col = fresh(NAME)
M = palette(ID, {
    "body": "#2a7ad8", "joint": "#8a94a2", "panel": "#1c2a40", "light": "#40f0a0", "chrome": "#d0d6de",
    "visor": "#f6c62a", "bolt": "#f6c62a", "eye": "#1a2232", "white": "#ffffff", "dark": "#1a2232",
    "iris": "#4f8fd0", "red": "#e03a30",
}, metals=("body", "joint", "chrome"))
V, E, J = humanoid(w=1.25, h=1.1, belly=1.05, chest=1.15)
short_neck(V, J, 0.675, 0.08)

# ---- the body: a barrel chest on a ringed waist, square hips
T = Torso([
    (-0.06, 0.0, 0.08, 0.07, 0.07), (-0.045, 0.0, 0.15, 0.122, 0.132), (0.02, 0.0, 0.176, 0.142, 0.148), (0.11, 0.0, 0.172, 0.138, 0.143),
    (0.155, 0.0, 0.15, 0.121, 0.124), (0.185, 0.0, 0.143, 0.116, 0.118), (0.215, 0.002, 0.15, 0.121, 0.12), (0.25, 0.004, 0.176, 0.14, 0.13), (0.34, 0.008, 0.203, 0.16, 0.14),
    (0.46, 0.006, 0.21, 0.152, 0.14), (0.54, 0.0, 0.176, 0.115, 0.12), (0.585, 0.0, 0.112, 0.09, 0.094), (0.62, 0.01, 0.088, 0.08, 0.08), (0.7, 0.02, 0.078, 0.072, 0.072),
], J, power=2.9)
body = T.build(NAME, col, {k: M[k] for k in ("body", "joint")}, lambda y, a: "joint" if y > 0.6 or 0.15 < y < 0.222 else "body",
               (-0.06, -0.045, -0.01, 0.035, 0.11, 0.15, 0.17, 0.185, 0.2, 0.222, 0.25, 0.29, 0.34, 0.4, 0.45, 0.495, 0.54, 0.575, 0.6, 0.64, 0.7))
# the chest panel in its chrome frame, its lights, the bolt; the vents in the back
torso_panel(T, "frame", M["chrome"], col, -39, 39, 0.285, 0.515, 0.008, na=8, ny=6, edge=0.08)
torso_panel(T, "panel", M["panel"], col, -34, 34, 0.302, 0.498, 0.014, na=8, ny=6, edge=0.08)
for a in (-18, 0, 18):
    pad("lamp", M["light"], col, T.at(0.468, a, 0.014), (0.016, 0.016, 0.016), "chest", seg=8)
torso_patch(T, "badge", M["bolt"], col, BOLT, 0, 0.378, lift=0.0175, size=1.35)
for k in range(3):
    torso_panel(T, "vent", M["panel"], col, 152 + 3 * k, 208 - 3 * k, 0.43 - 0.045 * k, 0.455 - 0.045 * k, 0.006, na=5, ny=3)
turned("collar", [(0.095, -0.03), (0.128, -0.026), (0.136, 0.0), (0.13, 0.034), (0.112, 0.04), (0.1, 0.02)], M["body"], col, g(0, 0.603, 0.012), "chest", seg=16)


def shoulder_ball(s):
    """A shoulder: a ball ringed with a red stripe edged in white"""
    marks = (0, 22, 45, 64, 74, 106, 116, 138, 160, 180)
    keys = ("body", "body", "body", "white", "red", "white", "body", "body", "body")
    prof = [(0.106 * math.sin(math.radians(a)), -0.106 * math.cos(math.radians(a))) for a in marks]
    turned("shoulderBall", prof, {k: M[k] for k in ("body", "white", "red")}, col, Vector((J["shoulder"].x * s + s * 0.012, J["shoulder"].y, J["shoulder"].z + 0.014)),
           "upperarm.L" if s > 0 else "upperarm.R", key=lambda i: keys[i], seg=16, rot=(0, s * 1.25, 0))


for s in (-1, 1):
    shoulder_ball(s)

    # the arms: a ringed elbow between two blue shells, big mitts
    def sleeve(t, a):
        return "joint" if 0.7 < t < 1.2 or t > 1.86 else "chrome" if t > 1.76 else "body"
    ribs = [0.76 + 0.075 * k for k in range(6)]
    arm(s, J, col, {k: M[k] for k in ("body", "joint", "chrome")},
        [(-0.6, 0.05), (-0.2, 0.07), (0.1, 0.07), (0.696, 0.066), (0.704, 0.046)] + [(t, 0.057 if k % 2 else 0.045) for k, t in enumerate(ribs)] +
        [(1.196, 0.05), (1.204, 0.064), (1.4, 0.072), (1.75, 0.07), (1.756, 0.076), (1.86, 0.074), (1.868, 0.045), (2.1, 0.04)],
        ring_steps(0.7, 1.2, 1.76, 1.86, extra=[-0.6, -0.2, 0.1, 0.4, 1.45, 2.1] + ribs), sleeve)
    hand(s, J, col, M["joint"], k=1.2)

    # the legs: the same knees, a yellow cap, heavy boots
    def trouser(t, a):
        return "joint" if 0.72 < t < 1.24 else "body"
    ribs = [0.78 + 0.08 * k for k in range(6)]
    leg(s, J, col, {k: M[k] for k in ("body", "joint")},
        [(-0.5, 0.07), (0.0, 0.094), (0.5, 0.092), (0.716, 0.086), (0.724, 0.062)] + [(t, 0.07 if k % 2 else 0.06) for k, t in enumerate(ribs)] + [(1.236, 0.06), (1.244, 0.076), (1.8, 0.07), (2.05, 0.06)],
        ring_steps(0.72, 1.24, extra=[-0.5, -0.2, 0.1, 0.5, 1.6, 2.05] + ribs), trouser)
    k0 = J["knee"]
    pad("kneeCap", M["bolt"], col, Vector((k0.x * s, k0.y - 0.024, k0.z + 0.048)), (0.042, 0.046, 0.034), "shin.L" if s > 0 else "shin.R", rot=(0.45, 0, 0))
    shoe(s, J, col, M["joint"], M["dark"], k=1.25, cap=M["chrome"])

# ---- the head: a drum, its yellow band, the eyes, a speaker for a grin, bolts, antenna
r = 0.19
HC = g(0, 0.825, 0.03)
DRUM = [(0.0, -0.15), (0.12, -0.15), (0.152, -0.145), (0.166, -0.128), (0.17, -0.1), (0.17, -0.036), (0.177, -0.032), (0.177, 0.07), (0.17, 0.074), (0.17, 0.112), (0.166, 0.134), (0.152, 0.148), (0.12, 0.154), (0.0, 0.158)]
head = turned("head", DRUM, {k: M[k] for k in ("body", "visor")}, col, HC, "head", key=lambda i: "visor" if 5 <= i <= 7 else "body", seg=28)


def hp(name, build, mat, off, rot=(0, 0, 0), scale=(1, 1, 1)):
    o = mesh_obj(name, build, mat, col, loc=HC + Vector(off), rot=rot, scale=scale)
    o["bone"] = "head"
    return o


for s in (-1, 1):
    x = s * 0.062
    wrapped("eye", [oval(x, 0.018, 0.031, 0.042)], 0.18, M["eye"], HC, col)
    wrapped("iris", [oval(x, 0.002, 0.021, 0.02, 12)], 0.1815, M["iris"], HC, col)
    wrapped("pupil", [oval(x, 0.014, 0.017, 0.017, 12)], 0.183, M["eye"], HC, col)
    wrapped("glint", [oval(x + 0.01, 0.036, 0.0105, 0.013, 10), oval(x - 0.012, 0.002, 0.005, 0.006, 8)], 0.1845, M["white"], HC, col)
    turned("earBolt", [(0.0, 0.05), (0.02, 0.05), (0.026, 0.044), (0.027, 0.026), (0.042, 0.022), (0.046, 0.012), (0.046, -0.02)][::-1], M["chrome"], col, HC + Vector((s * 0.172, 0, 0.018)), "head", seg=12, rot=(0, s * math.pi / 2, 0))
# the grin: a dark grille, its bars
wrapped("grin", [[(-0.05, -0.066), (-0.017, -0.071), (-0.015, -0.116), (-0.032, -0.108)], [(-0.017, -0.071), (0.017, -0.071), (0.015, -0.116), (-0.015, -0.116)], [(0.017, -0.071), (0.05, -0.066), (0.032, -0.108), (0.015, -0.116)]], 0.173, M["dark"], HC, col)
wrapped("bars", [[(-w, z), (w, z), (w, z - 0.0045), (-w, z - 0.0045)] for z, w in ((-0.079, 0.036), (-0.09, 0.031), (-0.101, 0.026))], 0.1745, M["joint"], HC, col)
hp("antenna", cyl(0.0085, 0.0085, 0.12, 6), M["chrome"], (0, 0, 0.21))
turned("antennaFoot", [(0.036, 0.0), (0.034, 0.012), (0.016, 0.022), (0.0, 0.022)], M["chrome"], col, HC + Vector((0, 0, 0.154)), "head", seg=12)
hp("antennaBall", sphere(0.027, 12, 8, fine=not ECO), M["light"], (0, 0, 0.28))

finish(NAME, col, body, J, ready=True)
