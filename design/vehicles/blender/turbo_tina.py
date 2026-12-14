"""
Turbo Tina (light): a red racing suit with a white stripe and side panels, a black
belt, white gloves, navy boots; an open-face helmet, white with red and navy
stripes, the visor raised; brown pigtails with yellow ties.
"""
import math
from mathutils import Vector

ID, NAME = "turbo-tina", "TurboTina"
col = fresh(NAME)
M = palette(ID, {
    "suit": "#d42424", "white": "#fbf8f2", "belt": "#2a2a32", "glove": "#ffffff", "boot": "#1f2a44",
    "skin": "#f6cfb0", "hair": "#8a5230", "tie": "#f6c33a", "helmet": "#fbf8f2", "navy": "#1f2a44",
    "visor": "#6cc8ec", "eye": "#1c1420", "cheek": "#f4a0a0", "mouth": "#a8405a",
})
V, E, J = humanoid(w=0.95, h=1.0, belly=0.95, chest=0.98)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.4)


def zone(x, y, z):
    arm = y > 0.24 and (abs(x) > 0.17 or (z > 0.12 and abs(x) > 0.035 and (z > 0.24 or abs(x) > 0.06)))
    if arm:
        if z > 0.28:
            return "glove"
        if z > 0.25:
            return "white"
        return "suit"
    if y > 0.57:
        return "skin"
    if y > 0.52:
        return "white"  # the collar
    if y < 0.06 and z > 0.33:
        return "boot"
    if 0.15 < y < 0.2 and z > -0.2:
        return "belt"
    # the front stripe; the side panels only on the torso's flanks (not under the arms)
    if y > 0.15 and abs(x) < 0.045 and z > 0:
        return "white"
    if 0.21 < y < 0.36 and abs(x) > 0.165 and abs(z) < 0.07:
        return "white"
    return "suit"


# each cut only where its zone is (fewer triangles elsewhere)
cuts(body, ys=(0.06, 0.15, 0.2, 0.21, 0.36, 0.52, 0.57))
cuts(body, xs=(-0.045, 0.045), where=lambda x, y, z: y > 0.14 and z > 0 and abs(x) < 0.09)  # the front stripe
cuts(body, xs=(-0.165, 0.165), zs=(-0.07, 0.07), where=lambda x, y, z: 0.2 < y < 0.37 and abs(x) > 0.12)  # the side panels
cuts(body, zs=(0.25, 0.28), where=lambda x, y, z: y > 0.22 and z > 0.18)  # cuffs and gloves
paint(body, {k: M[k] for k in ("suit", "white", "belt", "glove", "boot", "skin")}, zone)

# ---- the head
r = 0.175
HC = g(0, 0.77, 0.03)
head, hp = human_head(col, HC, r, M["skin"])
toon_face(hp, r, M, M["hair"], eye=1.15, lashes=True, nose=0.8)
for s in (-1, 1):
    hp("cheek", sphere(0.025, 10, 6), M["cheek"], (s * 0.1, -r * 0.88, -0.045), scale=(1, 0.3, 0.65))
face_line(head, col, arc(0, -0.06, 0.03, 0.016, 200, 340, 9), M["mouth"], r=0.006)  # a confident smile
hp("fringe", sphere(r * 0.75, 14, 8), M["hair"], (0, -r * 0.42, r * 0.62), scale=(1.05, 0.55, 0.4))

# the open-face helmet: a shell with the face cut out, stripes, a padded rim
R = r * 1.16


def shell(bm):
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=R)
    kill = []
    for f in bm.faces:
        c = f.calc_center_median()
        d = c.normalized()
        if d.z < -0.62:
            kill.append(f)  # the neck
        elif -d.y > 0.38 and d.z < 0.42 and abs(d.x) < 0.78:
            kill.append(f)  # the face opening
    bmesh.ops.delete(bm, geom=kill, context="FACES")


helm = hp("helmet", shell, M["helmet"], (0, 0.01, 0.01), scale=(1, 1.02, 1.04))
cuts(helm, xs=(-0.062, -0.045, -0.028, 0.028, 0.045, 0.062))
helm.data.materials.append(M["suit"])
helm.data.materials.append(M["navy"])
for p in helm.data.polygons:
    x = abs(p.center.x)
    if x < 0.028 and p.center.z > -0.02:
        p.material_index = 1
    elif 0.045 < x < 0.062 and p.center.z > 0:
        p.material_index = 2
so = helm.modifiers.new("thick", "SOLIDIFY")
so.thickness = 0.014
so.offset = 1
# the raised visor over the brow
def visor(bm):
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=R * 1.15)
    kill = [f for f in bm.faces if not (-f.calc_center_median().normalized().y > 0.18 and 0.32 < f.calc_center_median().normalized().z < 0.86)]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
v = hp("visor", visor, M["visor"], (0, 0.01, 0.01), rot=(-0.22, 0, 0), scale=(1, 1.02, 1.04))  # tipped up a little
v.modifiers.new("thick", "SOLIDIFY").thickness = 0.01

# pigtails out of the helmet's back, tied in yellow
for s in (-1, 1):
    P = {
        "a": (HC + Vector((s * 0.14, 0.1, -0.02)), 0.04, 0.04),
        "b": (HC + Vector((s * 0.2, 0.16, -0.08)), 0.045, 0.045),
        "c": (HC + Vector((s * 0.22, 0.18, -0.17)), 0.038, 0.038),
        "d": (HC + Vector((s * 0.21, 0.16, -0.25)), 0.015, 0.015),
    }
    pig = skin_body("pigtail", P, [("a", "b"), ("b", "c"), ("c", "d")], col, sub=1, decimate=1)
    pig.data.materials.append(M["hair"])
    pig["bone"] = "head"
    hp("tie", torus(0.035, 0.012, 12, 6), M["tie"], (s * 0.165, 0.125, -0.04), rot=(0.4, s * 0.9, 0))

finish(NAME, col, body, J)
