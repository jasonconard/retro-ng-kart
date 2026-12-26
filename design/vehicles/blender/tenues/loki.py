"""
Loki, « Viking en vacances » : chemise turquoise à grandes fleurs ouverte sur le ventre, short
corail, chaussettes blanches dans les sandales, bouée canard autour de la taille, et les
lunettes de soleil relevées sur son casque à cornes. Son visage, sa barbe et ses tresses
viennent de pilots.blend (lu, jamais enregistré).
"""
ID, NAME = "loki", "Loki"
col = fresh(NAME)
with bpy.data.libraries.load(os.path.join(HERE, "..", "pilots.blend"), link=False) as (src, dst):
    dst.objects = ["Loki", "Loki_rig"]
old, old_rig = dst.objects
M = colours(ID, {
    **{m.name.split("_")[1].split(".")[0]: hex_of(m) for m in old.data.materials},
    "shirt": "#17b3bd", "inside": "#0e8a98", "flower": "#fff4e2",
    "heart": "#ff5a5a", "leaf": "#7fd13a", "short": "#ff7a4a", "stripe": "#ffe9c8", "sock": "#f8f4ea",
    "sandal": "#7a4a26", "duck": "#ffd21f", "beak": "#ff8a1f", "shades": "#231a33", "frame": "#ff4f8b",
})
at = lambda n: old_rig.data.bones[n].head_local.copy()
J = {"spine0": at("spine"), "spine1": at("chest"), "chest1": old_rig.data.bones["chest"].tail_local.copy(), "head0": at("head"),
     "head1": old_rig.data.bones["head"].tail_local.copy(), "shoulder": at("upperarm.L"), "elbow": at("forearm.L"), "wrist": at("hand.L"),
     "hand": old_rig.data.bones["hand.L"].tail_local.copy(), "hip": at("thigh.L"), "knee": at("shin.L"), "ankle": at("foot.L"),
     "toe": old_rig.data.bones["foot.L"].tail_local.copy()}
# le corps d'un côté, tout ce qui tient à la tête de l'autre (le reste : l'ancien costume)
link(old, col)
bones = [gr.name for gr in old.vertex_groups]
bm = bmesh.new()
bm.from_mesh(old.data)
tag = bm.verts.layers.int.new("part")
deform = bm.verts.layers.deform.active
islands, seen = [], set()
for v in bm.verts:
    if v in seen:
        continue
    seen.add(v)
    isle, todo = [v], [v]
    while todo:
        for e in todo.pop().link_edges:
            for w in e.verts:
                if w not in seen:
                    seen.add(w)
                    isle.append(w)
                    todo.append(w)
    islands.append(isle)
big = max(islands, key=len)
for isle in islands:
    only_head = all(set(bones[k] for k in v[deform].keys()) == {"head"} for v in isle)
    mid = sum((v.co for v in isle), Vector()) / len(isle)
    plait = mid.z < 0.76 and abs(mid.x) > 0.09  # (les maillons des tresses : allégés)
    for v in isle:
        v[tag] = 1 if isle is big else (3 if plait else 2) if only_head and v.link_faces else 0


def part(name, k):
    b = bm.copy()
    lay = b.verts.layers.int["part"]
    bmesh.ops.delete(b, geom=[v for v in b.verts if v[lay] != k], context="VERTS")
    b.verts.layers.deform.remove(b.verts.layers.deform.active)
    me = old.data.copy()
    b.to_mesh(me)
    b.free()
    me.name = name
    o = link(bpy.data.objects.new(name, me), col)
    o.vertex_groups.clear()  # (sinon le nouveau groupe s'appellerait « head.001 », sans os)
    for i, m in enumerate(me.materials):
        me.materials[i] = M[m.name.split("_")[1].split(".")[0]]
    return o


head = part("head", 2)
head["bone"] = "head"
plaits = part("plaits", 3)
plaits["bone"] = "head"
plaits.modifiers.new("dec", "DECIMATE").ratio = 0.5
body = part(NAME, 1)
bm.free()
bpy.data.objects.remove(old)
bpy.data.objects.remove(old_rig)
bmesh_body = bmesh.new()
bmesh_body.from_mesh(body.data)
bmesh.ops.remove_doubles(bmesh_body, verts=bmesh_body.verts[:], dist=1e-4)
bmesh_body.to_mesh(body.data)
bmesh_body.free()
body.modifiers.new("dec", "DECIMATE").ratio = 0.72
apply_all(body)


