"""
DJ Néon jouable, en arrière-plan, sans toucher à pilots.blend :
blender --background --factory-startup --python build_dj_neon.py
→ ../models/dj-neon.glb (à copier dans src/assets/models)
"""
import bpy
import os

HERE = os.path.dirname(os.path.abspath(__file__))
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)


def run(name):
    with open(os.path.join(HERE, name)) as f:
        exec(compile(f.read(), name, "exec"), globals())


run("pilot_kit.py")
run("dj_neon.py")
PILOT, FILE = "DjNeon", "dj-neon"
with open(os.path.join(HERE, "export_pilot.py")) as f:
    source = f.read().replace("os.path.dirname(bpy.data.filepath)", "HERE")
exec(compile(source, "export_pilot.py", "exec"), globals())
