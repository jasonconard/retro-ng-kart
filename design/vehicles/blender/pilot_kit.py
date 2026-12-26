"""
Tools to model a pilot in Blender, in the toon style (run inside Blender, e.g.
through the Blender MCP: exec(open(KIT).read())).

Conventions (as glb-pilots.js expects them):
- the seat at the origin; Blender front = -Y, up = +Z. g(x, y, z) turns the game's
  coordinates (x, y up, z forward) into Blender's.
- one mesh named like the pilot ("Tooney"), its armature "<Name>_rig", both in a
  collection named like the pilot.
- bones: root, spine, chest, head, upperarm/forearm/hand.L/R, thigh/shin/foot.L/R,
  cape_1… (a cape or a scarf's tail: flaps in the wind), ear.L/R (they flop).
- materials "<id>_<part>", toon nodes; export_pilot.py gives them a plain colour
  for glTF, glb-pilots.js makes them MeshToonMaterial (steel/gold: 3 steps).
"""
import bpy
import bmesh
import math
from mathutils import Vector


def g(x, y, z):
    return Vector((x, -z, y))


def lin(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]


def toon(name, hexc, shade=0.55, metal=False):
    """Diffuse → Shader to RGB → constant ramp (shadow, lit[, highlight]) → Emission"""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    dif = nt.nodes.new("ShaderNodeBsdfDiffuse")
    s2r = nt.nodes.new("ShaderNodeShaderToRGB")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    c = lin(hexc)
    sh = [c[0] * shade * 0.95, c[1] * shade * 0.92, min(1, c[2] * shade * 1.15 + 0.01), 1]
    ramp.color_ramp.elements[0].color = sh
    ramp.color_ramp.elements[1].color = c
    ramp.color_ramp.elements[1].position = 0.35
    if metal:
        e = ramp.color_ramp.elements.new(0.8)
        e.color = [min(1, x * 1.6 + 0.15) for x in c[:3]] + [1]
    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(dif.outputs[0], s2r.inputs[0])
    nt.links.new(s2r.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], em.inputs[0])
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def palette(pid, colors, metals=("steel", "gold")):
    return {k: toon(f"{pid}_{k}", hx, metal=k in metals) for k, hx in colors.items()}


def collection(name):
    col = bpy.data.collections.get(name)
    if not col:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def link(o, col):
    for c in list(o.users_collection):
        c.objects.unlink(o)
    col.objects.link(o)
    return o


def select(objs, active):
    for o in bpy.context.view_layer.objects:  # hidden ones too (select_all skips them)
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active


def apply_all(o):
    select([o], o)
    for m in list(o.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=m.name)
        except RuntimeError:
            o.modifiers.remove(m)


def skin_body(name, V, edges, col, sub=2, decimate=0.35):
    """A continuous body from a skeleton of spheres: V = {key: (pos, rx, ry)}"""
    keys = list(V)
    me = bpy.data.meshes.new(name)
    me.from_pydata([V[k][0] for k in keys], [(keys.index(a), keys.index(b)) for a, b in edges], [])
    o = link(bpy.data.objects.new(name, me), col)
    sk = o.modifiers.new("skin", "SKIN")
    sk.use_smooth_shade = True
    if ECO:
        sub, decimate = min(sub, 1), min(decimate, 0.6)
    for i, k in enumerate(keys):
        me.skin_vertices[0].data[i].radius = (V[k][1], V[k][2])
    me.skin_vertices[0].data[0].use_root = True
    o.modifiers.new("sub", "SUBSURF").levels = sub
    if decimate < 1:
        o.modifiers.new("dec", "DECIMATE").ratio = decimate * BODY_LOD
    apply_all(o)
    return o


def mesh_obj(name, build, mat, col, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True):
    bm = bmesh.new()
    build(bm)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    if mat:
        me.materials.append(mat)
    o = link(bpy.data.objects.new(name, me), col)
    o.location = loc
    o.rotation_euler = rot
    o.scale = scale
    return o


# ---- level of detail: small parts need few facets (toon shading hides them)
ECO = globals().get("ECO", False)  # the economical model of a pilot (build_pilots.py --eco)


def eco(n, least=3, k=0.55):
    """A number of facets, fewer in the economical model"""
    return max(least, int(round(n * k))) if ECO else n


BODY_LOD = 0.6  # the bodies' decimate ratios are multiplied by this


