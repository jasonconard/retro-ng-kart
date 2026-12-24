"""
Le Colosse de givre, the tundra's boss: a stooped giant of dark rock seized in ice, a ridge
of the north on his back (snow, three pines), one arm slim, the other ending in a boulder of
ice bigger than his head, a beard of icicles, and in the hollow of his chest, behind a plate
of ice, a heart the colour of the auroras.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/boss/blender/colosse_kit.py

writes src/assets/models/boss-colosse.glb, boss-colosse-far.glb (fewer faces, himself only)
and, with PREVIEW=<file.png> in the environment, a render (SHOW=stand, open, props, face).

Conventions: Blender front = -Y, up = +Z, its left = +X (glTF: +Z front, +Y up). Units: the
map's px. No skeleton: rigid parts, each with its joint as its origin, none parented: the
view (colosse-rig.ts) holds them together, throws them about when he falls apart, calls them
back. Colosse_hips, _torso, _head, _plate (over the heart), _shoulderL/R (loose slabs),
_armL/R, _foreL/R, _thighL/R, _shinL/R ; what glows: _eyes, Coeur (his heart). The fight's
things: Bloc (what he throws), Eclat (a splinter), Roche_0..1 (what he charges into), Gravats
(what is left of it), Brasero. One material, its colours on the faces' corners (COLOR_0).
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))
FAR = False


def rgb(code):
    """An sRGB colour, linear"""
    c = [int(code[k:k + 2], 16) / 255 for k in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


COLORS = {k: rgb(v) for k, v in {
    "snow": "#f7fbff", "snow_low": "#cfe2f2", "ice": "#8fcdf0", "ice_low": "#4f93c9",
    "ice_top": "#d3f2ff", "deep": "#2f6399", "stone": "#5a6577", "stone_low": "#3c4456",
    "stone_top": "#7d8a9c", "pine": "#2e6a58", "pine_low": "#1e4a44", "bark": "#5d4334",
    "heart": "#ff4fd0", "heart_low": "#9b3cf0", "heart_top": "#ffd6f7", "eye": "#ff8be6",
    "iron": "#39343f", "iron_top": "#5f5766", "coal": "#2a2025", "log": "#7a4e30",
    "hollow": "#241c44",
}.items()}
#: A substance: its sides' tone, its undersides', its tops'
STONE, ICE = ("stone", "stone_low", "stone_top"), ("ice", "ice_low", "ice_top")
SNOWY, FROZEN = ("stone", "stone_low", "snow"), ("ice", "deep", "snow")
HEART = ("heart", "heart_low", "heart_top")


class Part:
    """An object built of faceted lumps, in the model's own coordinates; its origin set last"""

    def __init__(self, name, at=(0, 0, 0)):
        self.name, self.at, self.bm = name, Vector(at), bmesh.new()
        self.layer = self.bm.loops.layers.float_color.new("Color")

    def tint(self, faces, look, tops=0.55, low=-0.35):
        for f in faces:
            f.normal_update()
            z = f.normal.z
            tone = look[2] if z > tops else look[1] if z < low else look[0]
            for loop in f.loops:
                loop[self.layer] = (*COLORS[tone], 1)

    def lump(self, look, at, size, seed, turn=None, count=26, tops=0.55, rough=0.16):
        """A rock hewn at random in an ellipsoid: a convex hull, flat faces, its tops snowy"""
        rnd = random.Random(seed)
        n = max(9, count // 2) if FAR else count
        m = Matrix.Translation(at) @ (turn or Matrix.Identity(4))
        verts = []
        for k in range(n):
            z = 1 - 2 * (k + 0.5) / n
            a = k * 2.39996 + rnd.uniform(-0.35, 0.35)
            r = math.sqrt(1 - z * z)
            s = 1 + rnd.uniform(-rough, rough)
            verts.append(self.bm.verts.new(m @ Vector(
                (math.cos(a) * r * size[0] * s, math.sin(a) * r * size[1] * s,
                 z * size[2] * s))))
        made = bmesh.ops.convex_hull(self.bm, input=verts)
        faces = [g for g in made["geom"] if isinstance(g, bmesh.types.BMFace)]
        loose = [v for v in verts if v.is_valid and not v.link_faces]
        bmesh.ops.delete(self.bm, geom=loose, context="VERTS")
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self.tint(faces, look, tops)

    def spike(self, look, foot, tip, r, sides=5, bend=0.0):
        """A shard or an icicle: a cone from `foot` to `tip`"""
        foot, tip = Vector(foot), Vector(tip)
        sides = max(3, sides - 2) if FAR else sides
        way = (tip - foot).normalized()
        side = way.cross(Vector((0.3, 1, 0.2))).normalized()
        up = side.cross(way)
        ring = [self.bm.verts.new(foot + side * math.cos(a) * r + up * math.sin(a) * r)
                for a in (s / sides * 2 * math.pi + bend for s in range(sides))]
        top = self.bm.verts.new(tip)
        faces = [self.bm.faces.new((ring[s], ring[(s + 1) % sides], top))
                 for s in range(sides)]
        faces.append(self.bm.faces.new(ring[::-1]))
        self.tint(faces, look)

    def pine(self, at, tall):
        at = Vector(at)
        self.spike(("bark",) * 3, at - Vector((0, 0, 2)), at + Vector((0, 0, tall * 0.6)), tall * 0.07, 5)
        for k, (z, r) in enumerate(((0.16, 0.34), (0.42, 0.27), (0.66, 0.18))):
            self.spike(("pine", "pine_low", "snow"), at + Vector((0, 0, tall * z)),
                       at + Vector((0, 0, tall * min(1, z + 0.42))), tall * r, 7, k * 0.5)
        self.lump(("snow", "snow_low", "snow"), at + Vector((0, 0, tall * 0.93)),
                  (tall * 0.07, tall * 0.07, tall * 0.1), 3, count=10)

    def done(self):
        for v in self.bm.verts:
            v.co -= self.at
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        for p in mesh.polygons:
            p.use_smooth = False
        mesh.color_attributes.active_color_index = 0
        mesh.color_attributes.render_color_index = 0
        mesh.materials.append(MATERIAL)
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.location = self.at
        return obj


def ry(a):
    return Matrix.Rotation(a, 4, "Y")


def rx(a):
    return Matrix.Rotation(a, 4, "X")


def colossus():
    # ---- His hips, his legs: pillars of rock, ice at the knees, wide feet ----
    hips = Part("Colosse_hips", (0, 2, 40))
    hips.lump(STONE, (0, 2, 41), (17, 13, 9), 1)
    hips.lump(ICE, (0, -8, 38), (8, 5, 6), 2, count=16)
    for x in (-9, -3, 4, 10):
        hips.spike(ICE, (x, -9, 37), (x * 1.05, -10, 26 - abs(x) * 0.3), 2.4)
    hips.done()
    for s, side in ((1, "L"), (-1, "R")):
        thigh = Part("Colosse_thigh" + side, (s * 13, 2, 38))
        thigh.lump(STONE, (s * 15, 1, 30), (9.5, 10, 12.5), 11 + s)
        thigh.lump(ICE, (s * 16, -4.5, 25), (7, 6, 7), 14 + s, count=16)
        thigh.done()
        shin = Part("Colosse_shin" + side, (s * 15, 1, 20))
        shin.lump(STONE, (s * 16, 1, 13), (9.8, 10.5, 11.5), 17 + s)
        shin.lump(SNOWY, (s * 17, -4, 4.4), (12.5, 16, 5.6), 20 + s, tops=0.72)
        for t in (-0.6, 0.0, 0.6):
            shin.spike(ICE, (s * 17 + t * 14, -13, 3.2), (s * 17 + t * 21, -24, 1.4), 3.2)
        shin.done()

    # ---- His chest, hunched, hollow in front; the north on his back ----
    torso = Part("Colosse_torso", (0, 3, 48))
    torso.lump(STONE, (0, 8, 72), (29, 18, 23), 31, count=40)
    torso.lump(STONE, (17, -3, 78), (13, 14, 15), 32)
    torso.lump(STONE, (-18, -3, 79), (14, 14, 16), 33)
    torso.lump(STONE, (0, -2, 55), (18, 13, 10), 34)
    torso.lump(("hollow",) * 3, (0, -5, 72), (12, 8, 13), 35, count=20)
    # (ribs of ice either side of the hollow)
    for s in (1, -1):
        for z, r in ((62, 3.0), (71, 3.4), (80, 3.0)):
            torso.spike(ICE, (s * 17, -8, z + 2), (s * 5, -17, z - 1), r, 5)
    # (the ridge: ice then snow, its peaks, its pines)
    torso.lump(FROZEN, (0, 19, 90), (27, 13, 15), 36, tops=0.35, count=34)
    torso.lump(FROZEN, (12, 22, 101), (12, 9, 14), 37, tops=0.3)
    torso.lump(FROZEN, (-13, 23, 98), (13, 9, 12), 38, tops=0.3)
    torso.spike(FROZEN, (2, 24, 98), (5, 30, 128), 9, 6)
    torso.spike(ICE, (-19, 22, 98), (-27, 31, 117), 6, 5)
    torso.spike(ICE, (22, 20, 96), (32, 27, 113), 5.5, 5)
    torso.pine((-7, 14, 104), 19)
    torso.pine((17, 14, 108), 15)
    torso.pine((-20, 12, 100), 13)
    torso.done()

    plate = Part("Colosse_plate", (0, -14, 72))
    plate.lump(ICE, (0, -16.5, 72), (13, 4.6, 14), 41, count=30, tops=0.4)
    plate.lump(ICE, (6, -19, 78), (6, 3, 7), 42, turn=ry(0.5), count=14)
    plate.spike(ICE, (-5, -18, 62), (-6, -20, 52), 3.4)
    plate.spike(ICE, (4, -18, 61), (5, -20, 49), 3.0)
    plate.done()

    # ---- His head: low between his shoulders, a brow of snow, icicles for a beard ----
    head = Part("Colosse_head", (0, -8, 92))
    head.lump(STONE, (0, -16, 96), (11.5, 11, 10), 51, count=30)
    head.lump(("snow", "snow_low", "snow"), (0, -17, 104), (12.5, 11, 4.6), 52, count=24)
    head.lump(STONE, (0, -26.0, 95.5), (3.4, 4, 4.4), 53, count=14)
    head.lump(("snow", "snow_low", "snow"), (6.0, -25, 101.0), (6, 3.4, 2.0), 54, ry(-0.24), 14)
    head.lump(("snow", "snow_low", "snow"), (-6.0, -25, 101.0), (6, 3.4, 2.0), 55, ry(0.24), 14)
    for x, long, r in ((0, 16, 3.6), (4.6, 13, 3.0), (-4.6, 14, 3.0), (8.6, 9.5, 2.6),
                       (-8.6, 9, 2.6)):
        head.spike(("ice_top", "ice", "ice_top"), (x, -23 + abs(x) * 0.4, 91.5),
                   (x * 0.8, -27 + abs(x) * 0.3, 91.5 - long), r)
    for s in (1, -1):
        # (broken horns of ice: the left one snapped short)
        head.spike(ICE, (s * 9, -14, 102), (s * (23 if s < 0 else 17), -15, 113 if s < 0 else 106), 3.8)
    head.spike(ICE, (-20.0, -15, 109), (-24, -21, 122), 2.6)
    head.done()
    eyes = Part("Colosse_eyes", (0, -8, 92))
    for s in (1, -1):
        eyes.lump(("eye",) * 3, (s * 5.2, -26.4, 97.4), (2.7, 1.4, 1.5), 56, ry(s * 0.22), 12)
    eyes.done()

    # ---- Loose slabs on his shoulders, his arms: the left slim, the right a maul of ice ----
    for s, side in ((1, "L"), (-1, "R")):
        big = 1.0 if s > 0 else 1.3
        slab = Part("Colosse_shoulder" + side, (s * 30, 2, 88))
        slab.lump(SNOWY, (s * 34, 1, 91), (13 * big, 14 * big, 8 * big), 61 + s, ry(s * 0.35), 26, 0.5)
        slab.spike(ICE, (s * 40, 0, 94), (s * 53, 2, 106), 4 * big)
        slab.spike(ICE, (s * 36, 8, 95), (s * 44, 13, 108), 3.2 * big)
        slab.done()
        arm = Part("Colosse_arm" + side, (s * 32, 0, 84))
        arm.lump(STONE, (s * 36, -1, 71), (8.6 * big, 9 * big, 14), 64 + s, ry(-s * 0.2))
        arm.lump(ICE, (s * 40, -2, 62), (6.4 * big, 7 * big, 7), 67 + s, count=16)
        arm.done()
        fore = Part("Colosse_fore" + side, (s * 39, -2, 56))
        if s > 0:
            fore.lump(STONE, (41, -4, 42), (8.6, 9, 14), 71)
            fore.lump(STONE, (41, -7, 26), (10.5, 11, 9), 72)
            for t in (-1, 0, 1):
                fore.lump(STONE, (41 + t * 6.4, -14, 21), (3.6, 5.4, 5), 73 + t, count=14)
            fore.lump(ICE, (45, -2, 45), (6, 7, 7), 77, count=16)
        else:
            fore.lump(STONE, (-41, -4, 42), (10, 10.5, 14), 81)
            fore.lump(FROZEN, (-43, -7, 21), (19, 19, 17), 82, count=44, tops=0.62)
            fore.lump(STONE, (-51, -16, 19), (7, 7, 7), 83, count=16)
            fore.lump(STONE, (-34, -18, 25), (6, 6, 5.5), 84, count=14)
            for a, t in ((0.4, 9), (1.9, 12), (3.2, 10), (4.4, 12), (5.5, 8)):
                d = Vector((math.cos(a), math.sin(a) * 0.9, -0.15))
                c = Vector((-43, -7, 21))
                fore.spike(ICE, c + d * 15, c + d * (19 + t), 4.4)
        fore.done()
    heart()


def heart():
    at = Vector((0, -7, 72))
    core = Part("Coeur", at)
    core.lump(HEART, at, (8.2, 6.4, 9.6), 91, count=26, tops=0.5)
    for a, t in ((0.5, 5), (1.5, 6.5), (2.6, 5), (3.9, 6), (4.9, 7.5), (5.9, 5.5)):
        d = Vector((math.cos(a), 0.15 * math.sin(a * 3), math.sin(a)))
        core.spike(HEART, at + d * 6, at + d * (8 + t), 2.7, 5)
    core.done()


def things():
    bloc = Part("Bloc")
    bloc.lump(ICE, (0, 0, 0), (9.5, 9, 8.5), 101, count=22, tops=0.5, rough=0.2)
    bloc.lump(STONE, (3, -5, -2), (4, 4, 3.6), 102, count=12)
    bloc.done()
    eclat = Part("Eclat")
    eclat.spike(ICE, (0, 0, -0.9), (0.3, 0.2, 1.2), 0.62, 4)
    eclat.done()
    for k, seed in ((0, 111), (1, 118)):
        roche = Part("Roche_%d" % k)
        roche.lump(SNOWY, (0, 0, 13), (17, 15.5, 21), seed, count=34, tops=0.5)
        roche.lump(SNOWY, (9 - 18 * k, -6, 6), (10, 9, 11), seed + 1, count=20)
        roche.lump(SNOWY, (-8 + 14 * k, 8, 4), (9, 8, 8), seed + 2, count=18)
        roche.done()
    rnd = random.Random(5)
    rubble = Part("Gravats")
    for k in range(9):
        a, r = k * 2.4, 3 + 1.75 * k
        w = rnd.uniform(3, 5.6) * (1.15 - k * 0.05)
        rubble.lump(SNOWY, (math.cos(a) * r, math.sin(a) * r, w * 0.35), (w, w * 0.9, w * 0.75),
                    120 + k, count=12)
    rubble.done()
    # ---- A brazier: three iron legs, a bowl, logs ----
    fire = Part("Brasero")
    for k in range(3):
        a = k / 3 * 2 * math.pi
        d = Vector((math.cos(a), math.sin(a), 0))
        fire.spike(("iron", "iron", "iron_top"), d * 5.5 + Vector((0, 0, 12)), d * 9.5, 1.5, 4)
    fire.lump(("iron", "iron", "coal"), (0, 0, 13.5), (9.2, 9.2, 4.6), 131, count=30, tops=0.75,
              rough=0.03)
    for k in range(4):
        a = k * 0.9
        d = Vector((math.cos(a), math.sin(a), 0))
        fire.spike(("log", "bark", "log"), -d * 7 + Vector((0, 0, 17)), d * 7.5 + Vector((0, 0, 20)), 1.7, 5)
    fire.done()


def fresh():
    global MATERIAL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIAL = bpy.data.materials.new("colosse")
    MATERIAL.use_nodes = True
    tree = MATERIAL.node_tree
    node = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Roughness"].default_value = 1
    color = tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    tree.links.new(color.outputs[0], node.inputs["Base Color"])


for FAR, name in ((True, "boss-colosse-far"), (False, "boss-colosse")):
    fresh()
    colossus()
    if not FAR:
        things()
    count = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
    if not FAR:
        for o in bpy.data.objects:
            print("  %s: %d" % (o.name, sum(len(p.vertices) - 2 for p in o.data.polygons)))
    print("%s: %d triangles" % (name, count))
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "src/assets/models/%s.glb" % name),
                              export_format="GLB", export_yup=True, export_animations=False)

