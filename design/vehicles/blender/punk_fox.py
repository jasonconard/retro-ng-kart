"""
Punk Fox (medium): an orange fox, white chest and muzzle, a black leather jacket
open in front (popped collar edged in red, spikes on the shoulders, a chain), purple jeans,
brown boots, dark paws; a black mohawk, dark sunglasses, big pointed ears; a bushy
tail out to the side of the seat, white at its tip (it sways).
"""
import math
from mathutils import Vector

ID, NAME = "punk-fox", "PunkFox"
col = fresh(NAME)
M = palette(ID, {
    "fur": "#e8782a", "white": "#fbf4ea", "jacket": "#24222a", "steel": "#c9d1da", "jeans": "#4a3a78",
    "boot": "#3a2418", "paw": "#2a2228", "mohawk": "#1e1c24", "shades": "#141218", "nose": "#1a1418",
    "eye": "#1c1420", "inner": "#3a2a2a", "mouth": "#5a2a2a", "red": "#d42a2a",
})
M["skin"] = M["fur"]
V, E, J = humanoid(w=1.06, h=1.06, belly=0.95, chest=1.05)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.4)
VN = 0.06 / 0.25


def zone(x, y, z):
    arm = y > 0.26 and (abs(x) > 0.185 or (z > 0.13 and abs(x) > 0.035 and (z > 0.26 or abs(x) > 0.07)))
    if arm:
        if z > 0.3:
            return "paw"
        if z > 0.27:
            return "fur"  # the fur at the wrist
        return "jacket"
    if y > 0.58:
        return "fur"
    if y < 0.07 and z > 0.35:
        return "boot"
    if y < 0.2:
        return "jeans"
    if z > 0 and abs(x) < 0.055 + VN * (y - 0.2):
        return "white"  # the chest fur in the jacket's opening
    return "jacket"


cuts(body, ys=(0.07, 0.2, 0.58), zs=(0.27, 0.3),
     planes=[((0.055, 0, 0.2), (1, 0, -VN)), ((-0.055, 0, 0.2), (1, 0, VN))])
paint(body, {k: M[k] for k in ("fur", "white", "jacket", "jeans", "boot", "paw")}, zone)
# the popped collar edged with a red band, spikes on the shoulders, a chain at the hip
def collar_box(bm):
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0.2), plane_no=(0, 0, 1))


for s in (-1, 1):
    c = mesh_obj("collar", collar_box, M["jacket"], col, loc=g(s * 0.1, 0.62, -0.02), rot=(-0.3, s * 0.2, s * 0.5), scale=(0.12, 0.024, 0.12))
    c.data.materials.append(M["red"])
    top = max(v.co.z for v in c.data.vertices)
    for p in c.data.polygons:
        if p.center.z > top * 0.4:
            p.material_index = 1
    c["bone"] = "chest"
    for i, (dx, dy, dz) in enumerate(((0.15, 0.585, -0.03), (0.19, 0.575, 0.0), (0.225, 0.555, 0.03), (0.185, 0.58, -0.06))):
        out = Vector((s * 0.55, 0, 0.85)).normalized()  # pointing up and out
        sp = mesh_obj("spike", cyl(0.026, 0.0, 0.095, 6), M["steel"], col, loc=g(s * dx, dy, dz))
        sp.rotation_mode = "QUATERNION"
        sp.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(out)
        sp["bone"] = "chest"
for i in range(7):
    a = i / 6
    mesh_obj("link", torus(0.012, 0.004, 8, 4), M["steel"], col, loc=g(0.12 + a * 0.08, 0.17 - math.sin(a * math.pi) * 0.04, 0.12 - a * 0.1), rot=(0, (i % 2) * math.pi / 2, 0.6))["bone"] = "spine"

# the tail, from under the seat out to the right, curling up; white tip
spine = [g(0.03, 0.14, -0.08), g(0.2, 0.14, -0.3), g(0.36, 0.2, -0.36), g(0.48, 0.32, -0.34)]
tail = chain_tube("tail", spine, [0.05, 0.085, 0.08, 0.03], col, [M["fur"], M["white"]], tip=0.72)

# ---- the head: a fox face, sunglasses, the mohawk, big ears
r = 0.18
HC = g(0, 0.82, 0.03)
head, hp = human_head(col, HC, r, M["fur"])
head.data.materials.append(M["white"])
for p in head.data.polygons:  # white cheeks and jaw
    c = p.center
    if c.y < -r * 0.35 and c.z < -0.02:
        p.material_index = 1
toon_face(hp, r, M, None, eyes=False, nose=0, ears=False)
# the muzzle: a short snout with a black nose
hp("muzzle", sphere(0.07, 14, 10), M["white"], (0, -r * 0.9, -0.05), scale=(0.9, 1.15, 0.7))
hp("nose", sphere(0.024, 10, 8), M["nose"], (0, -r * 1.27, -0.03), scale=(1.2, 0.9, 0.85))
face_line(head, col, [(-0.04, -0.105), (-0.015, -0.115), (0.015, -0.112), (0.045, -0.095)], M["mouth"], r=0.005)  # a cocky grin
# the sunglasses: two dark lenses and a bar
for s in (-1, 1):
    hp("lens", sphere(0.05, 14, 8), M["shades"], (s * 0.062, -r * 0.88, 0.04), rot=(0, 0, s * 0.15), scale=(1.15, 0.35, 0.72))
hp("shadesBridge", cyl(0.009, 0.009, 0.06, 6), M["shades"], (0, -r * 0.985, 0.052), rot=(0, math.pi / 2, 0))
# the ears: tall and pointed, dark inside
for s, n in ((-1, "R"), (1, "L")):
    base = HC + Vector((s * 0.11, 0.02, 0.13))
    e1 = mesh_obj("ear", cyl(0.075, 0.0, 0.25, 10), M["fur"], col, loc=base + Vector((0, 0, 0.06)), rot=(0.1, s * 0.35, 0), scale=(1, 0.5, 1))
    e2 = mesh_obj("earIn", cyl(0.05, 0.0, 0.18, 8), M["inner"], col, loc=base + Vector((s * 0.01, -0.022, 0.08)), rot=(0.1, s * 0.35, 0), scale=(1, 0.3, 1))
    e1["bone"] = e2["bone"] = "ear." + n
# the mohawk: a row of black spikes from the brow to the nape
for i in range(6):
    a = math.radians(64 + i * 24)  # from the brow, over the top, to the nape
    pos = Vector((0, -math.cos(a) * r * 1.0, math.sin(a) * r * 1.05))
    hp("spike", cyl(0.04, 0.0, 0.13 - abs(i - 2) * 0.012, 6), M["mohawk"], tuple(pos + pos.normalized() * 0.04), rot=(math.pi / 2 - a, 0, 0), scale=(0.45, 1, 1))

ears = []
for s, n in ((-1, "R"), (1, "L")):
    b0 = HC + Vector((s * 0.11, 0.02, 0.12))
    ears.append(("ear." + n, b0, b0 + Vector((s * 0.06, 0, 0.2)), "head", False))
finish(NAME, col, body, J, extra=chain_bones(spine, parent="spine") + ears)