def lod(size, n, steps=((0.02, 6), (0.04, 8), (0.07, 10), (0.1, 12))):
    for lim, cap in steps:
        if size < lim:
            return eco(min(n, cap), 4, 0.7)
    return eco(n, 4, 0.7)


def sphere(r, u=14, v=10, fine=False):
    if not fine:  # fine: the eyes keep their roundness
        u, v = lod(r, u), lod(r, v, ((0.02, 4), (0.04, 6), (0.07, 7), (0.1, 8)))
    return lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)


def cyl(r1, r2, depth, seg=16, caps=True):
    seg = lod(max(r1, r2), seg)
    return lambda bm: bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r1, radius2=r2, depth=depth)


def torus(R, r, seg=20, ring=8):
    seg, ring = lod(R, seg, ((0.03, 8), (0.07, 12), (0.12, 16))), lod(r, ring, ((0.01, 4), (0.025, 5), (0.04, 6)))

    def build(bm):
        for i in range(seg):
            a = 2 * math.pi * i / seg
            for j in range(ring):
                b = 2 * math.pi * j / ring
                bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
        bm.verts.ensure_lookup_table()
        V = bm.verts
        for i in range(seg):
            for j in range(ring):
                a, b = i * ring + j, i * ring + (j + 1) % ring
                c, d = ((i + 1) % seg) * ring + (j + 1) % ring, ((i + 1) % seg) * ring + j
                bm.faces.new((V[a], V[b], V[c], V[d]))
    return build


def paint(o, mats, rule):
    """Material zones on a body: rule(game_x, game_y, game_z) → material key"""
    keys = list(mats)
    o.data.materials.clear()
    for k in keys:
        o.data.materials.append(mats[k])
    for p in o.data.polygons:
        c = p.center
        p.material_index = keys.index(rule(c.x, c.z, -c.y))


def join_into(parts, target):
    for p in parts:
        mw = p.matrix_world.copy()
        p.parent = None
        p.matrix_world = mw
    select(parts + [target], target)
    bpy.ops.object.join()
    return target


def chain_strip(name, spine, widths, col, mats=None, nu=8, thick=0.012, hem=True):
    """A flapping strip (cape, scarf tail) along `spine` (Blender points), with
    vertex groups cape_1…n (n = len(spine) - 1)"""
    n = len(spine) - 1
    nv = n * (2 if ECO else 4)
    nu = eco(nu, 4)

    def at(v):
        f = v * n
        i = min(int(f), n - 1)
        return spine[i].lerp(spine[i + 1], f - i), widths[i] + (widths[i + 1] - widths[i]) * (f - i)
    bm = bmesh.new()
    grid = []
    for j in range(nv + 1):
        v = j / nv
        c, w = at(v)
        nxt, _ = at(min(1, v + 0.01))
        d = (nxt - c).normalized() if j < nv else (c - at(v - 0.01)[0]).normalized()
        side = d.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        row = []
        for i in range(nu + 1):
            u = i / nu * 2 - 1
            p = c + side * (u * w)
            if hem and j == nv:
                p.z += 0.02 if i % 2 else -0.015
            row.append(bm.verts.new(p))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = link(bpy.data.objects.new(name, me), col)
    groups = [o.vertex_groups.new(name=f"cape_{k + 1}") for k in range(n)]
    for j in range(nv + 1):
        f = j / nv * n - 0.5
        for i in range(nu + 1):
            idx = j * (nu + 1) + i
            for k in range(n):
                w = max(0, 1 - abs(f - k))
                if (k == 0 and f < 0) or (k == n - 1 and f > n - 1):
                    w = 1
                if w > 0:
                    groups[k].add([idx], w, "REPLACE")
    if mats:
        for m in mats:
            me.materials.append(m)
    so = o.modifiers.new("thick", "SOLIDIFY")
    so.thickness = thick
    so.offset = 0
    if mats and len(mats) > 1:
        so.material_offset = 1
    apply_all(o)
    return o


def outward(o, outer, inner, direction):
    """Colours a two-faced strip: faces turned towards `direction` (or away from x=0) get `outer`"""
    names = [m.name for m in o.data.materials]
    io, ii = names.index(outer.name), names.index(inner.name)
    for p in o.data.polygons:
        d = direction + Vector((p.center.x, 0, 0)) * 2
        p.material_index = io if p.normal.dot(d) > 0 else ii


