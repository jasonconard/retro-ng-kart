"""
The flying carp (vehicles-2.blend → models/carpe.glb), toon: a koinobori, the cloth
carp hung up in the spring, on four little wheels: a round open mouth with its white
lips, big ringed eyes, rows of round scales in the pilot's colours, a white belly,
long fins spread like wings, a forked tail streaming behind, a golden pinwheel.
"""
col = vehicle_scene("Carpe")
M = palette("carpe", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "belly": "#fff4e2", "lip": "#ffffff", "throat": "#7a2436", "eye": "#ffffff", "iris": "#f2b52a", "pupil": "#14121c",
    "frame": "#3a3d46", "steel": "#aab3be", "chrome": "#d6dce4", "gold": "#f2b52a", "goldChrome": "#ffd45e", "seat": "#5a3a22", "floor": "#4a2030", "grip": "#1e1c24",
}, metals=("steel", "chrome", "goldChrome"))
parts = []
# (z, middle y, half width, half height), from the mouth back to the tail's root
SEC = [(0.98, 0.45, 0.25, 0.23), (0.9, 0.45, 0.3, 0.275), (0.72, 0.45, 0.35, 0.32), (0.5, 0.45, 0.385, 0.345), (0.28, 0.45, 0.4, 0.35), (0.06, 0.45, 0.405, 0.35),
       (-0.16, 0.45, 0.4, 0.345), (-0.38, 0.455, 0.375, 0.33), (-0.58, 0.47, 0.33, 0.29), (-0.76, 0.49, 0.265, 0.235), (-0.92, 0.51, 0.195, 0.18), (-1.04, 0.53, 0.14, 0.14)]
N = 20


def at(z):
    for a, b in zip(SEC, SEC[1:]):
        if a[0] >= z >= b[0]:
            t = (a[0] - z) / (a[0] - b[0])
            return [a[i] + (b[i] - a[i]) * t for i in range(1, 4)]
    return list((SEC[0] if z > SEC[0][0] else SEC[-1])[1:])


def skin(z, a, out=0.0):
    cy, hw, hh = at(z)
    return Vector((math.cos(a) * (hw + out), cy + math.sin(a) * (hh + out), z))


CK = (-0.15, 0.24, 0.35)  # the cockpit: z, half width, half length


def body_skin(bm):
    rings = [[bm.verts.new(gv(tuple(skin(s[0], math.tau * i / N)))) for i in range(N)] for s in SEC]
    for j in range(len(rings) - 1):
        for i in range(N):
            bm.faces.new((rings[j][i], rings[j][(i + 1) % N], rings[j + 1][(i + 1) % N], rings[j + 1][i]))
    bm.faces.new(rings[-1])
    kill = [f for f in bm.faces if (lambda c: c.z > 0.6 and (c.x / CK[1]) ** 2 + ((-c.y - CK[0]) / CK[2]) ** 2 < 1)(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])


o = mesh_obj("skin", body_skin, M["paint"], col)
o.data.materials.append(M["belly"])
o.data.materials.append(M["stripe"])
for p in o.data.polygons:
    y, z = p.center.z, -p.center.y
    p.material_index = 1 if y < 0.33 else (2 if z > 0.9 else 0)
th = o.modifiers.new("thick", "SOLIDIFY")
th.thickness, th.offset = 0.025, -1
apply_all(o)
parts.append(o)
# ---- the scales: round tiles in staggered rows, two tones, lifted at their back
CO = {"paint": [], "stripe": [], "accent": []}
for r, z in enumerate((0.42, 0.25, 0.08, -0.09, -0.26, -0.43, -0.59, -0.74, -0.88)):
    cy, hw, hh = at(z)
    step = 24
    for k in range(-4, 13):
        a = math.radians(k * step + (step / 2 if r % 2 else 0) - 6)
        if not -0.35 < a < math.pi + 0.35:
            continue
        p = skin(z, a)
        if abs(p.x) < 0.285 and p.y > 0.6 and -0.62 < z < 0.24:
            continue  # the cockpit
        CO["paint" if r % 3 == 0 else ("stripe" if r % 3 == 1 else "accent")].append((z, a))


