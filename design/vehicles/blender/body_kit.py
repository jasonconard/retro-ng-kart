"""
The bodies' toolbox (on top of pilot_kit.py and head_kit.py): a tailored body in sections
instead of one skin over balls, on the same skeleton (the game's poses don't change).

- Torso: a tower of soft sections (hips, waist, chest, shoulders, neck); torso_panel lays a
  thickness on it (armour, a belt), torso_patch a flat motif.
- arm / leg: sleeves and trousers along the bones, their colours changing exactly on a ring
  (no torn edges); the elbow and the knee bend softly.
- hand: a palm, four curled fingers, a thumb. shoe: a shaped shoe on a flat sole.
Each piece carries its own weights: finish(..., ready=True).
Heights and depths are in the game's axes (y up, z forward), like g(x, y, z).
"""
import math

import numpy as np
from mathutils import Vector


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def spline(keys, x):
    """A smooth curve through keys [(x, value or tuple)…], without overshoot"""
    X = [k[0] for k in keys]
    Y = [np.array(k[1:], float) for k in keys]
    i = max(0, min(len(X) - 2, int(np.searchsorted(X, x)) - 1))
    t = max(0.0, min(1.0, (x - X[i]) / (X[i + 1] - X[i])))
    d = [(Y[k + 1] - Y[k]) / (X[k + 1] - X[k]) for k in range(len(X) - 1)]

    def slope(k):
        if k == 0 or k == len(X) - 1:
            return d[0] if k == 0 else d[-1]
        return np.where(d[k - 1] * d[k] <= 0, 0, 2 * d[k - 1] * d[k] / np.where(d[k - 1] + d[k] == 0, 1, d[k - 1] + d[k]))
    h, m0, m1 = X[i + 1] - X[i], slope(i), slope(i + 1)
    return (2 * t ** 3 - 3 * t * t + 1) * Y[i] + (t ** 3 - 2 * t * t + t) * h * m0 + (3 * t * t - 2 * t ** 3) * Y[i + 1] + (t ** 3 - t * t) * h * m1


def thinned(rows, rule, weights, tol=0.0085):
    """The economical model: the rings that change neither the shape, the colours nor the
    bending are left out"""
    n = len(rows[0])
    keep = [0]
    for i in range(1, len(rows) - 1):
        a, b = keep[-1], i + 1
        k = (i - a) / (b - a)
        off = max((rows[a][j].lerp(rows[b][j], k) - rows[i][j]).length for j in range(n))
        wa, wi, wb = weights(a), weights(i), weights(b)
        bend = max(abs(wa.get(m, 0) * (1 - k) + wb.get(m, 0) * k - wi.get(m, 0)) for m in {*wa, *wi, *wb})
        if off > tol or bend > 0.2 or any(rule(i - 1, j) != rule(i, j) for j in range(n)):
            keep.append(i)
    keep.append(len(rows) - 1)
    # (a face between two kept rings: the colour above the lower one)
    return [rows[i] for i in keep], lambda i, j: rule(keep[i], j), lambda i: weights(keep[i])


def weighted(name, rows, col, mats, rule, weights, caps=True, smooth_=True):
    """Rings of points joined one to the next. rule(i, j): the material's key of the face
    between the rings i and i + 1; weights(i): {bone: share} of a ring (or weights(i, j))"""
    two = weights.__code__.co_argcount == 2
    if ECO and not two:
        rows, rule, weights = thinned(rows, rule, weights)
    n = len(rows[0])
    verts = [p for r_ in rows for p in r_]
    faces, keys, names = [], [], list(mats)
    for i in range(len(rows) - 1):
        for j in range(n):
            faces.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
            keys.append(names.index(rule(i, j)))
    if caps:
        faces += [tuple(range(n))[::-1], tuple((len(rows) - 1) * n + j for j in range(n))]
        keys += [names.index(rule(0, 0)), names.index(rule(len(rows) - 2, 0))]
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    for k in names:
        me.materials.append(mats[k])
    for p, k in zip(me.polygons, keys):
        p.use_smooth, p.material_index = smooth_, k
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new(name, me), col)
    groups = {}
    for i in range(len(rows)):
        for j in range(n):
            for b, w in (weights(i, j) if two else weights(i)).items():
                if w > 1e-3:
                    if b not in groups:
                        groups[b] = o.vertex_groups.new(name=b)
                    groups[b].add([i * n + j], w, "REPLACE")
    return o


