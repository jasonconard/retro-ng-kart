"""
La boîte à outils des tenues (par-dessus pilot_kit.py) : un pilote complet rhabillé, sur le
squelette de l'original, son visage repris tel quel de son script.

- original(fichier, début, fin) : exécute un morceau du script d'origine (le visage…).
- cp / hp : une pièce rigide sur un os (torse, tête…). follow(o) : une pièce qui suit le corps
  (ses poids pris aux points voisins, à la fin).
- garment : un vêtement découpé dans le corps et décollé de lui (veste ouverte, plastron…).
- rev, tube, plate, loft : tours, tuyaux, plaques découpées, anneaux reliés.
- decal : un motif posé sur le tissu (fleur, cœur, pièce cousue).
- finish_tenue : squelette, poids, un seul maillage, comme pilot_kit.finish.
"""
import json
import re
import struct
from mathutils.bvhtree import BVHTree
from mathutils import Matrix
from mathutils.kdtree import KDTree

METAL = re.compile("steel|gold|shine")  # (kart3d.ts PILOT_METALS)


def colours(pid, hexes):
    """La palette d'une tenue ; les métaux reconnus à leur nom, comme dans le jeu"""
    return {k: toon(f"{pid}_{k}", hx, metal=bool(METAL.search(k))) for k, hx in hexes.items()}


def hex_of(m):
    """La couleur éclairée d'une matière toon"""
    c = next(n for n in m.node_tree.nodes if n.type == "VALTORGB").color_ramp.elements[1].color
    return "#" + "".join(f"{round((x * 12.92 if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055) * 255):02x}" for x in c[:3])


def original(name, start=None, end=None):
    """Exécute le script d'un pilote, de la ligne qui contient `start` à celle de `end`"""
    with open(os.path.join(HERE, "..", name)) as f:
        text = f.read()
    a = text.rindex("\n", 0, text.index(start)) + 1 if start else 0
    b = text.rindex("\n", 0, text.index(end, a)) + 1 if end else len(text)
    exec(compile("\n" * text.count("\n", 0, a) + text[a:b], name, "exec"), globals())
    if "HC" in globals():
        globals()["hp"] = head_piece  # (comme la sienne, avec des pièces à facettes en plus)


def head_piece(name, build, mat, off, rot=(0, 0, 0), scale=(1, 1, 1), smooth=True):
    """Une pièce de la tête, placée depuis son centre HC"""
    return cp(name, build, mat, HC + Vector(off), "head", rot=rot, scale=scale, smooth=smooth)


def cp(name, build, mat, at=(0, 0, 0), bone="chest", **k):
    """Une pièce rigide du corps (at : coordonnées de Blender, donc g(x, y, z))"""
    o = mesh_obj(name, build, mat, col, loc=at, **k)
    o["bone"] = bone
    return o


def follow(o, bones="", src=None):
    """La pièce suit le corps (ou seulement `bones`, séparés par des virgules), ou la pièce
    `src` qui a déjà ses poids (une cape)"""
    if "bone" in o:
        del o["bone"]
    o["follow"] = bones
    if src:
        o["src"] = src.name
    return o


def aim(o, direction):
    """Tourne la pièce : son axe z vers `direction`"""
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(direction).normalized())
    return o


def thick(o, t, offset=1):
    m = o.modifiers.new("thick", "SOLIDIFY")
    m.thickness = t
    m.offset = offset
    return o


def joint(key, s=1):
    """Une articulation du côté s (1 : gauche, x > 0)"""
    return Vector((J[key].x * s, J[key].y, J[key].z))


def side(s):
    return "L" if s > 0 else "R"


# ---------------------------------------------------------------- formes --

def box(bm):
    bmesh.ops.create_cube(bm, size=1)


cube = box  # (son nom dans les scripts d'origine)


