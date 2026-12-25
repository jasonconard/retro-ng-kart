"""
The neon motorbike (vehicles-2.blend → models/moto-neon.glb), toon: long and low, two
fat wheels (each a pair of the game's wheels side by side: the bike keeps the tyres
chosen), a wedge fairing with a light bar, the rider astride with its feet on the
pegs, a kicked-up tail, neon tubes along its flanks and round its wheels' covers.
"straddle": the rider's thighs opened round it; "lean": it leans into the turns.
"""
col = vehicle_scene("MotoNeon")
M = palette("moto", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "frame": "#3a3d46", "steel": "#aab3be", "chrome": "#d6dce4", "carbon": "#24262c",
    "dark": "#2b2440", "seat": "#1e1a2c", "grip": "#1e1c24", "neonPink": "#ff4fd0", "neonCyan": "#4be8ff", "glass": "#5a4a9a",
}, metals=("steel", "chrome", "frame"))
parts = []
FZ, RZ, RAD = 0.78, -0.72, 1.55
WR = 0.22 * RAD
# ---- the spine: from the headstock down to the engine and up to the tail
parts.append(loft("spine", [
    (0.42, 0, 0.5, 0.09, 0.1), (0.2, 0, 0.44, 0.125, 0.13), (0.0, 0, 0.37, 0.12, 0.13), (-0.25, 0, 0.36, 0.11, 0.11), (-0.42, 0, 0.42, 0.1, 0.09)],
    M["dark"], col, n=12, e=0.55))
# the engine: a block between the wheels, its fins, a round cover each side
parts.append(taper_box((0, 0.22, -0.02), 0.2, 0.2, 0.5, 0.9, 0.9, M["frame"], col, "engine", bevel=0.03, seg=1, smooth=True))
for s in (-1, 1):
    for i in range(3):
        parts.append(taper_box((s * 0.115, 0.2 + i * 0.035, 0.12), 0.03, 0.012, 0.18, 1, 1, M["steel"], col, "fin"))
    parts.append(disc_x("cover", (s * 0.125, 0.22, -0.12), 0.085, 0.05, M["steel"], col, 14))
    parts.append(disc_x("coverIn", (s * 0.15, 0.22, -0.12), 0.05, 0.012, M["accent"], col, 12))
# ---- the tank and the fairing: a wedge pushed ahead of the front wheel's top
def fair(x, y, z):
    if abs(x) < 0.04 and y > 0.5:
        return "stripe"
    return "paint"


tank = loft("tank", [(0.36, 0, 0.56, 0.13, 0.11), (0.2, 0, 0.555, 0.14, 0.1), (0.04, 0, 0.5, 0.11, 0.07), (-0.02, 0, 0.47, 0.08, 0.045)], M["paint"], col, n=12, e=0.6)
cuts(tank, xs=(-0.04, 0.04))
paint(tank, {k: M[k] for k in ("paint", "stripe")}, fair)
parts.append(tank)
nose = loft("nose", [(0.24, 0, 0.68, 0.13, 0.11), (0.4, 0, 0.74, 0.18, 0.125), (0.56, 0, 0.775, 0.17, 0.095), (0.7, 0, 0.775, 0.12, 0.055), (0.76, 0, 0.77, 0.07, 0.03)], M["paint"], col, n=14, e=0.55)
cuts(nose, xs=(-0.04, 0.04))
paint(nose, {k: M[k] for k in ("paint", "stripe")}, lambda x, y, z: "stripe" if abs(x) < 0.04 and y > 0.74 else "paint")
parts.append(nose)
for s in (-1, 1):
    # the fairing's cheeks down to the engine, a neon edge along them
    ch = [(0.5, 0.72), (0.3, 0.72), (0.06, 0.46), (0.02, 0.24), (0.16, 0.14), (0.34, 0.2), (0.4, 0.42)]
    parts.append(profile("cheek", ch, s * 0.135, s * 0.175, M["paint"], col, bevel=0.012, seg=1))
    parts.append(tube("neonA", [(s * 0.182, 0.66, 0.44), (s * 0.186, 0.64, 0.28), (s * 0.186, 0.43, 0.09), (s * 0.186, 0.25, 0.05), (s * 0.186, 0.17, 0.17)], 0.013, M["neonPink"], col, res=2, sides=8))
    # the eyes: a slanted light bar broken in the middle
    parts.append(box_from([(s * 0.02, 0.735, 0.68), (s * 0.16, 0.765, 0.5), (s * 0.17, 0.8, 0.5), (s * 0.02, 0.762, 0.68), (s * 0.02, 0.735, 0.775), (s * 0.178, 0.772, 0.6), (s * 0.18, 0.8, 0.59), (s * 0.02, 0.76, 0.775)], M["neonCyan"], col, "light"))
    parts.append(tube("neonN", [(s * 0.125, 0.67, 0.66), (s * 0.182, 0.68, 0.5), (s * 0.18, 0.66, 0.36)], 0.011, M["neonPink"], col, res=2, sides=8))