class Torso:
    """keys: [(y, z of the centre, half width, depth in front, depth behind)…] from the seat to
    the neck; stripe: the half width of a straight band down the front (two columns follow it)"""

    def __init__(self, keys, J, power=2.35, stripe=0.0, seg=24):
        seg = 2 * eco(seg // 2, 7, 0.6)
        self.keys, self.power, self.stripe, self.seg = keys, power, stripe, seg
        self.bend, self.neck = J["spine1"].z, J["head0"].z

    def at(self, y, a, lift=0.0):
        """The point at the height y, a: the angle in degrees (0 = front, + = its left)"""
        z, rx, front, back = spline(self.keys, y)
        q = math.radians(a)
        s, c = math.sin(q), math.cos(q)
        k = (abs(s) ** self.power + abs(c) ** self.power) ** (-1 / self.power)
        return g((rx + lift) * s * k, y, z + ((front if c > 0 else back) + lift) * c * k)

    def angle(self, y, x):
        """The angle where the front's surface is at x"""
        lo, hi = 0.0, 90.0
        for _ in range(16):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if self.at(y, m).x < abs(x) else (lo, m)
        return math.copysign(lo, x)

    def weights(self, y):
        """The hips stay on the seat, the chest bends with the back, the neck with the head"""
        r_, c, h = 1 - smooth(0.03, 0.15, y), smooth(self.bend - 0.07, self.bend + 0.06, y), smooth(self.neck - 0.03, self.neck + 0.05, y)
        return {"root": r_, "spine": (1 - r_) * (1 - c), "chest": c * (1 - h), "head": c * h}

    def build(self, name, col, mats, zone, ys):
        """The mesh, ringed at the heights ys; zone(y, a) → the material's key"""
        ys = sorted(ys)
        half = self.seg // 2
        rows, angles = [], []
        for y in ys:
            a1 = self.angle(y, self.stripe) if self.stripe else 180 / half
            a1 = min(a1, 80)
            A = [0] + [a1 + (180 - a1) * k / (half - 1) for k in range(half)]
            A = A + [360 - a for a in A[-2:0:-1]]
            angles.append(A)
            rows.append([self.at(y, a) for a in A])
        mid = lambda i, j: ((ys[i] + ys[i + 1]) / 2, (angles[i][j] + (angles[i][(j + 1) % len(rows[0])] or 360)) / 2)
        return weighted(name, rows, col, mats, lambda i, j: zone(*mid(i, j)), lambda i: self.weights(ys[i]))


def torso_panel(T, name, mat, col, a0, a1, y0, y1, thick_, na=8, ny=5, edge=0.16, round_=0.0):
    """A thickness laid on the torso between two angles and two heights (functions of the angle
    or numbers); bevelled edges sinking into it. 360 degrees: a belt"""
    na, ny = eco(na, 4, 0.6), eco(ny, 3, 0.6)
    full = a1 - a0 >= 360
    f = lambda v, a: v(a) if callable(v) else v
    n = na if full else na + 1
    rows, H = [], []
    for i in range(ny + 1):
        v = i / ny
        v = 0 if i == 0 else 1 if i == ny else edge + (1 - 2 * edge) * (i - 1) / max(1, ny - 2)
        row, hs = [], []
        for j in range(n):
            u = j / na
            if not full:
                u = 0 if j == 0 else 1 if j == na else edge * 0.6 + (1 - 1.2 * edge) * (j - 1) / max(1, na - 2)
            a = a0 + (a1 - a0) * u
            lo, hi = f(y0, a), f(y1, a)
            y = lo + (hi - lo) * v
            rim = i in (0, ny) or (not full and j in (0, na))
            row.append(T.at(y, a, -0.004 if rim else thick_))
            hs.append(y)
        rows.append(row)
        H.append(hs)
    verts, faces = grid(rows, full)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    o = link(bpy.data.objects.new(name, me), col)
    facing(o, T.at((f(y0, a0) + f(y1, a0)) / 2, (a0 + a1) / 2, -0.09) if not full else T.at(f(y0, 0), 0, -0.1))
    give = {}
    for k, y in enumerate(h for hs in H for h in hs):
        for b, w in T.weights(y).items():
            if w > 1e-3:
                give.setdefault(b, o.vertex_groups.new(name=b) if b not in give else give[b]).add([k], w, "REPLACE")
    return o


def torso_patch(T, name, mat, col, polys, a, y, lift=0.004, size=1.0):
    """A flat motif on the torso: convex polygons [(u, v)…] around the angle a and the height y"""
    verts, faces, H = [], [], []
    turn = -1 if abs(a) > 90 else 1  # (read from behind)
    for poly in polys:
        c = [(sum(p[k] for p in poly) / len(poly)) for k in (0, 1)]
        base = len(verts)
        for u, v in [c] + list(poly):
            yy = y + v * size
            rx = spline(T.keys, yy)[1]
            verts.append(T.at(yy, a + math.degrees(u * size / rx), lift))
            H.append(yy)
        faces += [(base, base + 1 + k, base + 1 + (k + 1) % len(poly)) for k in range(len(poly))]
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
        if p.normal.dot(p.center - T.at(p.center.z, a, -0.09)) < 0:
            p.flip()
    o = link(bpy.data.objects.new(name, me), col)
    give = {}
    for k, yy in enumerate(H):
        for b, w in T.weights(yy).items():
            if w > 1e-3:
                give.setdefault(b, o.vertex_groups.new(name=b) if b not in give else give[b]).add([k], w, "REPLACE")
    return o


BOLT = [[(0.012, 0.05), (-0.022, 0.0), (0.002, 0.0)], [(0.012, 0.05), (0.002, 0.0), (0.02, 0.05)], [(-0.012, -0.05), (0.022, 0.006), (-0.002, 0.006)], [(-0.002, 0.006), (-0.022, 0.0), (0.002, 0.0), (0.022, 0.006)]]


def limb(name, joints, s, keys, ts, col, mats, zone, weights, seg=10, flat=None, start=None):
    """A sleeve or a trouser leg: joints = [first, second, third] (left side), t = 0, 1, 2 on
    them; keys: [(t, radius)…] with sudden steps allowed; ts: its rings; zone(t, a) → key;
    a: the angle round it (0 = on top, 90 = outside). start: a point before the first joint"""
    P = [Vector((p.x * s, p.y, p.z)) for p in joints]
    P = [Vector((start.x * s, start.y, start.z)) if start else P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]

    def at(t):
        k = max(0, min(len(P) - 2, int(math.floor(t)) + 1))
        u = t + 1 - k
        # (nearly straight limbs, a short soft bend at the joint)
        a = P[k].lerp(P[k + 1], u)
        for q in range(1, len(P) - 1):
            d = abs(t + 1 - q)
            if d < 0.22:
                v = (t + 1 - q + 0.22) / 0.44
                A, B = P[q].lerp(P[q - 1], 0.22), P[q].lerp(P[q + 1], 0.22)
                a = A.lerp(P[q], v).lerp(P[q].lerp(B, v), v)
        return a
    seg = eco(seg, 7, 0.7)
    R_ = lambda t: float(np.interp(t, [k[0] for k in keys], [k[1] for k in keys]))
    rows, out = [], Vector((s, 0, 0))
    for t in reversed(ts):  # (from the free end: the frame slides along without twisting)
        c = at(t)
        d = (at(t + 0.04) - at(t - 0.04)).normalized()
        out = (out - d * out.dot(d)).normalized()
        up = out.cross(d).normalized() * s
        k = flat(t) if flat else 1.0
        rows.insert(0, [c + (up * math.cos(q) * k + out * math.sin(q)) * R_(t) for q in (2 * math.pi * j / seg for j in range(seg))])
    return weighted(name, rows, col, mats, lambda i, j: zone((ts[i] + ts[i + 1]) / 2, 360 * (j + 0.5) / seg), lambda i: weights(ts[i]))


def arm(s, J, col, mats, keys, ts, zone, seg=10):
    e = ".L" if s > 0 else ".R"

    def w(t):
        c, f, h = 0.6 * (1 - smooth(-0.3, 0.1, t)), smooth(0.78, 1.22, t), smooth(1.88, 2.06, t)
        return {"chest": c, "upperarm" + e: (1 - c) * (1 - f), "forearm" + e: f * (1 - h), "hand" + e: f * h}
    inner = J["shoulder"] + Vector((-0.11, 0, 0.0))
    return limb("arm", [J["shoulder"], J["elbow"], J["wrist"]], s, keys, ts, col, mats, zone, w, seg, start=inner)


def leg(s, J, col, mats, keys, ts, zone, seg=10, flat=None):
    e = ".L" if s > 0 else ".R"

    def w(t):
        c, f = 0.7 * (1 - smooth(-0.3, 0.25, t)), smooth(0.8, 1.2, t)
        return {"root": c, "thigh" + e: (1 - c) * (1 - f), "shin" + e: f}
    inner = J["hip"] + Vector((-0.03, 0.1, 0.01))
    return limb("leg", [J["hip"], J["knee"], J["ankle"]], s, keys, ts, col, mats, zone, w, seg, flat, start=inner)


def ring_steps(*marks, extra=()):
    """The rings of a limb: every mark doubled (a clean step), plus the extra ones"""
    out = set(extra)
    for m in marks:
        out |= {m - 0.004, m + 0.004}
    return sorted(out)


def hand(s, J, col, mat, k=1.0, curl=1.0, tips=None):
    """A hand closed round the wheel's rim, k its size; tips: another material for the finger
    ends. At rest: the thumb up, the palm inwards, the rim GRIP ahead of the wrist and beside
    the palm (kart3d.ts turns the hand onto the wheel, or onto a motorbike's bar)"""
    W, H = J["wrist"], J["hand"]
    W, H = Vector((W.x * s, W.y, W.z)), Vector((H.x * s, H.y, H.z))
    d = (H - W).normalized()
    side_ = Vector((s, 0, 0))
    side_ = (side_ - d * side_.dot(d)).normalized()
    up = side_.cross(d).normalized()
    up = up if up.z > 0 else -up
    bone = "hand.L" if s > 0 else "hand.R"
    p = lambda a, b, c: W + (d * a - up * b + side_ * c) * k  # along, from thumb to little finger, back of the hand
    sp = eco(10, 6)
    # the palm: a rounded box, a little wider at the knuckles
    rows = []
    for a, w, h, c in ((-0.014, 0.022, 0.02, 0), (-0.004, 0.032, 0.027, 0), (0.02, 0.038, 0.028, 0.002), (0.042, 0.041, 0.024, 0.006), (0.053, 0.034, 0.014, 0.006)):
        row = []
        for j in range(sp):
            q = 2 * math.pi * (j + 0.5) / sp
            m = (abs(math.cos(q)) ** 3 + abs(math.sin(q)) ** 3) ** (-1 / 3)
            row.append(p(a, w * math.cos(q) * m, c + h * math.sin(q) * m))
        rows.append(row)
    made = [weighted("palm", rows, col, {"m": mat}, lambda i, j: "m", lambda i: {bone: 1})]

    def finger(pts, radii, wide=1.0):
        P = [Vector(q) for q in pts]
        rs = []
        x = None
        for i, c in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            x = up - t * up.dot(t) if x is None else x - t * x.dot(t)
            x.normalize()
            y = x.cross(t)
            rs.append([c + (x * math.cos(q) * wide + y * math.sin(q)) * radii[i] * k for q in (2 * math.pi * (j + 0.5) / sf for j in range(sf))])
        made.append(weighted("finger", rs, col, {"m": mat, "t": tips or mat}, lambda i, j: "t" if i >= len(rs) - 3 else "m", lambda i: {bone: 1}))
    sf = 4 if ECO else 5
    if ECO:  # the four fingers in one
        finger([p(0.034, 0, -0.002), p(0.074, 0, -0.014), p(0.086, 0, -0.05), p(0.052, 0, -0.084)], [0.015, 0.0165, 0.015, 0.008], 3.0)
    for n, (b, long, r_) in enumerate(() if ECO else ((-0.031, 0.94, 0.0122), (-0.0105, 1.06, 0.013), (0.0105, 1.0, 0.0127), (0.031, 0.84, 0.0112))):
        q = lambda a, c: p(0.034 + a * long, b, c * (0.5 + 0.5 * long))
        finger([q(0, 0.004), q(0.032, -0.002), q(0.051, -0.03 * curl), q(0.043, -0.066 * curl), q(0.016, -0.083 * curl)], [r_, r_ * 1.1, r_ * 1.08, r_, r_ * 0.6])
    # the thumb, round the rim on the driver's side
    finger([p(0.006, -0.022, -0.004), p(0.004, -0.043, -0.02), p(0.008, -0.044, -0.045), p(0.018, -0.034, -0.066)], [0.015, 0.016, 0.0145, 0.006])
    return made


def shoe(s, J, col, mat, sole, k=1.0, turn=0.12, toe=1.0, cap=None):
    """A shoe under the ankle, slightly turned out, on a flat sole; cap: the toecap's material"""
    A = J["ankle"]
    base, back = A.z - 0.066 * k, -A.y - 0.052 * k
    c, n_ = math.cos(turn * s), math.sin(turn * s)
    bone = "foot.L" if s > 0 else "foot.R"

    def p(u, z, y):
        return g(A.x * s + (u * c + (z - 0.05 * k) * n_), base + y, back + z * c - u * n_)
    sections = [(0.0, 0.02, 0.05), (0.008, 0.034, 0.07), (0.04, 0.042, 0.096), (0.085, 0.045, 0.08), (0.125, 0.052, 0.063), (0.165, 0.055, 0.056), (0.195, 0.045, 0.045), (0.21, 0.02, 0.026)]
    ss = eco(12, 8)
    if ECO:
        sections = [sections[i] for i in (0, 2, 4, 5, 7)]
    rows = []
    for z, w, h in sections:
        z = 0.085 + (z - 0.085) * toe if z > 0.085 else z
        row = []
        for j in range(ss):
            q = 2 * math.pi * (j + 0.5) / ss
            m = (abs(math.cos(q)) ** 2.6 + abs(math.sin(q)) ** 2.6) ** (-1 / 2.6)
            y = math.sin(q) * m
            row.append(p(w * math.cos(q) * m * k, z * k, (0.01 + (h * y if y > 0 else 0.004 * y)) * k))
        rows.append(row)
    shoe_ = weighted("shoe", rows, col, {"m": mat, "c": cap or mat}, lambda i, j: "c" if i >= (2 if ECO else 4) else "m", lambda i: {bone: 1})
    rows = []
    for y, grow in ((-0.008, 0.002), (0.012, 0.005)):
        loop_ = []
        for side_, order in ((1, sections), (-1, sections[::-1])):
            for z, w, _ in order:
                z = 0.085 + (z - 0.085) * toe if z > 0.085 else z
                end = -0.004 if z < 0.004 else 0.005 if z > 0.2 * toe else 0
                loop_.append(p(side_ * (w + grow) * k, (z + end) * k, y * k))
        rows.append(loop_)
    return shoe_, weighted("sole", rows, col, {"m": sole}, lambda i, j: "m", lambda i: {bone: 1})


def pad(name, mat, col, at, r, bone, rot=(0, 0, 0), seg=8):
    """A rounded pad (a knee, an elbow)"""
    o = mesh_obj(name, lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=eco(seg, 6 if seg > 6 else 5), v_segments=eco(6, 4) if seg > 6 else 4, radius=1), mat, col, loc=at, rot=rot, scale=r)
    o["bone"] = bone
    return o