def rigid(o, bone):
    gr = o.vertex_groups.new(name=bone)
    gr.add([v.index for v in o.data.vertices], 1.0, "REPLACE")
    return o


def build_rig(name, bones, col):
    """bones: [(name, head, tail, parent, connect)] in Blender coordinates"""
    arm = bpy.data.armatures.new(name)
    rig = link(bpy.data.objects.new(name, arm), col)
    arm.display_type = "STICK"
    rig.show_in_front = True
    select([rig], rig)
    bpy.ops.object.mode_set(mode="EDIT")
    E = arm.edit_bones
    for n, h, t, parent, connect in bones:
        b = E.new(n)
        b.head = Vector(h)
        b.tail = Vector(t)
        b.roll = 0
        if parent:
            b.parent = E[parent]
            b.use_connect = connect
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


def skin_to(body, rig, auto_bones):
    """Automatic weights from `auto_bones` only (the others are for rigid parts)"""
    arm = rig.data
    for b in arm.bones:
        b.use_deform = b.name in auto_bones
    select([body, rig], rig)
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    for b in arm.bones:
        b.use_deform = True


def standard_bones(s):
    """The usual skeleton; s: dict of joint positions (Blender coords) by name"""
    B = [
        ("root", (0, 0, 0), (0, 0, 0.1), None, False),
        ("spine", s["spine0"], s["spine1"], "root", False),
        ("chest", s["spine1"], s["chest1"], "spine", True),
        ("head", s["head0"], s["head1"], "chest", False),
    ]
    for side in ("L", "R"):
        k = 1 if side == "L" else -1
        P = lambda key: tuple(v * (k if i == 0 else 1) for i, v in enumerate(s[key]))
        B += [
            ("upperarm." + side, P("shoulder"), P("elbow"), "chest", False),
            ("forearm." + side, P("elbow"), P("wrist"), "upperarm." + side, True),
            ("hand." + side, P("wrist"), P("hand"), "forearm." + side, True),
            ("thigh." + side, P("hip"), P("knee"), "root", False),
            ("shin." + side, P("knee"), P("ankle"), "thigh." + side, True),
            ("foot." + side, P("ankle"), P("toe"), "shin." + side, True),
        ]
    return B


def tris(o):
    dg = bpy.context.evaluated_depsgraph_get()
    m = o.evaluated_get(dg).to_mesh()
    m.calc_loop_triangles()
    n = len(m.loop_triangles)
    o.evaluated_get(dg).to_mesh_clear()
    return n


# ------------------------------------------------------------ humans --

