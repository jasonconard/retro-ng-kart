"""
The drakkar (vehicles.blend → models/drakkar.glb), toon: a clinker-built oak hull
(its strakes in two woods, the top two painted in the pilot's livery), dark
gunwales, a carved dragon rising from the bow (horns, yellow eyes, teeth, a mane),
a curl at the stern, three round shields on each side (the middle ones in the
pilot's colour), planks over the wheels, a bench and backrest, a ship's helm.

Same layout and mount points as the code-built drakkar (models.js). The planks
over the wheels are their own object ("wheel_cover"): the game raises them with
bigger wheels.
"""
import math
from mathutils import Vector

col = vehicle_scene("Drakkar")
M = palette("drakkar", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "oak": "#c08850", "oakDark": "#9a6a3a", "gunwale": "#6a4a2a", "deck": "#a88a66",
    "carve": "#c89a6a", "carveDark": "#8a6a4a", "eye": "#ffd23d", "pupil": "#1c1420", "horn": "#efe6cf",
    "tooth": "#ffffff", "red": "#c8302a", "cream": "#efe6cf", "iron": "#8a919c", "steel": "#c0c6cf",
    "seat": "#6a4a2a", "grip": "#5a3a22", "chrome": "#d6dce4",
}, metals=("iron", "steel", "chrome"))
parts = []


def half(z):
    return 0.6 * math.cos((z / 1.05) * (math.pi / 2)) ** 0.7 + 0.04


def rim_y(z):
    return 0.62 + 0.06 * (z / 0.95) ** 2


def surf_x(z, y):
    """The hull's outer side at height y (its planks included)"""
    depth = 0.42 + 0.1 * abs(z)
    sa = max(-1, min(1, (rim_y(z) - y) / depth))
    return math.cos(math.asin(sa)) * half(z) + 0.03


# ---- the hull: strakes lofted along z, closed at the ends on the stem posts
NS, NZ = 10, 16
ZS = [-0.95 + 1.9 * k / (NZ - 1) for k in range(NZ)]


def hull(bm):
    rings = []
    for z in ZS:
        w, depth = half(z), 0.42 + 0.1 * abs(z)
        ring = []
        for i in range(NS + 1):
            a = math.pi * i / NS
            ring.append(bm.verts.new(gv((math.cos(a) * w, rim_y(z) - math.sin(a) * depth, z))))
        rings.append(ring)
    for k in range(NZ - 1):
        for i in range(NS):
            bm.faces.new((rings[k][i], rings[k][i + 1], rings[k + 1][i + 1], rings[k + 1][i]))
    for s, ring in ((1, rings[-1]), (-1, rings[0])):
        tip = bm.verts.new(gv((0, 0.6, 1.07 * s)))
        for i in range(NS):
            bm.faces.new((ring[i], ring[i + 1], tip))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])


hl = mesh_obj("hull", hull, M["oak"], col, smooth=False)
# the strakes: the top two painted (livery), then the two woods alternating
for m in ("oakDark", "paint", "stripe"):
    hl.data.materials.append(M[m])
for p in hl.data.polygons:
    c = p.center
    gx, gy, gz = c.x, c.z, -c.y
    w = max(half(gz), 0.05)
    a = math.atan2(rim_y(gz) - gy, gx / w * (0.42 + 0.1 * abs(gz)))  # the angle round the section
    strake = min(int(a / math.pi * NS), NS - 1)
    top = min(strake, NS - 1 - strake)
    p.material_index = 2 if top == 0 else (1 if top % 2 else 0)  # the top strake painted
th = hl.modifiers.new("thick", "SOLIDIFY")
th.thickness = 0.03
th.offset = 1
apply_all(hl)
parts.append(hl)
# the gunwales, the keel
for s in (-1, 1):
    parts.append(tube("gunwale", [(s * half(z), rim_y(z) + 0.012, z) for z in ZS[1:-1:2]] + [(s * half(ZS[-2]), rim_y(ZS[-2]) + 0.012, ZS[-2])], 0.03, M["gunwale"], col))
parts.append(tube("keel", [(0, 0.6, -1.06), (0, 0.24, -0.8), (0, 0.15, 0), (0, 0.24, 0.8), (0, 0.6, 1.06)], 0.03, M["gunwale"], col))
# the deck
parts.append(taper_box((0, 0.2, 0), 0.62, 0.04, 1.3, 0.75, 1, M["deck"], col, "deck", bevel=0.01, seg=1))  # inside the hull

