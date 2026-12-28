"""
Le réacteur, l'ancre, le parapluie et la crête des dunes (more_parts.py), en arrière-plan,
sans toucher aux .blend :
blender --background --factory-startup --python build_more_parts.py
→ ../models/acc-<nom>.glb (à copier dans src/assets/models)
"""
import bpy
import os

HERE = os.path.dirname(os.path.abspath(__file__))
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)


def run(name):
    with open(os.path.join(HERE, name)) as f:
        # (no .blend open: the models' folder is found from this script's)
        source = f.read().replace("os.path.dirname(bpy.data.filepath)", "HERE")
    exec(compile(source, name, "exec"), globals())


for kit in ("pilot_kit.py", "vehicle_kit.py", "vehicle_parts.py", "more_parts.py"):
    run(kit)
for name, build in (("reacteur", jet), ("ancre", anchor), ("parapluie", umbrella), ("crete", crest)):
    build()
    print(name, "tris", sum(tris(o) for o in bpy.data.collections["acc-" + name].objects if o.type == "MESH"))
    export_vehicle("acc-" + name, "acc-" + name)
