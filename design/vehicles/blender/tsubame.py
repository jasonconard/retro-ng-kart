"""
« Tsubame » (the swallow; build_third_set.py → models/tsubame.glb), toon: the spirit of
the light open Japanese roadsters of the early 2000s as a toy kart — a long smooth
bonnet, wheels pushed out to the corners, a short tail, long swept-back headlights, two
hoops behind the seat, no roof. An invented car: no maker's shape, name or badge.
"""
col = vehicle_scene("Tsubame")
M = palette("tsub", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "frame": "#3a3d46", "steel": "#aab3be", "chrome": "#d6dce4", "carbon": "#24262c",
    "glass": "#8fc4dc", "lamp": "#fdf6d8", "lampBox": "#5c6672", "tail": "#ff3b30", "tailIn": "#ffb09a", "amber": "#ff9a2a",
    "seat": "#8a2430", "seatIn": "#b04050", "grip": "#1e1c24", "plate": "#efe9d6",
}, metals=("steel", "chrome"))
parts = []
WZF, WZR, WX, R = 0.66, -0.6, 0.5, 0.285
AY = 0.22
# along the car: half width at the shoulder, the shoulder's height, the middle's height
RIBS = [(-1.02, 0.42, 0.46, 0.475), (-0.97, 0.47, 0.5, 0.52), (-0.85, 0.52, 0.52, 0.54), (-0.6, 0.555, 0.525, 0.55), (-0.42, 0.55, 0.505, 0.54), (-0.2, 0.53, 0.475, 0.5), (0.1, 0.525, 0.465, 0.49),
        (0.3, 0.53, 0.47, 0.515), (0.45, 0.545, 0.485, 0.505), (0.66, 0.55, 0.48, 0.48), (0.85, 0.525, 0.43, 0.435), (0.97, 0.48, 0.375, 0.39), (1.06, 0.4, 0.315, 0.335), (1.1, 0.33, 0.27, 0.285)]
LOW = 0.125


def rib(z):
    for a, b in zip(RIBS, RIBS[1:]):
        if a[0] <= z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return [a[i] + (b[i] - a[i]) * t for i in (1, 2, 3)]
    return list((RIBS[0] if z < RIBS[0][0] else RIBS[-1])[1:])


CK0, CK1, CKX = -0.42, 0.3, 0.4  # the cockpit's hole


def skin(bm):
    zs = {r[0] for r in RIBS} | {CK0, CK1}
    for wz in (WZF, WZR):
        zs |= {round(wz + math.cos(math.radians(a)) * R, 4) for a in range(0, 181, 18)}
    zs = sorted(zs)
    zs = [z for i, z in enumerate(zs) if i == 0 or z - zs[i - 1] > 0.004]
    rows = []
    for z in zs:
        w, sh, mid = rib(z)
        low = LOW + (0.03 if abs(z) > 1.0 else 0)
        for wz in (WZF, WZR):
            if abs(z - wz) < R - 1e-3:
                low = max(low, AY + math.sqrt(R * R - (z - wz) ** 2))
        crease = max(low + 0.004, min(0.36, sh - 0.07))
        half = [(w * 0.95, low), (w, max(low + 0.002, (low + crease) / 2)), (w * 1.005, crease), (w * 0.975, sh - 0.03), (w * 0.9, sh), (CKX * w / 0.53, sh + (mid - sh) * 0.3), (0.13 * w / 0.53, mid), (0.045 * w / 0.53, mid + 0.002)]
        rows.append([[bm.verts.new(gv((s * x, y, z))) for x, y in half] for s in (-1, 1)])
    for za, zb, A, B in zip(zs, zs[1:], rows, rows[1:]):
        hole = CK0 - 1e-3 <= za and zb <= CK1 + 1e-3
        for k in (0, 1):
            for i in range(7):
                if hole and i >= 5:
                    continue
                bm.faces.new((A[k][i], B[k][i], B[k][i + 1], A[k][i + 1]))
        if not hole:
            bm.faces.new((A[0][7], B[0][7], B[1][7], A[1][7]))
    for r in (rows[0], rows[-1]):
        bm.faces.new(r[0] + r[1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])


def zone(x, y, z):
    if abs(x) < 0.125 and y > 0.3 and not CK0 < z < CK1:
        return "stripe" if abs(x) > 0.043 else "paint"
    return "paint"


