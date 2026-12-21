"""
The farms' animals (the `livestock` prop of hub-props.ts, farms.py's variants):
a sheep, a cow (brown, or black and white) and a pig, low-poly for the drawn
style (docs/nuit/style-reference-2026-12-20.png, the roadmap's step 3f): round
bodies of 80 faces (their faces ~20° apart, under the outlines' crease threshold:
render/outline.ts), a few sharp edges where a line helps (the pig's snout, the
cow's horns), colours per face (no texture).

Run inside Blender (e.g. through the Blender MCP), in any scene: it builds (or
builds again) its own collection "Livestock3F" only, nothing else touched:
    p = "<repo>/design/hub/blender/livestock_kit.py"
    exec(compile(open(p).read(), p, "exec"), {"__file__": p})
Then tools/hub/livestock_export.py writes src/app/engine/hub/livestock-models.ts
and saves design/hub/livestock.blend (that collection alone).

Conventions: the game's own units and axes (model units of hub-props.ts, the
prop's scale applied by the island): x across, +y the animal's front, z up, its
feet on z = 0. Objects: Livestock_sheep, Livestock_cow_brown, Livestock_cow_black,
Livestock_pig (each at x = 0: hidden but one in the game; spread along x here by
PREVIEW_SPREAD for the previews only, the export takes them back to 0). Each face's
colour: the face's palette index (the int face attribute "pal") into the object's
palette (its custom property "palette", sRGB hex), shown by the colour attribute
"Col" and a toon material.
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

COLLECTION = "Livestock3F"
PREVIEW_SPREAD = 16.0

# ---- Palettes (sRGB hex) ----
SHEEP = ["#f3efe4", "#e2dccd", "#3b3431", "#2a2422", "#fbf8ef"]
#        wool       wool shade  face/legs  hooves     wool top
COW_BROWN = ["#9a6440", "#f1e6d2", "#e9b7a6", "#3a2c26", "#e7dfcf", "#2a2220"]
#            hide       patches    muzzle     hooves     horns      eyes
COW_BLACK = ["#38343a", "#f4f1ea", "#e9b7a6", "#2a2426", "#e7dfcf", "#1c1a1c"]
PIG = ["#f4b1a8", "#e48f8c", "#d46f72", "#3a2a2a"]
#      skin       snout/ears  nostrils   eyes


def _faces_of(verts):
    faces = set()
    for v in verts:
        faces.update(v.link_faces)
    return faces


class Animal:
    """One animal's bmesh, each face tagged with its palette index"""

    def __init__(self):
        self.bm = bmesh.new()
        self.pal = self.bm.faces.layers.int.new("pal")

    def _tag(self, faces, index):
        for f in faces:
            f[self.pal] = index

    def ball(self, c, r, index, sub=2, top=None, top_from=0.55):
        """An egg of radii r (80 faces at sub=2, 20 at sub=1); its top faces `top`"""
        m = Matrix.Translation(Vector(c)) @ Matrix.Diagonal((r[0], r[1], r[2], 1))
        made = bmesh.ops.create_icosphere(
            self.bm, subdivisions=sub, radius=1.0, matrix=m
        )
        faces = _faces_of(made["verts"])
        self._tag(faces, index)
        if top is not None:
            for f in faces:
                n = (f.calc_center_median() - Vector(c))
                n = Vector((n.x / r[0], n.y / r[1], n.z / r[2])).normalized()
                if n.z > top_from:
                    f[self.pal] = top
        return faces

    def tube(self, a, b, ra, rb, sides, index, caps=False):
        """A column from a to b (its ends open unless `caps`)"""
        a, b = Vector(a), Vector(b)
        axis = b - a
        rot = Vector((0, 0, 1)).rotation_difference(axis.normalized()).to_matrix()
        m = Matrix.Translation((a + b) / 2) @ rot.to_4x4()
        made = bmesh.ops.create_cone(
            self.bm,
            cap_ends=caps,
            cap_tris=False,
            segments=sides,
            radius1=ra,
            radius2=rb,
            depth=axis.length,
            matrix=m,
        )
        faces = _faces_of(made["verts"])
        self._tag(faces, index)
        return faces

    def tri(self, a, b, c, index):
        vs = [self.bm.verts.new(p) for p in (a, b, c)]
        f = self.bm.faces.new(vs)
        f[self.pal] = index
        return f

    def quad(self, a, b, c, d, index):
        vs = [self.bm.verts.new(p) for p in (a, b, c, d)]
        f = self.bm.faces.new(vs)
        f[self.pal] = index
        return f

    def dot(self, c, r, center, size, index, lift=0.04):
        """A small flat diamond on an egg (centre c, radii r) toward `center`"""
        d = Vector(center).normalized()
        p = Vector(c) + Vector((d.x * r[0], d.y * r[1], d.z * r[2])) * (1 + lift)
        n = Vector((d.x / r[0], d.y / r[1], d.z / r[2])).normalized()
        u = n.cross(Vector((0, 0, 1)))
        if u.length < 1e-3:
            u = Vector((1, 0, 0))
        u.normalize()
        w = n.cross(u).normalized()
        s = size / 2
        self.quad(p + u * s, p + w * s * 1.2, p - u * s, p - w * s * 1.2, index)

    def legs(self, xs, ys, top, r, index, foot=None, foot_h=0.5):
        """Four legs of 6 sides, open (their tops in the body); the hooves below
        foot_h in `foot` (one more ring: 12 triangles a leg, 24 with a hoof)"""
        for x in xs:
            for y in ys:
                if foot is None:
                    self.tube((x, y, 0), (x, y, top), r, r * 0.92, 6, index)
                else:
                    self.tube((x, y, 0), (x, y, foot_h), r * 1.05, r, 6, foot)
                    self.tube((x, y, foot_h), (x, y, top), r, r * 0.92, 6, index)

    def finish(self, name, palette, x):
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces[:])
        mesh = bpy.data.meshes.new(name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        # (the colour per face corner, from the palette)
        col = mesh.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
        pal = mesh.attributes["pal"].data
        rgb = [_srgb(h) for h in palette]
        for poly in mesh.polygons:
            c = rgb[pal[poly.index].value]
            for li in poly.loop_indices:
                col.data[li].color_srgb = (*c, 1.0)
        mesh.polygons.foreach_set("use_smooth", [False] * len(mesh.polygons))
        obj = bpy.data.objects.new(name, mesh)
        obj["palette"] = palette
        obj.location.x = x
        obj.data.materials.append(_toon())
        _collection().objects.link(obj)
        return obj


def _srgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))


