"""
Punk Fox (medium): an orange fox, white chest and muzzle, a black leather jacket open in front
(a popped collar lined in red, steel spikes on the shoulders, a studded belt, a chain), purple
jeans, brown boots, dark paws; a black mohawk, round dark glasses, a cocky grin, big pointed
ears; a bushy tail out to the side of the seat, white at its tip (it sways).
"""
import math
from mathutils import Vector

ID, NAME = "punk-fox", "PunkFox"
col = fresh(NAME)
M = palette(ID, {
    "fur": "#f08028", "white": "#fbf4ea", "jacket": "#2a2832", "light": "#474454", "steel": "#c9d1da", "jeans": "#564590",
    "boot": "#54331f", "paw": "#2f2630", "mohawk": "#22202a", "shades": "#16141c", "nose": "#1a1418",
    "eye": "#1c1420", "inner": "#f3c9a8", "mouth": "#4a1c22", "red": "#d42a2a", "glint": "#8f93a6",
})
M["skin"] = M["fur"]
V, E, J = humanoid(w=1.06, h=1.06, belly=0.95, chest=1.05)
short_neck(V, J, 0.655, 0.068)

# ---- the body: lean, square shoulders
T = Torso([
    (-0.06, 0.0, 0.06, 0.055, 0.055), (-0.047, 0.0, 0.122, 0.104, 0.114), (0.01, 0.0, 0.156, 0.13, 0.138), (0.09, 0.0, 0.154, 0.13, 0.134),
    (0.18, 0.004, 0.13, 0.11, 0.11), (0.265, 0.008, 0.144, 0.118, 0.11), (0.375, 0.01, 0.17, 0.13, 0.118), (0.45, 0.004, 0.173, 0.119, 0.118),
    (0.508, 0.0, 0.145, 0.096, 0.103), (0.552, 0.004, 0.094, 0.076, 0.08), (0.595, 0.01, 0.069, 0.065, 0.067), (0.7, 0.02, 0.064, 0.062, 0.064),
], J)
YS = (-0.06, -0.047, -0.015, 0.03, 0.09, 0.135, 0.18, 0.225, 0.275, 0.325, 0.38, 0.425, 0.465, 0.505, 0.545, 0.585, 0.7)
half = lambda y: 0.036 + 0.2 * (y - 0.13)


# its colours: the white chest fur in the jacket's opening
def zone(x, y, z):
    if y > 0.565:
        return "white" if z > 0.03 else "fur"
    if y < 0.13:
        return "jeans"
    return "white" if z > 0 and abs(x) < half(y) else "jacket"


body = T.build(NAME, col, {"jacket": M["jacket"]}, lambda y, a: "jacket", YS)
cuts(body, planes=[((s * 0.036, 0, 0.13), (1, 0, -s * 0.2)) for s in (-1, 1)], where=lambda x, y, z: z > 0 and 0.13 < y < 0.57)
cuts(body, zs=(0.03,), where=lambda x, y, z: y > 0.56)
paint(body, {k: M[k] for k in ("jacket", "white", "jeans", "fur")}, zone)
torso_panel(T, "belt", M["boot"], col, 0, 360, 0.1, 0.138, 0.008, na=24, ny=3)
torso_panel(T, "hem", M["light"], col, 22, 338, 0.138, 0.182, 0.013, na=22, ny=4, edge=0.1)
mesh_obj("buckle", soft_box((0.05, 0.014, 0.036), 0.004), M["steel"], col, loc=T.at(0.119, 0, 0.012))["bone"] = "spine"
for s in (-1, 1):
    torso_strip(T, "zip", M["steel"], col, [(s * (half(y) + 0.003), y) for y in (0.15, 0.22, 0.29, 0.35)], 0.0055, 0.008)
    torso_strip(T, "lapel", M["light"], col, [(s * 0.1, 0.33), (s * 0.112, 0.375), (s * 0.122, 0.425), (s * 0.112, 0.475), (s * 0.09, 0.515)], 0.024, 0.014)
    torso_strip(T, "pocket", M["steel"], col, [(s * 0.105, 0.225), (s * 0.128, 0.275)], 0.0055, 0.006)


# the popped collar, lined in red
def collar(bm):
    bmesh.ops.create_cone(bm, cap_ends=False, segments=eco(22, 14), radius1=0.088, radius2=0.142, depth=0.125)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y < -0.07], context="FACES")
    for v in bm.verts:
        if v.co.z > 0:
            v.co.z += 0.02 * max(0, v.co.y / 0.14)