body = mesh_obj("skin", skin, M["paint"], col)
paint(body, {k: M[k] for k in ("paint", "stripe")}, zone)
body.data.set_sharp_from_angle(angle=math.radians(38))
parts.append(body)
# (dark inside: seen through the arches, the cockpit's sides)
parts.append(taper_box((0, 0.27, 0.0), 0.6, 0.27, 1.9, 0.85, 0.8, M["carbon"], col, "inside"))
parts.append(taper_box((0, 0.13, 0.0), 0.84, 0.03, 1.86, 0.85, 1, M["carbon"], col, "floor"))
for s in (-1, 1):
    parts.append(taper_box((s * 0.385, 0.38, -0.06), 0.03, 0.2, 0.72, 1, 1, M["carbon"], col, "doorIn"))
    # the arches' lips, the skirt, the door's lines and handle, the mirror
    for wz in (WZF, WZR):
        ring = arc_pts(wz, AY, R + 0.028, 172, 8, 9) + arc_pts(wz, AY, R - 0.004, 8, 172, 9)
        parts.append(profile("lip", ring, s * 0.49, s * 0.572, M["paint"], col))
    parts.append(taper_box((s * 0.52, 0.135, 0.03), 0.07, 0.05, 0.68, 1, 1, M["pin"], col, "skirt", bevel=0.012, seg=1))
    for z in (0.27, -0.27):
        w = rib(z)[0]
        parts.append(taper_box((s * (w + 0.0005), 0.31, z), 0.006, 0.24, 0.009, 1, 1, M["carbon"], col, "line"))
    parts.append(taper_box((s * 0.531, 0.395, -0.19), 0.012, 0.022, 0.085, 1, 1, M["chrome"], col, "handle"))
    # (the vent behind the front wheel)
    parts.append(taper_box((s * 0.535, 0.3, 0.335), 0.012, 0.06, 0.07, 1, 0.5, M["carbon"], col, "gill"))
    parts.append(rod("mirrorArm", (s * 0.47, 0.49, 0.26), (s * 0.56, 0.55, 0.25), 0.012, M["carbon"], col, sides=5))
    parts.append(ball("mirror", (s * 0.585, 0.56, 0.25), 0.05, M["paint"], col, scale=(1.1, 0.75, 0.8), u=10, v=6))
    # ---- the headlights: long almonds drawn back over the wing
    def lampAt(z, k):
        w, sh, mid = rib(z)
        return (s * (w * k), sh + 0.002, z)
    a, b, c, d = lampAt(1.035, 0.55), lampAt(1.045, 0.93), lampAt(0.8, 0.965), lampAt(0.83, 0.82)
    def almond(lift, shrink, mat, name):
        cx = [sum(p[i] for p in (a, b, c, d)) / 4 for i in range(3)]
        P = [tuple(cx[i] + (p[i] - cx[i]) * shrink + (lift if i == 1 else 0) for i in range(3)) for p in (a, b, c, d)]
        Q = [(p[0], p[1] - 0.05, p[2]) for p in P]
        return box_from([Q[0], Q[1], P[1], P[0], Q[3], Q[2], P[2], P[3]], M[mat], col, name, bevel=0.008, seg=1)
    parts.append(almond(0.012, 1.0, "lampBox", "lampBox"))
    parts.append(almond(0.018, 0.72, "lamp", "lampGlass"))
    parts.append(taper_box((s * 0.33, 0.215, 1.085), 0.08, 0.035, 0.03, 0.9, 1, M["amber"], col, "blinker", bevel=0.008, seg=1))
    # ---- the tail: one round lamp and a smaller one, in a dark almond
    parts.append(taper_box((s * 0.315, 0.4, -1.02), 0.22, 0.1, 0.03, 1, 1, M["carbon"], col, "tailBox", bevel=0.02, seg=2))
    for x, r in ((0.365, 0.045), (0.27, 0.034)):
        parts.append(disc_z("tail", (s * x, 0.4, -1.04), r, 0.02, M["tail"], col, 12))
        parts.append(disc_z("tailIn", (s * x, 0.4, -1.052), r * 0.45, 0.01, M["tailIn"], col, 8))
