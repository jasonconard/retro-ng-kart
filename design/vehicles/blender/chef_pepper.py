"""
Chef Pepper (heavy): a jolly round chef. A white double-breasted jacket with black buttons,
sleeves rolled up on bare forearms, a red neckerchief with white dots, checked trousers, black
shoes; blond temples, a big black moustache over a wide laugh, a red nose, a puffed toque; a
wooden spoon in the pocket.
"""
import math
from mathutils import Vector

ID, NAME = "chef-pepper", "ChefPepper"
col = fresh(NAME)
M = palette(ID, {
    "jacket": "#fbfaf6", "button": "#2a2830", "check": "#3a3842", "checkLight": "#e8e6e0", "shoe": "#2a2830",
    "skin": "#f2bd94", "scarf": "#d8352a", "dot": "#fff6ec", "hair": "#2a2026", "wood": "#c48c52", "blond": "#e8c46a",
    "toque": "#ffffff", "eye": "#1c1420", "white": "#ffffff", "mouth": "#8a2a34", "cheek": "#f08a78", "line": "#d08a68",
    "iris": "#46618c", "nose": "#ee8a70", "tongue": "#ee7f86",
})
V, E, J = humanoid(w=1.24, h=1.06, belly=1.22, chest=1.08)
short_neck(V, J, 0.65, 0.085)

# ---- the body: a big belly in a white jacket, checked trousers
T = Torso([
    (-0.06, 0.0, 0.07, 0.065, 0.065), (-0.048, 0.0, 0.15, 0.13, 0.13), (0.01, 0.0, 0.19, 0.165, 0.155), (0.09, 0.0, 0.198, 0.186, 0.158),
    (0.18, 0.006, 0.2, 0.2, 0.15), (0.26, 0.01, 0.2, 0.198, 0.145), (0.35, 0.012, 0.198, 0.176, 0.14), (0.43, 0.006, 0.198, 0.145, 0.134),
    (0.5, 0.0, 0.176, 0.11, 0.118), (0.55, 0.004, 0.124, 0.092, 0.098), (0.6, 0.012, 0.084, 0.08, 0.08), (0.7, 0.02, 0.078, 0.075, 0.075),
], J)
column = 360 / T.seg * (1 if ECO else 2)


def zone(y, a):
    if y > 0.6:
        return "skin"
    if y > 0.15:
        return "jacket"
    return "check" if (int(a / column) + int((y + 0.06) / 0.07)) % 2 else "checkLight"


body = T.build(NAME, col, {k: M[k] for k in ("jacket", "check", "checkLight", "skin")}, zone,
               (-0.06, -0.045, 0.01, 0.045, 0.08, 0.115, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.445, 0.49, 0.53, 0.565, 0.6, 0.7))
# the jacket's hem, its flap crossed over the chest, two rows of buttons, the pocket and its spoon
torso_panel(T, "hem", M["jacket"], col, 0, 360, 0.135, 0.18, 0.009, na=24, ny=3)
torso_panel(T, "flap", M["jacket"], col, -24, 30, 0.16, 0.53, 0.007, na=6, ny=6, edge=0.05)
for a in (-15, 20):
    for y in (0.235, 0.32, 0.405):
        pad("button", M["button"], col, T.at(y, a * 1.0, 0.009), (0.0145, 0.0145, 0.0145), "spine" if y < 0.3 else "chest", seg=8)

