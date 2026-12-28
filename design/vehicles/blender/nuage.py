"""
Wukong's cloud (build_fourth_set.py → models/nuage.glb), toon: a plump golden cloud
floating over the ground, no wheel at all, its curls drawn in darker gold as on old
Chinese paintings; a rug in the pilot's colours thrown over it, on which the pilot
sits; a red and gold staff planted in it carries the wheel;
behind, a tail of smaller and smaller puffs.

"hover": how far it bobs (m). The game then puts no wheel on its mounts (they only say
where the vapour, the trails and the drift's flames leave), never raises it whatever the
tyres, and lets it leave a little vapour as it goes (kart3d.ts).
"""
from mathutils.bvhtree import BVHTree

col = vehicle_scene("Nuage")
M = palette("nuage", {
    "paint": LIVERY["paint"], "stripe": LIVERY["stripe"], "pin": LIVERY["pin"], "accent": LIVERY["accent"],
    "emblem": "#ffffff", "gold": "#ffcf5a", "light": "#ffe7a3", "deep": "#eda52f", "curl": "#c97a1c",
    "frame": "#c8302a", "steel": "#f2b52a", "goldChrome": "#ffd45e", "chrome": "#ffd45e", "grip": "#a8231f",
}, metals=("goldChrome", "chrome"))
FAR = globals().get("LEVEL") == "-mini"
parts = []
# ---- the puffs: (x, y, z), (half width, height, length), colour; the sides mirrored
PUFFS = [((0, 0.35, 0.0), (0.46, 0.2, 0.62), "gold"),
         ((0, 0.42, 0.74), (0.33, 0.26, 0.29), "light"),
         ((0, 0.55, -0.62), (0.33, 0.33, 0.28), "light"),
         ((0, 0.36, -0.92), (0.24, 0.2, 0.22), "gold")]
for s in (-1, 1):
    PUFFS += [((s * 0.4, 0.4, 0.5), (0.27, 0.25, 0.28), "gold"),
              ((s * 0.49, 0.33, -0.06), (0.22, 0.18, 0.36), "light"),
              ((s * 0.42, 0.43, -0.55), (0.3, 0.28, 0.29), "gold"),
              ((s * 0.66, 0.29, 0.3), (0.13, 0.12, 0.15), "light"),
              ((s * 0.68, 0.3, -0.36), (0.14, 0.13, 0.16), "light"),
              ((s * 0.22, 0.27, 0.32), (0.24, 0.13, 0.3), "deep"),
              ((s * 0.24, 0.27, -0.34), (0.25, 0.13, 0.3), "deep")]
# (the tail: it winds away)
TAIL = [((0.09, 0.37, -1.09), 0.165), ((0.03, 0.4, -1.26), 0.125), ((-0.08, 0.43, -1.36), 0.085), ((-0.17, 0.47, -1.4), 0.05)]
PUFFS += [(c, (r, r * 0.9, r * 1.15), "light" if k % 2 else "gold") for k, (c, r) in enumerate(TAIL)]
GAP = 0.15


def deep_in(p, own, by=0.985):
    """This point (game) well inside another puff"""
    return any(k != own and sum(((p[i] - c[i]) / r[i]) ** 2 for i in range(3)) < by for k, (c, r, _) in enumerate(PUFFS))


