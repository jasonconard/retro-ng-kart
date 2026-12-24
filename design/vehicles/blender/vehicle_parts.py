"""
More parts for the vehicles (run after vehicle_kit.py), shared by the second set
(build_second_set.py): lofts, extruded profiles, the steering wheel, the exhausts,
the mounts.

Two things the first vehicles do not have, read by the game (kart3d.ts):
- a wheel's mount has a SCALE: (width, radius, radius) of the wheel put there (the
  tractor's big rear wheels, the motorbike's);
- "wing_stock", an object of its own as "exhaust_stock": hidden under the
  « aileron » accessory's bigger wing.
"""
import math
from mathutils import Vector, Matrix


def superellipse(hw, hh, n, e):
    """n points round a rounded rectangle (e = 1 an ellipse, → 0 a box), from +x up"""
    out = []
    for i in range(n):
        a = math.tau * (i + 0.5) / n
        c, s = math.cos(a), math.sin(a)
        out.append((math.copysign(abs(c) ** e, c) * hw, math.copysign(abs(s) ** e, s) * hh))
    return out


def loft(name, sections, mat, col, n=12, e=0.6, caps=(True, True), smooth=True):
    """A skin through sections [(z, x, y, half width, half height[, e]), …]"""
    def build(bm):
        rings = []
        for s in sections:
            z, x, y, hw, hh = s[:5]
            ee = s[5] if len(s) > 5 else e
            rings.append([bm.verts.new(gv((x + px, y + py, z))) for px, py in superellipse(hw, hh, n, ee)])
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        if caps[0]:
            bm.faces.new(rings[0])
        if caps[1]:
            bm.faces.new(rings[-1][::-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = mesh_obj(name, build, mat, col, smooth=smooth)
    return o


def profile(name, pts, x0, x1, mat, col, bevel=0.0, seg=1, smooth=False):
    """A side view [(z, y), …] extruded from x0 to x1"""
    def build(bm):
        a = [bm.verts.new(gv((x0, y, z))) for z, y in pts]
        b = [bm.verts.new(gv((x1, y, z))) for z, y in pts]
        n = len(pts)
        bm.faces.new(a)
        bm.faces.new(b[::-1])
        for i in range(n):
            bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = mesh_obj(name, build, mat, col, smooth=smooth)
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL")
        b.width = bevel
        b.segments = seg
        b.limit_method = "ANGLE"
        b.angle_limit = math.radians(40)
        apply_all(o)
    return o


def arc_pts(cz, cy, r, a0, a1, n):
    """Points of an arc in the side view (degrees, 0 forward, 90 up)"""
    return [(cz + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, cy + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * r) for i in range(n + 1)]


def disc_x(name, p, r, w, mat, col, seg=12):
    """A disc (cylinder) about the game x axis"""
    return mesh_obj(name, cyl(r, r, w, seg), mat, col, loc=gv(p), rot=(0, math.pi / 2, 0))


def disc_z(name, p, r, w, mat, col, seg=12):
    """A disc (cylinder) about the game z axis"""
    return mesh_obj(name, cyl(r, r, w, seg), mat, col, loc=gv(p), rot=(math.pi / 2, 0, 0))


def ring_z(name, p, R, r, mat, col, seg=16, ring=5):
    return mesh_obj(name, torus(R, r, seg, ring), mat, col, loc=gv(p), rot=(math.pi / 2, 0, 0))


def ball(name, p, r, mat, col, scale=(1, 1, 1), u=12, v=8, rot=(0, 0, 0)):
    """scale in game axes (x, y, z)"""
    return mesh_obj(name, sphere(r, u, v), mat, col, loc=gv(p), scale=(scale[0], scale[2], scale[1]), rot=rot)


def wing(name, p, span, chord, thick, tilt, mat, col, sec=10):
    """A cambered blade along x, its leading edge forward; tilt > 0: its tail up"""
    def build(bm):
        rings = []
        for sx in (-span / 2, span / 2):
            ring = []
            for i in range(sec):
                a = math.tau * i / sec
                zz = math.cos(a) * chord / 2
                yy = math.sin(a) * thick / 2 * (1 if zz > 0 else 0.55) - 0.3 * thick * (1 - (2 * zz / chord) ** 2)
                y2 = yy * math.cos(tilt) - zz * math.sin(tilt)
                z2 = yy * math.sin(tilt) + zz * math.cos(tilt)
                ring.append(bm.verts.new(gv((p[0] + sx, p[1] + y2, p[2] + z2))))
            rings.append(ring)
        for i in range(sec):
            bm.faces.new((rings[0][i], rings[0][(i + 1) % sec], rings[1][(i + 1) % sec], rings[1][i]))
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return mesh_obj(name, build, mat, col)


def steering(pos, tilt, M, col, kind="round"):
    """The "steer" object (the game turns it about its axis) and nothing else"""
    sw = []
    if kind == "round":
        sw.append(mesh_obj("swRim", torus(0.11, 0.022, 20, 6), M["grip"], col, rot=(math.pi / 2, 0, 0)))
        for a in (0, 2 * math.pi / 3, 4 * math.pi / 3):
            ang = a - math.pi / 2
            sw.append(mesh_obj("spoke", lambda bm: bmesh.ops.create_cube(bm, size=1), M["steel"], col, loc=(math.cos(ang) * 0.05, 0, math.sin(ang) * 0.05), rot=(0, -ang, 0), scale=(0.1, 0.016, 0.022)))
    elif kind == "formula":  # flat top and bottom, two grips, lit buttons
        sw.append(taper_box((0, 0, 0), 0.2, 0.12, 0.03, 1, 1, M["grip"], col, "plate", bevel=0.02, seg=2, smooth=True))
        for s in (-1, 1):
            sw.append(rod("grip", (s * 0.12, -0.06, 0), (s * 0.13, 0.06, 0), 0.024, M["grip"], col))
            sw.append(ball("btn", (s * 0.06, 0.03, -0.018), 0.012, M["accent"], col))
    else:  # "yoke": a motorbike's bars turned towards the rider
        sw.append(tube("bar", [(-0.2, 0.04, 0.0), (-0.1, 0.03, 0.02), (0, -0.03, 0.02), (0.1, 0.03, 0.02), (0.2, 0.04, 0.0)], 0.016, M["steel"], col, res=3))
        for s in (-1, 1):
            sw.append(rod("grip", (s * 0.13, 0.036, 0), (s * 0.24, 0.044, -0.005), 0.026, M["grip"], col))
            sw.append(rod("lever", (s * 0.12, 0.06, 0.03), (s * 0.22, 0.065, 0.05), 0.007, M["steel"], col, sides=4))
    sw.append(mesh_obj("hub", cyl(0.035, 0.035, 0.03, 10), M["accent"], col, rot=(math.pi / 2, 0, 0)))
    st = join_all(sw, "steer")
    st.location = gv(tuple(pos))
    st.rotation_euler = (math.pi / 2 - tilt, 0, 0)
    return st


def column(pos, tilt, length, M, col):
    d = Vector((0, math.cos(tilt), -math.sin(tilt)))
    p = Vector(pos)
    return rod("column", tuple(p - d * length), tuple(p - d * 0.02), 0.022, M["frame"], col)


def bucket_seat(y, z, M, col, w=0.23, h=0.36):
    """A bucket seat (the kart's): its base at y, its back round z"""
    parts = [taper_box((0, y - 0.05, z + 0.04), w * 1.8, 0.05, 0.34, 1, 1, M["seat"], col, "seatBase", bevel=0.02, seg=1, smooth=True)]

    def shell(bm):
        n, rows, vs = 10, 3, []
        for j in range(rows + 1):
            k = j / rows
            ring = []
            for i in range(n + 1):
                a = math.pi * (0.0 + i / n)
                rr = w - 0.03 * k
                ring.append(bm.verts.new(gv((math.cos(a) * rr, y - 0.04 + k * h, z - 0.04 - math.sin(a) * rr * 0.62 - k * 0.07))))
            vs.append(ring)
        for j in range(rows):
            for i in range(n):
                bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    sh = mesh_obj("bucket", shell, M["seat"], col)
    so = sh.modifiers.new("thick", "SOLIDIFY")
    so.thickness, so.offset = 0.035, 0
    apply_all(sh)
    parts.append(sh)
    return parts


def exhausts(pipes, r, M, col):
    """ "exhaust_stock": pipes [[points…], …], a dark ring at each end"""
    ex = []
    for pts in pipes:
        ex.append(tube("pipe", pts, r, M["chrome"], col) if len(pts) > 2 else rod("pipe", pts[0], pts[1], r, M["chrome"], col))
        ex.append(ring_z("tip", pts[-1], r * 1.02, r * 0.3, M["frame"], col, 10))
        ex.append(disc_z("soot", (pts[-1][0], pts[-1][1], pts[-1][2] - 0.002), r * 0.8, 0.004, M["frame"], col, 8))
    return join_all(ex, "exhaust_stock")


def mounts(col, seat, steer, wing_at, exhaust, bumper, antenna, front, rear):
    """exhaust (x, y, z) of the left one; front / rear: (x, z, width, radius) of the
    left wheel, width and radius as shares of the ordinary wheel's"""
    x, y, z = exhaust
    for nm, p in (("m_seat", seat), ("m_steer", steer), ("m_wing", wing_at), ("m_exhaust_R", (-x, y, z)),
                  ("m_exhaust_L", (x, y, z)), ("m_bumper", bumper), ("m_antenna", antenna)):
        mount(nm, p, col)
    for nm, (wx, wz, w, r) in (("front", front), ("rear", rear)):
        for side, s in (("R", -1), ("L", 1)):
            e = mount(f"w_{nm}_{side}", (s * wx, 0.22 * r, wz), col)
            e.scale = (w, r, r)


def finish_body(parts, foot, **extras):
    body = join_all(parts, "body")
    body["foot_w"], body["foot_l"], body["foot_h"] = foot
    for k, v in extras.items():
        body[k] = v
    return body


def report(name, col):
    print(name, "tris", sum(tris(o) for o in col.objects if o.type == "MESH"))
