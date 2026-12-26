"""
Hat Trick (medium): a stage magician. A purple tailcoat open on a white shirt front, silk
lapels, gold buttons, a bow tie under a wing collar, white gloves, dark trousers and spats;
ginger curls, a curled moustache, a sly look behind a monocle, a jaunty top hat; a wand in the
breast pocket; the coat tails flap behind.
"""
import math
from mathutils import Vector

ID, NAME = "hat-trick", "HatTrick"
col = fresh(NAME)
M = palette(ID, {
    "coat": "#5a2a7a", "silk": "#8a48b8", "shirt": "#fbfaf6", "trousers": "#2a2833", "shoe": "#1a1920",
    "glove": "#ffffff", "skin": "#f6cba8", "hair": "#cc6426", "hat": "#26242c", "band": "#7a3aa8",
    "gold": "#e0b030", "eye": "#1c1420", "white": "#ffffff", "mouth": "#a8505a", "cheek": "#f2a294", "line": "#d49070", "iris": "#74431f",
})
V, E, J = humanoid(w=1.05, h=1.08, belly=1.0, chest=1.05)
short_neck(V, J, 0.665, 0.066)

# ---- the body: slim, square shoulders, a nipped waist
T = Torso([
    (-0.06, 0.0, 0.06, 0.055, 0.055), (-0.047, 0.0, 0.122, 0.104, 0.114), (0.01, 0.0, 0.156, 0.13, 0.138), (0.09, 0.0, 0.155, 0.13, 0.134),
    (0.185, 0.004, 0.131, 0.11, 0.11), (0.27, 0.008, 0.14, 0.116, 0.108), (0.38, 0.01, 0.164, 0.128, 0.116), (0.455, 0.004, 0.168, 0.118, 0.116),
    (0.515, 0.0, 0.142, 0.095, 0.102), (0.56, 0.004, 0.092, 0.074, 0.078), (0.6, 0.01, 0.067, 0.063, 0.065), (0.7, 0.02, 0.062, 0.06, 0.062),
], J)
YS = (-0.06, -0.047, -0.015, 0.03, 0.09, 0.14, 0.185, 0.23, 0.28, 0.33, 0.385, 0.43, 0.47, 0.51, 0.55, 0.59, 0.7)


# its colours: the coat open in a V on the shirt
def zone(x, y, z):
    if y > 0.59:
        return "skin"
    if y < 0.14:
        return "trousers"
    return "shirt" if z > 0 and abs(x) < 0.42 * (y - 0.27) else "coat"


body = T.build(NAME, col, {"coat": M["coat"]}, lambda y, a: "coat", YS)
cuts(body, planes=[((0, 0, 0.27), (1, 0, -s * 0.42)) for s in (-1, 1)], where=lambda x, y, z: z > 0 and 0.27 < y < 0.59)
paint(body, {k: M[k] for k in ("coat", "shirt", "trousers", "skin")}, zone)
torso_panel(T, "hem", M["coat"], col, 10, 350, 0.125, 0.175, 0.01, na=24, ny=4, edge=0.1)
for s in (-1, 1):
    torso_strip(T, "lapel", M["silk"], col, [(s * 0.012, 0.262), (s * 0.034, 0.32), (s * 0.06, 0.38), (s * 0.085, 0.44), (s * 0.092, 0.49), (s * 0.072, 0.535)], 0.021, 0.012)
    for y in (0.2, 0.245):
        pad("button", M["gold"], col, T.at(y, s * 17, 0.006), (0.0125, 0.0125, 0.0125), "spine", seg=8)
for y in (0.36, 0.42, 0.48):
    pad("stud", M["trousers"], col, T.at(y, 0, 0.002), (0.0065, 0.0065, 0.0065), "chest", seg=6)
# the wing collar and the bow tie
turned("collar", [(0.086, -0.026), (0.088, -0.018), (0.078, 0.022), (0.072, 0.024), (0.07, 0.0)], M["shirt"], col, g(0, 0.592, 0.012), "chest", seg=16)
for s in (-1, 1):
    mesh_obj("bow", cyl(0.032, 0.009, 0.058, 8), M["band"], col, loc=g(s * 0.034, 0.558, 0.103), rot=(0.1, -s * math.pi / 2, 0), scale=(1, 0.55, 1))["bone"] = "chest"
