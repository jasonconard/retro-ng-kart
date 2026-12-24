"""
La moto néon seule, en arrière-plan, sans toucher à vehicles-2.blend (qui garde sa
première version) :
blender --background --factory-startup --python build_moto_neon.py
→ ../models/moto-neon.glb (à copier dans src/assets/models)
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


for kit in ("pilot_kit.py", "vehicle_kit.py", "vehicle_parts.py", "moto_neon.py"):
    run(kit)
export_vehicle("MotoNeon", "moto-neon")
