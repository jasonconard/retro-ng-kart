"""
Les modèles légers des véhicules et des roues, en arrière-plan, sans toucher aux .blend :
blender --background --factory-startup --python build_light_vehicles.py -- kart wheel-classique …
→ ../models/<id>-eco.glb (téléphone, tablette : le même script, moins de facettes) et
<id>-mini.glb (de loin : ses petites pièces en moins, réduit), et leur copie dans
src/assets/models. L'original n'est pas refait. Mêmes noms, mêmes points d'attache.
"""
import bpy
import json
import math
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, "..", "models")
GAME = os.path.join(HERE, "..", "..", "..", "src", "assets", "models")
#: Leur script et leur collection
IDS = {
    "kart": ("kart", "Kart"), "carotte": ("carrot", "Carotte"), "drakkar": ("drakkar", "Drakkar"),
    "monoplace": ("monoplace", "Monoplace"), "kaminari": ("kaminari", "Kaminari"), "moto-neon": ("moto_neon", "MotoNeon"),
    "tracteur": ("tracteur", "Tracteur"), "carpe": ("carpe", "Carpe"), "rover": ("rover", "Rover"),
    "traineau": ("traineau", "Traineau"), "tsubame": ("tsubame", "Tsubame"), "nuage": ("nuage", "Nuage"), "fusee": ("fusee", "Fusee"),
}
#: Leurs triangles : l'économique, en part de l'original ; de loin, en tout
ECO_SHARE, FAR_ALL = 0.48, 800
#: ...plus pour ceux que leurs petites pièces font reconnaître (écailles, boucliers, aileron)
FAR_MORE = {"carotte": 1150, "carpe": 1300, "drakkar": 1250, "kaminari": 1500, "nuage": 1300, "fusee": 1200}
#: ...et les matières qui restent quoi qu'il arrive
FAR_KEEP = {"carotte": ("leaf", "leafDark", "stem"), "carpe": ("throat", "stripe", "accent", "eye", "iris", "pupil", "white", "lip"), "nuage": ("gold", "light", "paint", "stripe", "frame"), "fusee": ("glass", "red", "redDark", "steel", "ember")}


def run(name):
    with open(os.path.join(HERE, name)) as f:
        source = f.read().replace("os.path.dirname(bpy.data.filepath)", "HERE")
    exec(compile(source, name, "exec"), globals())


def coarse(level):
    """Le kit, en moins de facettes : arêtes d'un seul pan (de loin, vives), tubes à 4 côtés"""
    kit = {name: globals()[name] for name in ("taper_box", "box_from", "profile", "tube", "loft", "wing")}
    near = level == "-eco"

    def light_taper(c, w, h, l, fx, fy, mat, col, name="box", bevel=0.0, seg=2, smooth=False):
        return kit["taper_box"](c, w, h, l, fx, fy, mat, col, name, bevel if near else 0.0, 1, smooth)

    def light_box(corners, mat, col, name="box", bevel=0.0, seg=2, smooth=False):
        return kit["box_from"](corners, mat, col, name, bevel if near else 0.0, 1, smooth)

    def light_profile(name, pts, x0, x1, mat, col, bevel=0.0, seg=1, smooth=False):
        return kit["profile"](name, pts, x0, x1, mat, col, bevel if near else 0.0, 1, smooth)

    def light_tube(name, pts, r, mat, col, res=2, sides=8, caps=True):
        return kit["tube"](name, pts, r, mat, col, res=1, sides=4, caps=caps)

    def light_loft(name, sections, mat, col, n=12, e=0.6, caps=(True, True), smooth=True):
        return kit["loft"](name, sections, mat, col, n=max(8, int(n * 0.7)) if near else 8, e=e, caps=caps, smooth=smooth)

    def light_wing(name, p, span, chord, thick, tilt, mat, col, sec=10):
        return kit["wing"](name, p, span, chord, thick, tilt, mat, col, sec=6 if near else 4)

    def far_lod(size, n, steps=None):
        # (les ronds : six côtés, les plus petits quatre ; les boules, trois étages)
        if steps is not None:  # (torus, sphere de pilot_kit.py : un anneau, une épaisseur)
            return 8 if steps[0][0] == 0.03 else 3
        return min(n, 4 if size < 0.05 else 6)

    if not near:
        globals()["lod"] = far_lod
    globals().update(taper_box=light_taper, box_from=light_box, profile=light_profile, tube=light_tube, loft=light_loft, wing=light_wing)


