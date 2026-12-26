"""
The heads' toolbox (on top of pilot_kit.py): sculpted heads instead of one ball for all.

- sculpt_head: one skin made of soft volumes melted together (skull, jaw, chin, cheeks,
  nose...), hollows carved out of it (sockets, cheeks); the normals come from the shape
  itself, so the toon shadow keeps a clean edge on few triangles.
- eye: an eyeball in its socket, iris, pupil and glints lying on it, real eyelids whose
  opening gives the look, a lash line.
- skin_patch / brow / skin_line: mouth, teeth, eyebrows, wrinkles laid on the skin.
- head_shell: hair, beard, fringe: a thickness grown out of the head, its edges in the skin.
Offsets are in the head's frame (Blender: x sideways, -y front, z up), from its centre HC.
Overlays are open surfaces: the game's ink outline ignores them (no dirty rims).
"""
import math

import numpy as np
from mathutils import Matrix, Vector


def ball(at, r, k=0.03):
    """A soft volume: an ellipsoid of radii r melted into the rest over the distance k"""
    r = (r, r, r) if isinstance(r, (int, float)) else r
    c, r = np.array(at, float), np.array(r, float)

    def d(p):
        q = (p - c) / r
        k0 = np.linalg.norm(q, axis=1)
        return k0 * (k0 - 1) / np.maximum(np.linalg.norm(q / r, axis=1), 1e-9)
    return d, k


def stick(a, b, ra, rb, k=0.02):
    """A soft volume: a stick from a to b, its radius going from ra to rb"""
    a, b = np.array(a, float), np.array(b, float)

    def d(p):
        t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        return np.linalg.norm(p - a - t[:, None] * (b - a), axis=1) - (ra + (rb - ra) * t)
    return d, k


def both(make, at, *a, **kw):
    """The same volume on both sides"""
    return [make((s * at[0], at[1], at[2]), *a, **kw) for s in (-1, 1)]


class Shape:
    """Volumes melted together, then hollows; radial(d): the surface seen from the centre"""

    def __init__(self, adds, subs=()):
        self.adds, self.subs = adds, subs

    def dist(self, p):
        out = self.adds[0][0](p)
        for f, k in self.adds[1:]:
            d = f(p)
            h = np.maximum(k - np.abs(out - d), 0) / k
            out = np.minimum(out, d) - h * h * k / 4
        for f, k in self.subs:
            d = -f(p)
            h = np.maximum(k - np.abs(out - d), 0) / k
            out = np.maximum(out, d) + h * h * k / 4
        return out

    def radial(self, dirs, far=0.36, n=72):
        dirs = np.asarray(dirs, float)
        dirs = dirs / np.linalg.norm(dirs, axis=1)[:, None]
        hi, lo, done = np.full(len(dirs), far), np.zeros(len(dirs)), np.zeros(len(dirs), bool)
        for t in np.linspace(far, 0.01, n):
            hit = ~done & (self.dist(dirs * t) < 0)
            lo[hit] = t
            done |= hit
            hi[~done] = t
        for _ in range(14):
            m = (lo + hi) / 2
            inside = self.dist(dirs * m[:, None]) < 0
            lo, hi = np.where(inside, m, lo), np.where(inside, hi, m)
        return dirs * lo[:, None]

    def normal(self, p, e=0.002):
        p = np.asarray(p, float)
        g_ = np.stack([self.dist(p + e * a) - self.dist(p - e * a) for a in np.eye(3)], axis=1)
        return g_ / np.maximum(np.linalg.norm(g_, axis=1), 1e-9)[:, None]


def shaped_normals(o, shape):
    """The mesh takes the shape's own normals (clean toon shadows on few triangles)"""
    P = np.array([v.co for v in o.data.vertices])
    o.data.normals_split_custom_set_from_vertices([tuple(n) for n in shape.normal(P)])