def _collection():
    col = bpy.data.collections.get(COLLECTION)
    if col is None:
        col = bpy.data.collections.new(COLLECTION)
        bpy.context.scene.collection.children.link(col)
    return col


def _toon():
    mat = bpy.data.materials.get("livestock_toon")
    if mat:
        return mat
    mat = bpy.data.materials.new("livestock_toon")
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    diff = nt.nodes.new("ShaderNodeBsdfDiffuse")
    s2r = nt.nodes.new("ShaderNodeShaderToRGB")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].color = (0.62, 0.58, 0.72, 1)
    ramp.color_ramp.elements[1].position = 0.18
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    mix = nt.nodes.new("ShaderNodeVectorMath")
    mix.operation = "MULTIPLY"
    emit = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(diff.outputs[0], s2r.inputs[0])
    nt.links.new(s2r.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], mix.inputs[0])
    nt.links.new(attr.outputs[0], mix.inputs[1])
    nt.links.new(mix.outputs[0], emit.inputs[0])
    nt.links.new(emit.outputs[0], out.inputs[0])
    return mat


def _clear():
    col = bpy.data.collections.get(COLLECTION)
    if col is None:
        return
    for obj in list(col.objects):
        mesh = obj.data
        bpy.data.objects.remove(obj)
        if mesh and mesh.users == 0:
            bpy.data.meshes.remove(mesh)


# ---- The animals ----


def sheep(x):
    a = Animal()
    body = (0, -0.4, 4.7)
    a.ball(body, (3.0, 4.3, 2.8), 0, top=4, top_from=0.6)
    # (the wool's puffs on the back and the rump)
    a.ball((0, -3.2, 5.6), (2.0, 1.6, 1.7), 1, sub=1)
    # (the head, dark, its wool cap)
    head = (0, 4.3, 5.5)
    a.ball(head, (1.25, 1.7, 1.35), 2, sub=1)
    a.ball((0, 3.6, 6.7), (1.3, 1.1, 0.8), 0, sub=1)
    for s in (-1, 1):
        # (the ears out sideways)
        a.tri((s * 0.9, 4.0, 6.2), (s * 0.9, 4.6, 6.0), (s * 2.3, 4.0, 5.7), 2)
    # (their tops well into the wool: no daylight between legs and body)
    a.legs((-1.4, 1.4), (-2.6, 2.1), 4.2, 0.45, 2, foot=3)
    return a.finish("Livestock_sheep", SHEEP, x)


