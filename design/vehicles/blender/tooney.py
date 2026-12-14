"""
Tooney (light gabarit): a cream bunny, white belly, cartoon gloves, a red knitted
scarf whose tail flies back, aviator goggles on the brow, long floppy ears.
Run in Blender after pilot_kit.py: exec(open(KIT).read()); exec(open(THIS).read())
"""
import math
from mathutils import Vector

ID, NAME = "tooney", "Tooney"
col = fresh(NAME)

M = palette(ID, {
    "fur": "#f2dcb4", "belly": "#fffaf0", "glove": "#ffffff", "pink": "#f4a2b8", "cheek": "#f7b6c4",
    "knit": "#d8352a", "stripe": "#f6d36a", "leather": "#7a4a26", "steel": "#b7c0ca", "glass": "#6cc8ec",
    "eye": "#1c1420", "white": "#ffffff", "nose": "#e2849e",
})

# ---- the body: a pear of fur, round thighs, long rabbit feet, gloved hands
V = {
    "pelvis": (g(0, 0.07, -0.01), 0.14, 0.12),
    "belly": (g(0, 0.19, 0.02), 0.185, 0.17),
    "chest": (g(0, 0.31, 0.01), 0.15, 0.13),
    "neck": (g(0, 0.42, 0.02), 0.075, 0.07),
    "neck2": (g(0, 0.47, 0.02), 0.07, 0.065),
}
E = [("pelvis", "belly"), ("belly", "chest"), ("chest", "neck"), ("neck", "neck2")]
for s, n in ((-1, "R"), (1, "L")):
    V.update({
        "hip" + n: (g(s * 0.085, 0.07, 0.05), 0.085, 0.085),
        "knee" + n: (g(s * 0.095, 0.08, 0.2), 0.065, 0.065),
        "ankle" + n: (g(s * 0.1, 0.02, 0.29), 0.05, 0.05),
        "heel" + n: (g(s * 0.1, -0.02, 0.29), 0.06, 0.045),
        "toe" + n: (g(s * 0.105, -0.02, 0.47), 0.06, 0.035),
        "clav" + n: (g(s * 0.08, 0.37, 0.0), 0.09, 0.08),
        "shoulder" + n: (g(s * 0.15, 0.355, 0.01), 0.05, 0.05),
        "elbow" + n: (g(s * 0.19, 0.27, 0.13), 0.04, 0.04),
        "wrist" + n: (g(s * 0.12, 0.29, 0.24), 0.034, 0.034),
        "hand" + n: (g(s * 0.1, 0.3, 0.29), 0.058, 0.048),
        "fing" + n: (g(s * 0.095, 0.3, 0.34), 0.048, 0.038),
        "thumb" + n: (g(s * 0.06, 0.33, 0.29), 0.02, 0.02),
    })
    E += [("pelvis", "hip" + n), ("hip" + n, "knee" + n), ("knee" + n, "ankle" + n), ("ankle" + n, "heel" + n), ("heel" + n, "toe" + n),
          ("chest", "clav" + n), ("clav" + n, "shoulder" + n), ("shoulder" + n, "elbow" + n), ("elbow" + n, "wrist" + n),
          ("wrist" + n, "hand" + n), ("hand" + n, "fing" + n), ("hand" + n, "thumb" + n)]
body = skin_body(NAME, V, E, col, sub=2, decimate=0.4)


def zone(x, y, z):
    if y > 0.2 and (abs(x) > 0.15 or z > 0.1):  # arms
        return "glove" if z > 0.22 else "fur"
    if y < 0.1 and z > 0.38:  # toes
        return "belly"
    if z > 0.06 and 0.1 < y < 0.38 and abs(x) < 0.11:  # the belly patch
        return "belly"
    return "fur"


paint(body, {k: M[k] for k in ("fur", "belly", "glove")}, zone)
# glove cuffs, the pompom tail
for s in (-1, 1):
    c = mesh_obj("cuff", torus(0.04, 0.014, 14, 6), M["glove"], col, loc=g(s * 0.125, 0.29, 0.235), rot=(math.radians(80), 0, s * 0.5))
    c["bone"] = "forearm." + ("L" if s > 0 else "R")
mesh_obj("tail", sphere(0.07, 10, 8), M["belly"], col, loc=g(0, 0.12, -0.17))["bone"] = "spine"

# ---- the head: big and round, a muzzle, a pink nose, buck teeth, big eyes
HC = g(0, 0.62, 0.02)
head = mesh_obj("head", sphere(0.2, 24, 16), M["fur"], col, loc=HC)
bm = bmesh.new()
bm.from_mesh(head.data)
for v in bm.verts:
    x, y, z = v.co
    v.co.z *= 0.94
    if y > 0:
        v.co.y *= 0.9
    if z < 0:
        v.co.x *= 1 + 0.08 * (-z / 0.2)  # chubby cheeks
bm.to_mesh(head.data)
bm.free()
head["bone"] = "head"
parts = [head]


def hp(name, build, mat, off, rot=(0, 0, 0), scale=(1, 1, 1)):
    o = mesh_obj(name, build, mat, col, loc=HC + Vector(off), rot=rot, scale=scale)
    o["bone"] = "head"
    parts.append(o)
    return o


