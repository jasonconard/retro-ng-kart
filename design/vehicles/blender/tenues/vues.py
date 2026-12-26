"""
Les vues des tenues, en rendu dessiné comme dans le jeu (deux tons, un contour), en
arrière-plan :
blender --background --factory-startup --python vues.py -- SORTIE.png pilote… : l'original et
  sa tenue l'un sous l'autre (face, trois quarts, profil, dos de trois quarts, dos, de loin)
… -- --planche SORTIE.png : la planche des 14 (l'original à côté de sa tenue, face et dos)
… -- --poses SORTIE.png pilote… : la tenue dans les poses de kart3d.ts (arrêté, lancé dans
  un virage, un bras levé, les deux bras levés), de trois quarts et de dos
… -- --portraits [pilote…] : src/assets/img/outfits/<pilote>.webp (256 px, fond transparent)
… -- --bustes [pilote…] : src/assets/img/portraits/<pilote>.webp, le pilote sans tenue, en buste
… -- --tetes [pilote…] : src/assets/players/<pilote>/head.png (128 px), son visage de près,
  pour la carte et les listes
"""
import bpy
import math
import os
import re
import sys
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, "..", "..", "models")
IMAGES = os.path.join(HERE, "..", "..", "..", "..", "src", "assets", "img")
ALL = ["loki", "punk-fox", "turbo-tina", "captain-bolt", "tooney", "ninja-drift", "hat-trick",
       "luna-star", "nonna-nitro", "rex-rumble", "chef-pepper", "dark-bald", "capitaine-fantome", "dj-neon"]
args = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
with open(os.path.join(HERE, "..", "pilot_kit.py")) as f:
    exec(compile(f.read(), "pilot_kit.py", "exec"), globals())
sc = bpy.context.scene
for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
    try:
        sc.render.engine = engine
        break
    except TypeError:
        pass
sc.eevee.taa_render_samples = 12
sc.view_settings.view_transform = "Standard"
sc.world = bpy.data.worlds.new("w")
sc.world.use_nodes = True
bg = next(n for n in sc.world.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value = (1, 1, 1, 1)
bg.inputs[1].default_value = 0.25
sc.render.film_transparent = True
sc.render.image_settings.file_format = "PNG"
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 3.0
sun.data.angle = 0.02
sc.collection.objects.link(sun)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.type = "ORTHO"
sc.collection.objects.link(cam)
sc.camera = cam
INK = bpy.data.materials.new("ink")
INK.use_nodes = True
INK.node_tree.nodes.clear()
em = INK.node_tree.nodes.new("ShaderNodeEmission")
em.inputs[0].default_value = lin("#1a1420")
INK.node_tree.links.new(em.outputs[0], INK.node_tree.nodes.new("ShaderNodeOutputMaterial").inputs[0])
INK.use_backface_culling = True


def hexa(c):
    return "#" + "".join(f"{round((x * 12.92 if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055) * 255):02x}" for x in c[:3])


def show(name, ink=0.006, glass=1):
    """Le .glb seul en scène, en deux tons, avec son contour"""
    for o in list(bpy.data.objects):
        if o not in (cam, sun):
            bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, name + ".glb"), bone_heuristic="TEMPERANCE")
    for o in bpy.data.objects:
        if o.type != "MESH" or o.name.startswith("Icosphere"):
            continue
        for slot in o.material_slots:
            b = next(n for n in slot.material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            c, a = hexa(b.inputs["Base Color"].default_value), b.inputs["Alpha"].default_value
            plain = slot.material.name.split(".")[0]
            slot.material = toon_glass("v_" + plain + c, c, a * glass) if a < 0.99 else toon("v_" + plain + c, c, metal=bool(re.search("steel|gold|shine", plain)))
            if re.search("steel|gold|shine", plain) and a > 0.98:  # (la rampe des métaux de kart3d.ts)
                ramp = next(n for n in slot.material.node_tree.nodes if n.type == "VALTORGB").color_ramp.elements
                lit = lin(c)
                for e, k, at in ((ramp[0], 0.42, 0), (ramp[1], 0.86, 0.3), (ramp[-1], 1.0, 0.62)):
                    e.color = [x * k for x in lit[:3]] + [1]
                    e.position = at
        o.data.materials.append(INK)
        so = o.modifiers.new("ink", "SOLIDIFY")
        so.thickness = ink
        so.offset = 1
        so.use_flip_normals = True
        so.use_rim = False
        so.material_offset = 99
    bpy.context.view_layer.update()


def shoot(yaw, pitch, w, h, scale, look=(0, 0, 0.52)):
    a, b = math.radians(yaw), math.radians(pitch)
    d = Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b)))
    cam.location = Vector(look) + d * 6
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = scale
    a += math.radians(-38)  # la lumière : au-dessus de l'épaule de la caméra
    s = Vector((math.sin(a) * 0.62, -math.cos(a) * 0.62, 0.8))
    sun.rotation_euler = (-s).to_track_quat("-Z", "Y").to_euler()
    sc.render.resolution_x, sc.render.resolution_y = w, h
    f = os.path.join(bpy.app.tempdir, "v.png")
    sc.render.filepath = f
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f)
    px = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    px = px.reshape(h, w, 4)
    return px