def sculpt_head(col, HC, skin, adds, subs=(), budget=1500, hidden=None):
    """The head and hp(name, build, mat, offset, rot, scale), like human_head.
    hidden(x, y, z): the skin nobody sees, under a helmet, left out"""
    shape = Shape(adds, subs)
    head = mesh_obj("head", lambda bm: bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1), skin, col, loc=HC)
    P = shape.radial([v.co for v in head.data.vertices])
    head.data.vertices.foreach_set("co", P.astype(np.float32).ravel())
    m = head.modifiers.new("dec", "DECIMATE")
    m.ratio = eco(budget, 1, 0.36) / len(head.data.polygons)
    m.use_symmetry, m.symmetry_axis = True, "X"
    apply_all(head)
    for p in head.data.polygons:
        p.use_smooth = True
    shaped_normals(head, shape)
    head["bone"] = "head"
    if hidden:
        bm = bmesh.new()
        bm.from_mesh(head.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if hidden(*f.calc_center_median())], context="FACES")
        bm.to_mesh(head.data)
        bm.free()
        shaped_normals(head, shape)
    globals()["SHAPE"] = shape

    def hp(name, build, mat, off, rot=(0, 0, 0), scale=(1, 1, 1)):
        o = mesh_obj(name, build, mat, col, loc=HC + Vector(off), rot=rot, scale=scale)
        o["bone"] = "head"
        return o
    return head, hp


def head_mesh(name, verts, faces, mats, HC, col, smooth=True):
    """A piece of the head from points in its frame"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    for m in mats if isinstance(mats, (list, tuple)) else [mats]:
        me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = smooth
    o = link(bpy.data.objects.new(name, me), col)
    o.location = HC
    o["bone"] = "head"
    return o


def grid(rows, loop=False):
    """Rows of points of the same length → points and faces (turned outwards by the caller)"""
    n = len(rows[0])
    verts = [p for r_ in rows for p in r_]
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rows) - 1) for j in range(n if loop else n - 1)]
    return verts, faces


def facing(o, away=(0, 0, 0)):
    """The faces turned away from a point of the piece's frame"""
    c = Vector(away)
    if sum((p.center - c).normalized().dot(p.normal) * p.area for p in o.data.polygons) < 0:
        o.data.flip_normals()
    return o


def short_neck(V, J, top, w):
    """A short, wide neck up to the height `top` (into the head), the head's joint in it"""
    base = V["upchest"][0].z
    V["neck"] = (Vector((0, V["neck"][0].y, base + (top - base) * 0.55)), w * 1.1, w)
    V["neck2"] = (Vector((0, V["neck2"][0].y, top)), w, w * 0.95)
    J["head0"] = Vector((0, J["head0"].y, base + (top - base) * 0.75))


# ------------------------------------------------------------------ eyes --

