"""
Nonna Nitro (light): a purple knitted cardigan open on a cream blouse, a grey skirt,
stockings, brown shoes; grey hair in a bun with two pink knitting needles, round
gold glasses, a pearl necklace, rosy cheeks.
"""
import math
from mathutils import Vector

ID, NAME = "nonna-nitro", "NonnaNitro"
col = fresh(NAME)
M = palette(ID, {
    "cardigan": "#7a3cb0", "blouse": "#fbf6ee", "skirt": "#6a6470", "stocking": "#e6c2a8", "shoe": "#6a3a22",
    "skin": "#fcd5c0", "hair": "#d8d8e0", "gold": "#d8b040", "pearl": "#f6f0e4", "needle": "#f07ab0",
    "eye": "#3a2420", "white": "#ffffff", "cheek": "#f2a0a8", "line": "#c99078", "mouth": "#a8505a",
})
V, E, J = humanoid(w=0.95, h=0.94, belly=1.12, chest=1.0)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.4)


def zone(x, y, z):
    arm = y > 0.24 and (abs(x) > 0.17 or (z > 0.12 and abs(x) > 0.035 and (z > 0.24 or abs(x) > 0.06)))
    if arm:
        return "skin" if z > 0.3 else "cardigan"
    if y > 0.52:
        return "skin"
    if y < 0.06 and z > 0.33:
        return "shoe"
    if y < 0.2 and z > 0.27:
        return "stocking"  # below the knees
    if y < 0.2:
        return "skirt"
    if y > 0.34 and z > 0 and abs(x) < V_NECK * (y - 0.34):
        return "blouse"  # the V neckline of the cardigan
    return "cardigan"


V_NECK = 0.075 / 0.18
cuts(body, ys=(0.06, 0.2, 0.34, 0.52), zs=(0.27, 0.3),
     planes=[((0, 0, 0.34), (1, 0, -V_NECK)), ((0, 0, 0.34), (1, 0, V_NECK))])
paint(body, {k: M[k] for k in ("cardigan", "blouse", "skirt", "stocking", "shoe", "skin")}, zone)
# the cardigan's buttons along its edges
for i in range(3):
    mesh_obj("button", sphere(0.012, 8, 6), M["gold"], col, loc=g(-0.078, 0.3 + i * 0.07, 0.165 - abs(i - 1) * 0.01))["bone"] = "spine" if i == 0 else "chest"
# the pearl necklace
for i in range(14):
    a = i / 14 * math.pi * 2
    p = mesh_obj("pearl", sphere(0.014, 8, 6), M["pearl"], col, loc=g(math.sin(a) * 0.075, 0.535 - 0.03 * max(0, math.cos(a)), 0.02 + math.cos(a) * 0.07))
    p["bone"] = "chest"

# ---- the head
r = 0.17
HC = g(0, 0.73, 0.03)
head, hp = human_head(col, HC, r, M["skin"])
# a kind old face: eyes closed in a smile, soft brows, wrinkles, a smiling mouth
toon_face(hp, r, M, None, nose=1.45, eyes=False)
for s in (-1, 1):
    hp("cheek", sphere(0.03, 10, 6), M["cheek"], (s * 0.1, -r * 0.84, -0.045), scale=(1, 0.3, 0.6))
    face_line(head, col, arc(s * 0.058, 0.008, 0.024, 0.014, 15, 165), M["eye"], r=0.0065)  # closed eye, smiling
    face_line(head, col, arc(s * 0.058, 0.0, 0.02, 0.008, 205, 335, 5), M["line"], r=0.0035)  # the bag under it
    face_line(head, col, arc(s * 0.092, 0.012, 0.012, 0.016, 200, 260, 4), M["line"], r=0.003)  # crow's feet
    face_line(head, col, arc(s * 0.062, 0.058, 0.03, 0.01, 25, 155), M["hair"], r=0.0065)  # brow
    face_line(head, col, [(s * 0.034, -0.028), (s * 0.05, -0.05), (s * 0.058, -0.074), (s * 0.054, -0.096)], M["line"], r=0.004)  # smile line
for zz, rx in ((0.088, 0.055), (0.104, 0.042)):
    face_line(head, col, arc(0, zz - 0.012, rx, 0.012, 30, 150), M["line"], r=0.0032)  # forehead
face_line(head, col, arc(0, -0.058, 0.032, 0.016, 200, 340, 9), M["mouth"], r=0.0055)  # the smile
hp("chin", sphere(0.03, 10, 8), M["skin"], (0, -r * 0.84, -0.125), scale=(1.3, 0.6, 0.7))
# the hair: a soft cap with waves at the front, a bun on top, the needles through it
hp("hair", sphere(r * 1.06, 20, 12), M["hair"], (0, 0.02, 0.025), scale=(1.02, 1.0, 0.98))
cap = [o for o in col.objects if o.name.startswith("hair")][-1]
bm = bmesh.new()
bm.from_mesh(cap.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.calc_center_median().normalized().y < -0.3 and f.calc_center_median().normalized().z < 0.5) or f.calc_center_median().normalized().z < -0.35], context="FACES")
bm.to_mesh(cap.data)
bm.free()
cap.modifiers.new("thick", "SOLIDIFY").thickness = 0.02
for s in (-1, 0, 1):
    hp("wave", sphere(0.05, 10, 8), M["hair"], (s * 0.07, -r * 0.62, r * 0.75 - abs(s) * 0.02), scale=(1.2, 0.8, 0.6))
hp("bun", sphere(0.075, 14, 10), M["hair"], (0, 0.05, r * 1.15), scale=(1, 1, 0.85))
for s in (-1, 1):
    th, tx = s * 1.45, 0.25
    c = Vector((s * 0.012, 0.05, r * 1.16))
    d = Vector((math.cos(tx) * math.sin(th), -math.sin(tx), math.cos(tx) * math.cos(th)))
    hp("needle", cyl(0.007, 0.007, 0.26, 6), M["needle"], tuple(c), rot=(tx, th, 0))
    hp("knob", sphere(0.016, 8, 6), M["needle"], tuple(c + d * 0.13))
# round gold glasses on the nose (rims only)
for s in (-1, 1):
    hp("rim", torus(0.042, 0.006, 16, 5), M["gold"], (s * 0.058, -r * 0.98, 0.005), rot=(math.pi / 2, 0, 0))
    hp("arm", cyl(0.005, 0.005, 0.15, 5), M["gold"], (s * 0.1, -r * 0.55, 0.01), rot=(math.pi / 2, 0, 0))
hp("bridge", cyl(0.005, 0.005, 0.03, 5), M["gold"], (0, -r * 1.0, 0.012), rot=(0, math.pi / 2, 0))

finish(NAME, col, body, J)