pad("bowKnot", M["band"], col, g(0, 0.558, 0.108), (0.014, 0.012, 0.016), "chest", seg=6)
# the wand in the breast pocket, its handkerchief
a, b = T.at(0.4, -46, 0.004), T.at(0.4, -46, 0.004) + Vector((-0.03, -0.012, 0.19))
for name, p, q, m in (("wand", a, b, "hat"), ("wandTip", b, b + (b - a) * 0.16, "white")):
    o = mesh_obj(name, cyl(0.0085, 0.0085, (q - p).length, 6), M[m], col, loc=(p + q) / 2)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
    o["bone"] = "chest"
torso_patch(T, "pochette", M["white"], col, [[(-0.022, 0.0), (0.02, 0.0), (0.008, 0.026), (-0.004, 0.012), (-0.016, 0.03)]], -40, 0.42, lift=0.007)

for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("coat", "silk", "shirt")},
        [(-0.6, 0.047), (-0.2, 0.067), (0.1, 0.073), (0.5, 0.063), (1.0, 0.056), (1.5, 0.051), (1.576, 0.057), (1.72, 0.057), (1.726, 0.044), (1.86, 0.042), (1.87, 0.03), (2.1, 0.026)],
        ring_steps(1.57, 1.72, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 1.45, 1.87, 2.1)), lambda t, a: "coat" if t < 1.57 else "silk" if t < 1.72 else "shirt")
    hand(s, J, col, M["glove"], k=1.0)
    leg(s, J, col, {k: M[k] for k in ("trousers", "shirt")},
        [(-0.5, 0.062), (0.0, 0.084), (0.5, 0.078), (1.0, 0.066), (1.5, 0.056), (1.676, 0.054), (1.684, 0.05), (2.05, 0.053)],
        ring_steps(1.68, extra=(-0.5, -0.2, 0.1, 0.5, 0.85, 1.0, 1.15, 1.45, 2.05)), lambda t, a: "trousers" if t < 1.68 else "shirt")
    shoe(s, J, col, M["shirt"], M["shoe"], k=1.05, cap=M["shoe"])

# the coat tails, behind on the seat (they flap)
spine = [g(0, 0.24, -0.16), g(0, 0.14, -0.26), g(0, 0.12, -0.38), g(0, 0.14, -0.5)]
tails = chain_strip("tails", spine, [0.15, 0.16, 0.15, 0.13], col, mats=[M["coat"], M["silk"]], nu=8, thick=0.014, hem=False)
outward(tails, M["coat"], M["silk"], Vector((0, 0.5, 0.85)))
bm = bmesh.new()  # split in two tails
bm.from_mesh(tails.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median().x) < 0.018 and f.calc_center_median().y > 0.3], context="FACES")
bm.to_mesh(tails.data)
bm.free()