# ---- the dragon: a carved neck from the bow, its head, jaw, eyes, horns, mane
neck = {
    "a": (gv((0, 0.56, 1.0)), 0.11, 0.11), "b": (gv((0, 0.74, 1.12)), 0.1, 0.1), "c": (gv((0, 0.95, 1.17)), 0.09, 0.09),
    "d": (gv((0, 1.1, 1.13)), 0.085, 0.085), "e": (gv((0, 1.2, 1.2)), 0.12, 0.115), "f": (gv((0, 1.24, 1.32)), 0.105, 0.095),
    "g": (gv((0, 1.22, 1.45)), 0.065, 0.055),
}
dn = skin_body("dragon", neck, [("a", "b"), ("b", "c"), ("c", "d"), ("d", "e"), ("e", "f"), ("f", "g")], col, sub=1, decimate=1)
dn.data.materials.append(M["carve"])
parts.append(dn)
jaw = {"a": (gv((0, 1.12, 1.22)), 0.065, 0.06), "b": (gv((0, 1.1, 1.33)), 0.058, 0.05), "c": (gv((0, 1.11, 1.43)), 0.04, 0.035)}
dj = skin_body("jaw", jaw, [("a", "b"), ("b", "c")], col, sub=1, decimate=1)
dj.data.materials.append(M["carveDark"])
parts.append(dj)
# the details sit on the carved surface itself (found by casting rays onto it: the
# smoothed skin is thinner than its radii)
bpy.context.view_layer.update()


def on_head(obj, start, direction, sink=0.0):
    """The point where a ray (game coordinates) meets obj, pushed `sink` inside"""
    o, dvec = gv(start), Vector(g(*direction)).normalized()
    ok, loc, nor, _ = obj.ray_cast(o, dvec)
    if not ok:
        raise RuntimeError(f"no surface from {start}")
    return loc + dvec * sink, nor


for s in (-1, 1):
    # the eyes on the sides of the head, a little forward, looking ahead and out
    p, n = on_head(dn, (s * 0.4, 1.255, 1.36), (-s, 0, 0), 0.014)
    look = (n + Vector(g(0, 0, 1)) * 0.8).normalized()
    parts.append(mesh_obj("eye", sphere(0.034, 10, 8), M["eye"], col, loc=p))
    pu = mesh_obj("pupil", sphere(0.014, 8, 6), M["pupil"], col, loc=p + look * 0.03, scale=(1, 1, 1.6))
    parts.append(pu)
    p, n = on_head(dn, (s * 0.06, 1.7, 1.17), (0, -1, 0), 0.03)  # the horns, from above
    parts.append(mesh_obj("horn", cyl(0.04, 0.0, 0.22, 8), M["horn"], col, loc=p + Vector(g(0, 0.08, -0.08)), rot=(-0.7, 0, -s * 0.35)))
    p, n = on_head(dn, (s * 0.026, 1.24, 1.8), (0, 0, -1), 0.004)  # the nostrils, from the front
    parts.append(mesh_obj("nostril", sphere(0.013, 6, 4), M["pupil"], col, loc=p))
    for i in range(3):  # teeth hanging from the upper jaw, from below
        p, n = on_head(dn, (s * 0.04, 0.9, 1.3 + i * 0.05), (0, 1, 0), 0.008)
        parts.append(mesh_obj("tooth", cyl(0.011, 0.0, 0.032, 5), M["tooth"], col, loc=p + Vector(g(0, -0.014, 0)), rot=(math.pi, 0, 0)))
for i in range(6):  # the mane: spikes down the back of the neck
    t = i / 5
    p = Vector(neck["e"][0]).lerp(Vector(neck["b"][0]), t)
    parts.append(mesh_obj("mane", cyl(0.035, 0.0, 0.09, 4), M["carveDark"], col, loc=p + Vector((0, 0.07, 0.02)), rot=(-0.9 - t * 0.5, 0, 0), scale=(0.35, 1, 1)))
# the stern curl
curl = {"a": (gv((0, 0.58, -1.0)), 0.09, 0.09), "b": (gv((0, 0.76, -1.1)), 0.08, 0.08), "c": (gv((0, 0.94, -1.14)), 0.07, 0.07),
        "d": (gv((0, 1.06, -1.08)), 0.06, 0.06), "e": (gv((0, 1.09, -0.98)), 0.045, 0.045), "f": (gv((0, 1.03, -0.92)), 0.03, 0.03)}
sc = skin_body("curl", curl, [("a", "b"), ("b", "c"), ("c", "d"), ("d", "e"), ("e", "f")], col, sub=1, decimate=1)
sc.data.materials.append(M["carve"])
parts.append(sc)

