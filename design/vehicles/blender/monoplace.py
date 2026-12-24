"""
The single-seater (vehicles-2.blend → models/monoplace.glb), toon: a thin nose, a
front wing with its flaps, side pods with their dark intakes, an open cockpit, a roll
hoop and air intake behind the pilot's head, a shark-fin engine cover, a big rear wing
("wing_stock"), wishbones, wide rear tyres. No brand, no real livery.
"""
col = vehicle_scene("Monoplace")
M = palette("mono", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "frame": "#3a3d46", "steel": "#aab3be", "chrome": "#d6dce4", "carbon": "#24262c",
    "seat": "#2e3340", "grip": "#1e1c24", "light": "#ff3b30",
}, metals=("steel", "chrome"))
parts = []


def livery(x, y, z):
    if z > 0.32 and y > 0.2:  # the nose: a wide stripe, a pin each side
        if abs(x) < 0.045:
            return "stripe"
    if z > 0.99:
        return "accent"
    return "paint"


# ---- the nose, from its thin tip to the cockpit's front
nose = loft("nose", [
    (0.12, 0, 0.27, 0.235, 0.135), (0.3, 0, 0.265, 0.205, 0.13), (0.55, 0, 0.24, 0.145, 0.1), (0.8, 0, 0.21, 0.095, 0.065),
    (1.0, 0, 0.185, 0.07, 0.045), (1.1, 0, 0.175, 0.055, 0.035), (1.15, 0, 0.172, 0.03, 0.02)], M["paint"], col, n=16, e=0.7)
cuts(nose, xs=(-0.045, 0.045))
paint(nose, {k: M[k] for k in ("paint", "stripe", "accent")}, livery)
parts.append(nose)
# ---- the cockpit: its sides (padded rims), its floor
for s in (-1, 1):
    parts.append(loft("side", [(0.2, s * 0.215, 0.27, 0.035, 0.115), (-0.05, s * 0.25, 0.28, 0.04, 0.135), (-0.42, s * 0.24, 0.3, 0.04, 0.17)], M["paint"], col, n=8, e=0.5))
    parts.append(tube("pad", [(s * 0.2, 0.39, 0.16), (s * 0.245, 0.418, -0.05), (s * 0.235, 0.475, -0.4)], 0.026, M["carbon"], col, res=3, sides=8))
parts.append(taper_box((0, 0.12, -0.1), 0.46, 0.04, 0.7, 1, 1, M["carbon"], col, "tub", bevel=0.0))
parts.append(taper_box((0, 0.3, -0.36), 0.38, 0.34, 0.07, 1, 1, M["seat"], col, "backrest", bevel=0.02, seg=1, smooth=True))
# ---- the engine cover: a drop from the air intake down to the gearbox, its fin
parts.append(loft("cover", [
    (-0.4, 0, 0.42, 0.2, 0.26), (-0.55, 0, 0.4, 0.18, 0.25), (-0.75, 0, 0.34, 0.125, 0.185), (-0.95, 0, 0.29, 0.075, 0.11), (-1.02, 0, 0.28, 0.05, 0.08)],
    M["paint"], col, n=14, e=0.75))
parts.append(profile("fin", [(-0.5, 0.6), (-0.52, 0.76), (-0.62, 0.74), (-0.98, 0.52), (-0.98, 0.34), (-0.7, 0.4)], -0.012, 0.012, M["paint"], col))
# the roll hoop: an arch, its air intake inside (dark), a camera on top
parts.append(loft("scoop", [(-0.4, 0, 0.7, 0.085, 0.085), (-0.52, 0, 0.67, 0.08, 0.1), (-0.66, 0, 0.6, 0.05, 0.1)], M["paint"], col, n=12, e=0.85))
parts.append(loft("intake", [(-0.394, 0, 0.705, 0.062, 0.058), (-0.41, 0, 0.705, 0.062, 0.058)], M["carbon"], col, n=12, e=0.85))
parts.append(tube("hoop", [(-0.17, 0.42, -0.42), (-0.13, 0.66, -0.42), (0, 0.8, -0.42), (0.13, 0.66, -0.42), (0.17, 0.42, -0.42)], 0.024, M["accent"], col, res=4))
# ---- the side pods: a dark mouth in front, drawn in at the back
for s in (-1, 1):
    pod = loft("pod", [
        (0.12, s * 0.37, 0.26, 0.135, 0.125), (0.0, s * 0.38, 0.265, 0.15, 0.135), (-0.25, s * 0.365, 0.255, 0.14, 0.13),
        (-0.5, s * 0.29, 0.22, 0.09, 0.1), (-0.68, s * 0.22, 0.19, 0.04, 0.07)], M["paint"], col, n=12, e=0.45)
    cuts(pod, zs=(0.235, 0.275))
    paint(pod, {k: M[k] for k in ("paint", "stripe", "pin")}, lambda x, y, z: "stripe" if 0.235 < y < 0.275 and abs(x) > 0.36 and z < 0.11 else "paint")
    parts.append(pod)
    parts.append(loft("mouth", [(0.128, s * 0.37, 0.265, 0.105, 0.095), (0.11, s * 0.37, 0.265, 0.105, 0.095)], M["carbon"], col, n=12, e=0.45))
    # the mirrors on their stalks
    parts.append(rod("stalk", (s * 0.22, 0.38, 0.14), (s * 0.34, 0.46, 0.14), 0.01, M["carbon"], col, sides=4))
    parts.append(taper_box((s * 0.36, 0.475, 0.14), 0.1, 0.055, 0.04, 0.9, 0.8, M["accent"], col, "mirror", bevel=0.012, seg=1))