def scales(items):
    def build(bm):
        for z, a in items:
            cy, hw, hh = at(z)
            size = 0.21 * (hw / 0.4) ** 0.8
            da = size / hw * 0.5
            c = bm.verts.new(gv(tuple(skin(z + 0.03, a, 0.012))))
            rim = []
            n = eco(8, 4)
            for i in range(n):
                t = math.pi * i / (n - 1)
                rim.append(bm.verts.new(gv(tuple(skin(z - math.sin(t) * size * 0.78, a + math.cos(t) * da, 0.012 + 0.022 * math.sin(t))))))
            for u, v in zip(rim, rim[1:]):
                bm.faces.new((c, u, v))
        # outward
        for f in bm.faces:
            f.normal_update()
            m = f.calc_center_median()
            if f.normal.dot(Vector((m.x, 0, m.z - 0.45))) < 0:
                f.normal_flip()
    return build


for key, items in CO.items():
    parts.append(mesh_obj("scales", scales(items), M[key], col, smooth=False))
# ---- the mouth: white lips round a hoop, the dark throat; the eyes, their rings
cy, hw, hh = SEC[0][1:]
lip = mesh_obj("lips", torus(1.0, 0.16, 22, 6), M["lip"], col, loc=gv((0, cy, 0.985)), rot=(math.pi / 2, 0, 0), scale=(hw, hh, 0.3))
parts.append(lip)
parts.append(loft("throat", [(0.9, 0, cy, hw * 0.98, hh * 0.98, 1), (0.89, 0, cy, hw * 0.98, hh * 0.98, 1)], M["throat"], col, n=16, e=1))
for s in (-1, 1):
    a = math.radians(26)
    c = skin(0.73, a if s > 0 else math.pi - a, 0.0)
    nrm = Vector((s * math.cos(a), math.sin(a), 0.28)).normalized()
    rot = gv(tuple(nrm)).to_track_quat("Z", "Y").to_euler()
    for m, r, k in (("eye", 0.135, 0.0), ("iris", 0.1, 0.022), ("pupil", 0.066, 0.04)):
        q = c + nrm * k
        parts.append(mesh_obj(m, cyl(r, r * 0.9, 0.05, 18), M[m], col, loc=gv(tuple(q)), rot=rot))
    q = c + nrm * 0.068 + Vector((0, 0.028, 0.02))
    parts.append(ball("glint", tuple(q), 0.018, M["eye"], col, u=8, v=5))
    # the barbels at the mouth's corners
    parts.append(tube("barbel", [(s * 0.23, 0.33, 0.99), (s * 0.31, 0.25, 1.03), (s * 0.38, 0.24, 0.98), (s * 0.44, 0.29, 0.93)], 0.014, M["accent"], col, res=3, sides=6))


# ---- the fins: ribbed cloth blades
def fin(name, base, tip, mat, col, ribs=5, thick=0.016, jag=0.88):
    """A fan between two edges (lists of 2 points: front, back), its outer edge toothed"""
    def build(bm):
        a0, a1 = (Vector(p) for p in base)
        b0, b1 = (Vector(p) for p in tip)
        lo, hi = [], []
        n = ribs * 2
        for i in range(n + 1):
            t = i / n
            u, v = a0.lerp(a1, t), b0.lerp(b1, t)
            lo.append(bm.verts.new(gv(tuple(u))))
            hi.append(bm.verts.new(gv(tuple(u.lerp(v, 1 if i % 2 == 0 else jag)))))
        for i in range(n):
            bm.faces.new((lo[i], lo[i + 1], hi[i + 1], hi[i]))
    f = mesh_obj(name, build, mat, col, smooth=False)
    so = f.modifiers.new("thick", "SOLIDIFY")
    so.thickness, so.offset = thick, 0
    apply_all(f)
    return f