SY = 0.47  # the shields' centre height
# ---- the shields: two painted halves, an iron rim, a boss (the middle ones in
# the pilot's colour)
for s in (-1, 1):
    for z in (-0.5, 0, 0.5):
        x = s * (half(z) + 0.055)  # hung outside the gunwale
        sh = mesh_obj("shield", cyl(0.13, 0.13, 0.03, 16), M["red"], col, loc=gv((x, SY, z)), rot=(0, math.pi / 2, 0))
        sh.data.materials.append(M["accent" if z == 0 else "red"])
        sh.data.materials.append(M["cream"])
        apply_all(sh)
        cuts(sh, ys=(SY,), zs=(z,))
        for p in sh.data.polygons:  # quartered: two coloured quarters, two cream
            gz, gy = -p.center.y - z, p.center.z - SY
            p.material_index = 1 if gz * gy >= 0 else 2
        parts.append(sh)
        parts.append(mesh_obj("shieldRim", torus(0.13, 0.013, 16, 5), M["iron"], col, loc=gv((x + s * 0.004, SY, z)), rot=(0, math.pi / 2, 0)))
        parts.append(mesh_obj("boss", sphere(0.04, 10, 6), M["steel"], col, loc=gv((x + s * 0.016, SY, z)), scale=(0.6, 1, 1)))

# ---- the bench, its backrest, the helm's post
parts.append(taper_box((0, 0.26, -0.14), 0.42, 0.06, 0.36, 1, 1, M["seat"], col, "bench", bevel=0.015, seg=1))
back = taper_box((0, 0.44, -0.34), 0.44, 0.36, 0.08, 1, 1, M["deck"], col, "backrest", bevel=0.015, seg=1)
back.data.transform(Matrix.Translation(-gv((0, 0.44, -0.34))))
back.location = gv((0, 0.44, -0.34))
back.rotation_euler = (-0.2, 0, 0)
parts.append(back)
TILT = 0.95
STEER = Vector((0, 0.6, 0.2))
d = Vector((0, math.cos(TILT), -math.sin(TILT)))
parts.append(rod("post", tuple(STEER - d * 0.4), tuple(STEER - d * 0.02), 0.028, M["gunwale"], col))

body = join_all(parts, "body")
body["foot_w"], body["foot_l"], body["foot_h"] = 1.3, 2.5, 1.3

# ---- the emblem: on the bow, each side
for s in (-1, 1):
    z = 0.72
    decal("emblem", (s * surf_x(z, 0.47), 0.47, z), (s, 0, 0.45), (0, 1, 0), 0.13, M["emblem"], col)

# ---- the planks over the wheels (raised in the game with bigger wheels)
cov = [taper_box((0, 0.47, z), 0.8, 0.04, 0.34, 1, 1, M["deck"], col, "cover", bevel=0.01, seg=1) for z in (0.56, -0.56)]
join_all(cov, "wheel_cover")

# ---- the stock exhausts: two iron pipes out of the stern
ex = []
for e in (-1, 1):
    ex.append(rod("pipe", (e * 0.12, 0.42, -0.86), (e * 0.15, 0.43, -1.1), 0.032, M["chrome"], col))
    ex.append(mesh_obj("ring", torus(0.034, 0.01, 10, 5), M["iron"], col, loc=gv((e * 0.15, 0.43, -1.1)), rot=(math.pi / 2, 0, 0)))
join_all(ex, "exhaust_stock")

# ---- the ship's helm: a wooden rim, six spokes out to handles, a brass hub
sw = [mesh_obj("helmRim", torus(0.11, 0.02, 20, 6), M["oak"], col, rot=(math.pi / 2, 0, 0))]
for i in range(6):
    a = math.tau * i / 6
    sp = rod("spoke", (0, 0, 0), (math.cos(a) * 0.165, math.sin(a) * 0.165, 0), 0.011, M["oakDark"], col, sides=6)
    sw.append(sp)
    sw.append(mesh_obj("knob", sphere(0.018, 8, 6), M["grip"], col, loc=gv((math.cos(a) * 0.17, math.sin(a) * 0.17, 0))))
sw.append(mesh_obj("hub", cyl(0.035, 0.035, 0.03, 10), M["accent"], col, rot=(math.pi / 2, 0, 0)))
steer = join_all(sw, "steer")
steer.location = gv(tuple(STEER))
steer.rotation_euler = (math.pi / 2 - TILT, 0, 0)

for nm, p in (("m_seat", (0, 0.29, -0.14)), ("m_steer", tuple(STEER)), ("m_wing", (0, 0.62, -0.86)),
              ("m_exhaust_R", (-0.15, 0.43, -1.12)), ("m_exhaust_L", (0.15, 0.43, -1.12)),
              ("m_bumper", (0, 0.3, 1.1)), ("m_antenna", (-0.3, 0.6, -0.7)),
              ("w_front_R", (-0.46, 0.22, 0.56)), ("w_front_L", (0.46, 0.22, 0.56)),
              ("w_rear_R", (-0.46, 0.22, -0.56)), ("w_rear_L", (0.46, 0.22, -0.56))):
    mount(nm, p, col)
print("drakkar tris", sum(tris(o) for o in col.objects if o.type == "MESH"))
