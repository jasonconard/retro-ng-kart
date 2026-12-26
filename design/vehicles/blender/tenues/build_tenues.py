"""
Les tenues des pilotes, en arrière-plan, sans toucher aux .blend :
blender --background --factory-startup --python build_tenues.py -- pilote [pilote…]
→ ../../models/<pilote>-tenue.glb et sa copie dans src/assets/models ; et <pilote>-tenue-eco.glb,
<pilote>-tenue-mini.glb pour un pilote qui a lui-même ces modèles (../build_pilots.py)
"""
import bpy
import math
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, "..", "..", "..", "..", "src", "assets", "models")


def run(name):
    with open(os.path.join(HERE, name)) as f:
        exec(compile(f.read(), name, "exec"), globals())


def light(pilot):
    return os.path.exists(os.path.join(GAME, pilot + "-eco.glb"))


for asked, LEVEL in [(a, k) for a in sys.argv[sys.argv.index("--") + 1:] for k in ("", "-eco", "-mini")
                     if light(a) or not k]:
    ECO = LEVEL != ""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    run("../pilot_kit.py")
    run("../head_kit.py")
    run("../body_kit.py")
    run("tenue_kit.py")
    run(asked.replace("-", "_") + ".py")
    if LEVEL == "-mini":
        run("../mini_kit.py")
        mini(NAME)
    with open(os.path.join(HERE, "..", "export_pilot.py")) as f:
        text = f.read().split('if __name__')[0].replace("os.path.dirname(bpy.data.filepath)", "HERE")
    exec(compile(text, "export_pilot.py", "exec"), globals())
    made = export(NAME, os.path.join(HERE, "..", "..", "models", asked + "-tenue" + LEVEL + ".glb"))
    shutil.copy(made, GAME)
    print("  →", os.path.basename(made), os.path.getsize(made) // 1024, "Ko")