# the windscreen, low and smoked
parts.append(box_from([(-0.12, 0.84, 0.4), (0.12, 0.84, 0.4), (0.1, 0.95, 0.27), (-0.1, 0.95, 0.27), (-0.1, 0.84, 0.54), (0.1, 0.84, 0.54), (0.09, 0.965, 0.285), (-0.09, 0.965, 0.285)], M["glass"], col, "screen"))
# ---- the front end: two fork legs, a guard hugging the wheel
WX = 0.045
for s in (-1, 1):
    parts.append(rod("fork", (s * 0.155, WR, FZ), (s * 0.12, 0.74, 0.46), 0.026, M["steel"], col))
    parts.append(disc_x("axleF", (s * 0.16, WR, FZ), 0.045, 0.035, M["accent"], col, 10))
    parts.append(profile("arm", [(RZ - 0.05, WR - 0.035), (RZ - 0.05, WR + 0.04), (-0.3, 0.33), (-0.2, 0.26), (-0.3, 0.22)], s * 0.145, s * 0.18, M["frame"], col, bevel=0.01, seg=1))
    parts.append(disc_x("axleR", (s * 0.185, WR, RZ), 0.05, 0.03, M["accent"], col, 10))
    # a neon hoop over the rear wheel's rim
    parts.append(mesh_obj("hoop", torus(0.225, 0.011, 20, 5), M["neonCyan"], col, loc=gv((s * 0.19, WR, RZ)), rot=(0, math.pi / 2, 0)))
for cz, a0, a1, m in ((FZ, 32, 118, "paint"), (RZ, 126, 184, "dark")):
    g0 = arc_pts(cz, WR, WR + 0.135, a0, a1, 7) + arc_pts(cz, WR, WR + 0.105, a1, a0, 7)
    parts.append(profile("guard", g0, -0.12, 0.12, M[m], col, bevel=0.0))
    parts.append(profile("guardNeon", arc_pts(cz, WR, WR + 0.142, a0 + 6, a1 - 6, 7) + arc_pts(cz, WR, WR + 0.13, a1 - 6, a0 + 6, 7), -0.018, 0.018, M["neonCyan" if m == "paint" else "neonPink"], col))
parts.append(rod("axlesF", (-0.16, WR, FZ), (0.16, WR, FZ), 0.02, M["steel"], col, sides=6))
parts.append(rod("axlesR", (-0.18, WR, RZ), (0.18, WR, RZ), 0.02, M["steel"], col, sides=6))
# ---- the saddle: a step for the rider, a back rest, the tail kicked up over the wheel
parts.append(loft("saddle", [(0.02, 0, 0.45, 0.07, 0.03), (-0.12, 0, 0.44, 0.13, 0.04), (-0.32, 0, 0.46, 0.14, 0.045), (-0.4, 0, 0.54, 0.12, 0.05)], M["seat"], col, n=12, e=0.7))
tail = loft("tail", [(-0.34, 0, 0.57, 0.12, 0.1), (-0.5, 0, 0.65, 0.13, 0.09), (-0.78, 0, 0.73, 0.1, 0.055), (-1.02, 0, 0.79, 0.055, 0.025)], M["paint"], col, n=12, e=0.55)
cuts(tail, xs=(-0.04, 0.04))
paint(tail, {k: M[k] for k in ("paint", "stripe")}, lambda x, y, z: "stripe" if abs(x) < 0.04 and y > 0.65 else "paint")
parts.append(tail)
for s in (-1, 1):
    parts.append(tube("neonT", [(s * 0.13, 0.6, -0.4), (s * 0.135, 0.65, -0.56), (s * 0.105, 0.72, -0.8), (s * 0.06, 0.785, -1.0)], 0.012, M["neonCyan"], col, res=2, sides=8))
    # the pegs, right under the fourteen riders' soles (all of them at 0.40 to 0.42 up)
    parts.append(rod("peg", (s * 0.1, 0.36, 0.1), (s * 0.34, 0.38, 0.1), 0.018, M["steel"], col, sides=6))
    parts.append(taper_box((s * 0.275, 0.393, 0.09), 0.17, 0.022, 0.13, 1, 1, M["carbon"], col, "pegPad", bevel=0.006, seg=1))
    # a record for a rear wheel's cover: its grooves, its label (DJ Néon's own)
    parts.append(disc_x("record", (s * 0.178, WR, RZ), 0.2, 0.014, M["dark"], col, 20))
    for groove in (0.165, 0.13):
        parts.append(mesh_obj("groove", torus(groove, 0.005, 20, 4), M["frame"], col, loc=gv((s * 0.186, WR, RZ)), rot=(0, math.pi / 2, 0)))
    parts.append(disc_x("label", (s * 0.186, WR, RZ), 0.085, 0.01, M["neonPink"], col, 14))
parts.append(taper_box((0, 0.755, -1.03), 0.1, 0.035, 0.03, 1, 1, M["neonPink"], col, "tailLight", bevel=0.008, seg=1))
STEER, TILT = (0, 0.79, 0.17), 0.95
parts.append(column(STEER, TILT, 0.2, M, col))
finish_body(parts, (0.8, 2.15, 1.15), straddle=0.62, lean=1.0)
exhausts([[(e * 0.12, 0.17, 0.1), (e * 0.2, 0.15, -0.15), (e * 0.23, 0.22, -0.6), (e * 0.23, 0.31, -1.0)] for e in (-1, 1)], 0.04, M, col)
steering(STEER, TILT, M, col, "yoke")
for s in (-1, 1):
    decal("emblem", (s * 0.177, 0.44, 0.24), (s, 0, 0), (0, 1, 0), 0.13, M["emblem"], col)
decal("emblem", (0, 0.752, -0.62), (0, 1, -0.28), (0, 0, 1), 0.13, M["emblem"], col)
mounts(col, (0, 0.47, -0.18), STEER, (0, 0.7, -0.74), (0.23, 0.315, -1.03), (0, 0.36, 1.15), (-0.09, 0.66, -0.6), (WX, FZ, 0.72, RAD), (WX + 0.008, RZ, 0.82, RAD))
report("moto-neon", col)
