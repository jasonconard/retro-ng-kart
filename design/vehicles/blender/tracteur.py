"""
The tractor (vehicles-2.blend → models/tracteur.glb), toon: two huge rear wheels
under round guards, a narrow bonnet with its louvres, a tall grille and its two
lamps, a chimney with its rain cap, a sprung pan seat, a roll bar, a hitch and a bale
of straw behind.
"""
col = vehicle_scene("Tracteur")
M = palette("tract", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "frame": "#3a3d46", "steel": "#aab3be", "chrome": "#d6dce4", "engine": "#6c727c",
    "carbon": "#24262c", "seat": "#4a3a2c", "grip": "#1e1c24", "lamp": "#fdf6d8", "straw": "#e8c460", "strawDark": "#c89a3a", "twine": "#a8402c",
}, metals=("steel", "chrome", "engine"))
parts = []
FX, FZ, RX, RZ, RR, FR = 0.42, 0.72, 0.56, -0.46, 1.8, 0.95
CY = 0.22 * RR


def hood(x, y, z):
    if y > 0.3 and abs(x) > 0.16 and 0.5 < y < 0.545:
        return "stripe"
    return "paint"


# ---- the bonnet: long, narrow, rounded on top
bon = loft("bonnet", [(0.2, 0, 0.5, 0.19, 0.2), (0.55, 0, 0.49, 0.18, 0.19), (0.92, 0, 0.47, 0.17, 0.17), (0.96, 0, 0.465, 0.155, 0.155)], M["paint"], col, n=16, e=0.45)
cuts(bon, zs=(0.5, 0.545))
paint(bon, {k: M[k] for k in ("paint", "stripe")}, hood)
parts.append(bon)
# the grille: a tall dark mouth, its bars, a chrome surround, the badge's place
parts.append(taper_box((0, 0.45, 0.965), 0.24, 0.25, 0.03, 1, 1, M["carbon"], col, "grille", bevel=0.02, seg=2))
for i in range(5):
    parts.append(taper_box((0, 0.36 + i * 0.043, 0.983), 0.2, 0.012, 0.012, 1, 1, M["chrome"], col, "bar"))
for s in (-1, 1):
    parts.append(disc_z("lampShell", (s * 0.225, 0.53, 0.87), 0.062, 0.1, M["frame"], col, 12))
    parts.append(disc_z("lamp", (s * 0.225, 0.53, 0.925), 0.052, 0.015, M["lamp"], col, 12))
    for i in range(4):  # the bonnet's louvres
        parts.append(taper_box((s * 0.185, 0.42, 0.42 + i * 0.09), 0.014, 0.09, 0.03, 1, 1, M["carbon"], col, "louvre"))
# ---- the engine and the gearbox under it, the front axle
parts.append(taper_box((0, 0.27, 0.5), 0.24, 0.16, 0.7, 0.9, 1, M["engine"], col, "engine", bevel=0.02, seg=1))
parts.append(taper_box((0, 0.3, -0.2), 0.3, 0.24, 0.8, 0.85, 0.85, M["frame"], col, "box", bevel=0.03, seg=1))
parts.append(rod("axleF", (-FX, 0.21, FZ), (FX, 0.21, FZ), 0.032, M["steel"], col))
parts.append(rod("axleR", (-RX, CY, RZ), (RX, CY, RZ), 0.05, M["steel"], col))
parts.append(taper_box((0, 0.2, 1.0), 0.34, 0.12, 0.1, 1, 1, M["frame"], col, "weights", bevel=0.015, seg=1))
for x in (-0.1, 0, 0.1):
    parts.append(taper_box((x, 0.2, 1.055), 0.075, 0.13, 0.03, 1, 1, M["engine"], col, "weight", bevel=0.01, seg=1))
