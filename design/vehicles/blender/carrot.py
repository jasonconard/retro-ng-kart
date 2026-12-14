"""
The carrot (vehicles.blend → models/carotte.glb), toon: a ridged carrot lying along
z, its tip forward, a rounded back; a cockpit cut into its top (the pale flesh
inside, a leather rim in the pilot's paint); a racing band round it (the livery's
stripe and pin line), the emblem on each side; a tuft of greens behind; little
root hairs; a sport steering wheel; two exhausts poking out of the back.

Same layout and mount points as the code-built carrot (models.js).
"""
import math
from mathutils import Vector

col = vehicle_scene("Carotte")
M = palette("carotte", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "skin": "#f07a1c", "ridge": "#c85a12", "flesh": "#ffb066", "hair": "#a8501a",
    "stem": "#6aa060", "leaf": "#7cc068", "leafDark": "#4e8a44", "frame": "#3a3d46", "steel": "#aab3be",
    "chrome": "#d6dce4", "seat": "#5a3a22", "floor": "#3a2412", "grip": "#1e1c24",
}, metals=("steel", "chrome"))
parts = []

# ---- the carrot: rings from the tip back to a rounded end, ridged
TIP, BASE, R0, R1, CY, SQ = 0.925, -0.825, 0.06, 0.42, 0.42, 0.92
N = 18


def radius(z):
    if z >= BASE:
        return R0 + (R1 - R0) * (TIP - z) / (TIP - BASE)
    t = (BASE - z) / (R1 * 0.42)  # the rounded back (flattened)
    return R1 * math.sqrt(max(0.0, 1 - t * t))


def carrot(bm):
    zs = [TIP - (TIP - BASE) * k / 14 for k in range(15)]
    zs += [BASE - R1 * 0.42 * math.sin(math.pi / 2 * k / 4) for k in range(1, 4)]
    rings = []
    for j, z in enumerate(zs):
        k = 1.03 if (j % 2 == 0 and z > BASE) else 0.97  # the ridges
        r = radius(z) * (k if z > BASE else 1)
        rings.append([bm.verts.new(gv((math.cos(a) * r, CY + math.sin(a) * r * SQ, z))) for a in (math.tau * i / N for i in range(N))])
    for j in range(len(rings) - 1):
        for i in range(N):
            bm.faces.new((rings[j][i], rings[j][(i + 1) % N], rings[j + 1][(i + 1) % N], rings[j + 1][i]))
    tip = bm.verts.new(gv((0, CY, TIP + 0.05)))
    for i in range(N):
        bm.faces.new((rings[0][(i + 1) % N], rings[0][i], tip))
    back = bm.verts.new(gv((0, CY, BASE - R1 * 0.42)))
    for i in range(N):
        bm.faces.new((rings[-1][i], rings[-1][(i + 1) % N], back))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])


body0 = mesh_obj("carrot", carrot, M["skin"], col)
for m in ("ridge", "stripe", "pin", "flesh"):
    body0.data.materials.append(M[m])
# the cockpit: its opening in the top
CK = (0.0, -0.18, 0.23, 0.33)  # x, z, half width, half length
bm = bmesh.new()
bm.from_mesh(body0.data)
kill = [f for f in bm.faces if (lambda c: c.z > CY + 0.1 and (c.x / CK[2]) ** 2 + ((-c.y - CK[1]) / CK[3]) ** 2 < 1)(f.calc_center_median())]
bmesh.ops.delete(bm, geom=kill, context="FACES")
# the opening's edge, in order round the loop (for the rim)
edge = [e for e in bm.edges if e.is_boundary and min(v.co.z for v in e.verts) > CY + 0.05]
loop = [edge[0].verts[0]]
left = set(edge)
cur = loop[0]
while left:
    nxt = next((e for e in left if cur in e.verts), None)
    if not nxt:
        break
    left.discard(nxt)
    cur = nxt.other_vert(cur)
    if cur is loop[0]:
        break
    loop.append(cur)