def turned(name, prof, mats, col, at, bone, key=None, seg=20, rot=(0, 0, 0), scale=(1, 1, 1)):
    """A piece turned on a lathe: prof [(radius, z)…] from bottom to top, open or closed (radius 0);
    key(i): the material's key between the points i and i + 1 (mats: {key: material}, or one)"""
    seg = eco(seg, 7, 0.6)
    mats = mats if isinstance(mats, dict) else {"m": mats}
    names = list(mats)
    verts, faces, keys, rows = [], [], [], []
    for r_, z in prof:
        n = seg if r_ > 1e-5 else 1
        rows.append(range(len(verts), len(verts) + n))
        verts += [(r_ * math.sin(q), -r_ * math.cos(q), z) for q in (2 * math.pi * j / seg for j in range(n))]
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        for j in range(seg):
            f = [a[j % len(a)], a[(j + 1) % len(a)], b[(j + 1) % len(b)], b[j % len(b)]]
            f = list(dict.fromkeys(f))
            if len(f) > 2:
                faces.append(f)
                keys.append(names.index(key(i)) if key else 0)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for m in mats.values():
        me.materials.append(m)
    for p, k in zip(me.polygons, keys):
        p.use_smooth, p.material_index = True, k
    o = link(bpy.data.objects.new(name, me), col)
    o.location, o.rotation_euler, o.scale = at, rot, scale
    o["bone"] = bone
    return o