if os.environ.get("PREVIEW"):
    show = os.environ.get("SHOW", "stand")
    scene = bpy.context.scene
    obj = bpy.data.objects
    spread = {"Bloc": (0, 0, 9), "Roche_0": (50, 0, 0), "Roche_1": (100, 0, 0),
              "Gravats": (150, 0, 0), "Brasero": (190, 0, 0), "Eclat": (18, 0, 3)}
    for name, at in spread.items():
        obj[name].location = Vector(at)
        obj[name].hide_render = show != "props"
    for o in obj:
        if o.name not in spread:
            o.hide_render = show == "props"
    if show == "open":
        obj["Colosse_plate"].hide_render = True
    look, eye = {"props": (Vector((95, 0, 14)), Vector((95, -330, 120))),
                 "face": (Vector((0, -10, 92)), Vector((60, -150, 100))),
                 "back": (Vector((0, 0, 64)), Vector((-150, 260, 150)))}.get(
        show, (Vector((0, 0, 60)), Vector((120, -290, 92))))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.location = eye
    cam.rotation_euler = (look - eye).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.7, 0.3, 0.4)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[
        0].default_value = (0.45, 0.5, 0.62, 1)
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "Standard"
    size = int(os.environ.get("SIZE", "560"))
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.film_transparent = os.environ.get("CLEAR") is not None
    scene.render.filepath = os.environ["PREVIEW"]
    bpy.ops.render.render(write_still=True)
