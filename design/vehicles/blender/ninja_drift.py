"""
Ninja Drift (light): a navy gi crossed in front, a red sash, wrapped shins, dark
gloves; a hood with a mask (only the eyes show), a red headband whose two tails
fly back; a sword across the back.
"""
import math
from mathutils import Vector

ID, NAME = "ninja-drift", "NinjaDrift"
col = fresh(NAME)
M = palette(ID, {
    "gi": "#262c46", "lapel": "#363e62", "red": "#d42a2a", "wraps": "#c9cdd6", "glove": "#14161e",
    "hood": "#1e2236", "skin": "#f1c8a8", "steel": "#c9d1da", "wood": "#5a2a1a", "eye": "#1c1420", "white": "#ffffff",
})
V, E, J = humanoid(w=0.93, h=1.0, belly=0.92, chest=1.0)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.4)


def zone(x, y, z):
    arm = y > 0.24 and (abs(x) > 0.17 or (z > 0.12 and abs(x) > 0.035 and (z > 0.24 or abs(x) > 0.06)))
    if arm:
        if z > 0.3:
            return "glove"
        if z > 0.2:
            return "wraps"  # wrapped forearms
        return "gi"
    if y > 0.52:
        return "hood"
    if 0.15 < y < 0.21:
        return "red"  # the sash
    if y < 0.12 and z > 0.27:
        return "glove" if y < 0.03 and z > 0.4 else "wraps"
    # the crossed front: a lighter band from each shoulder to the belly
    if z > 0.05 and y > 0.21 and abs(abs(x) - (y - 0.2) * 0.45) < 0.03:
        return "lapel"
    return "gi"


cuts(body, ys=(0.03, 0.12, 0.15, 0.21, 0.52), zs=(0.2, 0.27, 0.3, 0.4))
paint(body, {k: M[k] for k in ("gi", "lapel", "red", "wraps", "glove", "hood")}, zone)
# the sash's knot and its two short tails on the side
mesh_obj("knot", sphere(0.04, 10, 8), M["red"], col, loc=g(0.16, 0.18, 0.06))["bone"] = "spine"
for k in (0, 1):
    mesh_obj("sashTail", cyl(0.022, 0.012, 0.12, 6), M["red"], col, loc=g(0.18 + k * 0.02, 0.11, 0.07 - k * 0.03), rot=(0.2, 0, 0.3 + k * 0.3))["bone"] = "spine"
# the sword across the back: sheath, guard, wrapped grip, pommel
sw = Vector((0, 0.17, 0.36))  # its middle, behind the shoulders (Blender coords)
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

# ---- the head: hood all round, the mask over the nose, a slit for the eyes
r = 0.17
HC = g(0, 0.76, 0.02)
head, hp = human_head(col, HC, r, M["hood"])
head.data.materials.append(M["skin"])
for p in head.data.polygons:  # the skin of the eye slit
    c = p.center
    if c.y < -r * 0.55 and -0.025 < c.z < 0.075:
        p.material_index = 1
toon_face(hp, r, M, None, eye=1.1, nose=0, ears=False)
for s in (-1, 1):  # determined brows, painted on the skin band
    hp("brow", lambda bm: bmesh.ops.create_cube(bm, size=1), M["glove"], (s * 0.065, -r * 0.95, 0.07), rot=(0, s * 0.35, 0), scale=(0.06, 0.012, 0.014))
# the headband round the brow, its two tails flying back (they flap)
hp("band", torus(r * 0.9, 0.02, 28, 6), M["red"], (0, 0.004, 0.085), rot=(-0.12, 0, 0), scale=(1.03, 0.98, 1))
hp("bandKnot", sphere(0.03, 8, 6), M["red"], (0, r * 0.9, 0.1))
spine = [HC + Vector((0, r * 0.9, 0.1)), HC + Vector((0.02, r * 0.9 + 0.12, 0.08)), HC + Vector((0.04, r * 0.9 + 0.24, 0.07)), HC + Vector((0.05, r * 0.9 + 0.36, 0.08))]
tails = chain_strip("bandTails", spine, [0.05, 0.048, 0.045, 0.04], col, mats=[M["red"]], nu=4, thick=0.012)

finish(NAME, col, body, J, extra=chain_bones(spine, parent="head"))
