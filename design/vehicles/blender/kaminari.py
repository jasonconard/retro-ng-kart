"""
« Kaminari » (vehicles-2.blend → models/kaminari.glb), toon: the spirit of the great
Japanese coupés of the nineties as a toy kart — an angular three-box shape, square
flares over the wheels, a huge front intake, slanted headlights, a high wing on two
legs ("wing_stock"), four round tail lights. An invented car: no maker's shape, name
or badge. The roof is open over the pilot (its head comes out).
"""
col = vehicle_scene("Kaminari")
M = palette("kami", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "frame": "#3a3d46", "steel": "#aab3be", "chrome": "#d6dce4", "carbon": "#24262c",
    "glass": "#33485c", "lamp": "#fdf6d8", "tail": "#ff3b30", "tailIn": "#ffb09a", "amber": "#ff9a2a",
    "seat": "#7a2230", "grip": "#1e1c24", "plate": "#efe9d6",
}, metals=("steel", "chrome"))
parts = []
WZF, WZR, WX = 0.62, -0.62, 0.5
R = 0.31
# ---- each side: one panel, its two wheel arches cut out
TOP = [(-1.06, 0.48), (-0.98, 0.53), (-0.4, 0.5), (0.3, 0.475), (0.98, 0.41), (1.05, 0.33)]


def line(pts, z):
    for (z0, y0), (z1, y1) in zip(pts, pts[1:]):
        if z0 <= z <= z1:
            return y0 + (y1 - y0) * (z - z0) / (z1 - z0)
    return pts[0][1] if z < pts[0][0] else pts[-1][1]


