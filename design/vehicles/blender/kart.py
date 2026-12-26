"""
The kart (vehicles.blend → models/kart.glb), toon, its livery recoloured in the
game: rounded side pods and a bonnet in the pilot's paint, sport stripes rising
towards the front, the emblem stickers; a tube frame, nerf bars and bumpers; the
bucket seat; the engine (fins, air filter, exhausts); the steering column and the
steering wheel ("steer", its own object: the game turns it).

Same layout and mount points as the code-built kart (models.js), so the pilot,
the wheels, the accessories and the effects keep their places.
"""
import math
from mathutils import Vector

NAME = "kart"
col = vehicle_scene("Kart")
M = palette("kart", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "frame": "#3a3d46", "steel": "#aab3be", "chrome": "#d6dce4", "carbon": "#24262c",
    "seat": "#5a2a3a", "seatDark": "#3a1a26", "engine": "#6c727c", "filter": "#d8352a", "grip": "#1e1c24",
    "rubber": "#2a2830",
}, metals=("steel", "chrome", "engine"))
parts = []
# (the far model, build_light_vehicles.py: one plain stripe, no pin line)
FAR = globals().get("LEVEL") == "-mini"

# ---- the side pods: rounded, tapering to the front; two sport lines rising forward
K = 0.12  # the lines' rise


def pod_zone(x, y, z):
    t = y - K * (z + 0.06)
    if 0.248 < t < 0.288:
        return "stripe"
    if 0.222 < t < 0.236 and not FAR:
        return "pin"
    return "paint"


for s in (-1, 1):
    pod = taper_box((s * 0.42, 0.24, -0.06), 0.22, 0.17, 0.84, 0.82, 0.76, M["paint"], col, "pod", bevel=0.035, seg=3, smooth=True)
    planes = []
    for c in (0.248, 0.288) if FAR else (0.248, 0.288, 0.222, 0.236):
        planes.append((gv((0, c + K * 0.06, 0)), Vector(g(0, 1, -K)).normalized()))
    cuts(pod, planes=planes)
    paint(pod, {k: M[k] for k in ("paint", "stripe", "pin")}, pod_zone)
    for p in pod.data.polygons:  # the lines only along the sides, not round the ends
        if abs(p.normal.x) < 0.6:
            p.material_index = 0
    parts.append(pod)

# ---- the bonnet: lower at the front, two racing stripes and a pin line on top
def bonnet_zone(x, y, z):
    if y > 0.29 or z > 0.84:
        if (0 if FAR else 0.05) <= abs(x) < 0.1:
            return "stripe"
        if abs(x) < 0.012:
            return "pin"
    return "paint"


bon = taper_box((0, 0.25, 0.6), 0.62, 0.2, 0.56, 0.56, 0.52, M["paint"], col, "bonnet", bevel=0.04, seg=3, smooth=True)
cuts(bon, xs=(-0.1, 0.1) if FAR else (-0.1, -0.05, -0.012, 0.012, 0.05, 0.1))
paint(bon, {k: M[k] for k in ("paint", "stripe", "pin")}, bonnet_zone)
parts.append(bon)
# a little nose bumper in rubber
parts.append(taper_box((0, 0.2, 0.9), 0.36, 0.08, 0.06, 0.9, 0.9, M["rubber"], col, "nose", bevel=0.02, seg=2, smooth=True))

# ---- the frame: floor pan, rails, nerf bars, bumpers, axles
parts.append(taper_box((0, 0.12, 0), 0.8, 0.03, 1.5, 0.8, 1, M["frame"], col, "floor", bevel=0.01, seg=1))
for s in (-1, 1):
    parts.append(rod("rail", (s * 0.34, 0.13, -0.78), (s * 0.3, 0.13, 0.82), 0.024, M["frame"], col))
    parts.append(tube("nerf", [(s * 0.32, 0.13, 0.42), (s * 0.5, 0.15, 0.32), (s * 0.56, 0.16, 0.12), (s * 0.56, 0.16, -0.16), (s * 0.5, 0.15, -0.36), (s * 0.33, 0.13, -0.46)], 0.022, M["steel"], col))