def drop_small(objects, goal, keep=()):
    """Leurs pièces détachées qui se voient le moins retirées, une à une, jusqu'à `goal` triangles"""
    meshes, pieces, total = {}, [], 0
    for o in objects:
        bm = meshes[o] = bmesh.new()
        bm.from_mesh(o.data)
        seen = set()
        for v in bm.verts:
            if v in seen:
                continue
            piece, todo = [], [v]
            seen.add(v)
            while todo:
                x = todo.pop()
                piece.append(x)
                for e in x.link_edges:
                    w = e.other_vert(x)
                    if w not in seen:
                        seen.add(w)
                        todo.append(w)
            faces = {f for x in piece for f in x.link_faces}
            size = Vector([max(p.co[k] for p in piece) - min(p.co[k] for p in piece) for k in range(3)]).length
            n = sum(len(f.verts) - 2 for f in faces)
            total += n
            # (la surface que montre chacun de ses triangles : un disque reste, un boulon s'en
            # va ; le volant, que les mains tiennent, et l'aileron restent entiers)
            inks = {o.data.materials[f.material_index].name.split(".")[0].split("_")[-1] for f in faces}
            if n and not inks & set(keep) and (o.name.startswith("body") or o.name.startswith("exhaust")):
                pieces.append((sum(f.calc_area() for f in faces) / n, size, n, o, piece))
    pieces.sort(key=lambda p: p[0])
    gone = {o: [] for o in objects}
    for _, size, n, o, piece in pieces:
        if total <= goal:
            break
        if size > 0.7:
            continue
        gone[o] += piece
        total -= n
    for o, bm in meshes.items():
        bmesh.ops.delete(bm, geom=gone[o], context="VERTS")
        bm.to_mesh(o.data)
        bm.free()


def reduce(o, share):
    """
    Réduit à `share` de ses triangles : sa livrée fondue à plat, jamais d'une couleur à l'autre (ses bandes restent droites), le
    reste simplifié
    """
    me = o.data
    bm = bmesh.new()
    bm.from_mesh(me)
    livery = {i for i, m in enumerate(me.materials) if m and m.name.split(".")[0].split("_")[-1] in ("paint", "stripe", "pin", "ridge", "flesh")}
    kept = bm.copy()
    bmesh.ops.delete(kept, geom=[f for f in kept.faces if f.material_index not in livery], context="FACES")
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in livery], context="FACES")

    def count(b):
        return sum(len(f.verts) - 2 for f in b.faces)

    was = count(bm) + count(kept)
    goal = was * share
    # (la livrée a droit à sa part, et un peu plus)
    angle = 2
    while count(kept) > goal * 0.62 and angle < 40:
        bmesh.ops.dissolve_limit(kept, angle_limit=math.radians(angle), verts=kept.verts[:], edges=kept.edges[:], delimit={"MATERIAL"})
        angle += 2
    for b in (kept, bm):
        bmesh.ops.triangulate(b, faces=b.faces[:])
    bm.to_mesh(me)
    bm.free()
    n, room = len(me.polygons), max(goal - len(kept.faces), goal * 0.3)
    if n > room:
        m = o.modifiers.new("far", "DECIMATE")
        m.ratio = room / n
        m.use_collapse_triangulate = True
        select([o], o)
        bpy.ops.object.modifier_apply(modifier="far")
    kept.from_mesh(o.data)
    kept.to_mesh(o.data)
    kept.free()


def triangles_of(path):
    """Les triangles d'un .glb"""
    with open(path, "rb") as f:
        head = f.read(20)
        gltf = json.loads(f.read(int.from_bytes(head[12:16], "little")))
    return sum(gltf["accessors"][p["indices"]]["count"] // 3 for n in gltf["nodes"] if "mesh" in n for p in gltf["meshes"][n["mesh"]]["primitives"])


def drawn(scene):
    return [o for o in bpy.data.collections[scene].objects if o.type == "MESH"]


for asked, LEVEL in [(a, k) for a in sys.argv[sys.argv.index("--") + 1:] for k in ("-eco", "-mini")]:
    ECO = True
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for kit in ("pilot_kit.py", "vehicle_kit.py", "vehicle_parts.py", "light_wheels.py"):
        run(kit)
    if asked.startswith("wheel-"):
        light_wheel(asked[6:], LEVEL)
        scene = asked
    else:
        coarse(LEVEL)
        script, scene = IDS[asked]
        run(script + ".py")
        full = triangles_of(os.path.join(MODELS, asked + ".glb"))
        goal = FAR_MORE.get(asked, FAR_ALL) if LEVEL == "-mini" else full * ECO_SHARE
        pieces = [o for o in drawn(scene) if tris(o) > 2]
        if sum(tris(o) for o in pieces) > goal:
            if LEVEL == "-mini":
                drop_small(pieces, goal * 1.2, FAR_KEEP.get(asked, ()))
            share = goal / sum(tris(o) for o in pieces)
            for o in pieces:
                if share < 1:
                    reduce(o, share)
    export_vehicle(scene, asked + LEVEL)
    made = os.path.join(MODELS, asked + LEVEL + ".glb")
    shutil.copy(made, GAME)
    print("LÉGER", asked + LEVEL, sum(tris(o) for o in drawn(scene)), "tri", os.path.getsize(made) // 1024, "Ko")