c = mesh_obj("collar", collar, M["jacket"], col, loc=g(0, 0.598, -0.004))
c.data.materials.append(M["red"])
so = c.modifiers.new("thick", "SOLIDIFY")
so.thickness, so.material_offset, so.material_offset_rim = 0.013, 1, 1
c["bone"] = "chest"

for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("jacket", "light", "fur")},
        [(-0.6, 0.047), (-0.2, 0.07), (0.1, 0.076), (0.5, 0.066), (1.0, 0.059), (1.55, 0.052), (1.72, 0.054), (1.726, 0.043), (1.9, 0.036), (2.1, 0.028)],
        ring_steps(1.58, 1.723, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 1.4, 1.9, 2.1)), lambda t, a: "jacket" if t < 1.58 else "light" if t < 1.723 else "fur")
    hand(s, J, col, M["paw"], k=1.02)
    leg(s, J, col, {k: M[k] for k in ("jeans", "fur", "boot", "light")},
        [(-0.5, 0.06), (0.0, 0.083), (0.5, 0.077), (1.0, 0.066), (1.246, 0.058), (1.254, 0.071), (1.36, 0.07), (1.366, 0.064), (1.8, 0.055), (2.05, 0.053)],
        ring_steps(0.8, 1.02, 1.25, 1.363, extra=(-0.5, -0.2, 0.1, 0.5, 1.7, 2.05)),
        lambda t, a: "boot" if t > 1.363 else "light" if t > 1.25 else "fur" if 0.8 < t < 1.02 and (a < 60 or a > 300) else "jeans")  # (worn through at the knees)
    shoe(s, J, col, M["boot"], M["nose"], k=1.12)
    sh = Vector((J["shoulder"].x * s, J["shoulder"].y, J["shoulder"].z))
    for i in range(3):  # the spikes on the shoulders
        for k in (-1, 1):
            sp = mesh_obj("spike", cyl(0.019, 0.0, 0.075, 6), M["steel"], col, loc=sh + Vector((s * (-0.056 + i * 0.045), k * 0.032, 0.1 - i * 0.021)))
            sp.rotation_mode = "QUATERNION"
            sp.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector((s * (0.25 + 0.3 * i), k * 0.25, 0.9)).normalized())
            sp["bone"] = "chest"
for i in range(7):  # the chain at the hip
    a = i / 6
    mesh_obj("link", torus(0.012, 0.004, 8, 4), M["steel"], col, loc=T.at(0.105 - math.sin(a * math.pi) * 0.05, 36 + 60 * a, 0.02), rot=(0, (i % 2) * math.pi / 2, 0.6))["bone"] = "spine"

# the tail, from under the seat out to the right, curling up; white tip
spine = [g(0.03, 0.14, -0.08), g(0.2, 0.14, -0.3), g(0.36, 0.2, -0.36), g(0.48, 0.32, -0.34)]
tail = chain_tube("tail", spine, [0.045, 0.092, 0.092, 0.024], col, [M["fur"], M["white"]], tip=0.72)

# ---- the head: a fox face, a slim muzzle, ruffled cheeks
r = 0.17
HC = g(0, 0.778, 0.03)
head, hp = sculpt_head(col, HC, M["fur"], [
    ball((0, 0.015, 0.035), (0.156, 0.156, 0.14)),
    ball((0, -0.01, -0.05), (0.13, 0.12, 0.09), 0.05),
    *both(ball, (0.102, -0.035, -0.05), (0.056, 0.055, 0.045), 0.04),
    stick((0, -0.1, -0.04), (0, -0.218, -0.056), 0.062, 0.032, 0.045),
    ball((0, -0.125, -0.092), (0.046, 0.075, 0.03), 0.03),
], budget=1050)
cuts(head, ys=(-0.052,), where=lambda x, y, z: z > -0.02 and -0.12 < y < 0.0)
cuts(head, zs=(0.0,), where=lambda x, y, z: y < -0.05)
shaped_normals(head, SHAPE)
head.data.materials.append(M["white"])
for p in head.data.polygons:  # white cheeks, muzzle and jaw
    p.use_smooth = True
    if p.center.z < -0.052 and p.center.y < 0:
        p.material_index = 1
