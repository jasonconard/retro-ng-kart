"""
Contact sheet of finished vehicles as the game puts them together (background Blender):
the .glb with its wheels on its mounts (their scale too), an accessory, a pilot on
m_seat with its hands on the wheel.

blender --background --factory-startup --python preview.py -- OUT.png vehicle[:pilot[:wheel[:accessory]]] …
One row per vehicle: 3/4 front, side, 3/4 back, front, top.
"""
import bpy
import math
import os
import sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, "..", "models")
argv = sys.argv[sys.argv.index("--") + 1:]
OUT, SPECS = argv[0], argv[1:]
BIG = bool(os.environ.get("BIG"))  # two larger views only
W, H = (900, 640) if BIG else (440, 360)
VIEWS = [(60, 14), (140, 24)] if BIG else [(38, 20), (90, 6), (145, 24), (0, 10), (20, 72)]
RADIUS = {"slick": 0.2, "classique": 0.22, "tout-terrain": 0.27}
LIVERY = {"paint": "#d04050", "stripe": "#fff6e6", "pin": "#1f2a44", "accent": "#f6c33a", "rim": "#9aa3ae", "emblem": "#ffffff"}
ACC = {"aileron": "m_wing", "pare-choc": "m_bumper", "antenne": "m_antenna", "echappement": "m_exhaust"}


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]


def load(name, kind="vehicle"):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, name + ".glb"), bone_heuristic="TEMPERANCE")
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.type == "MESH":
            for s in o.material_slots:
                m = s.material
                role = m.name.split(".")[0].rsplit("_", 1)[-1]
                b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                m.diffuse_color = lin(LIVERY[role]) if role in LIVERY and kind != "pilot" else (list(b.inputs["Base Color"].default_value) if b else (1, 1, 1, 1))
    return new


def game(o):
    p = o.matrix_world.translation
    return Vector((p.x, p.z, -p.y))


def base(n):
    return n.split(".")[0]


def place(objs, parent):
    for o in objs:
        if o.parent is None:
            o.parent = parent


def empty(at):
    e = bpy.data.objects.new("holder", None)
    bpy.context.scene.collection.objects.link(e)
    e.location = at
    return e


sc = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc.render.engine = "BLENDER_WORKBENCH"
sh = sc.display.shading
sh.light = "STUDIO"
sh.color_type = "MATERIAL"
sh.show_cavity = True
sh.show_object_outline = True
sh.show_shadows = False
sc.view_settings.view_transform = "Standard"
sc.view_settings.exposure = 0.7
sc.display.render_aa = "8"
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.film_transparent = False
sc.world = bpy.data.worlds.new("w")
sh.background_type = "VIEWPORT"
sh.background_color = (0.32, 0.4, 0.46)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.lens = 60
sc.collection.objects.link(cam)
sc.camera = cam
sheet = []
for spec in SPECS:
    vid, pilot, wheel, acc = (spec.split(":") + ["", "", ""])[:4]
    wheel = wheel or "classique"
    for o in list(bpy.data.objects):
        if o is not cam:
            bpy.data.objects.remove(o)
    veh = load(vid)
    bpy.context.view_layer.update()
    byname = {base(o.name): o for o in veh}
    # (on runners, « skis » as kart3d.ts: no wheel, the body never raised)
    skis = byname["body"].get("skis", 0)
    lift = 0 if skis else RADIUS[wheel] - 0.22
    mounts = {n: game(o) for n, o in byname.items() if n[:2] in ("m_", "w_")}
    scales = {n: o.matrix_world.to_scale() for n, o in byname.items() if n[:2] == "w_"}
    body = empty((0, 0, lift))
    place(veh, body)
    for n, p in mounts.items():
        if n[:2] != "w_" or skis:
            continue
        s = scales[n]  # Blender axes: x, z (forward), y (up)
        # (as kart3d.ts: the radius asked by the mount, then the tyre's extra)
        r = 0.22 * s.z + lift
        h = empty((p.x, -p.z, r))
        place(load("wheel-" + wheel), h)
        h.scale = (-s.x if p.x < 0 else s.x, r / RADIUS[wheel], r / RADIUS[wheel])
    if acc and acc != "none":
        for n, p in mounts.items():
            if n.startswith(ACC[acc]):
                h = empty((p.x, -p.z, p.y + lift))
                place(load("acc-" + acc), h)
    if "exhaust_stock" in byname and acc == "echappement":
        byname["exhaust_stock"].hide_render = True
    if "wing_stock" in byname and acc == "aileron":
        byname["wing_stock"].hide_render = True
    if pilot and pilot != "none":
        p = mounts["m_seat"]
        h = empty((p.x, -p.z, p.y + lift))
        h.scale = (0.88,) * 3
        objs = load(pilot, "pilot")
        place(objs, h)
        rig = next(o for o in objs if o.type == "ARMATURE")
        st = mounts["m_steer"]
        # the hips' twist of a vehicle one straddles (kart3d.ts « straddle »)
        spread = byname["body"].get("straddle", 0)
        if spread:
            bpy.context.view_layer.update()
            for side in ("L", "R"):
                b = rig.pose.bones.get("thigh." + side)
                if b:
                    mw = b.matrix.copy()
                    sgn = 1 if side == "L" else -1
                    from mathutils import Matrix
                    b.matrix = Matrix.Translation(mw.translation) @ Matrix.Rotation(sgn * spread, 4, "Z") @ Matrix.Translation(-mw.translation) @ mw
        for side, sg in (("L", 1), ("R", -1)):
            fb = rig.pose.bones.get("forearm." + side)
            t = empty((st.x + sg * 0.15, -(st.z + 0.02), st.y + 0.02 + lift))
            ik = fb.constraints.new("IK")
            ik.target = t
            ik.chain_count = 2
    bpy.context.view_layer.update()
    lo, hi = Vector((9, 9, 9)), Vector((-9, -9, -9))
    for o in bpy.data.objects:
        if o.type == "MESH":
            for c in o.bound_box:
                w = o.matrix_world @ Vector(c)
                lo = Vector(map(min, lo, w))
                hi = Vector(map(max, hi, w))
    mid = (lo + hi) / 2
    row = []
    for i, (yaw, pitch) in enumerate(VIEWS):
        a, b = math.radians(yaw), math.radians(pitch)
        d = Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b)))
        cam.location = mid + d * (4.4 if BIG else 5.0)
        cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        f = f"{OUT}.{len(sheet)}.{i}.png"
        sc.render.filepath = f
        bpy.ops.render.render(write_still=True)
        row.append(f)
    sheet.append(row)

import numpy as np
big = np.ones((H * len(sheet), W * len(VIEWS), 4), dtype=np.float32)
for r, row in enumerate(sheet):
    for c, f in enumerate(row):
        im = bpy.data.images.load(f)
        a = np.empty(W * H * 4, dtype=np.float32)
        im.pixels.foreach_get(a)
        y = H * (len(sheet) - 1 - r)
        big[y:y + H, c * W:(c + 1) * W] = a.reshape(H, W, 4)
        os.remove(f)
im = bpy.data.images.new("sheet", W * len(VIEWS), H * len(sheet))
im.pixels.foreach_set(big.ravel())
im.filepath_raw = OUT
im.file_format = "PNG"
im.save()
