"""
The vehicles' kit (run after pilot_kit.py): rounded panels, tubes, wheels, decals,
the mount points, and the export.

Conventions, as in the game (models.js): units ≈ metres, the vehicle faces +z,
y up, the ground at y = 0, built for the gabarit "moyen" with the classic wheel
(radius 0.22). g(x, y, z) turns those game coordinates into Blender's.

Materials whose name ends in _paint, _stripe, _pin, _accent are recoloured in the
game from the pilot's livery (base, wide stripe, thin stripe) and colour; _rim from
the chosen rim colour; _emblem gets the pilot's PixelLab emblem.
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

LIVERY = {"paint": "#d04050", "stripe": "#fff6e6", "pin": "#1f2a44", "accent": "#f6c33a"}


def vehicle_scene(name):
    """A collection for one vehicle (emptied); the others hidden with the eye"""
    col = collection(name)
    for o in list(col.objects):
        bpy.data.objects.remove(o)
    vl = bpy.context.view_layer
    for c in bpy.data.collections:
        on = c.name == name
        c.hide_viewport = False
        c.hide_render = not on
        lc = vl.layer_collection.children.get(c.name)
        if lc:
            lc.hide_viewport = not on
    return col


def gv(p):
    return Vector(g(*p))


def box_from(corners_game, mat, col, name="box", bevel=0.0, seg=2, smooth=False):
    """A box from its 8 corners (game coordinates): back-bottom-left … order:
    (x-,y-,z-), (x+,y-,z-), (x+,y+,z-), (x-,y+,z-), then the same at z+"""
    def build(bm):
        V = [bm.verts.new(gv(c)) for c in corners_game]
        for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (0, 4, 7, 3)):
            bm.faces.new([V[i] for i in f])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = mesh_obj(name, build, mat, col, smooth=smooth)
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL")
        b.width = bevel
        b.segments = seg
        b.limit_method = "NONE"
        b.harden_normals = False
        apply_all(o)
    return o


def taper_box(c, w, h, l, fx, fy, mat, col, name="box", bevel=0.0, seg=2, smooth=False):
    """A box centred at c (game), its front (+z) face scaled by fx, fy"""
    x, y, z = c
    cs = []
    for zz, kx, ky in ((z - l / 2, 1, 1), (z + l / 2, fx, fy)):
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            cs.append((x + sx * w / 2 * kx, y + sy * h / 2 * ky, zz))
    return box_from(cs, mat, col, name, bevel, seg, smooth)


def tube(name, pts, r, mat, col, res=2, sides=8, caps=True):
    """A round tube along game points (a curve with a bevel, made a mesh)"""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = max(0, sides // 4 - 1)
    cu.resolution_u = res
    cu.use_fill_caps = caps
    sp = cu.splines.new("BEZIER" if len(pts) > 2 else "POLY")
    if sp.type == "BEZIER":
        sp.bezier_points.add(len(pts) - 1)
        for bp, p in zip(sp.bezier_points, pts):
            bp.co = gv(p)
            bp.handle_left_type = bp.handle_right_type = "AUTO"
    else:
        sp.points.add(len(pts) - 1)
        for pt, p in zip(sp.points, pts):
            pt.co = (*gv(p), 1)
    ob = bpy.data.objects.new(name, cu)
    col.objects.link(ob)
    select([ob], ob)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.view_layer.objects.active
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def rod(name, a, b, r, mat, col, sides=8):
    return tube(name, [a, b], r, mat, col, sides=sides)


def decal(name, center, normal, up, size, mat, col):
    """A square sticker (UVs 0…1) at `center` facing `normal`, its top towards `up`
    (game coordinates), a hair off the surface"""
    n = Vector(normal).normalized()
    u = Vector(up)
    u = (u - n * u.dot(n)).normalized()
    rgt = u.cross(n).normalized()
    c = Vector(center) + n * 0.004
    h = size / 2
    P = [c - rgt * h - u * h, c + rgt * h - u * h, c + rgt * h + u * h, c - rgt * h + u * h]
    me = bpy.data.meshes.new(name)
    me.from_pydata([gv(p) for p in P], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name="UVMap")
    for li, (uu, vv) in zip(range(4), ((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[li].uv = (uu, vv)
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    col.objects.link(o)
    # make sure it faces outward
    if (me.polygons[0].normal.dot(gv(tuple(n)) - gv((0, 0, 0)))) < 0:
        me.polygons[0].flip()
    return o


def mount(name, p, col):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "SPHERE"
    e.empty_display_size = 0.03
    e.location = gv(p)
    col.objects.link(e)
    return e


def lathe_x(profile, seg, mat, col, name="lathe", flip=False):
    """Spins a profile [(x, r), …] around the game x axis (a wheel's axle)"""
    def build(bm):
        prev = None
        first = None
        verts = [bm.verts.new((x, 0, r)) for x, r in profile]
        edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
        bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(1, 0, 0), angle=math.tau, steps=seg, use_merge=True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if flip:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return mesh_obj(name, build, mat, col)


def join_all(parts, name):
    target = parts[0]
    select([target], target)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    join_into(parts[1:], target)
    target.name = target.data.name = name
    return target


def export_vehicle(col_name, file):
    """Every object of the collection (meshes and mount empties) to models/<file>.glb,
    the toon materials swapped for Principled ones (their lit colour) meanwhile"""
    out = os.path.normpath(os.path.join(os.path.dirname(bpy.data.filepath), "..", "models", file + ".glb"))
    objs = list(bpy.data.collections[col_name].objects)
    mats = {m for o in objs if o.type == "MESH" for m in o.data.materials if m and m.use_nodes}
    saved = {}
    for m in mats:
        nt = m.node_tree
        ramp = next((n for n in nt.nodes if n.type == "VALTORGB"), None)
        outn = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        if not ramp:
            continue
        saved[m.name] = outn.inputs[0].links[0].from_socket
        pr = nt.nodes.new("ShaderNodeBsdfPrincipled")
        pr.name = "gltf_export"
        pr.inputs["Base Color"].default_value = list(ramp.color_ramp.elements[1].color)
        pr.inputs["Roughness"].default_value = 1
        nt.links.new(pr.outputs[0], outn.inputs[0])
    try:
        for o in objs:
            if o.type == "MESH":
                o.data.validate(verbose=False)
        for o in bpy.context.view_layer.objects:
            o.select_set(False)
        for o in objs:
            o.hide_set(False)
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.export_scene.gltf(
            filepath=out, export_format="GLB", use_selection=True, export_extras=True,
            export_animations=False, export_apply=True, export_texcoords=True, export_normals=True,
        )
    finally:
        for m in mats:
            if m.name in saved:
                nt = m.node_tree
                outn = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
                nt.links.new(saved[m.name], outn.inputs[0])
                nt.nodes.remove(nt.nodes["gltf_export"])
    return out