def humanoid(w=1.0, h=1.0, belly=1.0, chest=1.0, arm=1.0, leg=1.0):
    """A seated human body (skin-modifier skeleton) and its joints, for the light
    gabarit at 1; w widens, h heightens the torso, belly / chest round them.
    Returns V, E, J (J in Blender coordinates, the left side, x > 0)."""
    V = {
        "pelvis": (g(0, 0.08, -0.01), 0.15 * w, 0.13 * w),
        "belly": (g(0, 0.21 * h, 0.02), 0.18 * w * belly, 0.155 * w * belly),
        "chest": (g(0, 0.36 * h, 0.01), 0.18 * w * chest, 0.14 * w * chest),
        "upchest": (g(0, 0.46 * h, 0.0), 0.14 * w, 0.11 * w),
        "neck": (g(0, 0.54 * h, 0.02), 0.055 * w, 0.055 * w),
        "neck2": (g(0, 0.6 * h, 0.025), 0.05 * w, 0.05 * w),
    }
    E = [("pelvis", "belly"), ("belly", "chest"), ("chest", "upchest"), ("upchest", "neck"), ("neck", "neck2")]
    sx = 0.2 * w
    sy = 0.46 * h
    J = {
        "spine0": g(0, 0.12, 0), "spine1": g(0, 0.36 * h, 0), "chest1": g(0, 0.56 * h, 0.01),
        "head0": g(0, 0.58 * h, 0.02), "head1": g(0, 0.58 * h + 0.35, 0.02),
        "shoulder": g(sx, sy, 0.01), "elbow": g(sx + 0.03, sy - 0.11, 0.15 * arm), "wrist": g(0.12 * w, sy - 0.06, 0.3 * arm),
        "hand": g(0.1 * w, sy - 0.05, 0.37 * arm),
        "hip": g(0.1 * w, 0.07, 0.05), "knee": g(0.11 * w, 0.08, 0.28 * leg), "ankle": g(0.115 * w, -0.0, 0.38 * leg),
        "toe": g(0.12 * w, -0.03, 0.5 * leg),
    }
    for s, n in ((-1, "R"), (1, "L")):
        X = lambda key, k=s: Vector((J[key].x * k, J[key].y, J[key].z))
        V.update({
            "hip" + n: (X("hip"), 0.085 * w, 0.085 * w),
            "thigh" + n: (X("hip").lerp(X("knee"), 0.5), 0.078 * w * leg, 0.075 * w * leg),
            "knee" + n: (X("knee"), 0.062 * w, 0.065 * w),
            "ankle" + n: (X("ankle"), 0.055 * w, 0.055 * w),
            "heel" + n: (X("ankle") + Vector((0, 0.02, -0.03)), 0.058 * w, 0.05 * w),
            "toe" + n: (X("toe"), 0.055 * w, 0.04 * w),
            "clav" + n: (g(s * 0.11 * w, sy + 0.01, 0.0), 0.1 * w, 0.085 * w),
            "shoulder" + n: (X("shoulder"), 0.068 * w, 0.068 * w),
            "elbow" + n: (X("elbow"), 0.052 * w, 0.052 * w),
            "wrist" + n: (X("wrist"), 0.042 * w, 0.04 * w),
            "hand" + n: (X("wrist").lerp(X("hand"), 0.55), 0.05 * w, 0.04 * w),
            "fing" + n: (X("hand"), 0.04 * w, 0.032 * w),
            "thumb" + n: (X("wrist").lerp(X("hand"), 0.5) + Vector((-s * 0.04, 0, 0.025)), 0.018 * w, 0.018 * w),
        })
        E += [("pelvis", "hip" + n), ("hip" + n, "thigh" + n), ("thigh" + n, "knee" + n), ("knee" + n, "ankle" + n),
              ("ankle" + n, "heel" + n), ("heel" + n, "toe" + n), ("upchest", "clav" + n), ("clav" + n, "shoulder" + n),
              ("shoulder" + n, "elbow" + n), ("elbow" + n, "wrist" + n), ("wrist" + n, "hand" + n), ("hand" + n, "fing" + n),
              ("hand" + n, "thumb" + n)]
    return V, E, J


def human_head(col, HC, r, skin):
    """A big toon head (taller, a rounder jaw, cheeks), tagged for the head bone.
    Returns the head and hp(name, build, mat, offset, rot, scale) to add pieces on it."""
    head = mesh_obj("head", lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=r), skin, col, loc=HC)
    bm = bmesh.new()
    bm.from_mesh(head.data)
    for v in bm.verts:
        x, y, z = v.co
        f = -y / r
        v.co.z *= 1.08
        if y > 0:
            v.co.y *= 0.93
        if z < 0:
            k = -z / r
            v.co.x *= 1 + 0.06 * k
            v.co.y -= 0.02 * r * k * max(f, 0)
    bm.to_mesh(head.data)
    bm.free()
    head["bone"] = "head"

    def hp(name, build, mat, off, rot=(0, 0, 0), scale=(1, 1, 1)):
        o = mesh_obj(name, build, mat, col, loc=HC + Vector(off), rot=rot, scale=scale)
        o["bone"] = "head"
        return o
    return head, hp


def toon_face(hp, r, M, brow, eye=1.0, lashes=False, nose=1.0, ears=True, brow_tilt=0.25, pupil=None, eyes=True):
    """Big oval eyes (white, pupil, highlight), floating brows, a round nose, ears"""
    fr = -r * 0.93  # the front of the face
    for s in (-1, 1) if eyes else ():
        hp("eyeW", sphere(0.04 * eye * r / 0.15, 14, 9, fine=True), M["white"], (s * 0.36 * r, fr + 0.012, 0.03 * r / 0.15), rot=(0, 0, s * 0.1), scale=(0.8, 0.38, 1.18))
        hp("eyeP", sphere(0.026 * eye * r / 0.15, 12, 7, fine=True), pupil or M["eye"], (s * 0.33 * r, fr - 0.002, 0.026 * r / 0.15), scale=(0.78, 0.3, 1.2))
        hp("eyeH", sphere(0.008 * r / 0.15, 8, 6), M["white"], (s * 0.28 * r, fr - 0.01, 0.045 * r / 0.15), scale=(1, 0.3, 1))
        if brow:
            hp("brow", sphere(0.03 * r / 0.15, 8, 6), brow, (s * 0.38 * r, fr + 0.01, 0.5 * r), rot=(0, s * brow_tilt, s * 0.12), scale=(1.4, 0.42, 0.4))
        if lashes:
            hp("lash", cyl(0.006, 0.002, 0.03, 5), M["eye"], (s * 0.58 * r, fr + 0.03, 0.42 * r), rot=(0, -s * 1.0, 0))
    for s in (-1, 1) if ears else ():
        hp("ear", sphere(0.035 * r / 0.15, 8, 6), M["skin"], (s * r * 1.0, 0, -0.02), scale=(0.45, 0.8, 1.1))
    if nose:
        hp("nose", sphere(0.026 * nose * r / 0.15, 10, 8), M["skin"], (0, fr - 0.02, -0.2 * r), scale=(1, 0.9, 0.95))


