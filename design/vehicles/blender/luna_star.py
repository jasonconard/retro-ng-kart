"""
Luna Star (medium): a white spacesuit with orange bands, grey boots, a chest unit
with three buttons, a yellow star badge, a life-support backpack with two teal
hoses, a metal neck ring with a little antenna; a lilac bob under a glass bubble.
"""
import math
from mathutils import Vector

ID, NAME = "luna-star", "LunaStar"
col = fresh(NAME)
M = palette(ID, {
    "suit": "#f4f4f0", "band": "#f08a24", "boot": "#5a5e68", "steel": "#c8ced6", "teal": "#20b0b0",
    "star": "#f6c33a", "skin": "#f7d8c4", "hair": "#b48ad8", "eye": "#1c1420", "white": "#ffffff",
    "mouth": "#c0506a", "cheek": "#f4a8b4", "red": "#e04848",
})
M["glass"] = toon_glass(ID + "_glass", "#9ad8ee", alpha=0.28)
V, E, J = humanoid(w=1.05, h=1.06, belly=1.0, chest=1.02)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.4)


def zone(x, y, z):
    arm = y > 0.26 and (abs(x) > 0.185 or (z > 0.13 and abs(x) > 0.035 and (z > 0.26 or abs(x) > 0.07)))
    if arm:
        if z > 0.3:
            return "suit"  # white gloves
        if z > 0.26:
            return "band"
        if abs(x) > 0.2 and 0.44 < y < 0.48:
            return "band"  # a band round the upper arm
        return "suit"
    if y > 0.58:
        return "skin"
    if y < 0.07 and z > 0.35:
        return "boot"
    if y < 0.2 and 0.25 < z < 0.29:
        return "band"  # knee bands
    if 0.17 < y < 0.21:
        return "band"  # the belt
    return "suit"


cuts(body, ys=(0.07, 0.17, 0.21, 0.44, 0.48, 0.58), zs=(0.25, 0.26, 0.29, 0.3))
paint(body, {k: M[k] for k in ("suit", "band", "boot", "skin")}, zone)
# the chest unit and its buttons, the star badge
mesh_obj("unit", lambda bm: bmesh.ops.create_cube(bm, size=1), M["steel"], col, loc=g(0, 0.36, 0.165), rot=(-0.1, 0, 0), scale=(0.14, 0.05, 0.09))["bone"] = "chest"
for i, c in enumerate(("red", "star", "teal")):
    mesh_obj("btn", sphere(0.013, 8, 6), M[c], col, loc=g(-0.04 + i * 0.04, 0.365, 0.195))["bone"] = "chest"


def star(bm):
    pts = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        rr = 0.04 if i % 2 == 0 else 0.017
        pts.append(bm.verts.new((rr * math.cos(a), 0, rr * math.sin(a))))
    f = bm.faces.new(pts)
    bmesh.ops.solidify(bm, geom=[f], thickness=0.01)


mesh_obj("badge", star, M["star"], col, loc=g(0.09, 0.46, 0.15), rot=(0.15, 0, 0), smooth=False)["bone"] = "chest"
# the backpack and its hoses
mesh_obj("pack", lambda bm: bmesh.ops.create_cube(bm, size=1), M["steel"], col, loc=g(0, 0.4, -0.2), scale=(0.26, 0.12, 0.28))["bone"] = "chest"
for s in (-1, 1):
    Q = {
        "a": (g(s * 0.12, 0.44, -0.16), 0.018, 0.018),
        "b": (g(s * 0.21, 0.3, -0.06), 0.018, 0.018),
        "c": (g(s * 0.17, 0.28, 0.1), 0.018, 0.018),
        "d": (g(s * 0.075, 0.33, 0.165), 0.018, 0.018),
    }
    h = skin_body("hose", Q, [("a", "b"), ("b", "c"), ("c", "d")], col, sub=1, decimate=0.75)
    h.data.materials.append(M["teal"])
    h["bone"] = "chest"
# the neck ring and its antenna
mesh_obj("ring", torus(0.12, 0.028, 22, 8), M["steel"], col, loc=g(0, 0.6, 0.02))["bone"] = "chest"
mesh_obj("antenna", cyl(0.006, 0.006, 0.16, 6), M["steel"], col, loc=g(0.1, 0.7, -0.05))["bone"] = "chest"
mesh_obj("antennaTip", sphere(0.018, 8, 6), M["star"], col, loc=g(0.1, 0.79, -0.05))["bone"] = "chest"

# ---- the head: a lilac bob, a happy face, the glass bubble
r = 0.18
HC = g(0, 0.82, 0.03)
head, hp = human_head(col, HC, r, M["skin"])
toon_face(hp, r, M, M["hair"], eye=1.2, lashes=True, nose=0.75)
for s in (-1, 1):
    hp("cheek", sphere(0.026, 10, 6), M["cheek"], (s * 0.1, -r * 0.86, -0.05), scale=(1, 0.3, 0.6))
face_line(head, col, arc(0, -0.058, 0.03, 0.02, 200, 340, 9), M["mouth"], r=0.0065)  # a wide smile
# a thick bowl cut: a round helmet of hair, the fringe cut straight just over the
# brows, the sides and back cut straight at the jaw line
RH = r * 1.25


def bowl(bm):
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=RH)
    kill = []
    for f in bm.faces:
        d = f.calc_center_median() / RH
        if d.z < -0.22:
            kill.append(f)  # the straight hem all round
        elif d.y < -0.42 and d.z < 0.4:
            kill.append(f)  # the face, under the fringe
    bmesh.ops.delete(bm, geom=kill, context="FACES")


bc = hp("bowl", bowl, M["hair"], (0, 0.014, 0.022), scale=(1.07, 1.03, 1.03))
th = bc.modifiers.new("thick", "SOLIDIFY")
th.thickness = 0.045  # thick, its cut edges show
th.offset = -1
th.use_rim = True
def bubble(bm):  # a glass sphere sitting on the neck ring (open at the bottom)
    bmesh.ops.create_uvsphere(bm, u_segments=22, v_segments=13, radius=0.28)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.2], context="VERTS")
hp("bubble", bubble, M["glass"], (0, 0.0, 0.0))

finish(NAME, col, body, J)