def zone(x, y, z):
    if y > 0.3 and is_arm(x, y, z, 1.3):
        return "skin"
    if y < 0.02 and z > 0.4:
        return "sandal" if y < -0.05 or z > 0.5 else "sock"
    if y < 0.2 and z > 0.36:
        return "sock"
    if y < 0.21 and z < 0.3:
        return "stripe" if 0.105 < y < 0.13 and z < 0.05 else "short"
    return "skin"


cuts(body, ys=(0.105, 0.13, 0.21), where=lambda x, y, z: y < 0.3 and z < 0.36)
cuts(body, zs=(0.3, 0.36), where=lambda x, y, z: y < 0.2)
cuts(body, ys=(-0.05,), where=lambda x, y, z: z > 0.38)
paint(body, {k: M[k] for k in ("skin", "short", "stripe", "sock", "sandal")}, zone)
for s in (-1, 1):  # la bride des sandales
    cp("strap", tube([g(s * 0.15 + dx, y, z) for dx, y, z in ((-0.058, -0.075, 0.5), (-0.035, -0.01, 0.5), (0.035, -0.01, 0.5), (0.058, -0.075, 0.5))], 0.014, 5), M["sandal"], bone="foot." + side(s))
cp("navel", sphere(0.012, 8, 5), M["heart"], g(0, 0.36, 0.243), "spine", scale=(1, 0.4, 1))

# ---- la chemise, ouverte, manches courtes
OPEN = lambda y: 0.085 + 0.09 * max(0, 0.5 - y)
cuts(body, ys=(0.655,), where=lambda x, y, z: y > 0.58)
cuts(body, planes=[((s * 0.085, 0, 0.5), (s, 0, 0.09)) for s in (-1, 1)], where=lambda x, y, z: z > 0.02 and y > 0.25 and not is_arm(x, y, z, 1.25))
arm_cuts(body, (0.98,), 1.4)


def shirt_rule(x, y, z):
    if y > 0.655 or y < 0.24:
        return False
    if is_arm(x, y, z, 1.3):
        return arm_at(x, y, z)[0] < 0.98
    return not (z > 0.02 and abs(x) < OPEN(y))


shirt = garment("shirt", body, shirt_rule, {"shirt": M["shirt"], "inside": M["inside"]}, off=0.026)
on = tree(shirt)
for s in (-1, 1):  # le col, en deux pointes
    cp("collar", plate([(0, 0), (0.12, 0.035), (0.13, -0.05), (0.05, -0.12)] if s > 0 else [(0, 0), (-0.12, 0.035), (-0.13, -0.05), (-0.05, -0.12)], 0.014), M["shirt"], g(s * 0.07, 0.655, 0.16), rot=(-0.55, 0, s * 0.55), smooth=False)


def flower(tree_, at_, out, size=0.06, turn=0.0, src=None):
    """Un hibiscus : deux feuilles, cinq pétales, un cœur"""
    for a in (-0.9, 1.5):
        decal(tree_, [(0.0, 0.0), (0.3 * size, 0.8 * size), (0, 1.75 * size), (-0.3 * size, 0.8 * size)], at_, out, M["leaf"], lift=0.004, turn=turn + a, src=src)
    petals = []
    for i in range(20):
        a = i / 20 * 2 * math.pi
        petals.append((math.sin(a) * size * (0.78 + 0.3 * math.cos(5 * a)), math.cos(a) * size * (0.78 + 0.3 * math.cos(5 * a))))
    decal(tree_, petals, at_, out, M["flower"], lift=0.008, turn=turn, src=src)
    decal(tree_, disc(size * 0.32, 6), at_, out, M["heart"], lift=0.012, turn=turn, src=src)


flower(on, g(-0.12, 0.53, -0.2), (-0.35, 1, 0.15), 0.068, 0.2)
flower(on, g(0.13, 0.5, -0.2), (0.35, 1, 0.1), 0.062, 0.9)
flower(on, g(0.19, 0.56, 0.12), (0.5, -1, 0.5), 0.045, 0.4)
flower(on, g(-0.18, 0.4, 0.17), (-0.55, -1, 0.1), 0.052, 0.8)
flower(on, g(0.2, 0.36, 0.13), (0.7, -1, 0), 0.042, 0.1)
for s in (-1, 1):
    flower(on, joint("shoulder", s) + Vector((s * 0.09, -0.03, 0.02)), (s, -0.1, 0.45), 0.05, s * 0.5)