def over(px, colour=(0.55, 0.68, 0.72)):
    a = px[..., 3:4]
    return np.concatenate([px[..., :3] * a + np.array(colour, dtype=np.float32) * (1 - a), np.ones_like(a)], axis=2)


def save(big, path):
    h, w = big.shape[:2]
    im = bpy.data.images.new("sheet", w, h, alpha=True)
    im.pixels.foreach_set(big.astype(np.float32).ravel())
    im.filepath_raw = path
    im.file_format = "PNG"
    im.save()


def bust(face=False):
    """
    Le cadre d'un buste : (largeur, point visé), du haut de la coiffe jusqu'à la poitrine ;
    `face` : le visage seul, une coiffe haute ou large coupée
    """
    dg = bpy.context.evaluated_depsgraph_get()
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    neck = (rig.matrix_world @ rig.pose.bones["head"].matrix).translation
    top, wide = neck.z, 0
    for o in bpy.data.objects:
        if o.type == "MESH" and not o.name.startswith("Icosphere"):
            e = o.evaluated_get(dg)
            for v in e.data.vertices:
                q = e.matrix_world @ v.co
                if q.z > neck.z + 0.05 and q.y < 0.3:
                    top, wide = max(top, q.z), max(wide, abs(q.x))
    low = neck.z - 0.11
    size = max(top - low, wide * 2) * 1.1
    if face:
        low, size = neck.z - 0.05, min(size, 0.58)
    return size, (0, neck.y, low + size / 2)


