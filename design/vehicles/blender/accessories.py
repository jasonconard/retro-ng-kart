"""
The four accessories (vehicles.blend → models/acc-<id>.glb), toon. Each is built
round its mount point (the origin), the same on every vehicle; *_accent parts take
the pilot's colour in the game.

- aileron (m_wing): a cambered wing on swan-neck struts, a flap, carbon end plates
- echappement (one per m_exhaust): a chrome pipe curving up and back, a
  megaphone tip, a heat shield in the pilot's colour; its tip (empty "tip") is
  where the flames come out
- pare-choc (m_bumper): a curved bar in the pilot's colour, rubber ends, iron
  mounts, a carbon skid plate
- antenne (m_antenna): a spring, a whip, a ball; a pennant ("flag", its own
  object: the game makes it wave) in the pilot's colour
"""
import math
from mathutils import Vector


def acc_mats():
    return palette("acc", {
        "accent": LIVERY["accent"], "stripe": "#fff6e6", "carbon": "#24262c", "chrome": "#d6dce4", "steel": "#aab3be",
        "dark": "#3a3d46", "rubber": "#2a2830", "soot": "#1c1a20",
    }, metals=("chrome", "steel"))


def airfoil(span, chord, thick, sec=12):
    """A wing along x: a cambered teardrop section (game y up, z forward)"""
    def build(bm):
        rings = []
        for sx in (-span / 2, span / 2):
            ring = []
            for i in range(sec):
                a = math.tau * i / sec
                zz = math.cos(a) * chord / 2
                lead = 1 if zz > 0 else 0.55  # rounder at the front, thin trailing edge
                yy = math.sin(a) * thick / 2 * lead + 0.25 * thick * (1 - (2 * zz / chord) ** 2)  # camber
                ring.append(bm.verts.new(gv((sx, yy, zz))))
            rings.append(ring)
        for i in range(sec):
            bm.faces.new((rings[0][i], rings[0][(i + 1) % sec], rings[1][(i + 1) % sec], rings[1][i]))
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return build


def rot_about(o, center_game, rx):
    """Tilts a piece built in place about the game x axis through a point"""
    c = gv(center_game)
    o.data.transform(Matrix.Translation(-c))
    o.location = c
    o.rotation_euler = (rx, 0, 0)


# ------------------------------------------------------------------ aileron --
col = vehicle_scene("acc-aileron")
M = acc_mats()
P = []
for s in (-1, 1):  # swan-neck struts
    P.append(tube("strut", [(s * 0.16, -0.02, 0.04), (s * 0.17, 0.14, 0.06), (s * 0.19, 0.27, 0.0), (s * 0.2, 0.31, -0.06)], 0.02, M["dark"], col))
w = mesh_obj("wing", airfoil(0.84, 0.26, 0.05), M["accent"], col, smooth=True)
w.data.transform(Matrix.Translation(gv((0, 0.31, -0.06))))
rot_about(w, (0, 0.31, -0.06), -0.18)
P.append(w)
fl = mesh_obj("flap", airfoil(0.8, 0.12, 0.025), M["accent"], col, smooth=True)
fl.data.transform(Matrix.Translation(gv((0, 0.37, -0.19))))
rot_about(fl, (0, 0.37, -0.19), -0.5)
P.append(fl)
for s in (-1, 1):  # carbon end plates, rounded
    P.append(taper_box((s * 0.43, 0.33, -0.1), 0.02, 0.17, 0.36, 1, 0.8, M["carbon"], col, "plate", bevel=0.012, seg=2))
    P.append(taper_box((s * 0.435, 0.33, -0.1), 0.012, 0.03, 0.3, 1, 1, M["stripe"], col, "plateLine", bevel=0.004, seg=1))
join_all(P, "aileron")

# -------------------------------------------------------------- echappement --
col = vehicle_scene("acc-echappement")
M = acc_mats()
P = []
pts = [(0, -0.02, 0.2), (0, 0, 0.04), (0, 0.06, -0.1), (0, 0.13, -0.22)]
P.append(tube("pipe", pts, 0.055, M["chrome"], col, res=4))
d = (Vector((0, 0.155, -0.27)) - Vector((0, 0.11, -0.2))).normalized()
tip = mesh_obj("megaphone", cyl(0.06, 0.08, 0.09, 12, caps=False), M["steel"], col, loc=gv((0, 0.135, -0.235)))
tip.rotation_mode = "QUATERNION"
tip.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(g(*d)))
P.append(tip)
P.append(mesh_obj("soot", cyl(0.07, 0.07, 0.01, 12), M["soot"], col, loc=gv(tuple(Vector((0, 0.135, -0.235)) + d * 0.04)), rot=tip.rotation_quaternion.to_euler()))
ring = mesh_obj("ring", torus(0.082, 0.012, 14, 5), M["dark"], col, loc=gv(tuple(Vector((0, 0.135, -0.235)) + d * 0.045)))
ring.rotation_mode = "QUATERNION"
ring.rotation_quaternion = tip.rotation_quaternion
P.append(ring)