def torso_strip(T, name, mat, col, path, w, thick_=0.006, back=False):
    """A band laid on the torso along path [(x, y)…] (a cardigan's edge, a strap), w its half width"""
    rows, H = [], []
    P = [Vector((x, y)) for x, y in path]
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        n = Vector((t.y, -t.x))
        row = []
        for u, lift in ((-1, -0.004), (-0.75, thick_), (0.75, thick_), (1, -0.004)):
            q = p + n * u * w
            a = T.angle(q.y, q.x) if abs(q.x) > 1e-5 else 0
            row.append(T.at(q.y, 180 - a if back else a, lift))
            H.append(q.y)
        rows.append(row)
    verts, faces = grid(rows)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    o = link(bpy.data.objects.new(name, me), col)
    facing(o, (0, 0.0, P[len(P) // 2].y))
    give = {}
    for k, y in enumerate(H):
        for b, share in T.weights(y).items():
            if share > 1e-3:
                give.setdefault(b, o.vertex_groups.new(name=b) if b not in give else give[b]).add([k], share, "REPLACE")
    return o


#: A star for torso_patch: five points round a pentagon
STAR = [[(0.05 * math.sin(a), 0.05 * math.cos(a)), (0.021 * math.sin(a + 0.63), 0.021 * math.cos(a + 0.63)), (0, 0), (0.021 * math.sin(a - 0.63), 0.021 * math.cos(a - 0.63))] for a in (2 * math.pi * k / 5 for k in range(5))]


def soft_box(size, bevel=0.02):
    """A box with rounded edges, for mesh_obj"""
    def build(bm):
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1 if ECO else 2, profile=0.5, affect="EDGES")
    return build