# ---- the mouth: low, wide, smiling, two thin slats
parts.append(box_from([(-0.2, 0.15, 1.06), (0.2, 0.15, 1.06), (0.26, 0.24, 1.06), (-0.26, 0.24, 1.06), (-0.19, 0.155, 1.112), (0.19, 0.155, 1.112), (0.245, 0.235, 1.112), (-0.245, 0.235, 1.112)], M["carbon"], col, "mouth", bevel=0.012, seg=1))
for y in (0.18, 0.21):
    parts.append(taper_box((0, y, 1.112), 0.38, 0.01, 0.012, 1, 1, M["steel"], col, "slat"))
parts.append(taper_box((0, 0.115, 1.04), 0.8, 0.022, 0.16, 0.86, 1, M["pin"], col, "splitter", bevel=0.006, seg=1))
parts.append(taper_box((0, 0.38, -1.025), 0.2, 0.085, 0.02, 1, 1, M["plate"], col, "plate", bevel=0.006, seg=1))
parts.append(taper_box((0, 0.17, -1.01), 0.62, 0.09, 0.06, 1, 1, M["carbon"], col, "diffuser", bevel=0.01, seg=1))
# (a small lip on the boot)
parts.append(box_from([(-0.4, 0.5, -1.03), (0.4, 0.5, -1.03), (0.4, 0.535, -1.05), (-0.4, 0.535, -1.05), (-0.42, 0.5, -0.92), (0.42, 0.5, -0.92), (0.42, 0.53, -0.92), (-0.42, 0.53, -0.92)], M["paint"], col, "lipR", bevel=0.008, seg=1))
# ---- the windscreen: a raked frame, its glass a thin strip at the bottom (the pilot seen)
top, foot = [(-0.35, 0.72, 0.16), (0, 0.735, 0.18), (0.35, 0.72, 0.16)], [(-0.44, 0.48, 0.4), (0.44, 0.48, 0.4)]
parts.append(tube("screenFrame", [foot[0], (-0.4, 0.61, 0.275), top[0], top[1], top[2], (0.4, 0.61, 0.275), foot[1]], 0.018, M["carbon"], col, res=2, sides=6))
parts.append(box_from([(-0.42, 0.485, 0.375), (0.42, 0.485, 0.375), (0.395, 0.56, 0.305), (-0.395, 0.56, 0.305), (-0.42, 0.485, 0.39), (0.42, 0.485, 0.39), (0.395, 0.565, 0.318), (-0.395, 0.565, 0.318)], M["glass"], col, "screen"))
parts.append(taper_box((0, 0.485, 0.29), 0.78, 0.06, 0.1, 1, 0.8, M["carbon"], col, "dash", bevel=0.015, seg=1))
for s in (-1, 1):
    parts.append(tube("hoop", [(s * 0.3, 0.5, -0.45), (s * 0.29, 0.7, -0.46), (s * 0.2, 0.755, -0.46), (s * 0.11, 0.7, -0.46), (s * 0.1, 0.5, -0.45)], 0.022, M["chrome"], col, res=2, sides=6))
# (the folded hood's cover behind the seat)
parts.append(taper_box((0, 0.535, -0.52), 0.78, 0.05, 0.16, 1, 1, M["seat"], col, "hood", bevel=0.02, seg=1))
STEER, TILT = (0, 0.53, 0.17), 0.95
parts.append(column(STEER, TILT, 0.24, M, col))
parts += bucket_seat(0.24, -0.16, M, col, h=0.34)
finish_body(parts, (1.2, 2.15, 1.0))
exhausts([[(e * 0.26, 0.16, -0.9), (e * 0.26, 0.16, -1.09)] for e in (-1, 1)], 0.042, M, col)
steering(STEER, TILT, M, col)
for s in (-1, 1):
    decal("emblem", (s * 0.533, 0.29, 0.0), (s, 0.0, 0), (0, 1, 0), 0.17, M["emblem"], col)
decal("emblem", (0, 0.487, 0.66), (0, 1, 0.12), (0, 0, 1), 0.16, M["emblem"], col)
mounts(col, (0, 0.24, -0.16), STEER, (0, 0.53, -0.88), (0.26, 0.16, -1.11), (0, 0.17, 1.08), (-0.36, 0.52, -0.86), (WX, WZF, 1.0, 1.0), (WX, WZR, 1.08, 1.0))
report("tsubame", col)
