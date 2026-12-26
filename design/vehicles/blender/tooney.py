"""
Tooney (light gabarit): a cream bunny, white belly, cartoon gloves, a red knitted scarf whose
tail flies back, aviator goggles on the brow, big brown eyes, buck teeth, long floppy ears.
"""
import math
from mathutils import Vector

ID, NAME = "tooney", "Tooney"
col = fresh(NAME)
M = palette(ID, {
    "fur": "#f4dfb6", "belly": "#fffaf0", "glove": "#ffffff", "pink": "#f4a2b8", "cheek": "#f7aebf",
    "knit": "#d8352a", "stripe": "#f6d36a", "leather": "#7a4a26", "steel": "#b7c0ca", "glass": "#6cc8ec",
    "eye": "#1c1420", "white": "#ffffff", "nose": "#e8788f", "mouth": "#a8303c", "iris": "#7a4524",
})
M["skin"] = M["fur"]
J = {
    "spine0": g(0, 0.1, 0), "spine1": g(0, 0.3, 0), "chest1": g(0, 0.44, 0.01),
    "head0": g(0, 0.46, 0.02), "head1": g(0, 0.8, 0.02),
    "shoulder": g(0.15, 0.355, 0.01), "elbow": g(0.19, 0.27, 0.13), "wrist": g(0.12, 0.29, 0.24), "hand": g(0.095, 0.3, 0.34),
    "hip": g(0.085, 0.07, 0.05), "knee": g(0.095, 0.08, 0.2), "ankle": g(0.1, 0.02, 0.29), "toe": g(0.105, -0.02, 0.47),
}

# ---- the body: a pear of fur, round thighs, long rabbit feet, gloved hands
T = Torso([
    (-0.052, 0.0, 0.05, 0.05, 0.05), (-0.04, 0.0, 0.11, 0.094, 0.106), (0.005, 0.0, 0.144, 0.122, 0.132), (0.07, 0.0, 0.153, 0.134, 0.137),
    (0.15, 0.006, 0.15, 0.141, 0.124), (0.23, 0.01, 0.14, 0.128, 0.113), (0.3, 0.006, 0.133, 0.11, 0.108), (0.345, 0.0, 0.122, 0.093, 0.1),
    (0.385, 0.0, 0.093, 0.079, 0.085), (0.425, 0.01, 0.07, 0.066, 0.068), (0.5, 0.02, 0.064, 0.062, 0.064),
], J)
YS = (-0.052, -0.04, -0.01, 0.03, 0.075, 0.12, 0.165, 0.21, 0.255, 0.295, 0.335, 0.37, 0.4, 0.43, 0.5)

# its colours: the white belly
body = T.build(NAME, col, {"fur": M["fur"]}, lambda y, a: "fur", YS)
oval_ = lambda a: math.sqrt(max(0.0, 1 - (a / 45) ** 2))
torso_panel(T, "belly", M["belly"], col, -45, 45, lambda a: 0.19 - 0.02 - 0.12 * oval_(a), lambda a: 0.19 + 0.02 + 0.13 * oval_(a), 0.007, na=10, ny=6, edge=0.08)
for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("fur", "glove")},
        [(-0.6, 0.038), (-0.2, 0.053), (0.1, 0.057), (0.5, 0.05), (1.0, 0.045), (1.616, 0.04), (1.624, 0.053), (1.7, 0.056), (1.8, 0.052), (1.806, 0.036), (2.1, 0.027)],
        ring_steps(1.62, 1.803, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 1.71, 2.1)), lambda t, a: "fur" if t < 1.62 else "glove")
    hand(s, J, col, M["glove"], k=1.0)
    leg(s, J, col, {"fur": M["fur"]}, [(-0.5, 0.062), (0.0, 0.086), (0.5, 0.083), (1.0, 0.067), (1.5, 0.055), (2.05, 0.05)], (-0.5, -0.2, 0.1, 0.5, 0.8, 1.0, 1.2, 1.55, 2.05), lambda t, a: "fur")
    shoe(s, J, col, M["fur"], M["belly"], k=1.0, toe=1.25, cap=M["belly"])
mesh_obj("tail", sphere(0.07, 10, 8), M["belly"], col, loc=g(0, 0.12, -0.17))["bone"] = "spine"

# ---- the head: big and round, chubby cheeks, a muzzle
HC = g(0, 0.612, 0.02)
head, hp = sculpt_head(col, HC, M["fur"], [
    ball((0, 0.012, 0.025), (0.17, 0.166, 0.16)),
    ball((0, -0.012, -0.058), (0.172, 0.152, 0.11), 0.07),
    *both(ball, (0.032, -0.155, -0.062), (0.042, 0.036, 0.032), 0.025),
    ball((0, -0.14, -0.105), (0.036, 0.034, 0.024), 0.03),
], subs=both(ball, (0.068, -0.172, 0.028), (0.046, 0.03, 0.054), 0.02), budget=1000)
for s in (-1, 1):
    eye(s, (0.068, -0.122, 0.028), 0.054, (0.88, 0.8, 1.12), HC, col, M, M["iris"], open_=(0.92, 0.88, 0.8), yaw=0.32,
        look=(-0.1, 0.0), size=0.66, pupil=0.58, lash=0.12, glint=0.22, tip=0.08, soft=True)
    skin_disc("muzzle", s * 0.03, -0.062, 0.044, 0.036, M["belly"], HC, col, lift=0.0055)
    skin_disc("cheek", s * 0.118, -0.05, 0.024, 0.015, M["cheek"], HC, col)