def eye(s, at, r, scale, HC, col, M, iris, open_=(0.86, 0.72, 0.62), slant=None, yaw=0.25, look=(0.0, 0.0),
        size=0.62, pupil=0.55, lash=0.0, lid=None, glint=0.2, tip=0.0, power=2.4, iris_scale=(1, 1), soft=False):
    """One eye, s = its side. at / r / scale: the eyeball (at.x given for the left side).
    open_: the eyelids' opening (half width, up, down; 1 = the eyeball's edge); slant (c, t): the
    upper lid cut straight at c, dropping by t towards the nose (a stern look). look: the gaze
    (sideways towards the outside, up). lash: the lash line's thickness; tip: its outer flick; soft: smooth
    young lids, shaded like the face (no bags)"""
    F = Matrix.Translation(Vector((s * at[0], at[1], at[2]))) @ Matrix.Rotation(s * yaw, 4, "Z") @ Matrix.Diagonal((*scale, 1))
    # (seen from the eye's axis: rho = the sine of the angle; past 1 it goes on round the ball)
    at_ = lambda t, a, k: F @ (Vector((s * math.sin(t) * math.cos(a), -math.cos(t), math.sin(t) * math.sin(a))) * r * k)
    pt = lambda u, v, k: F @ (Vector((s * u, -math.sqrt(max(0.0, 1 - u * u - v * v)), v)) * r * k)

    def limit(ph):  # the opening's edge, seen from the eye's axis; u > 0 is the outer side
        c, d = math.cos(ph), math.sin(ph)
        a, b = open_[0], open_[1] if d > 0 else open_[2]
        rho = (abs(c / a) ** power + abs(d / b) ** power) ** (-1 / power)
        if slant and d - slant[1] * c > 1e-6:
            rho = min(rho, slant[0] / (d - slant[1] * c))
        return rho
    made = []
    ne_ = eco(18, 10)
    # the eyeball: only its front, up to under the lids
    rows = [[pt(math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), 1) for a in (2 * math.pi * j / ne_ for j in range(ne_))] for t in ((0.02, 0.8, 1.3) if ECO else (0.02, 0.5, 0.95, 1.3))]
    made.append(head_mesh("eyeball", *grid(rows, True), M["white"], HC, col))

    def disc_(rad, mat, k, off=(0, 0), seg=16, sc=(1, 1)):
        seg = eco(seg, 5, 0.7)
        u0, v0 = look[0] + off[0], look[1] + off[1]
        rs = [[pt(u0 + rad * f * sc[0] * math.cos(a), v0 + rad * f * sc[1] * math.sin(a), k) for a in (2 * math.pi * j / seg for j in range(seg))] for f in ((0.02, 1) if ECO else (0.02, 0.6, 1))]
        made.append(head_mesh("iris", *grid(rs, True), mat, HC, col))
    disc_(size, iris, 1.025, sc=iris_scale)
    if pupil:
        disc_(size * pupil, M["eye"], 1.045, seg=12, sc=iris_scale)
    if glint:
        # (the light comes from the same side on both eyes)
        disc_(glint, M["white"], 1.065, (-s * 0.32 * size, 0.42 * size), 8)
        if not ECO:
            disc_(glint * 0.45, M["white"], 1.065, (s * 0.36 * size, -0.42 * size), 6)
    # the eyelids: a skin shell over the eyeball, open on the look
    na_ = eco(22, 14)
    A = [2 * math.pi * j / na_ for j in range(na_)]
    rows = []
    for f, k in ((0.0, 1.1), (1, 1.08)) if ECO else ((0, 1.05), (0.0, 1.12), (0.45, 1.13), (1, 1.08)):
        row = []
        for a in A:
            rho = limit(a)
            t = math.asin(min(0.999, rho)) * (1 - f) + 1.62 * f
            v = Vector((s * math.sin(t) * math.cos(a), -math.cos(t), math.sin(t) * math.sin(a)))
            under = max(0, -math.sin(a)) if soft else 0  # (a soft lower lid hardly shows)
            row.append(F @ (v * r * (k - 0.045 * under * min(1, f * 3))))
        rows.append(row)
    made.append(head_mesh("lid", *grid(rows, True), lid or M["skin"], HC, col))
    if soft:
        made[-1]["soft"] = 1
    if lash:  # along the upper lid, thicker outside
        up, low = [], []
        nl = 6 if ECO else 12
        for i in range(nl + 1):
            i = i * 12 / nl
            a = math.pi * (0.02 + 0.94 * i / 12)
            rho = limit(a)
            w = lash * (0.3 + 0.7 * math.sin(math.pi * min(1, (i + 4) / 16.5))) + tip * max(0, 1 - i / 3)
            t = math.asin(min(0.999, rho))
            low.append(at_(t - 0.03, a, 1.13))
            up.append(at_(t + w, a + 0.25 * tip * max(0, 1 - i / 3), 1.165))
        made.append(head_mesh("lash", *grid([low, up]), M["eye"], HC, col))
    centre = F.translation
    for o in made:
        facing(o, centre + Vector((0, 0.02, 0)))
        if "soft" in o:
            shaped_normals(o, SHAPE)
    return made


# ------------------------------------------------------------- on the skin --

def on_skin(x, z, lift):
    """The point of the head's front at (x, z), lifted off the skin"""
    y = np.linspace(-0.3, 0.05, 90)
    p = np.stack([np.full(90, x), y, np.full(90, z)], axis=1)
    d = SHAPE.dist(p)
    i = int(np.argmax(d < 0)) if (d < 0).any() else 89
    a, b = y[max(i - 1, 0)], y[i]
    for _ in range(12):
        m = (a + b) / 2
        if SHAPE.dist(np.array([[x, m, z]]))[0] < 0:
            b = m
        else:
            a = m
    q = np.array([[x, b, z]])
    return Vector(q[0]) + Vector(SHAPE.normal(q)[0]) * lift