# ---- the head: a young, sly face
r = 0.178
HC = g(0, 0.8, 0.03)
head, hp = sculpt_head(col, HC, M["skin"], [
    ball((0, 0.014, 0.04), (0.156, 0.162, 0.15)),
    ball((0, -0.022, -0.06), (0.114, 0.12, 0.106), 0.055),
    *both(ball, (0.076, -0.078, -0.04), (0.046, 0.048, 0.04), 0.045),
    *both(ball, (0.058, -0.02, -0.105), (0.034, 0.05, 0.034), 0.05),
    ball((0, -0.1, -0.147), (0.037, 0.036, 0.029), 0.05),
    stick((0, -0.146, 0.01), (0, -0.176, -0.034), 0.0085, 0.0145, 0.026),
], subs=both(ball, (0.062, -0.154, 0.012), (0.045, 0.034, 0.046), 0.018), budget=1050, hidden=lambda x, y, z: z > 0.12)
for s in (-1, 1):
    eye(s, (0.062, -0.114, 0.012), 0.048, (0.96, 0.78, 1.02), HC, col, M, M["iris"], open_=(0.86, 0.66, 0.58), slant=(0.5, 0.2), yaw=0.3,
        look=(-0.08, 0.0), size=0.56, pupil=0.55, lash=0.15, glint=0.18, tip=0.1, soft=True)
    skin_disc("cheek", s * 0.1, -0.05, 0.022, 0.013, M["cheek"], HC, col)
    up = 0.012 if s > 0 else 0  # (one brow higher: he knows the trick)
    skin_patch("brow", [(s * 0.022, 0.064 + up * 0.4), (s * 0.064, 0.09 + up), (s * 0.108, 0.076 + up)], [(s * 0.024, 0.05 + up * 0.4), (s * 0.064, 0.073 + up), (s * 0.11, 0.07 + up)], M["hair"], HC, col, lift=0.003, n=9, rows=4, puff=0.007)
    # the moustache, curled up at its tips
    Q = [(0.004, -0.064, 0.017, 0.007), (0.036, -0.068, 0.019, 0.008), (0.068, -0.06, 0.0125, 0.009), (0.09, -0.042, 0.0075, 0.012), (0.086, -0.022, 0.005, 0.014)]
    mo = skin_body("moustache", {k: (HC + on_skin(s * x, z, up_), w, w * 0.85) for k, (x, z, w, up_) in enumerate(Q)}, [(0, 1), (1, 2), (2, 3), (3, 4)], col, sub=1, decimate=0.8)
    mo.data.materials.append(M["hair"])
    mo["bone"] = "head"
skin_line([(-0.03, -0.092), (-0.008, -0.099), (0.02, -0.095), (0.042, -0.08)], M["mouth"], HC, col, w=0.0048, lift=0.003, n=9, name="smile")
ears(M, 0.153, 0.006, -0.012, 0.95)
# ginger curls all round, locks over the brow
curl = lambda a, f=0: abs(math.sin(math.radians(a * 4.5 + 70 * f)))
head_shell("hair", M["hair"], HC, col, 0, 360,
           lambda a: float(np.interp(min(a, 360 - a), [0, 28, 48, 66, 84, 104, 125, 180], [33, 36, 30, 6, 8, -20, -36, -42])) - 4 * curl(a), lambda a: 50,
           lambda a, f: 0.016 + 0.02 * curl(a, f) * (1 - f), na=40, ne=6, fade=0.2)
for a, e, k in ((-34, 37, 0.034), (-14, 41, 0.03), (6, 38, 0.036), (27, 40, 0.03), (44, 33, 0.032)):
    q, e = math.radians(a), math.radians(e)
    p = SHAPE.radial([(math.sin(q) * math.cos(e), -math.cos(q) * math.cos(e), math.sin(e))])[0]
    hp("curl", sphere(k, 10, 7), M["hair"], tuple(Vector(p) * 1.05), scale=(1.1, 0.8, 0.85))
# the monocle on its left eye, its chain down the cheek
hp("monocle", torus(0.05, 0.0065, 20, 5), M["gold"], (0.064, on_skin(0.064, 0.006, 0).y - 0.017, 0.008), rot=(math.pi / 2, 0, 0.3))
skin_line([(0.1, -0.03), (0.106, -0.055), (0.1, -0.08), (0.084, -0.1)], M["gold"], HC, col, w=0.0036, lift=0.007, n=9, name="chain")
# the top hat, jaunty
HAT, TIP = HC + Vector((0.012, 0.012, 0.124)), (0.04, 0.13, 0)
turned("brim", [(0.14, 0.0), (0.2, -0.006), (0.226, 0.01), (0.232, 0.022), (0.222, 0.02), (0.198, 0.008), (0.14, 0.014)], M["hat"], col, HAT, "head", seg=28, rot=TIP, scale=(1, 0.94, 1))
turned("crown", [(0.152, 0.0), (0.15, 0.052), (0.145, 0.054), (0.143, 0.12), (0.15, 0.2), (0.154, 0.222), (0.146, 0.23), (0.0, 0.232)], {k: M[k] for k in ("band", "hat")}, col, HAT, "head",
       key=lambda i: "band" if i == 0 else "hat", seg=24, rot=TIP)

finish(NAME, col, body, J, extra=chain_bones(spine, parent="spine"), ready=True)