for s in (-1, 1):
    # wide sleeves rolled above the elbow, bare forearms
    arm(s, J, col, {k: M[k] for k in ("jacket", "skin")},
        [(-0.6, 0.052), (-0.2, 0.072), (0.1, 0.081), (0.5, 0.076), (0.946, 0.069), (0.954, 0.081), (1.05, 0.085), (1.146, 0.08), (1.154, 0.05), (1.45, 0.05), (1.8, 0.04), (2.0, 0.034), (2.1, 0.029)],
        ring_steps(0.95, 1.15, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.8, 1.05, 1.45, 1.8, 2.0, 2.1)), lambda t, a: "jacket" if t < 1.15 else "skin")
    hand(s, J, col, M["skin"], k=1.08)
    wide = 360 / eco(12, 7, 0.7) * 2
    steps = [-0.5 + 0.36 * k for k in range(7)] + [2.05]

    def trouser(t, a):
        return "check" if (int(a / wide) + sum(t > u for u in steps)) % 2 else "checkLight"
    leg(s, J, col, {k: M[k] for k in ("check", "checkLight")},
        [(-0.5, 0.075), (0.0, 0.104), (0.5, 0.1), (1.0, 0.084), (1.5, 0.07), (1.8, 0.064), (2.05, 0.06)], sorted(steps), trouser, seg=12)
    shoe(s, J, col, M["shoe"], M["button"], k=1.15)

# the neckerchief: rolled round the neck, a knot, two ends, white dots
turned("scarf", [(0.075, -0.03), (0.106, -0.032), (0.122, -0.012), (0.12, 0.014), (0.1, 0.03), (0.078, 0.026)], M["scarf"], col, g(0, 0.592, 0.022), "chest", seg=18, rot=(0.14, 0, 0))
pad("scarfKnot", M["scarf"], col, g(0, 0.558, 0.142), (0.032, 0.026, 0.028), "chest")
for s in (-1, 1):
    end = [T.at(0.55, s * 9, 0.045), T.at(0.5, s * 17, 0.032), T.at(0.445, s * 21, 0.014)]
    rows = [[p + Vector((u * w, -0.008 * (1 - abs(u)), 0)) for u in (-1, 0, 1)] for p, w in zip(end, (0.012, 0.034, 0.03))]
    rows[-1][1].z -= 0.026
    me = bpy.data.meshes.new("scarfEnd")
    me.from_pydata([tuple(p) for r_ in rows for p in r_], [], grid(rows)[1])
    me.materials.append(M["scarf"])
    o = facing(link(bpy.data.objects.new("scarfEnd", me), col), (0, 0.1, 0.48))
    o.modifiers.new("thick", "SOLIDIFY").thickness = 0.009
    o["bone"] = "chest"
for a, y in ((-62, 0.592), (-24, 0.588), (26, 0.59), (66, 0.594), (130, 0.6), (180, 0.605), (-130, 0.6)):
    q = math.radians(a)
    pad("dot", M["dot"], col, g(math.sin(q) * 0.12, y, 0.022 + math.cos(q) * 0.12), (0.0105, 0.0105, 0.0105), "chest", seg=6)
for s in (-1, 1):
    pad("dot", M["dot"], col, T.at(0.495, s * 17, 0.044), (0.009, 0.005, 0.009), "chest", seg=6)
# the wooden spoon, tucked in the breast pocket
torso_panel(T, "pocket", M["jacket"], col, 38, 62, 0.35, 0.425, 0.012, na=4, ny=4)
a, b = T.at(0.41, 50, 0.006), T.at(0.5, 46, 0.03)
o = mesh_obj("spoon", cyl(0.009, 0.009, (b - a).length, 6), M["wood"], col, loc=(a + b) / 2)
o.rotation_mode = "QUATERNION"
o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
o["bone"] = "chest"
pad("spoonBowl", M["wood"], col, b + Vector((0, 0, 0.018)), (0.024, 0.012, 0.032), "chest", rot=(0.2, 0, 0.6))