for s in (-1, 1):
    parts.append(fin("pectoral", [(s * 0.37, 0.4, 0.36), (s * 0.37, 0.38, 0.06)], [(s * 0.78, 0.6, 0.2), (s * 0.68, 0.46, -0.24)], M["accent"], col))
    parts.append(fin("pelvic", [(s * 0.29, 0.31, -0.44), (s * 0.25, 0.33, -0.64)], [(s * 0.52, 0.36, -0.66), (s * 0.42, 0.34, -0.88)], M["accent"], col, ribs=3))
    # the forked tail, its two lobes spread and bent as if in the wind
    parts.append(fin("tail", [(s * 0.02, 0.62, -1.0), (s * 0.02, 0.5, -1.02)], [(s * 0.26, 1.04, -1.34), (s * 0.05, 0.62, -1.36)], M["paint"], col, ribs=5, jag=0.9))
    parts.append(fin("tailLow", [(s * 0.02, 0.52, -1.02), (s * 0.02, 0.42, -1.0)], [(s * 0.05, 0.6, -1.36), (s * 0.24, 0.24, -1.3)], M["stripe"], col, ribs=5, jag=0.9))
parts.append(fin("dorsal", [(0, 0.78, -0.55), (0, 0.66, -0.88)], [(0, 1.02, -0.86), (0, 0.84, -1.08)], M["accent"], col, ribs=4))
# ---- the cockpit: a padded rim, the floor, the backrest
RIM = []
for i in range(20):
    t = math.tau * i / 20
    x, z = math.cos(t) * (CK[1] + 0.025), CK[0] + math.sin(t) * (CK[2] + 0.01)
    cy, hw, hh = at(z)
    RIM.append((x, cy + hh * math.sqrt(max(0, 1 - (x / hw) ** 2)) + 0.004, z))
parts.append(tube("rim", RIM + RIM[:2], 0.04, M["pin"], col, res=1, sides=8, caps=False))
parts.append(mesh_obj("floor", cyl(0.27, 0.27, 0.04, 16), M["floor"], col, loc=gv((0, 0.33, -0.15)), scale=(1, 1.25, 1)))
bk = taper_box((0, 0.68, -0.4), 0.38, 0.32, 0.07, 1, 1, M["seat"], col, "backrest", bevel=0.03, seg=2, smooth=True)
parts.append(bk)
# ---- the golden pinwheel of the pole's top, on the nose
P = Vector((0, 0.9, 0.62))
parts.append(rod("pole", (0, 0.76, 0.62), tuple(P), 0.014, M["goldChrome"], col, sides=6))
parts.append(ball("poleBall", tuple(P), 0.035, M["goldChrome"], col, u=10, v=7))
for i in range(6):
    a = math.tau * i / 6
    d = Vector((math.cos(a), math.sin(a), 0))
    q = Vector((-math.sin(a), math.cos(a), 0))
    c0, c1 = P + d * 0.03, P + d * 0.13

    def blade(bm, c0=c0, c1=c1, q=q):
        v = [bm.verts.new(gv(tuple(p))) for p in (c0, c1 + q * 0.035, c1 + d * 0.02, c1 - q * 0.035)]
        bm.faces.new(v)
    b = mesh_obj("blade", blade, M["gold"], col, smooth=False)
    so = b.modifiers.new("t", "SOLIDIFY")
    so.thickness, so.offset = 0.012, 0
    apply_all(b)
    parts.append(b)
# ---- the wheels' stubs
WF, WR = (0.44, 0.52), (0.46, -0.52)
for s in (-1, 1):
    parts.append(rod("stubF", (s * 0.15, 0.24, WF[1]), (s * WF[0], 0.2, WF[1]), 0.026, M["steel"], col))
    parts.append(rod("stubR", (s * 0.12, 0.26, WR[1]), (s * WR[0], 0.21, WR[1]), 0.026, M["steel"], col))
STEER, TILT = (0, 0.8, 0.17), 0.95
parts.append(column(STEER, TILT, 0.36, M, col))
finish_body(parts, (1.2, 2.2, 1.2))
for s in (-1, 1):
    a = math.radians(4)
    c = skin(0.51, a if s > 0 else math.pi - a, 0.012)
    decal("emblem", tuple(c), (s, 0.06, 0.1), (0, 1, 0), 0.13, M["emblem"], col)
exhausts([[(e * 0.13, 0.27, -0.75), (e * 0.15, 0.28, -1.02)] for e in (-1, 1)], 0.034, M, col)
steering(STEER, TILT, M, col)
mounts(col, (0, 0.5, -0.15), STEER, (0, 0.74, -0.7), (0.15, 0.28, -1.04), (0, 0.24, 1.0), (-0.24, 0.68, -0.6), (*WF, 1, 0.92), (*WR, 1.1, 0.98))
report("carpe", col)
