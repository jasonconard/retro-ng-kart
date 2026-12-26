"""
Les modèles légers des véhicules et des roues, en arrière-plan, sans toucher aux .blend :
blender --background --factory-startup --python build_light_vehicles.py -- kart wheel-classique
→ ../models/<id>-eco.glb (téléphone, tablette : le même script, moins de facettes) et
<id>-mini.glb (de loin : ses petites pièces en moins, puis réduit), et leur copie dans
src/assets/models. L'original n'est pas refait. Mêmes noms, mêmes points d'attache.
"""
import bpy
import math
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, "..", "models")
GAME = os.path.join(HERE, "..", "..", "..", "src", "assets", "models")
IDS = {"kart": "Kart"}
#: De loin : les faces de la carrosserie, et les pièces trop petites pour s'y voir
FAR_BODY, FAR_CRUMB = 560, 0.13


def run(name):
    with open(os.path.join(HERE, name)) as f:
        source = f.read().replace("os.path.dirname(bpy.data.filepath)", "HERE")
    exec(compile(source, name, "exec"), globals())


def coarse(level):
    """Le kit, en moins de facettes : arêtes arrondies d'un pan, tubes à 4 côtés"""
    boxed, tubed = taper_box, tube

    def light_box(*a, bevel=0.0, seg=2, **k):
        # (de loin, plus aucun arrondi)
        return boxed(*a, bevel=bevel if level == "-eco" else 0.0, seg=1, **k)

    def light_tube(name, pts, r, mat, col, res=2, sides=8, caps=True):
        return tubed(name, pts, r, mat, col, res=1, sides=4, caps=caps)

    globals().update(taper_box=light_box, tube=light_tube)


def far(o, faces, crumb):
    """Ses petites pièces retirées, puis réduit à `faces`, sa livrée intacte"""
    me = o.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    seen, gone = set(), []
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
        if Vector([max(p.co[k] for p in piece) - min(p.co[k] for p in piece) for k in range(3)]).length < crumb:
            gone += piece
    bmesh.ops.delete(bm, geom=gone, context="VERTS")
    # (la livrée mise de côté : ses bandes, à plat, seraient les premières fondues)
    livery = {i for i, m in enumerate(me.materials) if m and m.name.split(".")[0].split("_")[-1] in ("paint", "stripe", "pin")}
    kept = bm.copy()
    bmesh.ops.delete(kept, geom=[f for f in kept.faces if f.material_index not in livery], context="FACES")
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in livery], context="FACES")
    bm.to_mesh(me)
    bm.free()
    n, room = len(me.polygons), faces - len(kept.faces)
    if n > room:
        m = o.modifiers.new("far", "DECIMATE")
        m.ratio = room / n
        m.use_collapse_triangulate = True
        select([o], o)
        bpy.ops.object.modifier_apply(modifier="far")
    n += len(kept.faces)
    kept.from_mesh(o.data)
    kept.to_mesh(o.data)
    kept.free()
    print("  de loin", o.name, n, "→", len(o.data.polygons))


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
        run(asked + ".py")
        scene = IDS[asked]
        if LEVEL == "-mini":
            far(body, FAR_BODY, FAR_CRUMB)
            far(steer, 60, 0.05)
            for part in ("exhaust_stock", "wing_stock"):
                if part in bpy.data.objects:
                    far(bpy.data.objects[part], 40, 0.05)
    export_vehicle(scene, asked + LEVEL)
    made = os.path.join(MODELS, asked + LEVEL + ".glb")
    shutil.copy(made, GAME)
    print("LÉGER", asked + LEVEL, sum(tris(o) for o in bpy.data.collections[scene].objects if o.type == "MESH"), "tri", os.path.getsize(made) // 1024, "Ko")