for s in (-1, 1):  # the ruffled cheeks
    for k, (x, z, m) in enumerate(((0.148, -0.034, "fur"), (0.143, -0.066, "white"), (0.118, -0.094, "white"))):
        t_ = hp("tuft", cyl(0.046, 0.0, 0.105, 6), M[m], (s * x, -0.018, z), scale=(1, 0.6, 1))
        t_.rotation_mode = "QUATERNION"
        t_.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector((s, 0.1, -0.15 - 0.4 * k)).normalized())
hp("nose", sphere(0.025, 10, 8), M["nose"], (0, -0.244, -0.042), scale=(1.15, 0.85, 0.85))
# a cocky grin, all on its left
skin_patch("mouth", [(-0.03, -0.07), (0.02, -0.074), (0.062, -0.056)], [(-0.026, -0.076), (0.022, -0.098), (0.066, -0.066)], M["mouth"], HC, col, lift=0.003, n=9, rows=4)
skin_patch("teeth", [(-0.02, -0.074), (0.022, -0.078), (0.058, -0.0605)], [(-0.018, -0.077), (0.023, -0.091), (0.06, -0.066)], M["white"], HC, col, lift=0.006, n=9, rows=3)
# the round dark glasses, their glints, the stern brows
FACE = on_skin(0.06, 0.03, 0).y - 0.013
for s in (-1, 1):
    for name, build, m, dy in (("lens", cyl(0.044, 0.044, 0.012, 18), "shades", 0), ("rim", torus(0.044, 0.006, 18, 5), "steel", -0.002)):
        o = hp(name, build, M[m], (s * 0.06, FACE + dy, 0.026))
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector((s * 0.25, -1, 0)).normalized())
    for k, w in ((0, 0.006), (0.014, 0.0035)):
        hp("glint", soft_box((w, 0.003, 0.05), 0.001), M["glint"], (s * 0.06 - 0.01 + k, FACE - 0.0085 + s * (k - 0.01) * 0.25, 0.028), rot=(0, 0.6, s * 0.25))
    a, b = Vector((s * 0.1, FACE + 0.012, 0.034)), Vector((s * 0.172, -0.012, 0.04))
    o = hp("arm", cyl(0.0055, 0.0055, (b - a).length, 5), M["steel"], tuple((a + b) / 2))
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
    skin_patch("brow", [(s * 0.014, 0.066), (s * 0.06, 0.096), (s * 0.108, 0.098)], [(s * 0.018, 0.052), (s * 0.06, 0.078), (s * 0.112, 0.09)], M["mohawk"], HC, col, lift=0.004, n=8, rows=3, puff=0.007)
hp("bridge", cyl(0.0055, 0.0055, 0.034, 5), M["steel"], (0, FACE - 0.006, 0.036), rot=(0, math.pi / 2, 0))
# the ears: tall and pointed, pale inside
for s, n in ((-1, "R"), (1, "L")):
    base = HC + Vector((s * 0.102, 0.02, 0.12))
    e1 = mesh_obj("ear", cyl(0.07, 0.0, 0.235, 10), M["fur"], col, loc=base + Vector((0, 0, 0.055)), rot=(0.1, s * 0.33, 0), scale=(1, 0.5, 1))
    e2 = mesh_obj("earIn", cyl(0.046, 0.0, 0.165, 8), M["inner"], col, loc=base + Vector((s * 0.004, -0.0215, 0.05)), rot=(0.02, s * 0.33, 0), scale=(1, 0.3, 1))
    e1["bone"] = e2["bone"] = "ear." + n
# the mohawk: a row of black spikes from the brow to the nape
for i in range(7):
    a = math.radians(52 + i * 21)  # from the brow, over the top, to the nape
    d = Vector((0, -math.cos(a), math.sin(a)))
    pos = Vector(SHAPE.radial([tuple(d)])[0])
    o = hp("spike", cyl(0.047, 0.0, 0.17 - abs(i - 2) * 0.014, 6), M["mohawk"], tuple(pos + d * 0.05), scale=(0.5, 1, 1))
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((d + Vector((0, 0.35, 0.1))).normalized())

ears = []
for s, n in ((-1, "R"), (1, "L")):
    b0 = HC + Vector((s * 0.11, 0.02, 0.12))
    ears.append(("ear." + n, b0, b0 + Vector((s * 0.06, 0, 0.2)), "head", False))
finish(NAME, col, body, J, extra=chain_bones(spine, parent="spine") + ears, ready=True)