def finish(name, col, body, J, extra=(), ready=False):
    """Skeleton (standard + extra bones), automatic weights for the body, the tagged
    pieces rigid on their bone, one mesh. Strips with cape_* groups are joined too.
    ready: the body and its pieces already carry their weights (body_kit.py)"""
    bones = standard_bones(J) + list(extra)
    rig = build_rig(name + "_rig", bones, col)
    auto = [b[0] for b in bones if not b[0].startswith(("cape_", "ear.", "x_"))]
    if ready:
        select([body, rig], rig)
        bpy.ops.object.parent_set(type="ARMATURE")
    else:
        skin_to(body, rig, auto)
    parts = []
    for o in list(col.objects):
        if o.type != "MESH" or o == body:
            continue
        apply_all(o)
        if "bone" in o:
            rigid(o, o["bone"])
        parts.append(o)
    heavy = {}
    for o in parts + [body]:
        heavy[o.name.split(".")[0]] = heavy.get(o.name.split(".")[0], 0) + tris(o)
    print("  parts", ", ".join(f"{k} {n}" for k, n in sorted(heavy.items(), key=lambda kv: -kv[1])[:16]))
    join_into(parts, body)
    body.name = body.data.name = name
    bad = sum(1 for v in body.data.vertices if not any(x.weight > 1e-3 for x in v.groups))
    if bad:  # a stray vertex the auto weights missed: it follows the spine
        vg = body.vertex_groups.get("spine")
        vg.add([v.index for v in body.data.vertices if not any(x.weight > 1e-3 for x in v.groups)], 1.0, "REPLACE")
    print(name, "tris", tris(body), "unweighted", bad, "(given to the spine)" if bad else "")
    return rig


def fresh(name):
    """The pilot's collection, emptied; every other pilot hidden"""
    col = collection(name)
    for o in list(col.objects):
        bpy.data.objects.remove(o)
    # hide the other pilots with the eye only (the layer's hide_viewport): the
    # collection's own "disable in viewports" stays off, so the eye is enough
    vl = bpy.context.view_layer
    for c in bpy.data.collections:
        if c.name == "Collection":
            continue
        on = c.name == name
        c.hide_viewport = False
        c.hide_render = not on
        lc = vl.layer_collection.children.get(c.name)
        if lc:
            lc.hide_viewport = not on
    return col


def chain_bones(spine, parent="chest"):
    return [(f"cape_{k + 1}", spine[k], spine[k + 1], parent if k == 0 else f"cape_{k}", k > 0) for k in range(len(spine) - 1)]


def cuts(o, xs=(), ys=(), zs=(), planes=(), where=None):
    """Slices the mesh along planes (game coordinates: x sideways, y up, z forward)
    so that colour zones painted afterwards have straight edges. where(x, y, z):
    only the faces whose centre passes are cut (fewer triangles elsewhere)"""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    planes = [((x, 0, 0), (1, 0, 0)) for x in xs] + [((0, 0, y), (0, 0, 1)) for y in ys] + [((0, -z, 0), (0, 1, 0)) for z in zs] + list(planes)
    for co, no in planes:
        if where is None:
            geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        else:
            fs = [f for f in bm.faces if where(*(lambda c: (c.x, c.z, -c.y))(f.calc_center_median()))]
            geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no)
    bm.to_mesh(o.data)
    bm.free()


