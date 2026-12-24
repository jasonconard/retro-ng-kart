"""
Les vues d'un pilote pour ses images du menu et de la course, rendues de son modèle 3D :
32 vues autour de son kart (0 : de face, puis il tourne vers la droite) et son buste.
En arrière-plan seulement :
blender --background --factory-startup --python driver_views.py -- DOSSIER pilote #base #bande #filet
(la livrée de kart3d-looks.ts). tools/driver_sheet.py en fait ensuite les images du jeu.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[sys.argv.index("--") + 1:]
VIEWS_DIR, PILOT, PAINT, STRIPE, PIN = args[:5]
os.makedirs(VIEWS_DIR, exist_ok=True)
# preview.py assemble déjà le kart, ses roues et son pilote : on lui prend sa scène
sys.argv = ["", "--", os.path.join(VIEWS_DIR, "preview.png"), "kart:" + PILOT]
with open(os.path.join(HERE, "preview.py")) as f:
    source = f.read().split("\nimport numpy as np")[0]
source = source.replace('"paint": "#d04050", "stripe": "#fff6e6", "pin": "#1f2a44"', f'"paint": "{PAINT}", "stripe": "{STRIPE}", "pin": "{PIN}"')
exec(compile(source, "preview.py", "exec"), globals())

sh.show_cavity = False
sh.show_object_outline = False
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = 512
cam.data.type = "ORTHO"
cam.data.ortho_scale = 2.6
look = Vector((0, 0, 0.9))
# le pilote grossi, comme sur les autres planches : il doit se lire à 64 pixels
bpy.context.view_layer.update()
rig = next(o for o in objs if o.type == "ARMATURE")
holder = rig.parent
size = holder.scale.copy()
for side in ("L", "R"):  # les mains suivent le corps, plus le volant
    for c in rig.pose.bones["forearm." + side].constraints:
        c.influence = 0
holder.scale = size * 1.75
holder.location.z -= 0.06
for i in range(32):
    a, b = -i / 32 * 2 * math.pi, math.radians(17)
    d = Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b)))
    cam.location = look + d * 6
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = os.path.join(VIEWS_DIR, f"{i:02d}.png")
    bpy.ops.render.render(write_still=True)
# le buste, de trois quarts : le kart caché
holder.scale = size
bpy.context.view_layer.update()
for o in bpy.data.objects:
    if o.type == "MESH" and not any(m.type == "ARMATURE" for m in o.modifiers):
        o.hide_render = True
top = rig.matrix_world @ rig.pose.bones["head"].head
sh.show_object_outline = True
sc.render.resolution_x = sc.render.resolution_y = 1024
cam.data.ortho_scale = 0.84
a, b = math.radians(-20), math.radians(3)
d = Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b)))
cam.location = top + Vector((0, 0, 0.17)) + d * 6
cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
sc.render.filepath = os.path.join(VIEWS_DIR, "bust.png")
bpy.ops.render.render(write_still=True)