def curve(pts, n):
    """n points of a smooth curve through pts [(x, z)…]"""
    P = [np.array(p, float) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for i in range(n):
        t = i / (n - 1) * (len(pts) - 1)
        k = min(int(t), len(pts) - 2)
        t -= k
        a, b, c, d = P[k:k + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out


def skin_patch(name, top, low, mat, HC, col, lift=0.0035, n=11, rows=4, puff=0.0):
    """A shape laid on the skin between two curves (a mouth, teeth, a brow); puff: its relief"""
    n, rows = eco(n, 5, 0.6), 2 if ECO and not puff else min(rows, 3) if ECO else rows
    T, L = curve(top, n), curve(low, n)
    R_ = []
    for j in range(rows):
        f = j / (rows - 1)
        R_.append([on_skin(*(a * (1 - f) + b * f), lift + puff * math.sin(math.pi * f)) for a, b in zip(T, L)])
    o = head_mesh(name, *grid(R_), mat, HC, col)
    return facing(o, (0, 0.05, 0))


def skin_disc(name, x, z, rx, rz, mat, HC, col, lift=0.003, seg=14):
    """An oval laid on the skin (a cheek's blush)"""
    seg = eco(seg, 8)
    rows = [[on_skin(x + rx * f * math.cos(a), z + rz * f * math.sin(a), lift) for a in (2 * math.pi * j / seg for j in range(seg))] for f in (0.05, 1)]
    return facing(head_mesh(name, *grid(rows, True), mat, HC, col), (0, 0.05, 0))


def skin_line(pts, mat, HC, col, w=0.004, lift=0.002, n=9, name="line"):
    """A line drawn on the skin, its ends tapered"""
    n = eco(n, 4, 0.5)
    P = curve(pts, n)
    a, b = [], []
    for i, p in enumerate(P):
        t = P[min(i + 1, n - 1)] - P[max(i - 1, 0)]
        t = t / max(np.linalg.norm(t), 1e-9)
        k = w * (0.25 + 0.75 * math.sin(math.pi * i / (n - 1)))
        a.append(on_skin(p[0] - t[1] * k, p[1] + t[0] * k, lift))
        b.append(on_skin(p[0] + t[1] * k, p[1] - t[0] * k, lift))
    return facing(head_mesh(name, *grid([a, b]), mat, HC, col), (0, 0.05, 0))


def head_shell(name, mat, HC, col, a0, a1, lo, hi, thick_, na=24, ne=6, fade=0.22, shape=None):
    """Hair: a thickness over the head from the angle a0 to a1 (degrees, 0 = front, + = its
    left), between the elevations lo(a) and hi(a) (degrees); its edges sink into the skin"""
    shape = shape or SHAPE
    full = a1 - a0 >= 360
    na, ne = eco(na, 6, 0.6), eco(ne, 3, 0.6)
    rows = []
    for i in range(ne + 1):
        f = i / ne
        dirs, T = [], []
        for j in range(na if full else na + 1):
            a = a0 + (a1 - a0) * j / na
            e = math.radians(lo(a) + (hi(a) - lo(a)) * f)
            q = math.radians(a)
            dirs.append((math.sin(q) * math.cos(e), -math.cos(q) * math.cos(e), math.sin(e)))
            side_ = 1 if full else min(1, min(j, na - j) / (na * 0.12))
            edge = min(1, min(f, 1 - f) / fade)
            t = thick_(a, f) if callable(thick_) else thick_
            T.append(-0.006 + (t + 0.006) * math.sqrt(max(0, min(side_, edge))))
        P = shape.radial(dirs)
        rows.append([Vector(p) + Vector(d) * t for p, d, t in zip(P, dirs, T)])
    return facing(head_mesh(name, *grid(rows, full), mat, HC, col))


def opening_shell(name, mat, HC, col, R, scale, axis, border, floor, rows=9, seg=36, off=(0, 0, 0)):
    """A helmet: a ball open on the face along a clean curve. axis: the opening's direction;
    border(a): its half-angle in radians (a: 0 = its left, 90° = its top); floor: the height
    where it is cut flat for the neck. Returns the piece and the opening's edge"""
    rows, seg = eco(rows, 4, 0.6), eco(seg, 14, 0.6)
    f = Vector(axis).normalized()
    x = Vector((1, 0, 0))
    z = x.cross(f).normalized()
    z = z if z.z > 0 else -z
    rs = []
    for i in range(rows + 1):
        row = []
        for j in range(seg):
            a = 2 * math.pi * j / seg
            b = border(a)
            t = b + (math.pi - 0.02 - b) * i / rows
            d = f * math.cos(t) + (x * math.cos(a) + z * math.sin(a)) * math.sin(t)
            row.append(Vector((d.x * R * scale[0], d.y * R * scale[1], d.z * R * scale[2])) + Vector(off))
        rs.append(row)
    o = facing(head_mesh(name, *grid(rs, True), mat, HC, col))
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, floor), plane_no=(0, 0, 1), clear_inner=True)
    # (its lower edge turns in, under the head)
    hem = [e for e in bm.edges if e.is_boundary and all(abs(v.co.z - floor) < 1e-4 for v in e.verts)]
    for v in (v for v in bmesh.ops.extrude_edge_only(bm, edges=hem)["geom"] if isinstance(v, bmesh.types.BMVert)):
        v.co = Vector((v.co.x * 0.84, v.co.y * 0.84, v.co.z + 0.006))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    facing(o, off)
    return o, [p for p in rs[0]]


