"""
Hat Trick (medium): a stage magician. A purple tailcoat open on a white shirt
front, silk lapels, gold buttons, a purple bow tie, white gloves, dark trousers;
ginger hair and a curled moustache, a monocle on its chain, a jaunty top hat; a
wand in the breast pocket; the coat tails flap behind.
"""
import math
from mathutils import Vector

ID, NAME = "hat-trick", "HatTrick"
col = fresh(NAME)
M = palette(ID, {
    "coat": "#5a2a7a", "silk": "#8a48b8", "shirt": "#fbfaf6", "trousers": "#2a2833", "shoe": "#1a1920",
    "glove": "#ffffff", "skin": "#f0cdb4", "hair": "#c4622a", "hat": "#26242c", "band": "#7a3aa8",
    "gold": "#e0b030", "eye": "#1c1420", "white": "#ffffff", "mouth": "#a8505a", "cheek": "#f0a8a0",
})
V, E, J = humanoid(w=1.05, h=1.08, belly=1.0, chest=1.05)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.4)
VN = 0.1 / 0.2  # the coat's opening widens from y = 0.3 to the neck


def zone(x, y, z):
    arm = y > 0.26 and (abs(x) > 0.185 or (z > 0.13 and abs(x) > 0.035 and (z > 0.26 or abs(x) > 0.07)))
    if arm:
        if z > 0.3:
            return "glove"
        if z > 0.27:
            return "shirt"  # the shirt cuff
        return "coat"
    if y > 0.58:
        return "skin"
    if y < 0.06 and z > 0.36:
        return "shoe"
    if y < 0.2:
        return "trousers"
    if z > 0 and y > 0.3:
        w = VN * (y - 0.3)
        if abs(x) < w:
            return "shirt"
        if abs(x) < w + 0.035:
            return "silk"  # the lapels
    return "coat"


cuts(body, ys=(0.06, 0.2, 0.3, 0.58), zs=(0.27, 0.3),
     planes=[((0, 0, 0.3), (1, 0, -VN)), ((0, 0, 0.3), (1, 0, VN)), ((0.035, 0, 0.3), (1, 0, -VN)), ((-0.035, 0, 0.3), (1, 0, VN))])
paint(body, {k: M[k] for k in ("coat", "silk", "shirt", "trousers", "shoe", "glove", "skin")}, zone)
for i in range(2):
    mesh_obj("button", sphere(0.014, 8, 6), M["gold"], col, loc=g(0.07, 0.25 + i * 0.06, 0.19 - i * 0.005))["bone"] = "spine"
# the bow tie
for s in (-1, 1):
    mesh_obj("bow", cyl(0.03, 0.008, 0.055, 6), M["band"], col, loc=g(s * 0.03, 0.56, 0.11), rot=(0, s * math.pi / 2, 0), scale=(1, 0.6, 1))["bone"] = "chest"
mesh_obj("bowKnot", sphere(0.014, 8, 6), M["band"], col, loc=g(0, 0.56, 0.115))["bone"] = "chest"
# the wand in the breast pocket
mesh_obj("wand", cyl(0.008, 0.008, 0.2, 6), M["hat"], col, loc=g(-0.1, 0.5, 0.16), rot=(0.25, 0, 0.15))["bone"] = "chest"
mesh_obj("wandTip", cyl(0.0085, 0.0085, 0.035, 6), M["white"], col, loc=g(-0.115, 0.6, 0.135), rot=(0.25, 0, 0.15))["bone"] = "chest"
# the coat tails, behind on the seat (they flap)
spine = [g(0, 0.24, -0.16), g(0, 0.14, -0.26), g(0, 0.12, -0.38), g(0, 0.14, -0.5)]
tails = chain_strip("tails", spine, [0.15, 0.16, 0.15, 0.13], col, mats=[M["coat"], M["silk"]], nu=8, thick=0.014)
outward(tails, M["coat"], M["silk"], Vector((0, 0.5, 0.85)))
bm = bmesh.new()  # split in two tails
bm.from_mesh(tails.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median().x) < 0.018 and f.calc_center_median().y > 0.3], context="FACES")
bm.to_mesh(tails.data)
bm.free()

# ---- the head: ginger hair at the back, a curled moustache, a monocle, a top hat
r = 0.18
HC = g(0, 0.83, 0.03)
head, hp = human_head(col, HC, r, M["skin"])
toon_face(hp, r, M, M["hair"], eye=1.0, nose=1.15, brow_tilt=0.05)
for s in (-1, 1):
    hp("cheek", sphere(0.026, 10, 6), M["cheek"], (s * 0.105, -r * 0.86, -0.05), scale=(1, 0.3, 0.6))
hair_cap(col, HC, r, M["hair"], front=-0.1, top=0.35, low=-0.2)
for s in (-1, 1):  # sideburns
    hp("sideburn", sphere(0.04, 8, 6), M["hair"], (s * r * 0.92, -0.03, -0.03), scale=(0.45, 0.8, 1.2))
    # the moustache: a puff under the nose curling up at its tip
    Q = {
        "a": (HC + Vector((s * 0.012, -r * 1.0, -0.05)), 0.022, 0.018),
        "b": (HC + Vector((s * 0.05, -r * 0.96, -0.058)), 0.02, 0.015),
        "c": (HC + Vector((s * 0.085, -r * 0.88, -0.045)), 0.012, 0.01),
        "d": (HC + Vector((s * 0.095, -r * 0.86, -0.02)), 0.007, 0.007),
    }
    mo = skin_body("moustache", Q, [("a", "b"), ("b", "c"), ("c", "d")], col, sub=1, decimate=0.8)
    mo.data.materials.append(M["hair"])
    mo["bone"] = "head"
face_line(head, col, arc(0, -0.072, 0.025, 0.01, 205, 335, 7), M["mouth"], r=0.005)  # a sly smile
# the monocle on the right eye, its chain down to the collar
hp("monocle", torus(0.048, 0.007, 18, 5), M["gold"], (-0.36 * r, -r * 0.98, 0.006), rot=(math.pi / 2, 0, 0))
face_line(head, col, [(-0.105, -0.02), (-0.12, -0.08), (-0.125, -0.14)], M["gold"], r=0.003, lift=0.01, name="chain")
# the top hat, jaunty
hat = Vector((0.02, 0.0, r * 1.02))
hp("brim", cyl(0.2, 0.2, 0.016, 24), M["hat"], tuple(hat), rot=(0.05, 0.16, 0), scale=(1, 0.92, 1))
hp("crown", cyl(0.125, 0.135, 0.2, 20), M["hat"], tuple(hat + Vector((0.016, 0, 0.1))), rot=(0.05, 0.16, 0))
hp("hatBand", cyl(0.137, 0.137, 0.04, 20, caps=False), M["band"], tuple(hat + Vector((0.005, 0, 0.03))), rot=(0.05, 0.16, 0))

finish(NAME, col, body, J, extra=chain_bones(spine, parent="spine"))