def face_line(head, col, pts, mat, r=0.005, lift=0.002, name="line"):
    """A thin line drawn on the head's front (wrinkle, mouth, closed eyelid): pts are
    (x, z) in the head's frame, each projected onto its surface; the ends taper.
    A flat ribbon lying on the skin: two triangles a segment"""
    bpy.context.view_layer.update()
    P, N = [], []
    for x, z in pts:
        ok, loc, nor, _ = head.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)))
        if ok:
            P.append(head.matrix_world @ (loc + nor * (lift + 0.0015)))
            N.append((head.matrix_world.to_3x3() @ nor).normalized())
    if len(P) < 2:
        return None
    verts, faces = [], []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        side = t.cross(N[i]).normalized()
        k = i / (len(P) - 1)
        rad = r * (0.45 + 0.55 * math.sin(math.pi * k))
        verts += [p + side * rad, p - side * rad]
        if i:
            a, b, c, d = 2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i
            n = (verts[b] - verts[a]).cross(verts[d] - verts[a])
            faces.append((a, b, c, d) if n.dot(N[i]) > 0 else (a, d, c, b))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    o = link(bpy.data.objects.new(name, me), col)
    o.data.materials.append(mat)
    o["bone"] = "head"
    return o


def arc(cx, cz, rx, rz, a0, a1, n=7):
    """Points of an elliptic arc (angles in degrees, 90 = top)"""
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / (n - 1))), cz + rz * math.sin(math.radians(a0 + (a1 - a0) * i / (n - 1)))) for i in range(n)]


def toon_glass(name, hexc, alpha=0.3):
    """A see-through toon glass: the toon colour mixed with transparency; the export
    gives it that alpha (custom property "alpha"), the game blends it"""
    m = toon(name, hexc, shade=0.75)
    nt = m.node_tree
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    em = out.inputs[0].links[0].from_node
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.inputs[0].default_value = alpha
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    try:
        m.surface_render_method = "BLENDED"
    except Exception:
        pass
    m["alpha"] = alpha
    return m


def hair_cap(col, HC, r, mat, front=-0.3, top=0.5, low=-0.35, thick=0.02, scale=(1.02, 1.0, 0.98), off=(0, 0.02, 0.025)):
    """Hair as a shell over the head: open over the face (front of `front`, under
    `top`) and under `low` (directions on the unit sphere)"""
    def build(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=11, radius=r * 1.06)
        kill = []
        for f in bm.faces:
            d = f.calc_center_median().normalized()
            if (d.y < front and d.z < top) or d.z < low:
                kill.append(f)
        bmesh.ops.delete(bm, geom=kill, context="FACES")
    o = mesh_obj("hair", build, mat, col, loc=HC + Vector(off), scale=scale)
    o.modifiers.new("thick", "SOLIDIFY").thickness = thick
    o["bone"] = "head"
    return o


def chain_tube(name, spine, radii, col, mats, tip=None):
    """A tail: a round tube along `spine` (Blender points) with vertex groups
    cape_1…n (it sways like a cape); `tip` (0…1): from there on, the second
    material (a white tail tip)"""
    n = len(spine) - 1
    V = {}
    E = []
    steps = n * 3
    for j in range(steps + 1):
        v = j / steps
        f = v * n
        i = min(int(f), n - 1)
        p = spine[i].lerp(spine[i + 1], f - i)
        rr = radii[i] + (radii[i + 1] - radii[i]) * (f - i)
        V[j] = (p, rr, rr)
        if j:
            E.append((j - 1, j))
    o = skin_body(name, V, E, col, sub=1, decimate=1)
    for m in mats:
        o.data.materials.append(m)
    # weights by the nearest point along the spine
    pts = [V[j][0] for j in range(steps + 1)]
    groups = [o.vertex_groups.new(name=f"cape_{k + 1}") for k in range(n)]
    for vtx in o.data.vertices:
        j = min(range(len(pts)), key=lambda k: (pts[k] - vtx.co).length)
        f = j / steps * n - 0.5
        for k in range(n):
            w = max(0, 1 - abs(f - k))
            if (k == 0 and f < 0) or (k == n - 1 and f > n - 1):
                w = 1
            if w > 0:
                groups[k].add([vtx.index], w, "REPLACE")
    if tip is not None and len(mats) > 1:
        for p in o.data.polygons:
            j = min(range(len(pts)), key=lambda k: (pts[k] - p.center).length)
            p.material_index = 1 if j / steps >= tip else 0
    return o