def rev(profile, seg=16, a0=0, a1=360, wave=None):
    """Un tour : profile = [(rayon, z)…], de l'angle a0 à a1 (0 : devant, + : vers x > 0).
    wave(angle, i) → (Δrayon, Δz) froisse le bord"""
    def build(bm):
        full = a1 - a0 >= 360
        n = seg if full else seg + 1
        rows = []
        for i, (r, z) in enumerate(profile):
            if r < 1e-5:
                rows.append([bm.verts.new((0, 0, z))])
                continue
            row = []
            for j in range(n):
                a = math.radians(a0 + (a1 - a0) * j / seg)
                dr, dz = wave(a, i) if wave else (0, 0)
                row.append(bm.verts.new((math.sin(a) * (r + dr), -math.cos(a) * (r + dr), z + dz)))
            rows.append(row)
        for a, b in zip(rows, rows[1:]):
            for j in range(seg):
                k = (j + 1) % n
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    bm.faces.new((a[0], b[k], b[j]))
                elif len(b) == 1:
                    bm.faces.new((a[j], a[k], b[0]))
                else:
                    bm.faces.new((a[j], a[k], b[k], b[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return build


def tube(pts, radii, seg=8, flat=1.0, caps=True):
    """Un tuyau le long de pts (Blender) ; flat : écrasé dans le sens de la hauteur"""
    def build(bm):
        P = [Vector(p) for p in pts]
        rows = []
        up = Vector((0, 0, 1))
        x = None
        for i, p in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            # (rond : le repère suit la courbe sans se retourner ; écrasé : il reste à plat)
            x = d.cross(up) if x is None or flat != 1.0 else x - d * x.dot(d)
            if x.length < 1e-3:
                x = d.cross(Vector((0, 1, 0)))
            x.normalize()
            y = x.cross(d).normalized()
            r = radii[i] if isinstance(radii, (list, tuple)) else radii
            rows.append([bm.verts.new(p + x * math.cos(2 * math.pi * j / seg) * r + y * math.sin(2 * math.pi * j / seg) * r * flat) for j in range(seg)])
        for a, b in zip(rows, rows[1:]):
            for j in range(seg):
                bm.faces.new((a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]))
        if caps:
            bm.faces.new(rows[0][::-1])
            bm.faces.new(rows[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return build


def plate(pts, t=0.012):
    """Une plaque découpée : pts (x, z), épaisse de t dans le sens de la profondeur"""
    def build(bm):
        f = bm.faces.new([bm.verts.new((x, 0, z)) for x, z in pts])
        ext = bmesh.ops.extrude_face_region(bm, geom=[f])["geom"]
        bmesh.ops.translate(bm, verts=[v for v in ext if isinstance(v, bmesh.types.BMVert)], vec=(0, t, 0))
        bmesh.ops.translate(bm, verts=bm.verts[:], vec=(0, -t / 2, 0))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return build


def loft(rings, closed=True, caps=False):
    """Des anneaux de points (Blender) reliés un à un"""
    def build(bm):
        rows = [[bm.verts.new(p) for p in ring] for ring in rings]
        n = len(rows[0])
        for a, b in zip(rows, rows[1:]):
            for j in range(n if closed else n - 1):
                bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
        if caps:
            bm.faces.new(rows[0])
            bm.faces.new(rows[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return build


def ring(at, rx, ry, seg=14, axis=(0, 0, 1), wave=None):
    """Les points d'un anneau pour loft : centre, demi-axes, axe"""
    q = Vector((0, 0, 1)).rotation_difference(Vector(axis).normalized())
    out = []
    for j in range(seg):
        a = 2 * math.pi * j / seg
        k = wave(a) if wave else 1
        out.append(Vector(at) + q @ Vector((math.sin(a) * rx * k, -math.cos(a) * ry * k, 0)))
    return out


def star(n=5, r0=0.04, r1=0.017, turn=0.0):
    return [((r1 if i % 2 else r0) * math.sin(turn + i * math.pi / n), (r1 if i % 2 else r0) * math.cos(turn + i * math.pi / n)) for i in range(2 * n)]


def heart(w=0.04, n=6):
    """Un cœur, la pointe en bas"""
    half = []
    for i in range(n + 1):
        t = math.pi * i / n
        half.append((0.92 * math.sin(t) ** 3 * w, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16 * w))
    return half + [(-x, z) for x, z in half[-2:0:-1]]


def disc(r, n=8, sx=1.0):
    return [(math.sin(2 * math.pi * i / n) * r * sx, math.cos(2 * math.pi * i / n) * r) for i in range(n)]


# -------------------------------------------------------------- vêtements --

def tree(*objs):
    """Un arbre de recherche sur des maillages (leurs points dans la scène)"""
    bpy.context.view_layer.update()
    P, F = [], []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        base = len(P)
        me = o.evaluated_get(dg).to_mesh()  # (avec ses épaisseurs)
        P += [o.matrix_world @ v.co for v in me.vertices]
        F += [[base + i for i in p.vertices] for p in me.polygons]
        o.evaluated_get(dg).to_mesh_clear()
    return BVHTree.FromPolygons(P, F)


def decal(on, pts, at, out, mat, up=(0, 0, 1), lift=0.004, name="decal", turn=0.0, bone=None, src=None):
    """Un motif posé sur `on` (un arbre) : pts (u, v) projetés autour de `at` (Blender) dans la
    direction -out. Un éventail de triangles, qui épouse la bosse"""
    out = Vector(out).normalized()
    u = Vector(up).cross(out).normalized()
    v = out.cross(u).normalized()
    c, s = math.cos(turn), math.sin(turn)

    def put(a, b):
        aimed = Vector(at) + u * (a * c - b * s) + v * (a * s + b * c)
        hit, nor, _, _ = on.ray_cast(aimed + out * 0.09, -out, 0.2)
        if hit is None:  # (à côté du tissu : le point le plus proche)
            hit, nor, _, _ = on.find_nearest(aimed)
        return hit + (nor if nor.dot(out) > 0 else -nor) * lift

    P = [put(0, 0)] + [put(a, b) for a, b in pts]
    n = len(pts)
    me = bpy.data.meshes.new(name)
    faces = []
    for i in range(n):
        a, b = 1 + i, 1 + (i + 1) % n
        nor = (P[a] - P[0]).cross(P[b] - P[0])
        faces.append((0, a, b) if nor.dot(out) > 0 else (0, b, a))
    me.from_pydata([tuple(p) for p in P], [], faces)
    o = link(bpy.data.objects.new(name, me), col)
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    if bone:
        o["bone"] = bone
        return o
    return follow(o, src=src)


def ribbon(name, pts, widths, mats, nu=2, t=0.012, sway=0, along=1, droop=0.0, side_at=None):
    """Un ruban le long de pts (Blender), large de ±widths ; mats : (dessus, dessous). sway : le
    nombre d'os cape_1… qui le font battre (0 : au code de lui donner ses os). droop : ses bords
    tombent"""
    P = [Vector(p) for p in pts]
    rows, bm = [], bmesh.new()
    n = (len(P) - 1) * along
    for j in range(n + 1):
        f = j / along
        i = min(int(f), len(P) - 2)
        c = P[i].lerp(P[i + 1], f - i)
        w = widths[i] + (widths[i + 1] - widths[i]) * (f - i)
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - (1 if f == i else 0), 0)]).normalized()
        s = Vector(side_at) if side_at else d.cross(Vector((0, 0, 1))).normalized()
        nor = s.cross(d).normalized()
        rows.append([bm.verts.new(c + s * w * (k / nu * 2 - 1) - nor * droop * w * abs(k / nu * 2 - 1) ** 2) for k in range(nu + 1)])
    for a, b in zip(rows, rows[1:]):
        for k in range(nu):
            bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = link(bpy.data.objects.new(name, me), col)
    for m in mats:
        me.materials.append(m)
    if sway:
        groups = [o.vertex_groups.new(name=f"cape_{k + 1}") for k in range(sway)]
        for j in range(n + 1):
            f = j / n * sway - 0.5
            for k in range(sway):
                w = 1 if (k == 0 and f < 0) or (k == sway - 1 and f > sway - 1) else max(0, 1 - abs(f - k))
                if w > 0:
                    groups[k].add([j * (nu + 1) + i for i in range(nu + 1)], w, "REPLACE")
    so = thick(o, t, 0).modifiers["thick"]
    if len(mats) > 1:
        so.material_offset = 1
    apply_all(o)
    return o


def garment(name, src, rule, mats, zone=None, off=0.02, puff=None, hem=0.8):
    """Un vêtement : les faces de `src` qui passent rule(x, y, z), décollées de `off` (plus
    puff(x, y, z)), ses bords repliés vers le corps (hem : de quelle part de ce décollement).
    mats : {clé: matière}, zone → la clé"""
    bm = bmesh.new()
    bm.from_mesh(src.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    game_at = lambda c: (c.x, c.z, -c.y)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not rule(*game_at(f.calc_center_median()))], context="FACES")
    bm.normal_update()
    move = {v: v.normal * (off + (puff(*game_at(v.co)) if puff else 0)) for v in bm.verts}
    for v, d in move.items():
        v.co += d
    edge = [e for e in bm.edges if e.is_boundary]
    folded = bmesh.ops.extrude_edge_only(bm, edges=edge)["geom"]
    back = {}
    for e in folded:
        if isinstance(e, bmesh.types.BMVert):
            back[e] = min((o for o in (x.other_vert(e) for x in e.link_edges) if o in move), key=lambda o: (o.co - e.co).length)
    for v, o in back.items():
        v.co = o.co - move[o] * hem
    inside = {f for f in bm.faces if any(v in back for v in f.verts)}
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    keys = list(mats)
    for f in bm.faces:
        f.smooth = True
        c = sum(((v.co - move[v] if v in move else back[v].co) for v in f.verts), Vector()) / len(f.verts) if f not in inside else f.calc_center_median()
        f.material_index = keys.index(zone(*game_at(c))) if zone else 0
    bm.to_mesh(me)
    bm.free()
    for k in keys:
        me.materials.append(mats[k])
    o = link(bpy.data.objects.new(name, me), col)
    return follow(o)


def arm_at(x, y, z):
    """Où l'on est sur le bras le plus proche : (0 épaule, 1 coude, 2 poignet, 3 main), distance"""
    p = g(x, y, z)
    s = 1 if x > 0 else -1
    pts = [joint(k, s) for k in ("shoulder", "elbow", "wrist", "hand")]
    best = (0, 9)
    for i in range(3):
        a, b = pts[i], pts[i + 1]
        t = (p - a).dot(b - a) / (b - a).length_squared
        if i > 0:
            t = max(0.0, t)
        if i < 2:
            t = min(1.0, t)
        d = (p - a.lerp(b, t)).length
        if d < best[1] - 1e-6:
            best = (i + t, d)
    return best


def is_arm(x, y, z, w=1.0):
    """Sur un bras (à partir de l'épaule), pas sur le torse"""
    t, d = arm_at(x, y, z)
    return d < 0.085 * w and t > 0.12 and y > 0.24


def arm_cuts(o, ts, w=1.0):
    """Coupe les manches en travers, aux endroits ts de arm_at"""
    for s in (-1, 1):
        pts = [joint(k, s) for k in ("shoulder", "elbow", "wrist", "hand")]
        for t in ts:
            i = min(2, int(t))
            a, b = pts[i], pts[i + 1]
            at = a.lerp(b, t - i)
            near = lambda x, y, z, at=at, s=s: x * s > 0 and (g(x, y, z) - at).length < 0.13 * w and is_arm(x, y, z, w)
            cuts(o, planes=[(tuple(at), tuple((b - a).normalized()))], where=near)


def on_arm(name, build, mat, t, s, **k):
    """Une pièce enfilée sur le bras à l'endroit t (l'axe z le long du bras, vers l'épaule)"""
    keys = ("shoulder", "elbow", "wrist", "hand")
    i = min(2, int(t))
    a, b = joint(keys[i], s), joint(keys[i + 1], s)
    o = cp(name, build, mat, a.lerp(b, t - i), ("upperarm.", "forearm.", "hand.")[i] + side(s), **k)
    return aim(o, a - b)


# ------------------------------------------------------------------- fin --

def bones_of(path):
    """Les os d'un .glb et leur parent"""
    with open(path, "rb") as f:
        d = f.read()
    j = json.loads(d[20:20 + struct.unpack("<I", d[12:16])[0]])
    up = {c: n["name"] for n in j["nodes"] for c in n.get("children", ())}
    return {j["nodes"][i]["name"]: up.get(i) for i in j["skins"][0]["joints"]}


def finish_tenue(extra=(), hidden=None, ready=False):
    """ready : le corps a déjà ses poids (body_kit.py). hidden(x, y, z) : les faces du corps qu'un vêtement recouvre, ôtées à la fin"""
    bones = standard_bones(J) + list(extra)
    rig = build_rig(NAME + "_rig", bones, col)
    if ready:
        body.parent = rig
        body.modifiers.new("rig", "ARMATURE").object = rig
    else:
        skin_to(body, rig, [b[0] for b in bones if not b[0].startswith(("cape_", "ear.", "x_"))])
    known = {}

    def weights_of(src):
        """Les points d'un maillage, à chercher, et le nom de ses groupes"""
        if src.name not in known:
            kd = KDTree(len(src.data.vertices))
            for v in src.data.vertices:
                kd.insert(src.matrix_world @ v.co, v.index)
            kd.balance()
            known[src.name] = kd, src, {gr.index: gr.name for gr in src.vertex_groups}
        return known[src.name]

    bpy.context.view_layer.update()
    parts = []
    todo = [o for o in col.objects if o.type == "MESH" and o != body]
    for o in sorted(todo, key=lambda o: "src" not in o):  # (celles posées sur une cape d'abord)
        if not o.data.vertices:
            bpy.data.objects.remove(o)
            continue
        apply_all(o)
        if "bone" in o:
            rigid(o, o["bone"])
        elif "follow" in o:
            only = [n for n in o["follow"].split(",") if n]
            kd, src, names = weights_of(bpy.data.objects[o["src"]] if "src" in o else body)
            bpy.context.view_layer.update()
            for v in o.data.vertices:
                near = kd.find_n(o.matrix_world @ v.co, 3)
                share = {}
                for _, i, d in near:
                    for gw in src.data.vertices[i].groups:
                        n = names[gw.group]
                        if only and n not in only:
                            continue
                        share[n] = share.get(n, 0) + gw.weight / (d + 0.01)
                total = sum(share.values())
                best = sorted(share.items(), key=lambda kv: -kv[1])[:4] if total > 0 else [(only[0] if only else "spine", 1)]
                total = sum(w for _, w in best)
                for n, w in best:
                    gr = o.vertex_groups.get(n) or o.vertex_groups.new(name=n)
                    gr.add([v.index], w / total, "REPLACE")
        parts.append(o)
    heavy = {}
    for o in parts:
        k = re.sub(r"[.\d]+$", "", o.name)
        heavy[k] = heavy.get(k, 0) + tris(o)
    if hidden:
        bm = bmesh.new()
        bm.from_mesh(body.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(hidden(v.co.x, v.co.z, -v.co.y) for v in f.verts)], context="FACES")
        bm.to_mesh(body.data)
        bm.free()
    heavy["corps"] = tris(body)
    print("  POIDS", ", ".join(f"{k} {n}" for k, n in sorted(heavy.items(), key=lambda kv: -kv[1])[:12]))
    join_into(parts, body)
    body.name = body.data.name = NAME
    real = {gr.index for gr in body.vertex_groups if gr.name in rig.data.bones}  # (un groupe sans os ne compte pas)
    lost = [v.index for v in body.data.vertices if not any(x.weight > 1e-3 and x.group in real for x in v.groups)]
    if lost:
        body.vertex_groups["spine"].add(lost, 1.0, "REPLACE")
    # (les faces écrasées par les découpes : rien à dessiner)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=2e-4)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(body.data)
    bm.free()
    P = [v.co for v in body.data.vertices]
    span = [f"{min(p[i] for p in P):.2f}…{max(p[i] for p in P):.2f}" for i in range(3)]
    print("TENUE", ID, "tris", tris(body), "sans poids", len(lost), "x", span[0], "arrière", span[1], "haut", span[2])
    was = bones_of(os.path.join(HERE, "..", "..", "models", ID + ".glb"))
    now = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}
    if {k: v for k, v in was.items() if v in was} != {k: v for k, v in now.items() if v}:
        print("ATTENTION, os différents :", set(was) ^ set(now))
    return rig