parts.append(tube("bumperF", [(-0.3, 0.13, 0.8), (-0.4, 0.15, 0.88), (-0.2, 0.16, 0.95), (0.2, 0.16, 0.95), (0.4, 0.15, 0.88), (0.3, 0.13, 0.8)], 0.026, M["steel"], col))
parts.append(tube("bumperR", [(-0.34, 0.14, -0.76), (-0.5, 0.17, -0.86), (-0.3, 0.19, -0.93), (0.3, 0.19, -0.93), (0.5, 0.17, -0.86), (0.34, 0.14, -0.76)], 0.026, M["steel"], col))
parts.append(rod("axle", (-0.6, 0.22, -0.6), (0.6, 0.22, -0.6), 0.022, M["steel"], col))
for s in (-1, 1):
    parts.append(rod("stub", (s * 0.3, 0.16, 0.6), (s * 0.6, 0.22, 0.6), 0.02, M["steel"], col))

# ---- the dashboard (carbon), the steering column
dash = taper_box((0, 0.36, 0.38), 0.66, 0.035, 0.12, 1, 1, M["carbon"], col, "dash", bevel=0.012, seg=2)
dash.rotation_euler = (-0.25, 0, 0)  # (the box was built in place: tilt about its centre)
dash.location = gv((0, 0.36, 0.38))
for v in dash.data.vertices:
    v.co -= dash.location
dash.data.update()
parts.append(dash)
TILT = 0.95
STEER = Vector((0, 0.5, 0.22))
d = Vector((0, math.cos(TILT), -math.sin(TILT)))
parts.append(rod("column", tuple(STEER - d * 0.39), tuple(STEER - d * 0.02), 0.024, M["frame"], col))

# ---- the bucket seat: a base, a curved shell around the back, a dark rim
parts.append(taper_box((0, 0.18, -0.14), 0.42, 0.06, 0.36, 1, 1, M["seat"], col, "seatBase", bevel=0.02, seg=2, smooth=True))


def bucket(bm):
    n, rows = eco(14, 6, 0.5), eco(4, 2, 0.5)
    vs = []
    for j in range(rows + 1):
        h = j / rows
        ring = []
        for i in range(n + 1):
            a = math.pi * (0.28 + 0.72 * i / n)  # from one side, round the back, to the other
            rr = 0.23 - 0.03 * h
            x = math.cos(a) * rr
            zz = -math.sin(a) * rr * 0.62
            ring.append(bm.verts.new(gv((x, 0.2 + h * 0.4, -0.2 + zz - h * 0.09))))
        vs.append(ring)
    for j in range(rows):
        for i in range(n):
            bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])


sh = mesh_obj("bucket", bucket, M["seat"], col)
so = sh.modifiers.new("thick", "SOLIDIFY")
so.thickness = 0.04
so.offset = 0
sb = sh.modifiers.new("bevel", "BEVEL")
sb.width = 0.012
sb.segments = eco(2, 1)
apply_all(sh)
parts.append(sh)
# quilting lines on the shell's inside
for k in range(3):
    a = math.pi * (0.4 + 0.2 * (k + 0.5))
    x, zz = math.cos(a) * 0.205, -math.sin(a) * 0.205 * 0.62
    parts.append(rod("quilt", (x, 0.24, -0.2 + zz + 0.02), (x * 0.9, 0.56, -0.2 + zz * 0.9 - 0.07), 0.008, M["seatDark"], col, sides=4))

# ---- the engine: a rounded block, finned cylinder head, red air filter, exhausts
parts.append(taper_box((0, 0.26, -0.64), 0.3, 0.2, 0.26, 1, 1, M["engine"], col, "block", bevel=0.03, seg=2, smooth=True))
parts.append(mesh_obj("head", cyl(0.09, 0.1, 0.16, 12), M["engine"], col, loc=gv((0, 0.44, -0.64))))
FINS = eco(4, 3)
for i in range(FINS):
    parts.append(mesh_obj("fin", cyl(0.13, 0.13, 0.012, 14), M["steel"], col, loc=gv((0, 0.39 + i * 0.105 / (FINS - 1), -0.64))))
