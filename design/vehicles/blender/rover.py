"""
The Mars rover (build_third_set.py → models/rover.glb), toon: the spirit of the real
rovers as a toy — a flat body on six wheels held by rocker arms, a camera mast with its
two eyes, folding solar panels, a dish, a drilling arm folded in front, gold foil under
the deck. An invented machine: no agency's name, badge or exact shape.

Two wheels more than the others: "w_mid_R/L", read by the game (kart3d.ts). Its body is
kept light, so that with six wheels it weighs what the others do with four.
"""
col = vehicle_scene("Rover")
M = palette("rover", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "frame": "#3a3d46", "steel": "#aab3be", "chrome": "#d6dce4", "carbon": "#24262c", "shell": "#eef0ee",
    "foil": "#d9a23a", "cell": "#1f3f8a", "cellLit": "#3f74d0", "lens": "#35c6e8", "seat": "#4a4e5a", "grip": "#1e1c24", "lamp": "#fdf6d8",
}, metals=("steel", "chrome", "foil"))
parts = []
WX, FZ, MZ, RZ, RR = 0.6, 0.76, 0.02, -0.72, 1.06
WY = 0.22 * RR
# ---- the body: a box in foil under a white deck, the paint on its flanks
parts.append(taper_box((0, 0.36, 0.0), 0.66, 0.14, 1.36, 0.94, 1, M["foil"], col, "belly", bevel=0.03, seg=1))
flank = box_from([(-0.4, 0.42, -0.74), (0.4, 0.42, -0.74), (0.4, 0.62, -0.74), (-0.4, 0.62, -0.74), (-0.36, 0.42, 0.76), (0.36, 0.42, 0.76), (0.36, 0.58, 0.76), (-0.36, 0.58, 0.76)], M["paint"], col, "hull", bevel=0.03, seg=2)
cuts(flank, ys=(0.485, 0.525))
paint(flank, {k: M[k] for k in ("paint", "stripe")}, lambda x, y, z: "stripe" if 0.485 < y < 0.525 and (abs(x) > 0.34 or abs(z) > 0.72) else "paint")
parts.append(flank)
# the deck: ahead of the cockpit and behind it, its instruments
parts.append(box_from([(-0.37, 0.6, 0.3), (0.37, 0.6, 0.3), (0.37, 0.645, 0.3), (-0.37, 0.645, 0.3), (-0.34, 0.565, 0.74), (0.34, 0.565, 0.74), (0.34, 0.6, 0.74), (-0.34, 0.6, 0.74)], M["shell"], col, "deckF", bevel=0.012, seg=1))
parts.append(taper_box((0, 0.63, -0.56), 0.76, 0.04, 0.34, 1, 1, M["shell"], col, "deckR", bevel=0.012, seg=1))
for s in (-1, 1):
    parts.append(taper_box((s * 0.37, 0.64, -0.05), 0.07, 0.07, 0.72, 1, 1, M["shell"], col, "sill", bevel=0.02, seg=1))
parts.append(taper_box((0.15, 0.66, 0.42), 0.2, 0.06, 0.16, 1, 0.8, M["carbon"], col, "lab", bevel=0.012, seg=1))
parts.append(disc_z("labEye", (0.15, 0.662, 0.505), 0.022, 0.02, M["lens"], col, 8))
parts.append(taper_box((0, 0.7, 0.29), 0.44, 0.13, 0.06, 1, 1, M["carbon"], col, "dash", bevel=0.02, seg=1))
for x, c in ((-0.13, "lens"), (0.0, "accent"), (0.13, "lens")):
    parts.append(taper_box((x, 0.725, 0.257), 0.07, 0.04, 0.012, 1, 1, M[c], col, "screen"))
# ---- the face: two hazard cameras, a lamp bar, the bumper
parts.append(taper_box((0, 0.5, 0.775), 0.46, 0.07, 0.03, 1, 1, M["carbon"], col, "face", bevel=0.012, seg=1))
for s in (-1, 1):
    parts.append(disc_z("lamp", (s * 0.16, 0.5, 0.797), 0.03, 0.02, M["lamp"], col, 10))
    parts.append(disc_z("hazcam", (s * 0.07, 0.5, 0.797), 0.02, 0.02, M["lens"], col, 8))
    parts.append(taper_box((s * 0.3, 0.52, -0.755), 0.1, 0.05, 0.03, 1, 1, M["accent"], col, "tailLamp", bevel=0.01, seg=1))
# ---- the rocker arms: one long beam from the front wheel to its pivot, a bogie behind
for s in (-1, 1):
    x = s * 0.455
    parts.append(tube("rocker", [(x, WY + 0.17, FZ), (x, 0.5, 0.5), (x, 0.47, 0.12), (x, 0.4, -0.34)], 0.032, M["steel"], col, res=2, sides=8))
    parts.append(tube("bogie", [(x, WY + 0.17, MZ), (x, 0.4, -0.18), (x, 0.4, -0.5), (x, WY + 0.17, RZ)], 0.028, M["steel"], col, res=2, sides=8))
    parts.append(disc_x("pivot", (x + s * 0.01, 0.47, 0.12), 0.062, 0.07, M["accent"], col, 12))
    parts.append(disc_x("pivotB", (x + s * 0.01, 0.4, -0.34), 0.046, 0.07, M["frame"], col, 10))
    for z in (FZ, MZ, RZ):
        # (the leg down to the hub, inside the wheel)
        parts.append(rod("leg", (x, WY + 0.18, z), (x, WY, z), 0.03, M["frame"], col, sides=6))
        parts.append(rod("hub", (x - s * 0.02, WY, z), (s * (WX - 0.03), WY, z), 0.038, M["frame"], col, sides=8))