def panel(x0, x1):
    """The side in columns between its top line and its sill or its arches"""
    zs = {-1.06, -0.98, -0.4, 0.0, 0.3, 0.98, 1.05}
    for wz in (WZF, WZR):
        zs |= {round(wz + math.cos(math.radians(a)) * R, 4) for a in range(0, 181, 15)}
    zs = sorted(zs)

    def low(z):
        for wz in (WZF, WZR):
            if abs(z - wz) < R - 1e-3:
                return min(0.22 + math.sqrt(R * R - (z - wz) ** 2), line(TOP, z) - 0.012)
        return 0.13

    def build(bm):
        rows = []
        for z in zs:
            edge = any(abs(abs(z - wz) - R) < 2e-3 for wz in (WZF, WZR))
            rows.append([[bm.verts.new(gv((x, y, z))) for y in (0.13 if edge else low(z), 0.22 if edge else low(z), line(TOP, z))] for x in (x0, x1)])
        for za, zb, A, B in zip(zs, zs[1:], rows, rows[1:]):
            cut = any(abs((za + zb) / 2 - wz) < R for wz in (WZF, WZR))
            for i in (0, 1):
                f = (A[i][1 if cut else 0], B[i][1 if cut else 0], B[i][2], A[i][2])
                bm.faces.new(f)
            bm.faces.new((A[0][2], B[0][2], B[1][2], A[1][2]))
            j = 1 if cut else 0
            bm.faces.new((A[0][j], B[0][j], B[1][j], A[1][j]))
        for r in (rows[0], rows[-1]):
            bm.faces.new((r[0][0], r[1][0], r[1][2], r[0][2]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return mesh_obj("side", build, M["paint"], col, smooth=False)


for s in (-1, 1):
    p = panel(s * 0.4, s * 0.55)
    cuts(p, planes=[(gv((0, y, 0)), Vector(g(0, 1, 0.03)).normalized()) for y in (0.325, 0.365, 0.312, 0.3)])

    def zone(x, y, z):
        t = y + 0.03 * z
        if abs(x) > 0.54:
            if 0.325 < t < 0.365:
                return "stripe"
            if 0.3 < t < 0.312:
                return "pin"
        return "paint"
    paint(p, {k: M[k] for k in ("paint", "stripe", "pin")}, zone)
    parts.append(p)
    # the flares: square, wider than the body
    for wz in (WZF, WZR):
        ring = arc_pts(wz, 0.22, R + 0.055, 178, 2, 6) + arc_pts(wz, 0.22, R, 2, 178, 8)
        parts.append(profile("flare", ring, s * 0.39, s * 0.625, M["paint"], col, bevel=0.014, seg=1))
    # the side skirt, the door's handle and shut lines, the mirror
    parts.append(taper_box((s * 0.55, 0.115, 0), 0.08, 0.05, 0.66, 1, 1, M["carbon"], col, "skirt", bevel=0.012, seg=1))
    for z in (0.25, -0.3):
        parts.append(taper_box((s * 0.551, 0.33, z), 0.006, 0.28, 0.01, 1, 1, M["carbon"], col, "line"))
    parts.append(taper_box((s * 0.553, 0.42, -0.22), 0.012, 0.022, 0.08, 1, 1, M["chrome"], col, "handle"))
    parts.append(taper_box((s * 0.59, 0.545, 0.24), 0.13, 0.075, 0.07, 0.9, 0.75, M["paint"], col, "mirror", bevel=0.015, seg=1))
# ---- the bonnet (its bulge, two vents), the nose, the boot
bonnet = box_from([(-0.41, 0.2, 0.3), (0.41, 0.2, 0.3), (0.41, 0.5, 0.3), (-0.41, 0.5, 0.3), (-0.41, 0.2, 1.03), (0.41, 0.2, 1.03), (0.41, 0.4, 1.0), (-0.41, 0.4, 1.0)], M["paint"], col, "bonnet", bevel=0.014, seg=1)
cuts(bonnet, xs=(-0.13, -0.05, 0.05, 0.13))
paint(bonnet, {k: M[k] for k in ("paint", "stripe")}, lambda x, y, z: "stripe" if y > 0.38 and 0.05 < abs(x) < 0.13 else "paint")
parts.append(bonnet)
for s in (-1, 1):
    v = box_from([(s * 0.2, 0.44, 0.5), (s * 0.33, 0.44, 0.5), (s * 0.33, 0.478, 0.5), (s * 0.2, 0.478, 0.5), (s * 0.21, 0.42, 0.68), (s * 0.32, 0.42, 0.68), (s * 0.32, 0.452, 0.68), (s * 0.21, 0.452, 0.68)], M["carbon"], col, "vent")
    parts.append(v)
boot = box_from([(-0.41, 0.2, -1.04), (0.41, 0.2, -1.04), (0.41, 0.53, -1.0), (-0.41, 0.53, -1.0), (-0.41, 0.2, -0.46), (0.41, 0.2, -0.46), (0.41, 0.53, -0.46), (-0.41, 0.53, -0.46)], M["paint"], col, "boot", bevel=0.014, seg=1)
cuts(boot, xs=(-0.13, -0.05, 0.05, 0.13))
paint(boot, {k: M[k] for k in ("paint", "stripe")}, lambda x, y, z: "stripe" if y > 0.52 and 0.05 < abs(x) < 0.13 else "paint")
parts.append(boot)
parts.append(taper_box((0, 0.13, 0), 0.86, 0.04, 1.9, 1, 1, M["carbon"], col, "floor"))
# ---- the face: a wide intake, its cooler, slanted headlights, a splitter
parts.append(box_from([(-0.33, 0.14, 1.03), (0.33, 0.14, 1.03), (0.38, 0.26, 1.03), (-0.38, 0.26, 1.03), (-0.31, 0.15, 1.062), (0.31, 0.15, 1.062), (0.36, 0.25, 1.062), (-0.36, 0.25, 1.062)], M["carbon"], col, "intake"))
for y in (0.175, 0.205, 0.235):
    parts.append(taper_box((0, y, 1.062), 0.5, 0.012, 0.014, 1, 1, M["steel"], col, "cooler"))
parts.append(taper_box((0, 0.105, 1.03), 1.08, 0.022, 0.16, 0.86, 1, M["carbon"], col, "splitter", bevel=0.006, seg=1))
for s in (-1, 1):
    # (each a wedge falling towards the middle: a frown)
    parts.append(box_from([(s * 0.2, 0.3, 1.0), (s * 0.53, 0.32, 1.0), (s * 0.53, 0.395, 1.0), (s * 0.2, 0.345, 1.0), (s * 0.2, 0.3, 1.06), (s * 0.53, 0.32, 1.058), (s * 0.53, 0.39, 1.045), (s * 0.2, 0.345, 1.056)], M["carbon"], col, "lampBox"))
    parts.append(disc_z("lamp", (s * 0.44, 0.352, 1.058), 0.032, 0.02, M["lamp"], col, 10))
    parts.append(disc_z("lamp2", (s * 0.34, 0.336, 1.062), 0.026, 0.02, M["lamp"], col, 10))
    parts.append(taper_box((s * 0.45, 0.2, 1.055), 0.12, 0.04, 0.02, 1, 1, M["amber"], col, "blinker"))
    # ---- the back: two round lights each side, one bigger
    parts.append(taper_box((s * 0.36, 0.385, -1.05), 0.33, 0.17, 0.03, 1, 1, M["carbon"], col, "tailBox", bevel=0.01, seg=1))
    for x, r in ((0.44, 0.07), (0.28, 0.058)):
        parts.append(disc_z("tail", (s * x, 0.385, -1.07), r, 0.03, M["tail"], col, 14))
        parts.append(disc_z("tailIn", (s * x, 0.385, -1.088), r * 0.45, 0.012, M["tailIn"], col, 10))
parts.append(taper_box((0, 0.36, -1.055), 0.2, 0.09, 0.02, 1, 1, M["plate"], col, "plate", bevel=0.006, seg=1))
parts.append(taper_box((0, 0.17, -1.05), 0.6, 0.09, 0.05, 1, 1, M["carbon"], col, "diffuser", bevel=0.01, seg=1))
for x in (-0.16, 0, 0.16):
    parts.append(taper_box((x, 0.13, -1.08), 0.014, 0.1, 0.1, 1, 1, M["carbon"], col, "strake"))
# ---- the cabin: a slanted windscreen's frame, thick back pillars, the roof open
Y0, Y1 = 0.49, 0.745
for s in (-1, 1):
    parts.append(rod("pillarA", (s * 0.45, Y0 - 0.02, 0.36), (s * 0.35, Y1, 0.1), 0.024, M["paint"], col))
    parts.append(rod("rail", (s * 0.35, Y1, 0.11), (s * 0.35, Y1, -0.42), 0.026, M["paint"], col))
    # (the back pillar: a triangle behind the side window)
    parts.append(box_from([(s * 0.41, Y0, -0.86), (s * 0.45, Y0, -0.86), (s * 0.36, Y1 + 0.02, -0.46), (s * 0.32, Y1 + 0.02, -0.46), (s * 0.41, Y0, -0.42), (s * 0.45, Y0, -0.42), (s * 0.36, Y1 + 0.02, -0.36), (s * 0.32, Y1 + 0.02, -0.36)], M["paint"], col, "pillarC"))
parts.append(taper_box((0, Y1 + 0.004, 0.105), 0.72, 0.034, 0.05, 1, 1, M["stripe"], col, "sunstrip", bevel=0.012, seg=1))
parts.append(taper_box((0, Y1, -0.42), 0.7, 0.05, 0.12, 1, 1, M["paint"], col, "roofBack", bevel=0.015, seg=1))
parts.append(box_from([(-0.41, Y0, -0.82), (0.41, Y0, -0.82), (0.33, Y1, -0.47), (-0.33, Y1, -0.47), (-0.41, Y0, -0.78), (0.41, Y0, -0.78), (0.33, Y1, -0.43), (-0.33, Y1, -0.43)], M["glass"], col, "rearGlass"))
parts.append(taper_box((0, 0.51, 0.31), 0.84, 0.05, 0.1, 1, 0.8, M["carbon"], col, "dash", bevel=0.015, seg=1))
STEER, TILT = (0, 0.53, 0.17), 0.95
parts.append(column(STEER, TILT, 0.24, M, col))
parts += bucket_seat(0.24, -0.16, M, col, h=0.34)
finish_body(parts, (1.25, 2.15, 1.05))
# ---- the high wing, its own object
rw = [wing("rw", (0, 0.86, -0.95), 1.08, 0.23, 0.045, 0.14, M["paint"], col), wing("rw2", (0, 0.92, -1.07), 1.0, 0.09, 0.02, 0.5, M["accent"], col)]
for s in (-1, 1):
    rw.append(profile("rwLeg", [(-0.78, 0.51), (-0.86, 0.85), (-1.0, 0.85), (-0.96, 0.51)], s * 0.33, s * 0.355, M["carbon"], col))
    rw.append(profile("rwEnd", [(-0.8, 0.8), (-0.8, 0.9), (-0.95, 0.96), (-1.12, 0.96), (-1.12, 0.78)], s * 0.535, s * 0.555, M["paint"], col))
join_all(rw, "wing_stock")
exhausts([[(e * 0.36, 0.165, -0.95), (e * 0.36, 0.165, -1.12)] for e in (-1, 1)], 0.04, M, col)
steering(STEER, TILT, M, col)
for s in (-1, 1):
    decal("emblem", (s * 0.552, 0.33, -0.02), (s, 0, 0), (0, 1, 0), 0.17, M["emblem"], col)
decal("emblem", (0, 0.468, 0.6), (0, 1, 0.14), (0, 0, 1), 0.15, M["emblem"], col)
mounts(col, (0, 0.24, -0.16), STEER, (0, 0.55, -0.88), (0.36, 0.165, -1.14), (0, 0.17, 1.03), (-0.36, 0.53, -0.88), (WX, WZF, 1.05, 1.0), (WX, WZR, 1.15, 1.0))
report("kaminari", col)