RIM = [Vector(v.co) for v in loop]
bm.to_mesh(body0.data)
bm.free()
# the ridges darker, the racing band (stripe, a pin line each side)
for p in body0.data.polygons:
    gz = -p.center.y
    if 0.3 < gz < 0.4:
        p.material_index = 2
    elif 0.27 < gz <= 0.3 or 0.4 <= gz < 0.43:
        p.material_index = 3
    elif gz > BASE:
        ring = int((TIP - gz) / ((TIP - BASE) / 14))
        p.material_index = 1 if ring % 2 else 0
th = body0.modifiers.new("thick", "SOLIDIFY")
th.thickness = 0.03
th.offset = -1
th.material_offset = 4  # the inside: pale flesh
th.material_offset_rim = 4
apply_all(body0)
# the solidify's inner shell takes index + 4: fold the overflow back to the flesh
for p in body0.data.polygons:
    if p.material_index > 4:
        p.material_index = 4
parts.append(body0)

# ---- the cockpit: a leather rim in the pilot's paint, a dark floor, the backrest
# the rim follows the opening's edge (a closed tube through its points)
cu = bpy.data.curves.new("rim", "CURVE")
cu.dimensions = "3D"
cu.bevel_depth = 0.035
cu.bevel_resolution = 1
cu.resolution_u = 3
sp = cu.splines.new("NURBS")  # smooth: the edge's points only pull on it
sp.points.add(len(RIM) - 1)
for pt, v in zip(sp.points, RIM):
    pt.co = (v.x, v.y, v.z + 0.012, 1)
sp.order_u = 4
sp.use_cyclic_u = True
ro = bpy.data.objects.new("cockpitRim", cu)
col.objects.link(ro)
select([ro], ro)
bpy.ops.object.convert(target="MESH")
ro = bpy.context.view_layer.objects.active
ro.data.materials.clear()
ro.data.materials.append(M["paint"])
for p in ro.data.polygons:
    p.use_smooth = True
parts.append(ro)
parts.append(mesh_obj("floor", cyl(0.27, 0.27, 0.04, 20), M["floor"], col, loc=gv((0, 0.3, -0.18)), scale=(1, 1.25, 1)))
back = taper_box((0, 0.62, -0.36), 0.4, 0.34, 0.08, 1, 1, M["seat"], col, "backrest", bevel=0.02, seg=2, smooth=True)
back.data.transform(Matrix.Translation(-gv((0, 0.62, -0.36))))
back.location = gv((0, 0.62, -0.36))
back.rotation_euler = (-0.2, 0, 0)
parts.append(back)

# ---- root hairs: a few thin dark lines poking out of the skin
import random
rnd = random.Random(5)
for k in range(10):
    z = rnd.uniform(-0.6, 0.8)
    a = rnd.uniform(math.pi * 1.1, math.pi * 1.9) if k % 3 else rnd.uniform(0.2, math.pi - 0.2)
    if a < math.pi and -0.6 < z < 0.25:
        continue  # not round the cockpit
    r = radius(z)
    p0 = Vector((math.cos(a) * r, CY + math.sin(a) * r * SQ, z))
    d = Vector((math.cos(a), math.sin(a), 0.4)).normalized()
    parts.append(rod("hair", tuple(p0 - d * 0.01), tuple(p0 + d * 0.06), 0.006, M["hair"], col, sides=4))

# ---- the greens: stems out of the back, each with three leaflets
for i in range(4):
    a = ((i - 1.5) / 1.5) * 0.55
    stem = Vector((math.sin(a) * 0.5, math.cos(a), -0.55)).normalized()
    foot = Vector((math.sin(a) * 0.05, 0.62, -0.98))
    parts.append(tube("stem", [tuple(foot), tuple(foot + stem * 0.25), tuple(foot + stem * 0.48 + Vector((0, 0.04, 0)))], 0.02, M["stem"], col))
    for k in range(4):
        c = foot + stem * (0.24 + k * 0.08)
        side = 1 if k % 2 else -1
        lf = mesh_obj("leaf", sphere(0.08, 8, 6), M["leaf" if k % 2 else "leafDark"], col,
                      loc=gv(tuple(c + Vector((side * 0.06, 0.02, 0)))), rot=(0.6, side * 0.7, a), scale=(0.55, 1.4, 0.25))
        parts.append(lf)
    parts.append(mesh_obj("leafTop", sphere(0.09, 8, 6), M["leaf"], col, loc=gv(tuple(foot + stem * 0.52)), rot=(0.5, 0, a), scale=(0.6, 1.5, 0.3)))

