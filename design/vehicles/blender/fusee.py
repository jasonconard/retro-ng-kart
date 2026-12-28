"""
The champion's rocket (build_fourth_set.py → models/fusee.glb), toon: a plump cartoon
rocket lying down, its nose a little up as on its ramp: a white hull, a red nose cone,
three rounded red fins (the two at the sides over the rear wheels), a porthole on each
flank, the cockpit in a wide band of the pilot's colours, one fat nozzle behind. On
three real wheels: one under the nose, in its fork, two at the back.

Read by the game (kart3d.ts):
- both front mounts on the axis (x = 0): a single front wheel;
- an exhaust mount's SCALE: how much bigger its flame is;
- "wing_stock": the top fin, gone under an accessory that takes its place.
"""
col = vehicle_scene("Fusee")
M = palette("fusee", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "shell": "#f8f4ea", "red": "#e23b32", "redDark": "#b3262a", "glass": "#5cc8f0", "glint": "#ffffff",
    "frame": "#3a3d46", "steel": "#aab3be", "chrome": "#d6dce4", "goldChrome": "#f2b52a", "seat": "#5a3a22", "floor": "#3b2a30", "soot": "#2a2228", "ember": "#ffb02e", "grip": "#1e1c24",
}, metals=("steel", "chrome", "goldChrome"))
FAR = globals().get("LEVEL") == "-mini"
parts = []


def axis(z):
    """The hull's axis: its nose up"""
    return 0.53 + 0.16 * z


# (z, radius), from the nose's tip back to the tail
SEC = [(1.14, 0.03), (1.1, 0.085), (1.02, 0.145), (0.9, 0.2), (0.76, 0.245), (0.72, 0.255), (0.56, 0.292), (0.4, 0.318), (0.32, 0.33), (0.29, 0.333),
       (0.12, 0.346), (-0.08, 0.35), (-0.28, 0.345), (-0.46, 0.33), (-0.49, 0.327), (-0.64, 0.302), (-0.78, 0.262), (-0.88, 0.215)]
N = 20
BAND = (0.29, -0.46)  # the livery's band, a thin line at each end


def radius(z):
    for a, b in zip(SEC, SEC[1:]):
        if a[0] >= z >= b[0]:
            return a[1] + (b[1] - a[1]) * (a[0] - z) / (a[0] - b[0])
    return SEC[0][1] if z > SEC[0][0] else SEC[-1][1]


def skin(z, a, out=0.0):
    r = radius(z) + out
    return Vector((math.cos(a) * r, axis(z) + math.sin(a) * r, z))


CK = (-0.15, 0.225, 0.34)  # the cockpit: z, half width, half length