# ---- the floor, the diffuser
parts.append(profile("floor", [(0.36, 0.085), (0.36, 0.115), (-0.72, 0.115), (-1.0, 0.17), (-1.0, 0.14), (-0.74, 0.085)], -0.44, 0.44, M["carbon"], col))
for x in (-0.24, -0.08, 0.08, 0.24):
    parts.append(profile("strake", [(-0.74, 0.07), (-0.74, 0.12), (-1.04, 0.2), (-1.04, 0.08)], x - 0.008, x + 0.008, M["carbon"], col))
parts.append(taper_box((0, 0.24, -1.05), 0.07, 0.1, 0.03, 1, 1, M["light"], col, "rain", bevel=0.01, seg=1))
# ---- the front wing: a main plane, two flaps, tall end plates, two pillars
parts.append(wing("fw", (0, 0.1, 1.09), 1.26, 0.22, 0.035, 0.08, M["paint"], col))
for s in (-1, 1):
    parts.append(wing("fw2", (s * 0.38, 0.145, 1.0), 0.48, 0.13, 0.022, 0.35, M["stripe"], col))
    parts.append(wing("fw3", (s * 0.4, 0.175, 0.925), 0.44, 0.09, 0.02, 0.45, M["accent"], col))
    parts.append(profile("fwEnd", [(1.22, 0.065), (1.2, 0.13), (1.06, 0.2), (0.89, 0.215), (0.89, 0.065)], s * 0.625, s * 0.645, M["paint"], col))
    parts.append(profile("pillar", [(1.14, 0.1), (1.1, 0.17), (0.98, 0.17), (1.02, 0.1)], s * 0.035, s * 0.05, M["carbon"], col))
# ---- the wishbones
FX, FZ, RX, RZ = 0.56, 0.62, 0.55, -0.68
for s in (-1, 1):
    for z0 in (0.42, 0.74):
        parts.append(rod("wb", (s * 0.12, 0.29, z0), (s * (FX - 0.07), 0.28, FZ), 0.014, M["carbon"], col, sides=6))
        parts.append(rod("wb", (s * 0.12, 0.18, z0), (s * (FX - 0.07), 0.17, FZ), 0.014, M["carbon"], col, sides=6))
        zr = RZ + (0.2 if z0 > 0.5 else -0.16)
        parts.append(rod("wb", (s * 0.1, 0.33, zr), (s * (RX - 0.1), 0.3, RZ), 0.015, M["carbon"], col, sides=6))
        parts.append(rod("wb", (s * 0.1, 0.18, zr), (s * (RX - 0.1), 0.18, RZ), 0.015, M["carbon"], col, sides=6))
    parts.append(rod("shaft", (s * 0.1, 0.25, RZ), (s * RX, 0.25, RZ), 0.02, M["steel"], col, sides=6))
STEER, TILT = (0, 0.44, 0.17), 1.1
parts.append(column(STEER, TILT, 0.22, M, col))
finish_body(parts, (1.3, 2.3, 0.95))

# ---- the rear wing, its own object (hidden under the « aileron » accessory)
rw = [wing("rw", (0, 0.66, -1.0), 0.94, 0.2, 0.04, 0.15, M["paint"], col), wing("rw2", (0, 0.75, -1.12), 0.94, 0.13, 0.025, 0.6, M["accent"], col),
      wing("beam", (0, 0.36, -1.05), 0.9, 0.1, 0.02, 0.2, M["carbon"], col)]
for s in (-1, 1):
    rw.append(profile("rwEnd", [(-0.88, 0.76), (-0.86, 0.6), (-0.98, 0.3), (-1.12, 0.3), (-1.2, 0.5), (-1.2, 0.82), (-1.0, 0.82)], s * 0.465, s * 0.485, M["paint"], col))
    rw.append(profile("rwLine", [(-0.92, 0.7), (-0.92, 0.65), (-1.19, 0.65), (-1.19, 0.7)], s * 0.484, s * 0.49, M["stripe"], col))
    rw.append(profile("rwLeg", [(-0.9, 0.36), (-0.97, 0.65), (-1.03, 0.65), (-1.0, 0.36)], s * 0.05, s * 0.065, M["carbon"], col))
join_all(rw, "wing_stock")

exhausts([[(e * 0.09, 0.4, -0.86), (e * 0.1, 0.41, -1.06)] for e in (-1, 1)], 0.034, M, col)
steering(STEER, TILT, M, col, "formula")
decal("emblem", (0, 0.349, 0.52), (0, 1, 0.24), (0, 0, 1), 0.13, M["emblem"], col)
for s in (-1, 1):
    decal("emblem", (s * 0.5, 0.36, -0.06), (s * 0.5, 1, 0), (0, 0, 1), 0.12, M["emblem"], col)
mounts(col, (0, 0.17, -0.15), STEER, (0, 0.42, -0.94), (0.1, 0.41, -1.08), (0, 0.17, 1.14), (-0.3, 0.38, -0.4), (FX, FZ, 1.25, 1.02), (RX, RZ, 1.6, 1.16))
report("monoplace", col)