if args[0] in ("--portraits", "--bustes", "--tetes"):
    N = 128 if args[0] == "--tetes" else 256
    folder = os.path.join(IMAGES, "outfits" if args[0] == "--portraits" else "portraits")
    os.makedirs(folder, exist_ok=True)
    for pid in args[1:] or ALL:
        if args[0] == "--portraits":
            show(pid + "-tenue", 0.007)
            a = shoot(-24, 7, 512, 512, 1.5, (0.0, 0, 0.64))
        else:
            show(pid, 0.009 if N == 128 else 0.005, 0.35)  # (le verre plus clair : on voit le visage de Luna)
            size, look = bust(N == 128)
            a = shoot(-24, 5, 512, 512, size, look)
        a[..., :3] *= a[..., 3:4]
        a = a.reshape(N, 512 // N, N, 512 // N, 4).mean(axis=(1, 3))
        a[..., :3] /= np.maximum(a[..., 3:4], 1e-4)
        im = bpy.data.images.new("p", N, N, alpha=True)
        im.pixels.foreach_set(np.clip(a, 0, 1).astype(np.float32).ravel())
        im.file_format = "PNG" if N == 128 else "WEBP"
        im.filepath_raw = os.path.join(IMAGES, "..", "players", pid, "head.png") if N == 128 else os.path.join(folder, pid + ".webp")
        im.save(quality=82)
        print(pid, os.path.getsize(im.filepath_raw) // 1024, "Ko")
elif args[0] == "--poses":
    def turn(rig, bone, x, y, z):
        """turnWorld(pilotEuler(x, y, z)) de kart3d.ts : axes du jeu (y en haut, z devant)"""
        pb = next((b for b in rig.pose.bones if b.name.replace(".", "") == bone.replace(".", "")), None)
        if pb:
            q = Matrix.Rotation(x, 4, "X") @ Matrix.Rotation(y, 4, "Z") @ Matrix.Rotation(-z, 4, "Y")
            at = Matrix.Translation(pb.matrix.translation)
            pb.matrix = at @ q @ at.inverted() @ pb.matrix
            bpy.context.view_layer.update()

    def raised(rig, s, side, up):
        """raised() puis reach() de kart3d.ts : la main au-dessus de l'épaule, écartée de la tête"""
        bones = [next((b for b in rig.pose.bones if b.name.replace(".", "") == n + s), None) for n in ("upperarm", "forearm", "hand")]
        if None in bones:
            return
        upper, fore, hand = bones
        S, E, W = (b.matrix.translation.copy() for b in bones)
        a, b = (E - S).length, (W - E).length
        # (axes du jeu (x, y en haut, z devant) → Blender (x, -z, y))
        T = W.lerp(S + Vector((side * 0.56, -0.1, 0.8)) * (a + b) * 0.97, up)
        d = min(max((T - S).length, abs(a - b) + 1e-3), a + b - 1e-3)
        n = (T - S).normalized()
        pole = (E - S) - n * (E - S).dot(n)
        pole = pole.normalized() if pole.length > 1e-4 else Vector((0, 0, -1))
        cos = (a * a + d * d - b * b) / (2 * a * d)
        E2 = S + n * a * cos + pole * a * math.sqrt(max(0, 1 - cos * cos))
        for bone, tip, goal in ((upper, fore, E2), (fore, hand, S + n * d)):
            o = bone.matrix.translation.copy()
            q = (tip.matrix.translation - o).rotation_difference(goal - o).to_matrix().to_4x4()
            at = Matrix.Translation(o)
            bone.matrix = at @ q @ at.inverted() @ bone.matrix
            bpy.context.view_layer.update()

    W, H = 250, 270
    rows = []
    for pid in args[2:]:
        row = []
        # (vitesse, virage, bras gauche, les deux bras)
        for speed, steer, arm, both in ((0, 0, 0, 0), (16, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)):
            show(pid + "-tenue")
            rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
            turn(rig, "spine", 0, 0, steer * 0.18)
            turn(rig, "head", 0, -steer * 0.3 + (0 if speed else 0.25), 0)
            for s, k in (("L", 1), ("R", -1)):
                up = max(both, arm if k > 0 else 0)
                if up:
                    raised(rig, s, k, up)
                turn(rig, "ear." + s, -0.15 - min(0.5, speed * 0.03), 0, 0)
            lift = min(1, speed / 14)
            for i in range(4):
                turn(rig, f"cape_{i + 1}", -(0.3 if i else 0.55) * (1 - lift), 0, 0)
            row += [over(shoot(yaw, 12, W, H, 1.9, (0, 0, 0.6))) for yaw in (-35, 160)]
        rows.append(np.concatenate(row, axis=1))
    save(np.concatenate(rows[::-1], axis=0), args[1])
elif args[0] == "--planche":
    W, H = 196, 214
    rows = []
    for i in range(0, 14, 2):
        row = []
        for pid in ALL[i:i + 2]:
            for name in (pid, pid + "-tenue"):
                show(name)
                for yaw in (-28, 155):
                    row.append(over(shoot(yaw, 10, W, H, 1.75, (0, 0, 0.56)), (0.55, 0.68, 0.72) if name == pid else (0.93, 0.86, 0.66)))
        rows.append(np.concatenate(row, axis=1))
    save(np.concatenate(rows[::-1], axis=0), args[1])
else:
    W, H = 330, 360
    rows = []
    for pid in args[1:]:
        for name in (pid, pid + "-tenue"):
            if not os.path.exists(os.path.join(MODELS, name + ".glb")):
                continue
            show(name)
            row = [over(shoot(yaw, pitch, W, H, 1.7, (0, 0, 0.56))) for yaw, pitch in ((0, 6), (-35, 14), (90, 6), (145, 16), (180, 14))]
            far = over(shoot(180, 14, 66, 72, 1.7, (0, 0, 0.56)))
            far2 = over(shoot(-35, 14, 66, 72, 1.7, (0, 0, 0.56)))
            pad = np.zeros((H, 70, 4), dtype=np.float32) + np.array([0.55, 0.68, 0.72, 1], dtype=np.float32)
            pad[20:92, 2:68] = far
            pad[120:192, 2:68] = far2
            rows.append(np.concatenate(row + [pad], axis=1))
    save(np.concatenate(rows[::-1], axis=0), args[0])