def hull(bm):
    rings = [[bm.verts.new(gv(tuple(skin(s[0], math.tau * i / N)))) for i in range(N)] for s in SEC]
    for a, b in zip(rings, rings[1:]):
        for i in range(N):
            bm.faces.new((a[i], a[(i + 1) % N], b[(i + 1) % N], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    kill = [f for f in bm.faces if (lambda c: c.z > 0.68 and (c.x / CK[1]) ** 2 + ((-c.y - CK[0]) / CK[2]) ** 2 < 1)(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])


o = mesh_obj("hull", hull, M["shell"], col)
for m in ("red", "paint", "pin", "stripe"):
    o.data.materials.append(M[m])
for p in o.data.polygons:
    z = -p.center.y
    if z > 0.76:
        p.material_index = 1
    elif z > 0.72 or z < -0.78:
        p.material_index = 4 if z > 0 else 1
    elif 0.29 < z < 0.32 or -0.49 < z < -0.46:
        p.material_index = 3
    elif BAND[1] < z < BAND[0]:
        p.material_index = 2
th = o.modifiers.new("thick", "SOLIDIFY")
th.thickness, th.offset = 0.025, -1
apply_all(o)
parts.append(o)

# ---- the portholes: a golden ring, blue glass, a glint
for s in (-1, 1):
    a = math.radians(14)
    c = skin(0.52, a if s > 0 else math.pi - a, 0.0)
    nrm = Vector((s * math.cos(a), math.sin(a), 0.2)).normalized()
    rot = gv(tuple(nrm)).to_track_quat("Z", "Y").to_euler()
    parts.append(mesh_obj("glass", cyl(0.088, 0.08, 0.05, 16), M["glass"], col, loc=gv(tuple(c)), rot=rot))
    parts.append(mesh_obj("ring", torus(0.092, 0.024, 16, 6), M["goldChrome"], col, loc=gv(tuple(c + nrm * 0.016)), rot=rot))
    q = c + nrm * 0.03 + Vector((0, 0.03, 0.028))
    parts.append(ball("glint", tuple(q), 0.02, M["glint"], col, u=8, v=5))
# rivets round the nose cone
if not FAR:
    for k in range(9):
        a = math.radians(-30 + 30 * k)
        parts.append(ball("rivet", tuple(skin(0.68, a, 0.002)), 0.014, M["steel"], col, u=6, v=4))
# the nose's tip
parts.append(ball("tip", (0, axis(1.14), 1.15), 0.045, M["goldChrome"], col, u=10, v=7))


# ---- the fins: rounded, swept back
def fin(name, a, outline, mat, thick=0.055):
    """A blade standing on the hull at the angle a: outline [(z, distance to the axis), …]"""
    d, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))

    def build(bm):
        rows = []
        for k in (-1, 1):
            rows.append([bm.verts.new(gv(tuple(Vector((0, axis(z), z)) + d * r + side * (k * thick / 2)))) for z, r in outline])
        n = len(outline)
        bm.faces.new(rows[0])
        bm.faces.new(rows[1][::-1])
        for i in range(n):
            bm.faces.new((rows[0][i], rows[1][i], rows[1][(i + 1) % n], rows[0][(i + 1) % n]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    f = mesh_obj(name, build, mat, col, smooth=False)
    if not FAR:
        b = f.modifiers.new("bevel", "BEVEL")
        b.width, b.segments, b.limit_method, b.angle_limit = 0.02, eco(2, 1), "ANGLE", math.radians(50)
        apply_all(f)
    return f


SWEPT = [(-0.3, 0.3), (-0.42, 0.44), (-0.58, 0.58), (-0.76, 0.68), (-0.94, 0.72), (-1.06, 0.7), (-1.1, 0.63), (-1.05, 0.52), (-0.96, 0.4), (-0.87, 0.28), (-0.86, 0.18), (-0.6, 0.2)]
for a in (math.radians(17), math.pi - math.radians(17)):
    parts.append(fin("fin", a, SWEPT, M["red"]))

# ---- the cockpit: a padded rim, the floor, the backrest
RIM = []
for i in range(20):
    t = math.tau * i / 20
    x, z = math.cos(t) * (CK[1] + 0.025), CK[0] + math.sin(t) * (CK[2] + 0.012)
    r = radius(z)
    RIM.append((x, axis(z) + math.sqrt(max(0, r * r - x * x)) + 0.004, z))
parts.append(tube("rim", RIM + RIM[:2], 0.04, M["stripe"], col, res=1, sides=8, caps=False))
parts.append(mesh_obj("floor", cyl(0.25, 0.25, 0.04, 16), M["floor"], col, loc=gv((0, 0.4, -0.15)), scale=(1, 1.3, 1)))
parts.append(taper_box((0, 0.73, -0.41), 0.36, 0.26, 0.07, 1, 1, M["seat"], col, "backrest", bevel=0.03, seg=2, smooth=True))

# ---- the wheels: a fork under the nose, two stubs behind
WF, WR = (0.0, 0.8), (0.5, -0.56)
FR, RR = 0.86, 1.06
axle = 0.22 * FR
parts.append(rod("kingpin", (0, axis(WF[1]) - 0.16, WF[1]), (0, 0.425, WF[1]), 0.05, M["steel"], col, sides=10))
parts.append(taper_box((0, 0.425, WF[1]), 0.33, 0.04, 0.1, 1, 1, M["redDark"], col, "crown", bevel=0.012, seg=1))
for s in (-1, 1):
    parts.append(rod("leg", (s * 0.145, 0.43, WF[1]), (s * 0.145, axle - 0.03, WF[1]), 0.022, M["steel"], col))
    parts.append(disc_x("nut", (s * 0.148, axle, WF[1]), 0.045, 0.045, M["goldChrome"], col, seg=8))
    parts.append(rod("stub", (s * 0.12, 0.31, WR[1] + 0.02), (s * WR[0], 0.22 * RR, WR[1]), 0.032, M["steel"], col))
    parts.append(rod("strut", (s * 0.22, 0.27, WR[1] + 0.2), (s * (WR[0] - 0.12), 0.23, WR[1]), 0.02, M["steel"], col))
parts.append(rod("axle", (-0.145, axle, WF[1]), (0.145, axle, WF[1]), 0.018, M["steel"], col, sides=6))

STEER, TILT = (0, 0.87, 0.17), 0.95
parts.append(column(STEER, TILT, 0.4, M, col))
finish_body(parts, (1.3, 2.25, 1.3))

# ---- the top fin, an object of its own
top = fin("top", math.pi / 2, SWEPT, M["red"])
top.name = top.data.name = "wing_stock"

# ---- the emblem on the band, each side
for s in (-1, 1):
    a = math.radians(6)
    c = skin(-0.1, a if s > 0 else math.pi - a, 0.003)
    decal("emblem", tuple(c), (s, 0.1, 0), (0, 1, 0), 0.17, M["emblem"], col)

# ---- the nozzle: a flange, a throat, a fat bell, the embers inside
TAIL = [(-0.85, 0.2, "steel"), (-0.895, 0.205, "steel"), (-0.9, 0.13, "frame"), (-0.94, 0.125, "frame"), (-0.96, 0.155, "chrome"), (-1.02, 0.198, "chrome"), (-1.1, 0.232, "chrome"),
        (-1.115, 0.232, "goldChrome"), (-1.115, 0.205, "goldChrome"), (-1.02, 0.165, "soot"), (-0.975, 0.1, "ember"), (-0.97, 0.01, "ember")]
keys = ["steel", "frame", "chrome", "goldChrome", "soot", "ember"]
SIDES = eco(18, 10)
if FAR:
    SIDES = 8


def nozzle(bm):
    rings = [[bm.verts.new(gv((math.cos(math.tau * i / SIDES) * r, axis(-1.0) + math.sin(math.tau * i / SIDES) * r, z))) for i in range(SIDES)] for z, r, _ in TAIL]
    for (a, b), (_, _, key) in zip(zip(rings, rings[1:]), TAIL[1:]):
        for i in range(SIDES):
            f = bm.faces.new((a[i], b[i], b[(i + 1) % SIDES], a[(i + 1) % SIDES]))
            f.material_index = keys.index(key)
    bm.faces.new(rings[-1]).material_index = keys.index("ember")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    # (the bell is open at its root: its outside outwards)
    outer = max(bm.faces, key=lambda f: Vector((f.calc_center_median().x, f.calc_center_median().z - axis(-1.0))).length)
    c = outer.calc_center_median()
    if outer.normal.dot(Vector((c.x, 0, c.z - axis(-1.0)))) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])


bell = mesh_obj("exhaust_stock", nozzle, None, col)
for k in keys:
    bell.data.materials.append(M[k])

steering(STEER, TILT, M, col)
mounts(col, (0, 0.58, -0.15), STEER, (0, 0.78, -0.72), (0.1, axis(-1.0), -1.05), (0, 0.5, 0.98), (-0.2, 0.74, -0.6), (*WF, 0.8, FR), (*WR, 1.1, RR))
for o in col.objects:
    if o.name.startswith("m_exhaust_"):
        o.scale = (2.2,) * 3
report("fusee", col)
