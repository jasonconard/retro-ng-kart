"""
Builds the second set of vehicles in the background, without touching vehicles.blend:
blender --background --factory-startup --python build_second_set.py [-- id …]
→ vehicles-2.blend, ../models/<id>.glb (to copy to src/assets/models).
"""
import bpy
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
IDS = {"monoplace": "Monoplace", "kaminari": "Kaminari", "moto-neon": "MotoNeon", "tracteur": "Tracteur", "carpe": "Carpe"}
asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
BLEND = os.path.join(HERE, "vehicles-2.blend")
if asked and os.path.exists(BLEND):
    bpy.ops.wm.open_mainfile(filepath=BLEND)
else:
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)


def run(name):
    with open(os.path.join(HERE, name)) as f:
        exec(compile(f.read(), name, "exec"), globals())


for kit in ("pilot_kit.py", "vehicle_kit.py", "vehicle_parts.py"):
    run(kit)
for vid in asked or IDS:
    run(vid.replace("-", "_") + ".py")
    export_vehicle(IDS[vid], vid)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