# le bas de la chemise, qui bat au vent
spine = [g(0, 0.5, -0.15), g(0, 0.45, -0.27), g(0, 0.42, -0.37), g(0, 0.42, -0.47), g(0, 0.44, -0.56)]
tail = ribbon("cape", spine, [0.2, 0.225, 0.235, 0.24, 0.235], [M["shirt"], M["inside"]], nu=6, along=2, sway=4, droop=0.12)
outward(tail, M["shirt"], M["inside"], Vector((0, 0.6, 1)))
back = tree(tail)
flower(back, g(-0.09, 0.42, -0.35), (0, 0.15, 1), 0.075, 0.3, src=tail)
flower(back, g(0.11, 0.42, -0.46), (0, 0.1, 1), 0.06, 1.2, src=tail)

# ---- la bouée canard : dodue devant et sur les côtés, plate dans le dos (le siège)
def buoy(bm):
    rows = []
    for i in range(22):
        a = 2 * math.pi * i / 22
        r = 0.082 - 0.034 * max(0, -math.cos(a)) ** 1.2
        c = g(math.sin(a) * 0.262, 0.25, 0.035 + math.cos(a) * 0.235)
        out = Vector((math.sin(a), -math.cos(a), 0))
        rows.append([bm.verts.new(c + out * math.cos(b) * r + Vector((0, 0, 1)) * math.sin(b) * r) for b in (2 * math.pi * k / 9 for k in range(9))])
    for i in range(22):
        p, q = rows[i], rows[(i + 1) % 22]
        for k in range(9):
            bm.faces.new((p[k], q[k], q[(k + 1) % 9], p[(k + 1) % 9]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


ringed = cp("buoy", buoy, M["duck"], bone="spine")
DH = g(0, 0.405, 0.345)
cp("duckNeck", tube([g(0, 0.28, 0.3), g(0, 0.35, 0.335), DH], [0.06, 0.045, 0.045], 8), M["duck"], bone="spine")
cp("duckHead", sphere(0.066, 12, 9), M["duck"], DH, "spine")
cp("duckBill", sphere(0.036, 10, 6), M["beak"], DH + Vector((0, -0.066, -0.012)), "spine", scale=(1.1, 1.0, 0.42))
cp("duckTuft", cyl(0.018, 0.0, 0.05, 5), M["duck"], DH + Vector((0, 0.02, 0.075)), "spine", rot=(-0.6, 0, 0))
for s in (-1, 1):
    cp("duckEye", sphere(0.0115, 8, 6), M["eye"], DH + Vector((s * 0.034, -0.05, 0.02)), "spine")
    cp("duckWing", sphere(0.075, 8, 5), M["white"], g(s * 0.335, 0.262, 0.03), "spine", scale=(0.32, 1.15, 0.62), rot=(0.25, 0, 0))

# ---- les lunettes de soleil, relevées sur le casque
DOME = Vector((0, -0.02, 1.03))
for s in (-1, 1):
    d = Vector((s * 0.45, -0.9, 0.4)).normalized()
    p = DOME + Vector((d.x * 0.245, d.y * 0.255, d.z * 0.245))
    aim(cp("frame", cyl(0.094, 0.086, 0.026, 14), M["frame"], p, "head", scale=(1.12, 0.86, 1)), d)
    aim(cp("lens", cyl(0.076, 0.073, 0.022, 14), M["shades"], p + d * 0.01, "head", scale=(1.12, 0.86, 1)), d)
    decal_at = p + d * 0.022
    aim(cp("glint", cyl(0.012, 0.012, 0.004, 6), M["white"], decal_at + Vector((-0.02, 0, 0.024)), "head"), d)
    cp("arm", tube([DOME + Vector((s * 0.165, -0.19, 0.105)), DOME + Vector((s * 0.235, -0.09, 0.09)), DOME + Vector((s * 0.235, 0.06, 0.075))], 0.012, 5), M["frame"], bone="head")
cp("bridge", tube([DOME + Vector((-0.05, -0.245, 0.108)), DOME + Vector((0, -0.252, 0.118)), DOME + Vector((0.05, -0.245, 0.108))], 0.012, 5), M["frame"], bone="head")

finish_tenue(chain_bones(spine), hidden=lambda x, y, z: (0.19 < y < 0.31 and not is_arm(x, y, z, 1.3)) or 0.26 < y < 0.645 and ((arm_at(x, y, z)[0] < 0.9 and is_arm(x, y, z, 1.3)) or not (z > 0.02 and abs(x) < OPEN(y) + 0.02) and not is_arm(x, y, z, 1.3)))