skin_disc("chin", 0, -0.092, 0.042, 0.032, M["belly"], HC, col, lift=0.0045)
skin_patch("mouth", [(-0.036, -0.082), (0, -0.088), (0.036, -0.082)], [(-0.024, -0.105), (0, -0.117), (0.024, -0.105)], M["mouth"], HC, col, lift=0.0075, n=9, rows=4)
skin_line([(-0.05, -0.074), (-0.026, -0.09), (0, -0.076), (0.026, -0.09), (0.05, -0.074)], M["eye"], HC, col, w=0.0042, lift=0.009, n=13, name="smile")
hp("nose", sphere(0.021, 10, 8), M["nose"], (0, on_skin(0, -0.038, 0).y - 0.002, -0.036), scale=(1.25, 0.75, 0.8))
for s in (-1, 1):  # the buck teeth
    hp("tooth", soft_box((0.0185, 0.012, 0.028), 0.003), M["white"], (s * 0.0098, on_skin(0, -0.092, 0).y - 0.008, -0.1), rot=(0.12, 0, 0))
# goggles on the brow: a leather strap, two steel rims, blue lenses
low = lambda a: 17 + 19 * math.cos(math.radians(a))
head_shell("strap", M["leather"], HC, col, 0, 360, lambda a: low(a) - 4, lambda a: low(a) + 5, 0.012, na=30, ne=3, fade=0.25)
for s in (-1, 1):
    d = Vector((s * 0.36, -0.75, 0.6)).normalized()
    q = Vector((0, 0, 1)).rotation_difference(d)
    at_ = Vector(SHAPE.radial([tuple(d)])[0])
    for name, prof, m, up in (("rim", [(0.05, -0.022), (0.056, -0.004), (0.056, 0.022), (0.046, 0.026), (0.044, 0.016)], "steel", 0.006), ("lens", [(0.046, 0.016), (0.03, 0.024), (0.0, 0.027)], "glass", 0.006)):
        o = turned(name, prof, M[m], col, HC + at_ + d * up, "head", seg=18)
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = q
    o = hp("glint", cyl(0.01, 0.01, 0.003, 6), M["white"], tuple(at_ + d * 0.031 + Vector((-0.012, 0, 0.006))))
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = q

# ---- the ears: long, flat, pink inside, a little bent back; each on its bone
for s, n in ((-1, "R"), (1, "L")):
    base = HC + Vector((s * 0.08, 0.02, 0.15))
    for name, mat, r, sc, off in (("ear", M["fur"], 1, (0.065, 0.032, 0.21), 0), ("earIn", M["pink"], 1, (0.042, 0.02, 0.17), -0.014)):
        e = mesh_obj(name, sphere(r, 12, 10), mat, col, loc=base + Vector((s * 0.025, off, 0.17)), rot=(0.18, s * 0.05, -s * 0.2), scale=sc)
        e["bone"] = "ear." + n

# ---- the scarf: a knitted ring around the neck, its tail flying back
mesh_obj("scarf", torus(0.088, 0.04, 20, 8), M["knit"], col, loc=g(0, 0.44, 0.01), scale=(1, 0.95, 1))["bone"] = "chest"
mesh_obj("knot", sphere(0.045, 10, 8), M["knit"], col, loc=g(0.07, 0.42, 0.09))["bone"] = "chest"
tail = chain_strip("scarfTail", [g(0.06, 0.43, -0.09), g(0.08, 0.42, -0.2), g(0.1, 0.43, -0.32), g(0.11, 0.45, -0.44)],
                   [0.06, 0.058, 0.055, 0.05], col, mats=[M["knit"]], nu=4, thick=0.02, hem=False)
tail.data.materials.append(M["stripe"])
for p in tail.data.polygons:  # yellow knitted stripes across the tail
    p.material_index = 1 if int((-p.center.y + 0.09) / 0.07) % 2 else 0

ears = []
for s, n in ((-1, "R"), (1, "L")):
    b0 = HC + Vector((s * 0.08, 0.02, 0.13))
    ears.append(("ear." + n, b0, b0 + Vector((s * 0.06, 0.04, 0.36)), "head", False))
spine = [g(0.06, 0.43, -0.09), g(0.08, 0.42, -0.2), g(0.1, 0.43, -0.32), g(0.11, 0.45, -0.44)]
finish(NAME, col, body, J, extra=ears + chain_bones(spine), ready=True)