puffs = []
for k, (c, r, key) in enumerate(PUFFS):
    big = max(r) > 0.22
    u, v = (14, 9) if big else (10, 6)
    if max(r) < 0.12:
        u, v = 8, 5
    if FAR:  # (still round: its curls are what is left out)
        u, v = (10, 6) if big else (7, 4)
    round_ = (lambda bm, u=u, v=v: bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1)) if FAR else sphere(1.0, u, v)
    o = mesh_obj("puff", round_, M[key], col, loc=gv(c), scale=(r[0], r[2], r[1]))
    select([o], o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # (flat underneath; what the other puffs hide, left out)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for w in bm.verts:
        w.co.z = max(w.co.z, GAP + (w.co.z - GAP) * 0.25) if w.co.z < GAP else w.co.z
    hidden = [f for f in bm.faces if all(deep_in((w.co.x, w.co.z, -w.co.y), k) for w in f.verts)]
    bmesh.ops.delete(bm, geom=hidden, context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    puffs.append(o)
parts += puffs


def tree():
    bm = bmesh.new()
    for o in puffs:
        bm.from_mesh(o.data)
    t = BVHTree.FromBMesh(bm)
    bm.free()
    return t


SKIN = tree()


# ---- the curls: a spiral lying on the cloud's side
def curl(at, look, size, turns=1.6, spin=1, r=0.018):
    """Its middle looks from `at` along `look` (game) at the cloud; drawn on what it meets"""
    if FAR:
        return
    n = Vector(look).normalized()
    up = Vector((0, 1, 0))
    up = (up - n * up.dot(n)).normalized()
    rgt = up.cross(n)
    pts, steps = [], 11
    for i in range(steps):
        t = i / (steps - 1)
        a = spin * math.tau * turns * t + 0.6
        d = size * (0.12 + 0.88 * t)
        p = Vector(at) + rgt * (math.cos(a) * d) + up * (math.sin(a) * d * 0.8)
        hit, nrm, _, _ = SKIN.ray_cast(gv(tuple(p - n * 1.0)), gv(tuple(n)))
        if hit:
            pts.append((hit.x, hit.z, -hit.y))
    if len(pts) > 3:
        parts.append(tube("curl", pts, r, M["curl"], col, res=2, sides=4))


for s in (-1, 1):
    curl((s * 0.62, 0.42, 0.52), (-s, -0.05, -0.35), 0.15, spin=-s)
    curl((s * 0.66, 0.46, -0.6), (-s, -0.1, 0.2), 0.17, spin=s)
    curl((s * 0.36, 0.42, -0.85), (-s * 0.35, -0.1, 1), 0.14, spin=-s)
curl((0, 0.45, 1.0), (0, -0.12, -1), 0.17)


# ---- the rug: thrown over the middle, down on both sides
def rug_grid():
    cols, rows = (14, 6) if not FAR else (8, 4)
    grid = []
    for j in range(rows + 1):
        z = 0.21 - 0.56 * j / rows
        ring = []
        for i in range(cols + 1):
            a = math.radians(17 + 146 * i / cols)
            d = Vector((math.cos(a), math.sin(a) * 0.62, 0)).normalized()
            hit = SKIN.ray_cast(gv(tuple(Vector((0, 0.3, z)) + d * 2)), gv(tuple(-d)))[0]
            ring.append([d, (hit - gv((0, 0.3, z))).length if hit else 0.3, z])
        grid.append(ring)
    # (stretched over the hollows between the puffs)
    for _ in range(5):
        old = [[c[1] for c in row] for row in grid]
        for j, row in enumerate(grid):
            for i, c in enumerate(row):
                near = [old[y][x] for y, x in ((j - 1, i), (j + 1, i), (j, i - 1), (j, i + 1)) if 0 <= y <= rows and 0 <= x <= cols]
                c[1] = max(old[j][i], sum(near) / len(near))
    return [[Vector((0, 0.3, z)) + d * (r + 0.016) for d, r, z in row] for row in grid]


GRID = rug_grid()


def rug(bm):
    V = [[bm.verts.new(gv(tuple(p))) for p in row] for row in GRID]
    J, I = len(V) - 1, len(V[0]) - 1
    for j in range(J):
        for i in range(I):
            f = bm.faces.new((V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]))
            edge = min(j, J - 1 - j, i, I - 1 - i)
            f.material_index = 1 if edge == 0 else 0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if sum(f.normal.z for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])


o = mesh_obj("rug", rug, M["paint"], col)
o.data.materials.append(M["stripe"])
so = o.modifiers.new("thick", "SOLIDIFY")
so.thickness, so.offset = 0.03, 1
apply_all(o)
parts.append(o)
# its hem: a thin braid all round
J, I = len(GRID) - 1, len(GRID[0]) - 1
hem = [GRID[0][i] for i in range(I + 1)] + [GRID[j][I] for j in range(1, J + 1)] + [GRID[J][i] for i in range(I - 1, -1, -1)] + [GRID[j][0] for j in range(J - 1, -1, -1)]
out = [p + (p - Vector((0, 0.3, p.z))).normalized() * 0.014 for p in hem]
parts.append(tube("hem", [tuple(p) for p in out + out[:1]], 0.02, M["pin"], col, res=1, sides=4, caps=False))

# ---- the staff that carries the wheel: red lacquer, gold ends
STEER, TILT = (0, 0.86, 0.2), 0.9
d = Vector((0, math.cos(TILT), -math.sin(TILT)))
parts.append(column(STEER, TILT, 0.46, M, col))
for far, r, h in ((0.05, 0.034, 0.05), (0.3, 0.034, 0.04)):
    p = Vector(STEER) - d * far
    rot = gv(tuple(d)).to_track_quat("Z", "Y").to_euler()
    parts.append(mesh_obj("band", cyl(r, r, h, 10), M["goldChrome"], col, loc=gv(tuple(p)), rot=rot))
body = finish_body(parts, (1.35, 2.15, 1.15), hover=0.03)


# ---- the emblem on each side of the rug
for s in (-1, 1):
    c = Vector((s * 1.2, 0.86, -0.07))
    n = Vector((-s, -0.5, 0)).normalized()
    bm = bmesh.new()
    bm.from_mesh(body.data)
    hit, nrm, _, _ = BVHTree.FromBMesh(bm).ray_cast(gv(tuple(c)), gv(tuple(n)))
    bm.free()
    nn = Vector((nrm.x, nrm.z, -nrm.y))
    p = Vector((hit.x, hit.z, -hit.y)) + nn * 0.008
    decal("emblem", tuple(p), tuple(nn), (0, 1, 0), 0.17, M["emblem"], col)

steering(STEER, TILT, M, col)
mounts(col, (0, 0.585, -0.14), STEER, (0, 0.86, -0.68), (0.2, 0.3, -1.0), (0, 0.36, 0.95), (-0.42, 0.66, -0.6), (0.46, 0.56, 1, 1), (0.46, -0.6, 1, 1))
report("nuage", col)
