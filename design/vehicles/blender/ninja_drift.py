"""
Ninja Drift (light): a navy gi crossed in front, a harness edged in red, a red sash, wrapped
forearms and shins, dark gloves; a hood and a mask (only the fierce eyes show), a red headband
whose two tails fly back; a sword across the back.
"""
import math
from mathutils import Vector

ID, NAME = "ninja-drift", "NinjaDrift"
col = fresh(NAME)
M = palette(ID, {
    "gi": "#2a3154", "lapel": "#435086", "red": "#d42a2a", "wraps": "#d3d6de", "wrapsDark": "#a9afbe", "glove": "#191b26",
    "hood": "#222845", "skin": "#f6c9a2", "steel": "#c9d1da", "wood": "#5a2a1a", "eye": "#1c1420", "white": "#ffffff", "iris": "#6e4020",
})
V, E, J = humanoid(w=0.93, h=1.0, belly=0.92, chest=1.0)
short_neck(V, J, 0.6, 0.066)

# ---- the body: light and lean, a loose gi
T = Torso([
    (-0.058, 0.0, 0.05, 0.05, 0.05), (-0.045, 0.0, 0.114, 0.098, 0.108), (0.01, 0.0, 0.148, 0.122, 0.132), (0.085, 0.0, 0.147, 0.122, 0.13),
    (0.175, 0.004, 0.122, 0.102, 0.104), (0.25, 0.008, 0.134, 0.112, 0.106), (0.35, 0.01, 0.151, 0.122, 0.112), (0.42, 0.004, 0.152, 0.112, 0.112),
    (0.475, 0.0, 0.13, 0.09, 0.097), (0.52, 0.004, 0.086, 0.07, 0.074), (0.56, 0.01, 0.066, 0.062, 0.064), (0.64, 0.02, 0.062, 0.06, 0.062),
], J)
YS = (-0.058, -0.045, -0.015, 0.03, 0.085, 0.135, 0.175, 0.22, 0.27, 0.32, 0.37, 0.415, 0.455, 0.49, 0.53, 0.57, 0.64)

# its colours: the crossed lapels, the harness, the sash
body = T.build(NAME, col, {k: M[k] for k in ("gi", "hood")}, lambda y, a: "hood" if y > 0.53 else "gi", YS)
for s, lift in ((1, 0.007), (-1, 0.011)):
    torso_strip(T, "lapel", M["lapel"], col, [(s * 0.062, 0.525), (s * 0.052, 0.48), (s * 0.026, 0.415), (-s * 0.006, 0.34), (-s * 0.036, 0.27), (-s * 0.058, 0.2)], 0.019, lift)
for s in (-1, 1):
    for back in (False, True):
        path = [(s * 0.1, 0.19), (s * 0.108, 0.26), (s * 0.108, 0.33), (s * 0.1, 0.4), (s * 0.088, 0.455), (s * 0.078, 0.49)]
        torso_strip(T, "strapEdge", M["red"], col, path, 0.0205, 0.009, back)
        torso_strip(T, "strap", M["lapel"], col, path, 0.0145, 0.0125, back)
    torso_strip(T, "strapBuckle", M["steel"], col, [(s * 0.1055, 0.352), (s * 0.103, 0.376)], 0.02, 0.017)
torso_panel(T, "sash", M["red"], col, 0, 360, 0.142, 0.208, 0.012, na=24, ny=4)
at_ = T.at(0.175, 62, 0.014)
pad("knot", M["red"], col, at_, (0.03, 0.028, 0.032), "spine")
for k in (0, 1):
    mesh_obj("sashTail", soft_box((0.036, 0.014, 0.12), 0.005), M["red"], col, loc=at_ + Vector((0.014 + k * 0.024, 0.008 + k * 0.016, -0.066 + k * 0.01)), rot=(0.12, -0.25 - k * 0.3, 0.6))["bone"] = "spine"
# the sword across the back: sheath, guard, wrapped grip, pommel
sw = Vector((0, 0.155, 0.36))  # its middle, behind the shoulders (Blender coords)
ax = Vector((-0.55, 0, 0.83)).normalized()  # rising to the right shoulder
q = Vector((0, 0, 1)).rotation_difference(ax)
for name, build, mat, off in (
    ("sheath", cyl(0.028, 0.022, 0.52, 8), "wood", -0.06),
    ("guard", cyl(0.05, 0.05, 0.014, 10), "steel", 0.21),
    ("grip", cyl(0.02, 0.02, 0.13, 6), "glove", 0.28),
    ("pommel", sphere(0.025, 8, 6), "steel", 0.35),
):
    o = mesh_obj(name, build, M[mat], col, loc=sw + ax * off)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = q
    o["bone"] = "chest"