def bob(name, mat, HC, col, R, hem, off=(0, 0, 0), na=30, ne=7, tuck=0.12, groove=0.035, notch=0.012, thick_=0.024, extra=()):
    """Hair cut to a line: a dome of radii R going straight down past its widest, to the height
    hem(a) (a in degrees, 0 = in front); locks two columns wide. extra: angles of clean corners"""
    na = 2 * eco(na // 2, 7, 0.6)
    ne = eco(ne, 4, 0.6)
    A = [(360 * j / na, j % 2) for j in range(na)]
    A = sorted([(a, k) for a, k in A if all(abs((a - e + 180) % 360 - 180) > 2.5 for e in extra)] + [(e % 360, 0.4) for e in extra])
    rx, ry, rz = R
    cols = []
    for a, valley in A:
        q = math.radians(a)
        end = hem(a if a <= 180 else a - 360) + notch * valley
        quarter = rz * math.pi / 2
        S = rz * (math.pi / 2 - math.asin(min(1, end / rz))) if end > 0 else quarter - end
        line = []
        for i in range(ne + 1):
            d = 0.012 + (S - 0.012) * i / ne
            if d < quarter:
                e = math.pi / 2 - d / rz
                rad, z = math.cos(e), rz * math.sin(e)
            else:
                rad, z = 1 - tuck * ((d - quarter) / 0.12) ** 2, quarter - d
            rad *= 1 - groove * valley * min(1, d / quarter)
            line.append(Vector((math.sin(q) * rx * rad, -math.cos(q) * ry * rad, z)) + Vector(off))
        cols.append(line)
    o = facing(head_mesh(name, *grid([[c[i] for c in cols] for i in range(ne + 1)], True), mat, HC, col), off)
    m = o.modifiers.new("thick", "SOLIDIFY")
    m.thickness, m.offset = thick_, -1
    return o


def wrapped(name, polys, R, mat, HC, col, z0=0.0):
    """Flat convex motifs [(u, z)…] rolled on a drum of radius R (a robot's face)"""
    verts, faces = [], []
    for poly in polys:
        n = len(verts)
        c = (sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly))
        verts += [(R * math.sin(u / R), -R * math.cos(u / R), z + z0) for u, z in [c] + list(poly)]
        faces += [(n, n + 1 + k, n + 1 + (k + 1) % len(poly)) for k in range(len(poly))]
    return facing(head_mesh(name, verts, faces, mat, HC, col), (0, 0, 0))


def oval(x, z, rx, rz, seg=14):
    seg = eco(seg, 8)
    return [(x + rx * math.cos(2 * math.pi * k / seg), z + rz * math.sin(2 * math.pi * k / seg)) for k in range(seg)]


def ears(M, x, y, z, k=1.0, inner="line"):
    """Both ears on the head's sides"""
    for s in (-1, 1):
        o = [mesh_obj("ear", sphere(0.041 * k, 10, 8, fine=not ECO), M["skin"], col, loc=HC + Vector((s * x, y, z)), rot=(0.12, s * 0.12, s * -0.35), scale=(0.42, 0.78, 1.2)),
             mesh_obj("earIn", sphere(0.024 * k, 8, 6, fine=not ECO), M[inner], col, loc=HC + Vector((s * (x + 0.013 * k), y - 0.012 * k, z + 0.004)), rot=(0.12, s * 0.12, s * -0.35), scale=(0.34, 0.7, 1.2))]
        for e in o:
            e["bone"] = "head"
