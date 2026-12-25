"""
Le troisième lot de véhicules (rover martien, traîneau, Tsubame), en arrière-plan, sans
toucher aux .blend :
blender --background --factory-startup --python build_third_set.py [-- id …]
→ ../models/<id>.glb (à copier dans src/assets/models)
"""
import bpy
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
IDS = {"rover": "Rover", "traineau": "Traineau", "tsubame": "Tsubame"}
asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)


def run(name):
    with open(os.path.join(HERE, name)) as f:
        # (no .blend open: the models' folder is found from this script's)
        source = f.read().replace("os.path.dirname(bpy.data.filepath)", "HERE")
    exec(compile(source, name, "exec"), globals())


for kit in ("pilot_kit.py", "vehicle_kit.py", "vehicle_parts.py"):
    run(kit)
for vid in asked or IDS:
    run(vid + ".py")
    export_vehicle(IDS[vid], vid)
