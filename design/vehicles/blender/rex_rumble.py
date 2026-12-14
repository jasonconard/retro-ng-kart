"""
Rex Rumble (heavy): a green dinosaur in an orange racing suit with white bands,
green clawed hands, dark boots, a pale throat; a long snout full of teeth, big
eyes, brow ridges; an open orange helmet striped white and green, its dark visor
raised; a thick tail out behind the seat, curling to the side (it sways).
"""
import math
from mathutils import Vector

ID, NAME = "rex-rumble", "RexRumble"
col = fresh(NAME)
M = palette(ID, {
    "suit": "#f07a1a", "white": "#fff6ec", "scales": "#5a9a34", "belly": "#d8d890", "boot": "#2a2830",
    "helmet": "#f07a1a", "green": "#4aa830", "visor": "#3a4a5a", "tooth": "#fbfaf2", "eye": "#1c1420",
    "nostril": "#1e2a14", "ridge": "#2e5a1a",
})
M["skin"] = M["scales"]
V, E, J = humanoid(w=1.22, h=1.08, belly=1.12, chest=1.08)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.4)


def zone(x, y, z):
    arm = y > 0.27 and (abs(x) > 0.215 or (z > 0.14 and abs(x) > 0.04 and (z > 0.28 or abs(x) > 0.08)))
    if arm:
        if z > 0.33:
            return "scales"  # bare clawed hands
        if z > 0.3:
            return "white"
        return "suit"
    if y > 0.62:
        return "belly" if z > 0.02 else "scales"
    if y < 0.07 and z > 0.38:
        return "boot"
    if 0.17 < y < 0.22:
        return "white"  # the belt band
    if y > 0.22 and 0.035 < abs(x) < 0.07 and z > 0:
        return "white"  # two white stripes down the front
    return "suit"


cuts(body, xs=(-0.07, -0.035, 0.035, 0.07), ys=(0.07, 0.17, 0.22, 0.62), zs=(0.02, 0.3, 0.33))
paint(body, {k: M[k] for k in ("suit", "white", "scales", "belly", "boot")}, zone)
# claws on the hands: out of the fist, along the hand's own direction
for s in (-1, 1):
    w_ = Vector((J["wrist"].x * s, J["wrist"].y, J["wrist"].z))
    h = Vector((J["hand"].x * s, J["hand"].y, J["hand"].z))
    d = (h - w_).normalized()
    side = d.cross(Vector((0, 0, 1))).normalized()
    for i in range(3):
        c = mesh_obj("claw", cyl(0.012, 0.0, 0.042, 5), M["tooth"], col, loc=h + d * 0.028 + side * ((i - 1) * 0.022) + Vector((0, 0, 0.008)))
        c.rotation_mode = "QUATERNION"
        c.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
        c["bone"] = "hand." + ("L" if s > 0 else "R")

# the tail, behind the seat, curling to the left
spine = [g(0, 0.14, -0.08), g(-0.04, 0.12, -0.3), g(-0.18, 0.14, -0.46), g(-0.36, 0.2, -0.5)]  # from inside the hips
tail = chain_tube("tail", spine, [0.12, 0.09, 0.06, 0.02], col, [M["scales"]])

# ---- the head: a dino face, a long snout with teeth, the helmet
r = 0.19
HC = g(0, 0.84, 0.02)
head, hp = human_head(col, HC, r, M["scales"])
# a thick scaly neck down into the collar
mesh_obj("neck", cyl(0.1, 0.12, 0.2, 14), M["scales"], col, loc=g(0, 0.66, 0.02))["bone"] = "head"
toon_face(hp, r, M, None, eye=1.15, nose=0, ears=False)
for s in (-1, 1):  # brow ridges
    hp("ridge", sphere(0.05, 12, 6), M["ridge"], (s * 0.072, -r * 0.84, 0.09), rot=(0, s * -0.3, 0), scale=(1.5, 0.65, 0.5))
# the snout: upper jaw and a lighter lower jaw, nostrils, a row of teeth
hp("snout", sphere(0.1, 16, 10), M["scales"], (0, -r * 1.12, -0.045), scale=(0.95, 1.45, 0.62))
hp("jaw", sphere(0.09, 14, 8), M["belly"], (0, -r * 1.05, -0.1), scale=(0.9, 1.4, 0.45))
for s in (-1, 1):
    hp("nostril", sphere(0.012, 8, 6), M["nostril"], (s * 0.03, -r * 1.86, -0.02), scale=(1, 0.5, 0.7))
    # teeth hanging from the upper jaw's rim: points on the snout's own ellipsoid
    for i in range(4):
        th = math.radians(22 + i * 17)
        k = 0.866 * 0.93  # the rim, half way down the snout, a hair inside
        pos = (s * 0.095 * k * math.sin(th), -r * 1.12 - 0.145 * k * math.cos(th), -0.045 - 0.031 - 0.012)
        hp("tooth", cyl(0.011, 0.0, 0.03, 5), M["tooth"], pos, rot=(math.pi, 0, 0))
# the helmet: an open shell, striped, the dark visor raised on the brow
helm = hair_cap(col, HC, r, M["helmet"], front=-0.25, top=0.5, low=-0.15, thick=0.025, scale=(1.1, 1.08, 1.06), off=(0, 0.03, 0.03))
helm.name = "helmet"
cuts(helm, xs=(-0.06, -0.035, -0.015, 0.015, 0.035, 0.06))
helm.data.materials.append(M["white"])
helm.data.materials.append(M["green"])
for p in helm.data.polygons:
    x = abs(p.center.x)
    if x < 0.015:
        p.material_index = 2
    elif 0.035 < x < 0.06:
        p.material_index = 1


def visor(bm):
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=r * 1.2)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not (f.calc_center_median().normalized().y < -0.3 and 0.45 < f.calc_center_median().normalized().z < 0.78)], context="FACES")


vz = hp("visor", visor, M["visor"], (0, 0.02, 0.03), rot=(-0.2, 0, 0), scale=(1.1, 1.08, 1.06))
vz.modifiers.new("thick", "SOLIDIFY").thickness = 0.012

finish(NAME, col, body, J, extra=chain_bones(spine, parent="spine"))
