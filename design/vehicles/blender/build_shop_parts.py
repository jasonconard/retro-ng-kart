"""
Les pièces de la boutique du garage (shop_parts.py : trois roues, trois accessoires),
en arrière-plan, sans toucher aux .blend :
blender --background --factory-startup --python build_shop_parts.py
→ ../models/<nom>.glb (à copier dans src/assets/models)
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


for kit in ("pilot_kit.py", "vehicle_kit.py", "vehicle_parts.py", "shop_parts.py"):
    run(kit)
for kind in ("flancs-blancs", "pleine", "rayons"):
    print(kind, "tris", tris(shop_wheel(kind)))
    export_vehicle("wheel-" + kind, "wheel-" + kind)
for name, build in (("cle", key), ("malle", trunk), ("fer", horseshoe)):
    build()
    print(name, "tris", sum(tris(o) for o in bpy.data.collections["acc-" + name].objects if o.type == "MESH"))
    export_vehicle("acc-" + name, "acc-" + name)
