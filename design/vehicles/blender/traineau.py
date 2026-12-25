"""
Santa's sleigh (build_third_set.py → models/traineau.glb), toon: a curled wooden body in
the pilot's colours edged with gold, on two long golden runners instead of wheels, a
sack of presents behind the seat, a strap of jingle bells along each side, a lantern, a
fur trim. No reindeer: it goes by itself.

"skis": half the distance between its runners. The game then puts no wheel on its
mounts (they only say where the smoke and the trails leave) and keeps the runners on
the ground whatever the tyres (kart3d.ts).
"""
col = vehicle_scene("Traineau")
M = palette("trai", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "frame": "#3a3d46", "steel": "#aab3be", "chrome": "#d6dce4", "goldChrome": "#f4c542", "fur": "#fffaf0", "wood": "#7a4a2a",
    "sack": "#a8743e", "sackDark": "#8a5a2c", "red": "#d8352f", "green": "#2f9a55", "blue": "#3d7fd6", "ribbon": "#ffe28a", "strap": "#5a2a20", "seat": "#7a1f2a", "grip": "#1e1c24", "lamp": "#ffd97a",
}, metals=("steel", "chrome", "goldChrome"))
parts = []
SX = 0.43
# ---- the runners: a flat blade on the ground, curled up in front, its struts
def sheet(name, pts, w, t, x, mat):
    """A flat strip through side points (z, y): w wide, t thick (up from the points)"""
    up = []
    for i, (z, y) in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        dz, dy = b[0] - a[0], b[1] - a[1]
        n = math.hypot(dz, dy) or 1
        up.append((z - dy / n * t, y + dz / n * t))
    def build(bm):
        rings = []
        for (z, y), (zu, yu) in zip(pts, up):
            rings.append([bm.verts.new(gv(p)) for p in ((x - w / 2, y, z), (x + w / 2, y, z), (x + w / 2, yu, zu), (x - w / 2, yu, zu))])
        for a, b in zip(rings, rings[1:]):
            for i in range(4):
                bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1][::-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return mesh_obj(name, build, M[mat], col, smooth=False)


# the curl: from the ground, up and back over itself
curl = [(-1.02, 0.03), (-0.96, 0.0), (0.62, 0.0)] + [(0.62 + math.sin(a) * r, 0.3 - math.cos(a) * r) for a, r in ((0.35, 0.3), (0.75, 0.3), (1.15, 0.3), (1.6, 0.29), (2.1, 0.27), (2.7, 0.23), (3.4, 0.18), (4.1, 0.14), (4.9, 0.11))]
for s in (-1, 1):
    parts.append(sheet("runner", curl, 0.07, 0.035, s * SX, "goldChrome"))
    parts.append(ball("curlBall", (s * SX, 0.31, 0.575), 0.05, M["accent"], col, u=8, v=6))
    parts.append(rod("rail", (s * SX, 0.2, -0.82), (s * SX, 0.2, 0.62), 0.024, M["wood"], col, sides=6))
    for z in (-0.72, -0.2, 0.32):
        parts.append(tube("strut", [(s * SX, 0.02, z - 0.06), (s * (SX - 0.01), 0.14, z), (s * (SX - 0.07), 0.3, z + 0.02)], 0.022, M["goldChrome"], col, res=2, sides=6))
for z in (-0.72, 0.32):
    parts.append(rod("cross", (-SX, 0.2, z), (SX, 0.2, z), 0.022, M["wood"], col, sides=6))
# ---- the body: two curled sides (a high back, a dip to climb in, a swan's front)
LOW = [(0.5, 0.27), (0.1, 0.24), (-0.5, 0.24), (-0.84, 0.3)]
BACK = [(-0.98, 0.5), (-1.04, 0.76), (-1.03, 0.92), (-0.93, 0.99)]
DIP = [(-0.8, 0.93), (-0.62, 0.8), (-0.42, 0.66), (-0.18, 0.575), (0.1, 0.555), (0.3, 0.6), (0.47, 0.7), (0.62, 0.8), (0.76, 0.85)]
FRONT = [(0.87, 0.82), (0.9, 0.73), (0.85, 0.62), (0.76, 0.48), (0.66, 0.36)]
side = LOW + BACK + DIP + FRONT


for s in (-1, 1):
    parts.append(profile("side", side, s * 0.33, s * 0.375, M["paint"], col))
    # a painted scroll: the thin stripe under the edge
    inner = [(-0.9, 0.86), (-0.76, 0.8), (-0.58, 0.67), (-0.4, 0.55), (-0.17, 0.47), (0.12, 0.45), (0.33, 0.495), (0.52, 0.6), (0.66, 0.7), (0.78, 0.74)]
    parts.append(tube("scroll", [(s * 0.378, y, z) for z, y in inner], 0.012, M["stripe"], col, res=1, sides=4))
    # the edge: gold, all along the top
    edge = BACK[1:] + DIP + FRONT[:3]
    parts.append(tube("edge", [(s * 0.355, y, z) for z, y in edge], 0.028, M["goldChrome"], col, res=1, sides=6))
    # the strap and its bells, hung in waves
    loops = [(-0.66, 0.58), (-0.46, 0.44), (-0.24, 0.4), (0.0, 0.36), (0.24, 0.38), (0.46, 0.46), (0.64, 0.58)]
    parts.append(tube("strap", [(s * 0.385, y, z) for z, y in loops], 0.014, M["strap"], col, res=2, sides=4))
    for z, y in loops[1:-1]:
        parts.append(ball("bell", (s * 0.405, y - 0.03, z), 0.042, M["goldChrome"], col, u=8, v=6))
        parts.append(taper_box((s * 0.438, y - 0.045, z), 0.014, 0.012, 0.05, 1, 1, M["strap"], col, "bellSlot"))
# the floor, the curved front, the back (between the two sides)
def between(name, pts, mat, t=0.03, half=0.335):
    return sheet(name, pts, half * 2, t, 0, mat)


parts.append(between("floor", [(-0.86, 0.29), (-0.5, 0.25), (0.1, 0.25), (0.5, 0.28), (0.66, 0.36)], "wood"))
parts.append(between("front", [(0.64, 0.35), (0.75, 0.48), (0.835, 0.62), (0.88, 0.73), (0.855, 0.81), (0.76, 0.84), (0.63, 0.8), (0.48, 0.71)], "paint"))
parts.append(between("backIn", [(-0.93, 0.98), (-1.02, 0.91), (-1.03, 0.76), (-0.97, 0.5), (-0.83, 0.3)], "paint"))
# the fur: along the top of the front and of the back
parts.append(tube("furF", [(-0.36, 0.72, 0.47), (0, 0.73, 0.475), (0.36, 0.72, 0.47)], 0.045, M["fur"], col, res=2, sides=8))
parts.append(tube("furB", [(-0.37, 1.0, -0.93), (0, 1.03, -0.95), (0.37, 1.0, -0.93)], 0.05, M["fur"], col, res=2, sides=8))
# ---- the seat: a buttoned bench and its fur back rest
parts.append(taper_box((0, 0.36, -0.2), 0.62, 0.15, 0.36, 1, 1, M["seat"], col, "bench", bevel=0.03, seg=1))
parts.append(box_from([(-0.31, 0.4, -0.43), (0.31, 0.4, -0.43), (0.3, 0.76, -0.5), (-0.3, 0.76, -0.5), (-0.31, 0.4, -0.35), (0.31, 0.4, -0.35), (0.3, 0.76, -0.42), (-0.3, 0.76, -0.42)], M["seat"], col, "rest", bevel=0.03, seg=1))
parts.append(tube("furRest", [(-0.29, 0.77, -0.46), (0, 0.78, -0.46), (0.29, 0.77, -0.46)], 0.035, M["fur"], col, res=1, sides=6))
parts.append(taper_box((0, 0.6, 0.36), 0.62, 0.12, 0.08, 1, 1, M["wood"], col, "dash", bevel=0.02, seg=1))
# ---- the sack: fat, tied open, the presents coming out
parts.append(mesh_obj("sack", sphere(0.3, 14, 9, True), M["sack"], col, loc=gv((0, 0.66, -0.73)), scale=(1.06, 0.72, 1.12)))
parts.append(mesh_obj("sackNeck", torus(0.2, 0.05, 14, 6), M["sackDark"], col, loc=gv((0, 0.955, -0.73)), scale=(1.1, 0.85, 1)))


def gift(p, size, turn, box_mat, rib="ribbon"):
    x, y, z = p
    w, h, l = size
    made = [taper_box((0, 0, 0), w, h, l, 1, 1, M[box_mat], col, "gift"),
            taper_box((0, 0, 0), w * 0.2, h * 1.05, l * 1.05, 1, 1, M[rib], col, "ribA"),
            taper_box((0, 0, 0), w * 1.05, h * 1.05, l * 0.2, 1, 1, M[rib], col, "ribB")]
    for k in (-1, 1):
        made.append(ball("bow", (k * 0.03, h / 2 + 0.022, 0), 0.032, M[rib], col, scale=(1.2, 0.7, 0.6), u=6, v=4))
    for o in made:
        o.matrix_world = Matrix.Translation(gv(p)) @ Matrix.Rotation(turn[1], 4, "Z") @ Matrix.Rotation(turn[0], 4, "X") @ Matrix.Rotation(turn[2], 4, "Y") @ Matrix.Translation(o.location)
    return made


parts += gift((-0.12, 1.06, -0.76), (0.19, 0.17, 0.19), (0.1, 0.4, 0.2), "red")
parts += gift((0.11, 1.08, -0.72), (0.16, 0.23, 0.16), (-0.12, -0.3, -0.2), "green")
parts += gift((0.0, 1.05, -0.6), (0.13, 0.13, 0.13), (0.3, 0.8, 0.0), "blue", "fur")
# (a candy cane)
parts.append(tube("cane", [(0.0, 1.0, -0.86), (0.0, 1.28, -0.88), (0.05, 1.35, -0.88), (0.1, 1.29, -0.87)], 0.02, M["fur"], col, res=2, sides=6))
for y in (1.14, 1.22, 1.3):
    parts.append(mesh_obj("caneRing", cyl(0.0225, 0.0225, 0.03, 6), M["red"], col, loc=gv((0.0 if y < 1.3 else 0.01, y, -0.875)), rot=(0, 0.2, 0)))
# ---- the lantern, hung from a hook at the front
parts.append(tube("hook", [(0, 0.8, 0.85), (0, 0.95, 0.88), (0, 1.0, 0.97), (0, 0.95, 1.03)], 0.014, M["goldChrome"], col, res=2, sides=6))
parts.append(mesh_obj("lantern", cyl(0.045, 0.045, 0.09, 8), M["lamp"], col, loc=gv((0, 0.87, 1.03))))
for y, r in ((0.925, 0.055), (0.815, 0.05)):
    parts.append(mesh_obj("lanternCap", cyl(r, r * (0.4 if y > 0.9 else 1), 0.025, 8), M["frame"], col, loc=gv((0, y, 1.03))))
STEER, TILT = (0, 0.71, 0.17), 0.9
parts.append(column(STEER, TILT, 0.22, M, col))
finish_body(parts, (1.05, 2.05, 1.3), skis=SX)
exhausts([[(e * 0.2, 0.21, -0.6), (e * 0.2, 0.21, -0.98)] for e in (-1, 1)], 0.035, M, col)
steering(STEER, TILT, M, col)
for s in (-1, 1):
    decal("emblem", (s * 0.378, 0.72, -0.84), (s, 0, 0), (0, 1, 0), 0.17, M["emblem"], col)
decal("emblem", (0, 0.6, 0.835), (0, -0.35, 1), (0, 1, 0), 0.19, M["emblem"], col)
mounts(col, (0, 0.45, -0.18), STEER, (0, 0.98, -0.98), (0.2, 0.21, -1.0), (0, 0.33, 0.92), (-0.34, 0.95, -0.9), (SX, 0.62, 0.6, 1.0), (SX, -0.72, 0.6, 1.0))
report("traineau", col)