def cow(x, palette, name, patches):
    a = Animal()
    body = (0, -0.6, 5.5)
    br = (2.8, 5.0, 2.7)
    faces = a.ball(body, br, 0)
    # (the patches: a few faces of the hide in the other colour)
    for f in faces:
        p = f.calc_center_median()
        if math.sin(p.x * 1.1 + p.y * 0.8 + 0.6) * math.cos(p.y * 0.7 - p.z * 1.3) > patches:
            f[a.pal] = 1
    head = (0, 5.2, 6.7)
    hr = (1.65, 2.0, 1.7)
    a.ball(head, hr, 0)
    # (the light muzzle, the white blaze)
    a.ball((0, 7.0, 6.0), (1.4, 1.0, 1.05), 2, sub=1)
    a.dot(head, hr, (0, 0.7, 0.75), 1.1, 1)
    for s in (-1, 1):
        a.dot(head, hr, (s * 0.55, 0.65, 0.35), 0.42, 5)
        # (the short horns, up and out: their 4 sides a line each, wanted)
        a.tube((s * 0.9, 5.0, 7.9), (s * 1.8, 5.1, 8.8), 0.32, 0.06, 4, 4, caps=False)
        # (the ears under them)
        a.tri((s * 1.2, 4.8, 7.2), (s * 1.3, 5.5, 7.2), (s * 2.6, 4.9, 6.8), 0)
    # (the tail down the rump, its tuft)
    a.quad((-0.15, -5.85, 6.6), (0.15, -5.85, 6.6), (0.12, -6.1, 3.6), (-0.12, -6.1, 3.6), 0)
    a.tri((0, -6.05, 3.9), (-0.45, -6.15, 2.8), (0.45, -6.15, 2.8), 3)
    # (their tops well into the belly: no daylight between legs and body)
    a.legs((-1.3, 1.3), (-3.0, 2.1), 5.0, 0.68, 3)
    return a.finish(name, palette, x)


def pig(x):
    a = Animal()
    body = (0, -0.4, 4.3)
    br = (2.9, 4.6, 2.8)
    a.ball(body, br, 0)
    head = (0, 4.0, 4.9)
    hr = (2.1, 1.9, 2.0)
    a.ball(head, hr, 0)
    # (the flat snout: a short disc, its rim a line)
    a.tube((0, 5.6, 4.5), (0, 6.75, 4.4), 1.0, 0.95, 8, 1, caps=True)
    for s in (-1, 1):
        a.quad(
            (s * 0.2, 6.78, 4.25), (s * 0.55, 6.78, 4.25),
            (s * 0.55, 6.78, 4.65), (s * 0.2, 6.78, 4.65), 2,
        )
        a.dot(head, hr, (s * 0.5, 0.7, 0.45), 0.4, 3)
        # (the ears flopping forward over the eyes)
        a.tri((s * 0.5, 4.3, 6.75), (s * 1.75, 3.6, 6.55), (s * 1.7, 5.6, 5.6), 1)
    # (the corkscrew tail: three little turns)
    t = [(0, -4.9, 4.9), (0.6, -5.5, 5.3), (0.0, -5.95, 5.7), (-0.6, -5.5, 6.1), (0.05, -5.2, 6.5)]
    for k in range(len(t) - 2):
        a.tri(t[k], t[k + 1], t[k + 2], 1)
    # (their tops well into the belly: no daylight between legs and body)
    a.legs((-1.5, 1.5), (-2.6, 2.0), 4.3, 0.6, 0)
    return a.finish("Livestock_pig", PIG, x)


def build():
    _clear()
    objs = [
        sheep(-1.5 * PREVIEW_SPREAD),
        cow(-0.5 * PREVIEW_SPREAD, COW_BROWN, "Livestock_cow_brown", 0.55),
        cow(0.5 * PREVIEW_SPREAD, COW_BLACK, "Livestock_cow_black", 0.2),
        pig(1.5 * PREVIEW_SPREAD),
    ]
    for o in objs:
        print(o.name, len(o.data.polygons), "triangles", [round(v, 2) for v in o.dimensions])
    return objs


build()
