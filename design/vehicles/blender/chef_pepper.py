"""
Chef Pepper (heavy): a jolly chef. A white double-breasted jacket with two rows of
black buttons and a stand-up collar, sleeves rolled up on bare forearms, a red
neckerchief with white dots, checked trousers, black shoes; a big black moustache,
rosy cheeks, a smile, a tall puffed toque; a wooden spoon tucked in the belt.
"""
import math
from mathutils import Vector

ID, NAME = "chef-pepper", "ChefPepper"
col = fresh(NAME)
M = palette(ID, {
    "jacket": "#fbfaf6", "button": "#2a2830", "check": "#3a3842", "checkLight": "#e8e6e0", "shoe": "#2a2830",
    "skin": "#e8b48a", "scarf": "#d8352a", "dot": "#fff6ec", "hair": "#2a2026", "wood": "#c48c52",
    "toque": "#ffffff", "eye": "#1c1420", "white": "#ffffff", "mouth": "#a04848", "cheek": "#f08a80", "chin": "#dba07a",
})
V, E, J = humanoid(w=1.24, h=1.06, belly=1.22, chest=1.08)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.4)
CELL = 0.09  # the trousers' checks


def forearm(x, y, z):
    """True on the bare forearm (past the rolled cuff) and the hand: measured
    from the arm's own bones, so the big belly never counts as an arm"""
    p = g(x, y, z)
    s = 1 if x > 0 else -1
    a = Vector((J["elbow"].x * s, J["elbow"].y, J["elbow"].z))
    b = Vector((J["hand"].x * s, J["hand"].y, J["hand"].z))
    t = max(0.0, min(1.0, (p - a).dot(b - a) / (b - a).length_squared))
    return t > 0.16 and (p - a.lerp(b, t)).length < 0.075


def zone(x, y, z):
    if y > 0.25 and forearm(x, y, z):
        return "skin"  # rolled-up sleeves: bare forearms and hands
    if y > 0.6:
        return "skin"
    if y < 0.07 and z > 0.37:
        return "shoe"
    if y < 0.19:  # checked trousers
        return "check" if (math.floor(x / CELL) + math.floor(z / CELL)) % 2 else "checkLight"
    return "jacket"


xs = [i * CELL for i in range(-3, 4)]
zs = [i * CELL for i in range(-2, 8)] + [0.17]
cuts(body, ys=(0.07, 0.19, 0.6))
cuts(body, xs=xs, zs=zs, where=lambda x, y, z: y < 0.2)  # the checks: only the trousers are cut
paint(body, {k: M[k] for k in ("jacket", "check", "checkLight", "shoe", "skin")}, zone)
# the rolled cuffs, two rows of buttons, the stand-up collar, the neckerchief
for s in (-1, 1):
    a, b = Vector((J["elbow"].x * s, J["elbow"].y, J["elbow"].z)), Vector((J["wrist"].x * s, J["wrist"].y, J["wrist"].z))
    c = a.lerp(b, 0.18)
    cu = mesh_obj("cuff", torus(0.058, 0.022, 14, 6), M["jacket"], col, loc=c)
    cu.rotation_mode = "QUATERNION"
    cu.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
    cu["bone"] = "forearm." + ("L" if s > 0 else "R")
    for i in range(3):
        mesh_obj("button", sphere(0.015, 8, 6), M["button"], col, loc=g(s * 0.07, 0.27 + i * 0.075, 0.22 - i * 0.012 - (0.02 if i == 0 else 0)))["bone"] = "spine" if i == 0 else "chest"
mesh_obj("collar", cyl(0.1, 0.095, 0.06, 18, caps=False), M["jacket"], col, loc=g(0, 0.62, 0.02))["bone"] = "chest"
mesh_obj("scarf", torus(0.098, 0.03, 18, 6), M["scarf"], col, loc=g(0, 0.6, 0.025))["bone"] = "chest"
mesh_obj("scarfKnot", sphere(0.04, 10, 8), M["scarf"], col, loc=g(0, 0.58, 0.12))["bone"] = "chest"
for s in (-1, 1):
    mesh_obj("scarfEnd", cyl(0.035, 0.01, 0.08, 6), M["scarf"], col, loc=g(s * 0.025, 0.52, 0.13), rot=(math.pi - 0.2, 0, s * 0.3))["bone"] = "chest"
for (x, y, z) in ((0.06, 0.6, 0.1), (-0.07, 0.61, 0.09), (0.01, 0.57, 0.155), (0.09, 0.63, 0.04)):
    mesh_obj("dot", sphere(0.009, 6, 4), M["dot"], col, loc=g(x, y, z + 0.022))["bone"] = "chest"
# the wooden spoon, short, tucked in the front pocket, its round bowl showing
mesh_obj("spoon", cyl(0.01, 0.01, 0.12, 6), M["wood"], col, loc=g(-0.1, 0.42, 0.2), rot=(-0.25, 0, 0.3))["bone"] = "chest"
mesh_obj("spoonBowl", sphere(0.03, 10, 8), M["wood"], col, loc=g(-0.118, 0.49, 0.215), rot=(0, 0, 0.3), scale=(1, 0.45, 1.25))["bone"] = "chest"

# ---- the head: jolly, a big moustache, the toque
r = 0.2
HC = g(0, 0.85, 0.03)
head, hp = human_head(col, HC, r, M["skin"])
toon_face(hp, r, M, M["hair"], eye=0.95, nose=1.4, brow_tilt=0.15)
for s in (-1, 1):
    hp("cheek", sphere(0.032, 10, 6), M["cheek"], (s * 0.12, -r * 0.84, -0.05), scale=(1, 0.3, 0.6))
    hp("sideburn", sphere(0.04, 8, 6), M["hair"], (s * r * 0.95, -0.02, 0.0), scale=(0.45, 0.8, 1.3))
    Q = {
        "a": (HC + Vector((s * 0.012, -r * 0.99, -0.06)), 0.028, 0.022),
        "b": (HC + Vector((s * 0.06, -r * 0.93, -0.07)), 0.028, 0.02),
        "c": (HC + Vector((s * 0.1, -r * 0.82, -0.06)), 0.018, 0.014),
        "d": (HC + Vector((s * 0.12, -r * 0.74, -0.035)), 0.008, 0.008),
    }
    mo = skin_body("moustache", Q, [("a", "b"), ("b", "c"), ("c", "d")], col, sub=1, decimate=0.8)
    mo.data.materials.append(M["hair"])
    mo["bone"] = "head"
hp("chin", sphere(0.052, 12, 8), M["chin"], (0, -r * 0.9, -0.15), scale=(1.15, 0.85, 0.8))  # a small round chin
face_line(head, col, arc(0, -0.085, 0.035, 0.016, 205, 335, 7), M["mouth"], r=0.006)  # a big smile under it
# the toque: a band round the head, a tall body widening up, the puffs on top
hp("toqueBand", cyl(r * 1.0, r * 1.02, 0.1, 22), M["toque"], (0, 0.01, r * 0.62))
hp("toqueBody", cyl(r * 1.0, r * 1.12, 0.14, 20), M["toque"], (0, 0.01, r * 0.62 + 0.12))
for i in range(7):
    a = i / 7 * math.pi * 2
    hp("puff", sphere(0.09, 10, 6), M["toque"], (math.cos(a) * 0.16, 0.01 + math.sin(a) * 0.16, r * 0.62 + 0.23))
hp("puffTop", sphere(0.15, 12, 8), M["toque"], (0, 0.01, r * 0.62 + 0.27), scale=(1, 1, 0.7))

finish(NAME, col, body, J)