parts.append(mesh_obj("plug", cyl(0.02, 0.02, 0.06, 6), M["chrome"], col, loc=gv((0, 0.55, -0.64))))
f = mesh_obj("filter", cyl(0.07, 0.07, 0.14, 12), M["filter"], col, loc=gv((-0.22, 0.32, -0.62)), rot=(0, math.pi / 2, 0))
fb = f.modifiers.new("bevel", "BEVEL")
fb.width = 0.015
fb.segments = eco(2, 1)
apply_all(f)
parts.append(f)
parts.append(rod("intake", (-0.15, 0.32, -0.62), (-0.08, 0.3, -0.62), 0.03, M["chrome"], col))
# the stock exhausts: their own object (the game hides them under the bigger ones
# of the "echappement" accessory)
ex_parts = []
for e in (-1, 1):
    ex_parts.append(tube("exhaust", [(0.1 * e, 0.3, -0.6), (0.16 * e, 0.27, -0.7), (0.14 * e, 0.29, -0.8), (0.12 * e, 0.3, -0.86)], 0.026, M["chrome"], col))
    ex_parts.append(mesh_obj("tip", torus(0.026, 0.008, 10, 5), M["frame"], col, loc=gv((0.12 * e, 0.3, -0.86)), rot=(math.pi / 2, 0, 0)))
join_all(ex_parts, "exhaust_stock")
# a number plate on the back of the seat, in the accent colour
parts.append(taper_box((0, 0.46, -0.44), 0.2, 0.13, 0.015, 1, 1, M["accent"], col, "plate", bevel=0.01, seg=1))

body = join_all(parts, "body")
body["foot_w"], body["foot_l"], body["foot_h"] = 1.4, 1.9, 1.0

# ---- the emblem stickers: on each pod's outer side, on the bonnet
for s in (-1, 1):
    zc = -0.3
    t = (zc + 0.48) / 0.84  # along the pod, back to front
    xo = 0.42 + 0.11 * (1 - 0.18 * t)  # its outer side there
    decal("emblem", (s * xo, 0.245, zc), (s, 0, 0), (0, 1, 0), 0.12, M["emblem"], col)
top = 0.35 - 0.048 * ((0.62 - 0.32) / 0.56)
decal("emblem", (0, top + 0.002, 0.62), (0, 1, 0.09), (0, 0, 1), 0.13, M["emblem"], col)

# ---- the steering wheel: its own object at the steer mount, tilted to face the
# pilot (the game turns it about its axis): a taped rim, three spokes, a hub
sw_parts = []
rim = mesh_obj("swRim", torus(0.11, 0.022, 20, 6), M["grip"], col, rot=(math.pi / 2, 0, 0))
sw_parts.append(rim)
for a in (0, 2 * math.pi / 3, 4 * math.pi / 3):
    ang = a - math.pi / 2
    sp = mesh_obj("spoke", lambda bm: bmesh.ops.create_cube(bm, size=1), M["steel"], col, loc=(math.cos(ang) * 0.05, 0, math.sin(ang) * 0.05), rot=(0, -ang, 0), scale=(0.1, 0.016, 0.022))
    sw_parts.append(sp)
sw_parts.append(mesh_obj("hub", cyl(0.035, 0.035, 0.03, 10), M["accent"], col, rot=(math.pi / 2, 0, 0)))
steer = join_all(sw_parts, "steer")
steer.location = gv(tuple(STEER))
steer.rotation_euler = (math.pi / 2 - TILT, 0, 0)

# ---- the mount points (game coordinates, as in models.js)
for nm, p in (("m_seat", (0, 0.24, -0.14)), ("m_steer", tuple(STEER)), ("m_wing", (0, 0.44, -0.8)),
              ("m_exhaust_R", (-0.12, 0.3, -0.86)), ("m_exhaust_L", (0.12, 0.3, -0.86)),
              ("m_bumper", (0, 0.17, 0.95)), ("m_antenna", (-0.36, 0.34, -0.7)),
              ("w_front_R", (-0.6, 0.22, 0.6)), ("w_front_L", (0.6, 0.22, 0.6)),
              ("w_rear_R", (-0.6, 0.22, -0.6)), ("w_rear_L", (0.6, 0.22, -0.6))):
    mount(nm, p, col)
print("kart tris", tris(body) + tris(steer))