for s in (-1, 1):
    # loose sleeves, wrapped forearms
    turns = [1.12 + 0.095 * k for k in range(8)]
    arm(s, J, col, {k: M[k] for k in ("gi", "wraps", "wrapsDark", "glove")},
        [(-0.6, 0.045), (-0.2, 0.067), (0.1, 0.072), (0.5, 0.066), (0.85, 0.066), (1.116, 0.068), (1.124, 0.047), (1.5, 0.045), (1.88, 0.037), (2.1, 0.028)],
        sorted([-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.116, 1.124, 1.9, 2.1] + turns[1:]),
        lambda t, a: "gi" if t < 1.12 else "glove" if t > 1.88 else "wrapsDark" if sum(t > u for u in turns) % 2 == 0 else "wraps")
    hand(s, J, col, M["glove"], k=0.95)
    loops = [1.05 + 0.115 * k for k in range(9)]
    leg(s, J, col, {k: M[k] for k in ("gi", "wraps", "wrapsDark")},
        [(-0.5, 0.06), (0.0, 0.083), (0.5, 0.082), (0.85, 0.079), (1.046, 0.075), (1.054, 0.055), (1.5, 0.051), (2.05, 0.045)],
        sorted([-0.5, -0.2, 0.1, 0.5, 0.85, 1.046, 1.054, 2.05] + loops[1:]),
        lambda t, a: "gi" if t < 1.05 else "wrapsDark" if sum(t > u for u in loops) % 2 == 0 else "wraps")
    shoe(s, J, col, M["glove"], M["lapel"], k=1.0)

# ---- the head: fierce eyes in the slit of the hood
r = 0.17
HC = g(0, 0.742, 0.025)
head, hp = sculpt_head(col, HC, M["skin"], [
    ball((0, 0.012, 0.035), (0.156, 0.16, 0.15)),
    ball((0, -0.026, -0.062), (0.112, 0.116, 0.096), 0.05),
    *both(ball, (0.074, -0.08, -0.05), (0.044, 0.046, 0.04), 0.045),
    ball((0, -0.098, -0.136), (0.036, 0.034, 0.026), 0.05),
    stick((0, -0.142, 0.006), (0, -0.17, -0.036), 0.009, 0.0155, 0.028),
], subs=both(ball, (0.061, -0.15, 0.016), (0.045, 0.034, 0.048), 0.018), budget=1000, hidden=lambda x, y, z: z > 0.105 or z < -0.07 or y > 0.02)
for s in (-1, 1):
    eye(s, (0.061, -0.11, 0.014), 0.048, (0.96, 0.78, 1.06), HC, col, M, M["iris"], open_=(0.88, 0.68, 0.6), slant=(0.42, 0.42), yaw=0.3,
        look=(-0.08, 0.0), size=0.58, pupil=0.55, lash=0.17, glint=0.18, tip=0.14, soft=True)
    skin_patch("brow", [(s * 0.016, 0.052), (s * 0.05, 0.075), (s * 0.088, 0.095), (s * 0.12, 0.09)], [(s * 0.019, 0.034), (s * 0.052, 0.054), (s * 0.088, 0.074), (s * 0.122, 0.083)], M["eye"], HC, col, lift=0.003, n=9, rows=3, puff=0.006)
# the hood and the mask, one over the other on the temples
side_ = lambda a: smooth(50, 62, min(a, 360 - a))
head_shell("mask", M["hood"], HC, col, 0, 360, lambda a: -78, lambda a: -11 + 6 * math.exp(-(min(a, 360 - a) / 14) ** 2) + 34 * side_(a), 0.014, na=36, ne=7, fade=0.1)
head_shell("hood", M["hood"], HC, col, 0, 360, lambda a: 33 - 28 * side_(a), lambda a: 88, 0.017, na=32, ne=6, fade=0.1)
# the headband round the brow, its two tails flying back (they flap)
head_shell("band", M["red"], HC, col, 0, 360, lambda a: 29 - 5 * (1 - math.cos(math.radians(a))), lambda a: 44 - 5 * (1 - math.cos(math.radians(a))), 0.029, na=32, ne=3, fade=0.2)
hp("bandKnot", sphere(0.03, 10, 7), M["red"], (0, 0.2, 0.09))
spine = [HC + Vector((0, 0.2, 0.09)), HC + Vector((0.02, 0.31, 0.07)), HC + Vector((0.04, 0.42, 0.06)), HC + Vector((0.05, 0.53, 0.075))]
tails = chain_strip("bandTails", spine, [0.05, 0.048, 0.045, 0.04], col, mats=[M["red"]], nu=4, thick=0.012, hem=False)

finish(NAME, col, body, J, extra=chain_bones(spine, parent="head"), ready=True)