# ---- no chassis: each wheel on a short stub out of the carrot itself
WF, WR = (0.3, 0.42), (0.5, -0.58)  # the wheels: (x, z) front, rear
for s in (-1, 1):
    parts.append(rod("stubF", (s * 0.08, 0.3, WF[1]), (s * WF[0], 0.22, WF[1]), 0.024, M["steel"], col))
    parts.append(rod("stubR", (s * 0.25, 0.25, WR[1]), (s * WR[0], 0.22, WR[1]), 0.026, M["steel"], col))
TILT = 0.95
STEER = Vector((0, 0.74, 0.18))
d = Vector((0, math.cos(TILT), -math.sin(TILT)))
parts.append(rod("column", tuple(STEER - d * 0.36), tuple(STEER - d * 0.02), 0.024, M["frame"], col))

body = join_all(parts, "body")
body["foot_w"], body["foot_l"], body["foot_h"] = 1.24, 2.05, 1.2

# ---- the emblem on each side, ahead of the cockpit
for s in (-1, 1):
    z = 0.12
    r = radius(z)
    a = math.radians(28)
    pos = (s * math.cos(a) * r, CY + math.sin(a) * r * SQ, z)
    decal("emblem", pos, (s * math.cos(a), math.sin(a), 0.2), (0, 1, 0), 0.13, M["emblem"], col)

# ---- the stock exhausts, out of the rounded back
ex = []
for e in (-1, 1):
    ex.append(rod("pipe", (e * 0.16, 0.31, -0.88), (e * 0.17, 0.32, -1.06), 0.034, M["chrome"], col))
    ex.append(mesh_obj("ring", torus(0.036, 0.01, 10, 5), M["frame"], col, loc=gv((e * 0.17, 0.32, -1.06)), rot=(math.pi / 2, 0, 0)))
join_all(ex, "exhaust_stock")

# ---- the steering wheel: a taped rim, three spokes, a hub in the pilot's colour
sw = [mesh_obj("swRim", torus(0.11, 0.022, 20, 6), M["grip"], col, rot=(math.pi / 2, 0, 0))]
for a in (0, 2 * math.pi / 3, 4 * math.pi / 3):
    ang = a - math.pi / 2
    sw.append(mesh_obj("spoke", lambda bm: bmesh.ops.create_cube(bm, size=1), M["steel"], col, loc=(math.cos(ang) * 0.05, 0, math.sin(ang) * 0.05), rot=(0, -ang, 0), scale=(0.1, 0.016, 0.022)))
sw.append(mesh_obj("hub", cyl(0.035, 0.035, 0.03, 10), M["accent"], col, rot=(math.pi / 2, 0, 0)))
steer = join_all(sw, "steer")
steer.location = gv(tuple(STEER))
steer.rotation_euler = (math.pi / 2 - TILT, 0, 0)

for nm, p in (("m_seat", (0, 0.45, -0.16)), ("m_steer", tuple(STEER)), ("m_wing", (0, 0.66, -0.74)),
              ("m_exhaust_R", (-0.17, 0.32, -1.08)), ("m_exhaust_L", (0.17, 0.32, -1.08)),
              ("m_bumper", (0, 0.22, 0.86)), ("m_antenna", (-0.3, 0.6, -0.62)),
              ("w_front_R", (-WF[0], 0.22, WF[1])), ("w_front_L", (WF[0], 0.22, WF[1])),
              ("w_rear_R", (-WR[0], 0.22, WR[1])), ("w_rear_L", (WR[0], 0.22, WR[1]))):
    mount(nm, p, col)
print("carotte tris", sum(tris(o) for o in col.objects if o.type == "MESH"))