# ---- the head: a wide jaw, full cheeks, a double chin
r = 0.19
HC = g(0, 0.8, 0.03)
head, hp = sculpt_head(col, HC, M["skin"], [
    ball((0, 0.014, 0.045), (0.158, 0.164, 0.145)),
    ball((0, -0.018, -0.062), (0.148, 0.138, 0.108), 0.06),
    *both(ball, (0.092, -0.076, -0.058), (0.055, 0.054, 0.05), 0.045),
    ball((0, -0.098, -0.132), (0.06, 0.044, 0.034), 0.045),
    ball((0, -0.03, -0.158), (0.1, 0.085, 0.034), 0.03),  # the double chin
], subs=both(ball, (0.06, -0.156, 0.02), (0.045, 0.034, 0.05), 0.018), budget=950, hidden=lambda x, y, z: z > 0.13)
for s in (-1, 1):
    eye(s, (0.06, -0.116, 0.02), 0.048, (0.9, 0.78, 1.16), HC, col, M, M["iris"], open_=(0.84, 0.76, 0.66), yaw=0.28,
        look=(-0.08, 0.02), size=0.56, pupil=0.6, lash=0.1, glint=0.2)
    skin_patch("brow", [(s * 0.02, 0.086), (s * 0.062, 0.108), (s * 0.112, 0.088)], [(s * 0.024, 0.068), (s * 0.062, 0.084), (s * 0.114, 0.076)], M["hair"], HC, col, lift=0.003, n=9, rows=4, puff=0.01)
    skin_disc("cheek", s * 0.112, -0.034, 0.026, 0.017, M["cheek"], HC, col)
    # the handlebar moustache
    Q = [(s * 0.004, -0.06, 0.025, 0.012), (s * 0.05, -0.074, 0.029, 0.012), (s * 0.092, -0.066, 0.02, 0.012), (s * 0.12, -0.036, 0.006, 0.012)]
    mo = skin_body("moustache", {k: (HC + on_skin(x, z, up), w, w * 0.85) for k, (x, z, w, up) in enumerate(Q)}, [(0, 1), (1, 2), (2, 3)], col, sub=1, decimate=1)
    mo.data.materials.append(M["hair"])
    mo["bone"] = "head"
    hp("temple", sphere(0.045, 10, 8), M["blond"], (s * 0.146, 0.012, 0.045), scale=(0.42, 1.0, 1.25))
head_shell("nape", M["blond"], HC, col, 100, 260, lambda a: -18, lambda a: 50, 0.014, na=14, ne=4)
ears(M, 0.166, 0.006, -0.006, 1.05)
hp("nose", sphere(0.037, 12, 9, fine=not ECO), M["nose"], (0, -0.182, -0.022), scale=(1.12, 0.92, 0.9))
# the laugh under it
skin_patch("mouth", [(-0.05, -0.084), (0, -0.088), (0.05, -0.084)], [(-0.05, -0.086), (-0.032, -0.12), (0, -0.132), (0.032, -0.12), (0.05, -0.086)], M["mouth"], HC, col, lift=0.003, n=11, rows=4)
skin_patch("teeth", [(-0.04, -0.086), (0, -0.09), (0.04, -0.086)], [(-0.037, -0.096), (0, -0.103), (0.037, -0.096)], M["white"], HC, col, lift=0.0055, n=7, rows=3)
skin_patch("tongue", [(-0.02, -0.124), (0, -0.115), (0.02, -0.124)], [(-0.02, -0.1245), (0, -0.13), (0.02, -0.1245)], M["tongue"], HC, col, lift=0.0055, n=7, rows=3)
# the toque: a tall band, big puffs
turned("toqueBand", [(0.15, 0.0), (0.171, 0.002), (0.174, 0.012), (0.172, 0.1), (0.15, 0.11)], M["toque"], col, HC + Vector((0, 0.012, 0.108)), "head", seg=22, rot=(-0.08, 0, 0))
for i in range(6):
    a = (i + 0.5) / 6 * math.pi * 2
    hp("puff", sphere(0.092, 11, 7, fine=not ECO), M["toque"], (math.sin(a) * 0.125, 0.024 + math.cos(a) * 0.12, 0.262), scale=(1, 1, 0.92))
hp("puffTop", sphere(0.135, 12, 7, fine=not ECO), M["toque"], (0, 0.03, 0.3), scale=(1.05, 1, 0.72))

finish(NAME, col, body, J, ready=True)
