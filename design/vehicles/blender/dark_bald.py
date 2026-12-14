"""
Dark Bald (medium): black carbon armour, a dark chest plate, a belt
with a red gem, a high collar, pauldrons, a black cape lined in
crimson; a pale, shiny bald head with a crown of white hair round the back, stern brows, red eyes, a smirk.
"""
import math
from mathutils import Vector

ID, NAME = "dark-bald", "DarkBald"
col = fresh(NAME)
M = palette(ID, {
    "armor": "#24242c", "plate": "#3e3e4c", "light": "#ff3a30", "glove": "#121216", "boot": "#121216",
    "cape": "#1a1418", "lining": "#9a1428", "shine": "#c8c6cc", "red": "#c81818", "eye": "#1c1420",
    "white": "#ffffff", "mouth": "#6a3a44", "line": "#8a8692", "hair": "#ffffff",
}, metals=("plate", "shine"))
M["skin"] = M["shine"]  # the bald head shines (a third light step)
V, E, J = humanoid(w=1.12, h=1.08, belly=0.95, chest=1.12)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.4)


def zone(x, y, z):
    arm = y > 0.26 and (abs(x) > 0.19 or (z > 0.13 and abs(x) > 0.035 and (z > 0.26 or abs(x) > 0.07)))
    if arm:
        return "glove" if z > 0.29 else "armor"
    if y > 0.6:
        return "shine"
    if y < 0.06 and z > 0.36:
        return "boot"
    if 0.17 < y < 0.22:
        return "plate"  # the belt
    if 0.32 < y < 0.52 and abs(x) < 0.13 and z > 0:
        return "plate"  # the chest plate
    return "armor"


cuts(body, xs=(-0.13, 0.13), ys=(0.06, 0.17, 0.22, 0.32, 0.52, 0.6), zs=(0.29,))
paint(body, {k: M[k] for k in ("armor", "plate", "glove", "boot", "shine")}, zone)
# the belt's gem
mesh_obj("gem", sphere(0.026, 8, 6), M["red"], col, loc=g(0, 0.195, 0.2), scale=(1, 0.6, 1.2))["bone"] = "spine"
# the high collar, open in front
def collar(bm):
    bmesh.ops.create_cone(bm, cap_ends=False, segments=20, radius1=0.1, radius2=0.15, depth=0.13)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y < -0.07], context="FACES")
c = mesh_obj("collar", collar, M["armor"], col, loc=g(0, 0.6, 0.0))
c.data.materials.append(M["lining"])
c.modifiers.new("thick", "SOLIDIFY").thickness = 0.015
c["bone"] = "chest"
# pauldrons
for s in (-1, 1):
    def dome(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=0.1)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.01], context="VERTS")
    p = mesh_obj("pauldron", dome, M["plate"], col, loc=g(s * 0.24, 0.53, 0.0), rot=(0, s * 0.45, 0), scale=(1.1, 1.0, 0.75))
    p.modifiers.new("thick", "SOLIDIFY").thickness = 0.015
    p["bone"] = "chest"

# the cape, from the shoulders back over the seat, flying a little
spine = [g(0, 0.56, -0.14), g(0, 0.4, -0.3), g(0, 0.32, -0.48), g(0, 0.32, -0.66), g(0, 0.36, -0.82)]
cape = chain_strip("cape", spine, [0.22, 0.27, 0.31, 0.34, 0.36], col, mats=[M["cape"], M["lining"]], nu=10, thick=0.012)
outward(cape, M["cape"], M["lining"], Vector((0, 0.7, 0.7)))

# ---- the head: bald, a stern face
r = 0.185
HC = g(0, 0.85, 0.03)
head, hp = human_head(col, HC, r, M["shine"])
toon_face(hp, r, M, M["armor"], eye=0.95, nose=1.1, brow_tilt=-0.4, pupil=M["red"])
face_line(head, col, [(-0.035, -0.075), (-0.005, -0.08), (0.025, -0.074), (0.045, -0.062)], M["mouth"], r=0.006)  # a smirk
# a crown of white tufts round the back and over the ears; the top stays bald
for i in range(11):
    ph = math.radians(-120 + 240 * i / 10)  # from one temple round the back to the other
    zz = -0.01 - 0.035 * math.cos(ph / 2)  # lower at the nape
    d = Vector((math.sin(ph), math.cos(ph), 0))
    pos = d * r * 0.97 + Vector((0, 0, zz))
    hp("tuft", sphere(0.05, 8, 5), M["hair"], tuple(pos), rot=(0, 0, -ph), scale=(1.25, 0.5, 0.85 if i % 2 else 1.05))
# old age: a furrowed forehead, frown lines, bags, crow's feet, deep folds, hollow cheeks
for zz, rx in ((0.108, 0.075), (0.13, 0.068), (0.152, 0.056)):
    face_line(head, col, arc(0, zz - 0.014, rx, 0.014, 25, 155, 9), M["line"], r=0.0038)
for s in (-1, 1):
    face_line(head, col, [(s * 0.016, 0.085), (s * 0.019, 0.066), (s * 0.017, 0.05)], M["line"], r=0.0032)  # frown
    face_line(head, col, arc(s * 0.067, 0.012, 0.03, 0.012, 205, 335, 6), M["line"], r=0.0035)  # bag under the eye
    face_line(head, col, arc(s * 0.115, 0.04, 0.014, 0.02, 200 if s > 0 else -20, 250 if s > 0 else 30, 4), M["line"], r=0.003)  # crow's feet
    face_line(head, col, [(s * 0.038, -0.025), (s * 0.058, -0.05), (s * 0.068, -0.078), (s * 0.066, -0.105)], M["line"], r=0.0042)  # deep fold
    face_line(head, col, arc(s * 0.112, -0.03, 0.028, 0.03, 200 if s > 0 else -60, 260 if s > 0 else -20, 5), M["line"], r=0.0035)  # hollow cheek

finish(NAME, col, body, J, extra=chain_bones(spine))