# ---- the camera mast, on the right of the bonnet: two square eyes, a big one over them
MX, MZZ = -0.24, 0.5
parts.append(mesh_obj("mastFoot", cyl(0.055, 0.055, 0.05, 10), M["frame"], col, loc=gv((MX, 0.64, MZZ))))
parts.append(rod("mast", (MX, 0.62, MZZ), (MX, 1.12, MZZ), 0.024, M["chrome"], col))
parts.append(mesh_obj("mastRing", cyl(0.036, 0.036, 0.04, 8), M["accent"], col, loc=gv((MX, 0.86, MZZ))))
parts.append(taper_box((MX, 1.19, MZZ), 0.27, 0.13, 0.13, 1, 1, M["shell"], col, "head", bevel=0.022, seg=1))
for s in (-1, 1):
    parts.append(taper_box((MX + s * 0.075, 1.18, MZZ + 0.07), 0.085, 0.085, 0.03, 1, 1, M["carbon"], col, "eye", bevel=0.01, seg=1))
    parts.append(disc_z("eyeLens", (MX + s * 0.075, 1.18, MZZ + 0.088), 0.028, 0.012, M["lens"], col, 10))
parts.append(rod("headTop", (MX, 1.25, MZZ), (MX, 1.29, MZZ), 0.028, M["accent"], col, sides=8))
# ---- the solar panels: two wings of blue cells behind the pilot, tilted to the sun
for s in (-1, 1):
    c = Vector((s * 0.42, 0.86, -0.72))
    ux, uz = Vector((math.cos(0.16), s * math.sin(0.16), 0)), Vector((0, 0.2, 0.98)).normalized()
    up = uz.cross(ux).normalized()
    up = up if up.y > 0 else -up

    def slab(hw, hl, t0, t1, mat, name, du=0.0, dv=0.0):
        cs = []
        for dz in (-1, 1):
            for dx, dy in ((-1, t0), (1, t0), (1, t1), (-1, t1)):
                cs.append(tuple(c + ux * (dx * hw + du) + uz * (dz * hl + dv) + up * dy))
        return box_from(cs, M[mat], col, name)
    parts.append(slab(0.3, 0.24, -0.02, 0.008, "chrome", "panel"))
    for i in (-1, 0, 1):
        for j in (-1, 1):
            parts.append(slab(0.085, 0.1, 0.008, 0.016, "cellLit" if (i + j) % 2 else "cell", "cell", i * 0.19, j * 0.112))
    parts.append(rod("panelArm", (s * 0.26, 0.63, -0.62), tuple(c - up * 0.02 - ux * s * 0.08), 0.024, M["steel"], col, sides=6))
# ---- the dish, at the back in the middle, turned to the sky
dish = lathe_x([(0.0, 0.001), (0.012, 0.05), (0.045, 0.1), (0.075, 0.125), (0.085, 0.122), (0.055, 0.095), (0.024, 0.048), (0.014, 0.001)], 12, M["shell"], col, "dish")
dish.rotation_euler = (0, math.radians(-125), math.radians(90))
dish.location = gv((0, 0.8, -0.58))
parts.append(dish)
parts.append(rod("dishPole", (0, 0.63, -0.58), (0, 0.81, -0.58), 0.02, M["frame"], col, sides=6))
# ---- the drilling arm, folded across the front
parts.append(rod("arm1", (0.27, 0.56, 0.74), (0.25, 0.44, 0.93), 0.028, M["shell"], col, sides=8))
parts.append(rod("arm2", (0.25, 0.44, 0.93), (-0.12, 0.4, 0.95), 0.026, M["shell"], col, sides=8))
parts.append(ball("elbow", (0.25, 0.44, 0.93), 0.045, M["accent"], col, u=8, v=6))
parts.append(ball("wrist", (-0.12, 0.4, 0.95), 0.05, M["frame"], col, u=8, v=6))
parts.append(rod("drill", (-0.12, 0.4, 0.95), (-0.28, 0.36, 0.97), 0.02, M["chrome"], col, sides=6))
# ---- the cockpit: a dark tub, the seat
parts.append(taper_box((0, 0.56, -0.02), 0.62, 0.13, 0.62, 1, 1, M["carbon"], col, "tub"))
STEER, TILT = (0, 0.86, 0.17), 0.9
parts.append(column(STEER, TILT, 0.2, M, col))
parts += bucket_seat(0.6, -0.16, M, col, w=0.21, h=0.3)
finish_body(parts, (1.4, 2.05, 1.3))
exhausts([[(e * 0.2, 0.4, -0.66), (e * 0.2, 0.4, -0.86)] for e in (-1, 1)], 0.035, M, col)
steering(STEER, TILT, M, col, "formula")
for s in (-1, 1):
    decal("emblem", (s * 0.386, 0.545, 0.42), (s, 0, 0.025), (0, 1, 0), 0.13, M["emblem"], col)
decal("emblem", (0.0, 0.626, 0.6), (0, 1, 0.09), (0, 0, 1), 0.15, M["emblem"], col)
mounts(col, (0, 0.58, -0.16), STEER, (0, 0.72, -0.72), (0.2, 0.4, -0.88), (0, 0.4, 0.8), (0.36, 0.66, -0.4), (WX, FZ, 1.05, RR), (WX, RZ, 1.05, RR))
for side, s in (("R", -1), ("L", 1)):
    mount(f"w_mid_{side}", (s * WX, WY, MZ), col).scale = (1.05, RR, RR)
report("rover", col)