def shield(bm):  # a half shell over the pipe's bend, slotted
    n, rows = 8, 4
    vs = []
    for j in range(rows + 1):
        z = 0.06 - 0.2 * j / rows
        y = 0.03 + 0.05 * j / rows
        vs.append([bm.verts.new(gv((math.cos(a) * 0.072, y + math.sin(a) * 0.072, z))) for a in (math.pi * i / n for i in range(n + 1))])
    for j in range(rows):
        for i in range(n):
            bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])


sh = mesh_obj("shield", shield, M["accent"], col)
sh.modifiers.new("thick", "SOLIDIFY").thickness = 0.008
apply_all(sh)
P.append(sh)
for k in range(3):
    P.append(mesh_obj("slot", cyl(0.074, 0.074, 0.012, 10), M["dark"], col, loc=gv((0, 0.045 + k * 0.012, 0.02 - k * 0.05)), rot=(math.pi / 2 - 0.4, 0, 0), scale=(1, 1, 1)))
join_all(P, "echappement")
mount("tip", (0, 0.16, -0.29), col)

# ---------------------------------------------------------------- pare-choc --
col = vehicle_scene("acc-pare-choc")
M = acc_mats()
P = []
bar = [(-0.56, 0, -0.08), (-0.46, 0, 0.04), (-0.24, 0, 0.1), (0.24, 0, 0.1), (0.46, 0, 0.04), (0.56, 0, -0.08)]
P.append(tube("bar", bar, 0.05, M["accent"], col, res=4))
P.append(tube("barLine", [(x, y + 0.035, z + 0.02) for x, y, z in bar[1:-1]], 0.012, M["stripe"], col, res=4))
for s in (-1, 1):
    P.append(mesh_obj("bumperEnd", sphere(0.068, 12, 8), M["rubber"], col, loc=gv((s * 0.56, 0, -0.08))))
    P.append(taper_box((s * 0.26, 0, -0.02), 0.05, 0.06, 0.16, 1, 1, M["steel"], col, "mount", bevel=0.01, seg=1))
    P.append(mesh_obj("bolt", cyl(0.012, 0.012, 0.07, 6), M["chrome"], col, loc=gv((s * 0.26, 0, -0.02)), rot=(0, math.pi / 2, 0)))
skid = taper_box((0, -0.05, 0.1), 0.5, 0.1, 0.04, 0.85, 1, M["carbon"], col, "skid", bevel=0.012, seg=2)
rot_about(skid, (0, -0.05, 0.1), 0.2)
P.append(skid)
join_all(P, "pare-choc")

# ------------------------------------------------------------------ antenne --
col = vehicle_scene("acc-antenne")
M = acc_mats()
P = [mesh_obj("base", cyl(0.032, 0.038, 0.04, 10), M["dark"], col, loc=gv((0, 0.02, 0)))]
for i in range(5):
    P.append(mesh_obj("coil", torus(0.02, 0.006, 10, 4), M["chrome"], col, loc=gv((0, 0.05 + i * 0.015, 0))))
P.append(rod("whip", (0, 0.1, 0), (0, 0.74, 0), 0.007, M["steel"], col, sides=6))
P.append(mesh_obj("ball", sphere(0.045, 12, 8), M["accent"], col, loc=gv((0, 0.76, 0))))
join_all(P, "antenne")


def pennant(bm):  # a triangle flag, trailing back (-z) from its pole, a little wavy
    pts = [(0, 0.07, 0), (0, -0.05, 0), (0.0, 0.01, -0.22)]
    mid = [(0.012, 0.035, -0.07), (0.012, -0.025, -0.07), (-0.01, 0.01, -0.14)]
    V = [bm.verts.new(gv(p)) for p in pts + mid]
    for f in ((0, 3, 4, 1), (3, 5, 4), (3, 2, 5), (4, 5, 2)):
        bm.faces.new([V[i] for i in f])


fl = mesh_obj("flag", pennant, M["accent"], col, smooth=False)
fl.data.materials.append(M["stripe"])
fl.data.polygons[0].material_index = 1  # a white band by the pole
so = fl.modifiers.new("thick", "SOLIDIFY")
so.thickness = 0.006
apply_all(fl)
fl.location = gv((0, 0.62, 0))
for nm in ("aileron", "echappement", "pare-choc", "antenne"):
    print(nm, sum(tris(o) for o in bpy.data.collections["acc-" + nm].objects if o.type == "MESH"))