for s in (-1, 1):
    hp("muzzle", sphere(0.06, 12, 8), M["belly"], (s * 0.045, -0.165, -0.06), scale=(1, 0.75, 0.8))
    hp("cheek", sphere(0.03, 10, 6), M["cheek"], (s * 0.115, -0.145, -0.04), scale=(1, 0.35, 0.7))
    hp("eyeW", sphere(0.05, 14, 10), M["white"], (s * 0.07, -0.168, 0.035), rot=(0, 0, s * 0.1), scale=(0.75, 0.4, 1.05))
    hp("eyeP", sphere(0.034, 12, 8), M["eye"], (s * 0.066, -0.184, 0.028), scale=(0.72, 0.3, 1.0))
    hp("eyeH", sphere(0.01, 8, 6), M["white"], (s * 0.056, -0.194, 0.05), scale=(1, 0.3, 1))
    # buck teeth: two flat plates hanging under the muzzle, facing forward
    tooth = hp("tooth", lambda bm: bmesh.ops.create_cube(bm, size=1), M["white"], (s * 0.0125, -0.192, -0.112), rot=(0.12, 0, 0), scale=(0.022, 0.012, 0.032))
    tooth.data.polygons.foreach_set("use_smooth", [False] * len(tooth.data.polygons))
hp("nose", sphere(0.022, 10, 8), M["nose"], (0, -0.205, -0.03), scale=(1.2, 0.8, 0.85))
# goggles on the brow: a leather strap, two steel rims, blue lenses
# the strap runs through the goggles' centres (hidden behind them), lower at the back
hp("strap", torus(0.208, 0.014, 28, 6), M["leather"], (0, 0.0, 0.04), rot=(-0.41, 0, 0), scale=(1.0, 0.94, 1))
for s in (-1, 1):
    d = Vector((s * 0.32, -0.75, 0.58)).normalized()
    q = Vector((0, 0, 1)).rotation_difference(d)
    rim = hp("rim", cyl(0.055, 0.05, 0.05, 14), M["steel"], tuple(d * 0.205))
    rim.rotation_mode = "QUATERNION"
    rim.rotation_quaternion = q
    lens = hp("lens", cyl(0.046, 0.046, 0.012, 14), M["glass"], tuple(d * 0.232))
    lens.rotation_mode = "QUATERNION"
    lens.rotation_quaternion = q

# ---- the ears: long, flat, pink inside, a little bent back; each on its bone
for s, n in ((-1, "R"), (1, "L")):
    base = HC + Vector((s * 0.08, 0.02, 0.15))
    for name, mat, r, sc, off in (("ear", M["fur"], 1, (0.065, 0.032, 0.21), 0), ("earIn", M["pink"], 1, (0.042, 0.02, 0.17), -0.014)):
        e = mesh_obj(name, sphere(r, 12, 10), mat, col, loc=base + Vector((s * 0.025, off, 0.17)), rot=(0.18, s * 0.05, -s * 0.2), scale=sc)
        e["bone"] = "ear." + n

# ---- the scarf: a knitted ring around the neck, its tail flying back
mesh_obj("scarf", torus(0.095, 0.042, 20, 8), M["knit"], col, loc=g(0, 0.44, 0.01), scale=(1, 0.95, 1))["bone"] = "chest"
mesh_obj("knot", sphere(0.045, 10, 8), M["knit"], col, loc=g(0.07, 0.42, 0.09))["bone"] = "chest"
tail = chain_strip("scarfTail", [g(0.06, 0.43, -0.09), g(0.08, 0.42, -0.2), g(0.1, 0.43, -0.32), g(0.11, 0.45, -0.44)],
                   [0.06, 0.058, 0.055, 0.05], col, mats=[M["knit"]], nu=4, thick=0.02)
tail.data.materials.append(M["stripe"])
for p in tail.data.polygons:  # yellow knitted stripes across the tail
    p.material_index = 1 if int((-p.center.y + 0.09) / 0.07) % 2 else 0
print("body", tris(body), "parts", len(col.objects))

# ---- the skeleton, the weights, one mesh
J = {
    "spine0": g(0, 0.1, 0), "spine1": g(0, 0.3, 0), "chest1": g(0, 0.44, 0.01),
    "head0": g(0, 0.46, 0.02), "head1": g(0, 0.8, 0.02),
    "shoulder": g(0.15, 0.355, 0.01), "elbow": g(0.19, 0.27, 0.13), "wrist": g(0.12, 0.29, 0.24), "hand": g(0.095, 0.3, 0.34),
    "hip": g(0.085, 0.07, 0.05), "knee": g(0.095, 0.08, 0.2), "ankle": g(0.1, 0.02, 0.29), "toe": g(0.105, -0.02, 0.47),
}
bones = standard_bones(J)
for s, n in ((-1, "R"), (1, "L")):
    b0 = HC + Vector((s * 0.08, 0.02, 0.13))
    bones.append(("ear." + n, b0, b0 + Vector((s * 0.06, 0.04, 0.36)), "head", False))
spine = [g(0.06, 0.43, -0.09), g(0.08, 0.42, -0.2), g(0.1, 0.43, -0.32), g(0.11, 0.45, -0.44)]
for k in range(3):
    bones.append((f"cape_{k + 1}", spine[k], spine[k + 1], "chest" if k == 0 else f"cape_{k}", k > 0))
rig = build_rig(NAME + "_rig", bones, col)
auto = [b[0] for b in bones if not b[0].startswith(("cape_", "ear."))]
skin_to(body, rig, auto)
rigids = [o for o in col.objects if o.type == "MESH" and "bone" in o]
for o in rigids:
    apply_all(o)
    rigid(o, o["bone"])
join_into(rigids + [tail], body)
body.name = body.data.name = NAME
print("tris", tris(body), "unweighted", sum(1 for v in body.data.vertices if not any(x.weight > 1e-3 for x in v.groups)))