# ---- the chimney: a pipe, its silencer, its rain cap
parts.append(rod("stack", (0.12, 0.6, 0.62), (0.12, 1.02, 0.62), 0.026, M["chrome"], col))
parts.append(rod("silencer", (0.12, 0.7, 0.62), (0.12, 0.86, 0.62), 0.046, M["carbon"], col, sides=12))
cap = disc_x("cap", (0.12, 1.04, 0.6), 0.034, 0.012, M["chrome"], col, 10)
cap.rotation_euler = (0.5, 0, 0)
parts.append(cap)
# (the air filter's mushroom, on the other side)
parts.append(rod("snorkel", (-0.11, 0.62, 0.6), (-0.11, 0.78, 0.6), 0.02, M["frame"], col))
parts.append(ball("filter", (-0.11, 0.8, 0.6), 0.055, M["accent"], col, scale=(1, 0.7, 1), u=12, v=7))
# ---- the platform, the pan seat on its spring, the levers
parts.append(taper_box((0, 0.33, -0.05), 0.62, 0.035, 0.56, 1, 1, M["frame"], col, "platform", bevel=0.01, seg=1))
parts.append(loft("pan", [(-0.02, 0, 0.42, 0.17, 0.025), (-0.2, 0, 0.415, 0.2, 0.035), (-0.32, 0, 0.45, 0.19, 0.05)], M["seat"], col, n=12, e=0.8))
parts.append(loft("panBack", [(-0.3, 0, 0.55, 0.19, 0.12), (-0.36, 0, 0.57, 0.18, 0.12)], M["seat"], col, n=12, e=0.7))
for x, c in ((0.24, "accent"), (-0.24, "stripe")):
    parts.append(rod("lever", (x, 0.34, 0.1), (x * 1.05, 0.52, 0.07), 0.01, M["steel"], col, sides=4))
    parts.append(ball("knob", (x * 1.05, 0.535, 0.07), 0.025, M[c], col, u=8, v=6))
parts.append(taper_box((0, 0.6, 0.2), 0.3, 0.14, 0.06, 1, 1, M["carbon"], col, "dash", bevel=0.02, seg=1))
# ---- the guards over the big wheels: a wide band, its edge in the thin stripe
G = CY + 0.075
for s in (-1, 1):
    band = arc_pts(RZ, CY, G + 0.03, 18, 165, 10) + arc_pts(RZ, CY, G, 165, 18, 10)
    parts.append(profile("guard", band, s * 0.36, s * 0.68, M["paint"], col))
    edge = arc_pts(RZ, CY, G + 0.042, 18, 165, 10) + arc_pts(RZ, CY, G - 0.02, 165, 18, 10)
    parts.append(profile("guardEdge", edge, s * 0.665, s * 0.695, M["stripe"], col))
    inner = arc_pts(RZ, CY, G + 0.01, 18, 165, 10)
    parts.append(profile("guardIn", inner, s * 0.345, s * 0.37, M["paint"], col))
    parts.append(ball("rearLamp", (s * 0.52, CY + G * 0.86 + 0.02, RZ - G * 0.62), 0.035, M["accent"], col, u=8, v=6))
# ---- the roll bar behind the pilot
parts.append(tube("roll", [(-0.3, 0.4, -0.5), (-0.3, 1.0, -0.52), (-0.24, 1.13, -0.52), (0.24, 1.13, -0.52), (0.3, 1.0, -0.52), (0.3, 0.4, -0.5)], 0.026, M["accent"], col, res=2))
# ---- the hitch and the bale of straw on its forks
for s in (-1, 1):
    parts.append(rod("fork", (s * 0.16, 0.25, -0.6), (s * 0.16, 0.25, -1.08), 0.02, M["steel"], col, sides=6))
parts.append(mesh_obj("bale", cyl(0.19, 0.19, 0.56, 14), M["straw"], col, loc=gv((0, 0.45, -0.93)), rot=(0, math.pi / 2, 0)))
bale = parts[-1]
bale.data.materials.append(M["strawDark"])
for p in bale.data.polygons:
    if len(p.vertices) > 4:
        p.material_index = 1
for x in (-0.15, 0.15):
    parts.append(mesh_obj("twine", torus(0.191, 0.009, 14, 4), M["twine"], col, loc=gv((x, 0.45, -0.93)), rot=(0, math.pi / 2, 0)))
for s in (-1, 1):
    parts.append(mesh_obj("swirl", torus(0.1, 0.012, 12, 4), M["straw"], col, loc=gv((s * 0.281, 0.45, -0.93)), rot=(0, math.pi / 2, 0)))
STEER, TILT = (0, 0.72, 0.17), 0.8
parts.append(column(STEER, TILT, 0.24, M, col))
finish_body(parts, (1.35, 2.2, 1.2))
exhausts([[(e * 0.2, 0.2, -0.3), (e * 0.24, 0.16, -0.7), (e * 0.24, 0.17, -1.08)] for e in (-1, 1)], 0.03, M, col)
steering(STEER, TILT, M, col)
for s in (-1, 1):
    decal("emblem", (s * 0.184, 0.6, 0.62), (s, 0.45, 0), (0, 1, 0), 0.12, M["emblem"], col)
decal("emblem", (0, 0.69, 0.42), (0, 1, 0.02), (0, 0, 1), 0.15, M["emblem"], col)
mounts(col, (0, 0.46, -0.18), STEER, (0, 0.98, -0.62), (0.24, 0.17, -1.1), (0, 0.2, 1.06), (-0.3, 0.98, -0.52), (FX, FZ, 0.85, FR), (RX - 0.02, RZ, 1.5, RR))
report("tracteur", col)
