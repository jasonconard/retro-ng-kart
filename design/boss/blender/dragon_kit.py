"""
Le Dragon azur, the sandstone pillars' boss: a long eastern dragon, blue scales, cream
belly, white and teal mane, golden antlers and whiskers, a glowing pearl under its chin.
After its PixelLab portrait (src/assets/img/boss/dragon-azur.png).

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/boss/blender/dragon_kit.py

writes src/assets/models/boss-dragon-azur.glb, design/boss/dragon-azur.blend and, with
PREVIEW=<file.png> in the environment, a render of it (its head on a few of its segments).

Conventions (as bourbeux_kit.py): Blender front = -Y, up = +Z (glTF: +Z front, +Y up). No
skeleton: azure-dragon-view.ts lays its body (Dragon_segment, one instanced ring along a
curve) and moves the pieces, each at its own pivot:
  Dragon_head (its neck's end at the origin), Dragon_jaw (its hinge), Dragon_mane,
  Dragon_whisker (one, mirrored by the game), Dragon_pearl, Dragon_segment (radius 1, 1.1
  long, along Y), Dragon_leg (its shoulder at the origin), Dragon_tail (its tuft),
  Dragon_back (a slab of its back, 6 wide, 2 long, for the last phase).
Materials "dragon_<role>".
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))
random.seed(12)
bpy.ops.wm.read_factory_settings(use_empty=True)

COLORS = {
    "scale": (0.03, 0.16, 0.62), "scale_light": (0.07, 0.36, 0.84), "scale_dark": (0.02, 0.1, 0.4),
    "belly": (0.96, 0.84, 0.56), "mane": (0.9, 0.97, 1.0), "mane_teal": (0.08, 0.66, 0.68),
    "gold": (1.0, 0.62, 0.1), "eye": (1.0, 0.66, 0.06), "pupil": (0.03, 0.01, 0.01),
    "white": (1, 1, 0.94), "mouth": (0.32, 0.02, 0.05), "tongue": (0.9, 0.2, 0.26),
    "claw": (0.95, 0.9, 0.78), "pearl": (1.0, 0.86, 0.42),
}
MATERIALS = {}


def material(role):
    if role not in MATERIALS:
        m = bpy.data.materials.new("dragon_" + role)
        m.use_nodes = True
        node = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        node.inputs["Base Color"].default_value = (*COLORS[role], 1)
        node.inputs["Roughness"].default_value = 1
        MATERIALS[role] = m
    return MATERIALS[role]


class Part:
    """An object built piece by piece, a material a piece"""

    def __init__(self, name):
        self.name, self.bm, self.roles = name, bmesh.new(), []

    def paint(self, faces, role, smooth=True):
        if role not in self.roles:
            self.roles.append(role)
        for f in faces:
            f.material_index = self.roles.index(role)
            f.smooth = smooth

    def ball(self, role, at, size, turn=None, segs=14, rings=9):
        m = Matrix.Translation(at) @ (turn or Matrix.Identity(4)) @ Matrix.Diagonal((*size, 1))
        made = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=rings,
                                         radius=1, matrix=m)
        self.paint({f for v in made["verts"] for f in v.link_faces}, role)

    def tube(self, role, points, radii, segs=6, flat=1.0, smooth=True):
        """Along `points`; `flat`: its height for its width (a lock of hair)"""
        points = [Vector(p) for p in points]
        rings = []
        for k, p in enumerate(points):
            way = (points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]).normalized()
            side = way.cross(Vector((0.05, 0.1, 1))).normalized()
            up = side.cross(way)
            rings.append([self.bm.verts.new(p + side * math.cos(a) * radii[k]
                                            + up * math.sin(a) * radii[k] * flat)
                          for a in (s / segs * 2 * math.pi for s in range(segs))])
        faces = []
        for a, b in zip(rings, rings[1:]):
            faces += [self.bm.faces.new((a[s], a[(s + 1) % segs], b[(s + 1) % segs], b[s]))
                      for s in range(segs)]
        faces += [self.bm.faces.new(rings[0][::-1]), self.bm.faces.new(rings[-1])]
        self.paint(faces, role, smooth)

    def loft(self, sections, role_of, segs=16):
        """Rounded sections along Y: (y, z, half width, half height, squareness)"""
        rings = []
        for y, z, w, h, sq in sections:
            ring = []
            for s in range(segs):
                a = (s + .5) / segs * 2 * math.pi
                c, d = math.cos(a), math.sin(a)
                e = 1 - sq * .5
                ring.append(self.bm.verts.new((
                    math.copysign(abs(c) ** e, c) * w, y, z + math.copysign(abs(d) ** e, d) * h)))
            rings.append(ring)
        for k, (a, b) in enumerate(zip(rings, rings[1:])):
            for s in range(segs):
                f = self.bm.faces.new((a[s], a[(s + 1) % segs], b[(s + 1) % segs], b[s]))
                self.paint([f], role_of(k, (s + 1) / segs * 2 * math.pi))
        self.paint([self.bm.faces.new(rings[0][::-1]), self.bm.faces.new(rings[-1])],
                   role_of(0, math.pi / 2))

    def scale(self, role, at, wide, long, turn, thick=.1):
        """A pointed scale lying on the skin, its tip toward +Y before `turn`"""
        flat = [(-.5, 0), (-.42, .55), (0, 1), (.42, .55), (.5, 0)]
        m = Matrix.Translation(at) @ turn
        top = [self.bm.verts.new(m @ Vector((x * wide, y * long, thick * (1 - .4 * y))))
               for x, y in flat]
        low = [self.bm.verts.new(m @ Vector((x * wide, y * long, -thick))) for x, y in flat]
        faces = [self.bm.faces.new(top[::-1])]
        for k in range(4):
            faces.append(self.bm.faces.new((top[k], top[k + 1], low[k + 1], low[k])))
        self.paint(faces, role, False)

    def done(self):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        for role in self.roles:
            mesh.materials.append(material(role))
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def rot(x=0.0, y=0.0, z=0.0):
    return Matrix.Rotation(z, 4, "Z") @ Matrix.Rotation(y, 4, "Y") @ Matrix.Rotation(x, 4, "X")


# ---- Its head (the neck joins at the origin; its nose 3 ahead) ----
head = Part("Dragon_head")
SKULL = [(.35, .05, .72, .78, .1), (-.25, .16, .98, .9, .2), (-.85, .2, 1.02, .86, .35),
         (-1.35, .1, .82, .62, .4), (-1.85, .02, .66, .46, .4), (-2.45, .0, .64, .42, .35),
         (-2.85, -.02, .5, .33, .2)]
head.loft(SKULL, lambda k, a: "scale" if a < math.pi or k < 1 else "scale_light")
# (its nose: a round bulge, two nostrils ringed)
head.ball("scale_light", (0, -2.72, .22), (.5, .32, .26))
for s in (-1, 1):
    head.ball("scale", (s * .34, -2.86, .24), (.2, .2, .18), segs=10, rings=7)
    head.ball("pupil", (s * .37, -3.03, .25), (.07, .05, .07), segs=8, rings=5)
    # (its eyes under a heavy golden brow)
    head.ball("white", (s * .66, -1.22, .56), (.27, .24, .24))
    head.ball("eye", (s * .7, -1.33, .57), (.2, .18, .19))
    head.ball("pupil", (s * .73, -1.485, .58), (.05, .05, .14), segs=8, rings=7)
    head.tube("gold", [(s * .2, -1.62, .58), (s * .58, -1.52, .74), (s * 1.0, -1.12, .86),
                       (s * 1.2, -.6, .82)], [.07, .15, .13, .03], 6, .7)
    # (its cheeks' fins, its ears)
    for k, (dz, long) in enumerate(((.25, 1.0), (-.12, .85), (-.45, .6))):
        head.tube("mane_teal" if k % 2 else "scale_light",
                  [(s * .9, -.75, dz), (s * (1.15 + .12 * long), -.3, dz + .1),
                   (s * (1.2 + .3 * long), -.3 + .8 * long, dz + .25)], [.2, .19, .02], 6, .35)
    # (its upper fangs)
    head.tube("claw", [(s * .43, -2.62, -.24), (s * .46, -2.66, -.52), (s * .42, -2.6, -.78)],
              [.09, .065, .01], 6)
    for k in range(4):
        head.tube("claw", [(s * (.58 + .02 * k), -2.25 + .28 * k, -.3),
                           (s * (.58 + .02 * k), -2.25 + .28 * k, -.52)], [.06, .01], 5)
    # (its antlers, branching back)
    beam = [(s * .42, -.62, .9), (s * .6, -.35, 1.42), (s * .85, .1, 1.9), (s * .95, .75, 2.25),
            (s * .9, 1.4, 2.65)]
    head.tube("gold", beam, [.15, .13, .11, .08, .015], 7)
    head.tube("gold", [(s * .6, -.35, 1.42), (s * .68, -.62, 1.85), (s * .72, -.6, 2.15)],
              [.1, .07, .01], 6)
    head.tube("gold", [(s * .85, .1, 1.9), (s * 1.2, .05, 2.3), (s * 1.32, .25, 2.7)],
              [.09, .06, .01], 6)
# (the scales down its brow and its nose)
for k, y in enumerate((-2.3, -1.95, -1.6, -1.25, -.9, -.5)):
    z = (.46, .5, .56, .72, .98, 1.06)[k]
    for u in (-.5, .5) if k % 2 else (-1, 0, 1):
        wide = .34 + .05 * k
        head.scale("scale_light" if k % 2 else "scale", (u * wide * 1.15, y, z - .09 * abs(u)),
                   wide, .5, Matrix.Rotation(u * .3, 4, "Y") @ rot((.12, .15, .35, .6, .3, .0)[k]), .07)
head.done()

jaw = Part("Dragon_jaw")
jaw.loft([(.2, -.02, .74, .24, .3), (-.5, -.06, .72, .24, .4), (-1.2, -.04, .56, .2, .4),
          (-1.75, .02, .42, .16, .2)],
         lambda k, a: "mouth" if a < math.pi else "belly")
jaw.ball("tongue", (0, -.95, .17), (.27, .75, .09), rot(-.08))
for s in (-1, 1):
    jaw.tube("claw", [(s * .36, -1.62, .1), (s * .38, -1.66, .36), (s * .35, -1.6, .56)],
             [.08, .055, .01], 6)
    for k in range(3):
        jaw.tube("claw", [(s * (.47 + .04 * k), -1.3 + .32 * k, .1),
                          (s * (.47 + .04 * k), -1.3 + .32 * k, .28)], [.055, .01], 5)
# (its beard)
for k in range(5):
    u = (k - 2) / 2
    jaw.tube("mane" if k % 2 == 0 else "mane_teal",
             [(u * .28, -1.55, -.1), (u * .4, -1.5, -.5), (u * .5, -1.2 + .1 * abs(u), -.95)],
             [.13, .11, .01], 6, .6)
jaw.done()

# ---- Its mane: locks blown back, in three rows ----
mane = Part("Dragon_mane")
for row, (count, y0, out, long) in enumerate(((9, -.45, .92, 1.5), (11, .0, .95, 1.9),
                                              (9, .4, .8, 2.1))):
    for k in range(count):
        a = math.pi * (-.18 + 1.36 * k / (count - 1))
        c, d = math.cos(a), math.sin(a)
        grow = long * random.uniform(.85, 1.15)
        wave = random.uniform(-.12, .12)
        p = [(c * out, y0, .12 + d * out * .95),
             (c * (out + .32) + wave, y0 + grow * .35, .12 + d * (out + .34)),
             (c * (out + .36) - wave, y0 + grow * .72, .12 + d * (out + .3)),
             (c * (out + .62), y0 + grow, .2 + d * (out + .55))]
        mane.tube("mane_teal" if (k + row) % 3 == 1 else "mane", p, [.2, .24, .16, .01], 6, .45)
mane.done()

whisker = Part("Dragon_whisker")
pts = [(0, 0, 0), (.45, -.3, .12), (1.0, -.25, .32), (1.55, .15, .36), (1.95, .8, .15),
       (2.3, 1.5, .12), (2.75, 2.05, .4)]
whisker.tube("gold", pts, [.09, .085, .075, .065, .05, .035, .005], 6)
whisker.done()

pearl = Part("Dragon_pearl")
pearl.ball("pearl", (0, 0, 0), (1, 1, 1), segs=20, rings=12)
pearl.done()

# ---- A ring of its body, radius 1, from -Y to +Y ----
seg = Part("Dragon_segment")
seg.loft([(-.62, 0, .97, .95, 0), (0, 0, 1.0, .98, 0), (.62, 0, .97, .95, 0)],
         lambda k, a: "belly" if math.pi * 1.25 < a < math.pi * 1.77 else "scale", 14)
# (its scales: two rows on each side, overlapping toward the tail)
for row, y in enumerate((-.5, .08)):
    for k in range(6):
        a = math.radians(28 + (k + .5 * row) * 24)
        if a > math.radians(156):
            continue
        for_tip = Matrix.Rotation(math.pi / 2 - a, 4, "Y") @ rot(-.16)
        seg.scale("scale_light" if (k + row) % 2 else "scale", (math.cos(a) * 1.0, y, math.sin(a) * .98),
                  .5, .72, for_tip, .06)
# (its crest)
seg.tube("mane_teal", [(0, -.32, .9), (0, .02, 1.42), (0, .5, 1.72)], [.17, .13, .01], 5, 2.2)
# (its belly's plates)
for y in (-.3, .3):
    seg.tube("belly", [(-.62, y, -.72), (0, y, -1.02), (.62, y, -.72)], [.09, .13, .09], 5)
seg.done()

# ---- A leg: shoulder, forearm, four golden claws ----
leg = Part("Dragon_leg")
leg.tube("scale", [(0, 0, 0), (.45, -.15, -.45), (.72, -.05, -.95), (.7, -.55, -1.35)],
         [.42, .36, .25, .2], 9)
leg.tube("mane", [(.72, .0, -.9), (.85, .4, -.75), (.95, .85, -.45)], [.2, .16, .01], 6, .5)
for k, a in enumerate((-.7, -.23, .23, .7)):
    way = Vector((math.sin(a), -math.cos(a), 0))
    at = Vector((.7, -.6, -1.38))
    leg.tube("scale_light", [at, at + way * .3 + Vector((0, 0, .08)), at + way * .52],
             [.12, .11, .09], 6)
    leg.tube("gold", [at + way * .5, at + way * .7 + Vector((0, 0, -.04)),
                      at + way * .86 + Vector((0, 0, -.22))], [.085, .06, .005], 5)
leg.done()

# ---- Its tail's tuft: a flame of white and teal locks ----
tail = Part("Dragon_tail")
tail.loft([(-.5, 0, .62, .6, 0), (.2, 0, .45, .44, 0), (.7, 0, .25, .25, 0)],
          lambda k, a: "scale", 10)
for k in range(11):
    a = k / 11 * 2 * math.pi
    long = 2.6 + .7 * math.cos(k * 2.3)
    c, d = math.cos(a), math.sin(a)
    tail.tube("mane" if k % 3 else "mane_teal",
              [(c * .3, .2, d * .3), (c * .85, .2 + long * .35, d * .75),
               (c * .7, .2 + long * .7, d * .62), (c * .12, .2 + long, d * .12)],
              [.2, .34, .22, .01], 6, .6)
tail.done()

# ---- Its back, a slab seen from the rails of the last phase: 6 wide, 2 long ----
back = Part("Dragon_back")
ARC, WIDE = 14, 3.4
def skin(u):
    """u: -1 (its left flank) .. 1; the top flat for the rails, then rolling down"""
    a = abs(u)
    z = -.02 * a - 2.6 * max(0, a - .62) ** 1.6 * 2.2
    return Vector((u * WIDE, 0, z))
rows = [[back.bm.verts.new(skin(-1 + 2 * k / ARC) + Vector((0, y, 0))) for k in range(ARC + 1)]
        for y in (-1, 1)]
for k in range(ARC):
    f = back.bm.faces.new((rows[0][k], rows[0][k + 1], rows[1][k + 1], rows[1][k]))
    back.paint([f], "scale_dark", False)
for row in range(3):
    for k in range(13):
        u = (k - 6 + (.5 if row % 2 else 0)) / 6.4
        if abs(u) > .97:
            continue
        p = skin(u)
        slope = math.atan2(skin(min(1, u + .05)).z - skin(max(-1, u - .05)).z,
                           skin(min(1, u + .05)).x - skin(max(-1, u - .05)).x)
        # (their tips toward the tail: the kart comes from there)
        back.scale("scale_light" if (k * 2 + row) % 3 == 0 else "scale",
                   (p.x, .72 - row * .667, p.z + .02), .58, -.86,
                   Matrix.Rotation(-slope, 4, "Y") @ rot(.08), .05)
# (two crests along the rails' sides)
for s in (-1, 1):
    for y in (-.5, .5):
        p = skin(s * .78)
        back.tube("mane_teal", [(p.x, y + .3, p.z), (p.x + s * .12, y - .02, p.z + .5),
                                (p.x + s * .2, y - .4, p.z + .8)], [.2, .14, .01], 5, 1.8)
back.done()

triangles = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects}
print("dragon triangles:", triangles, sum(triangles.values()))
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "src/assets/models/boss-dragon-azur.glb"),
                          export_format="GLB", export_yup=True, export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "design/boss/dragon-azur.blend"))

if os.environ.get("PREVIEW"):
    scene = bpy.context.scene
    get = bpy.data.objects.get

    def copy(name, matrix):
        o = get(name).copy()
        scene.collection.objects.link(o)
        o.matrix_world = matrix
        return o

    get("Dragon_jaw").matrix_world = Matrix.Translation((0, -.75, -.4)) @ rot(.42)
    get("Dragon_pearl").matrix_world = Matrix.Translation((0, -.55, -1.5)) @ Matrix.Scale(.5, 4)
    get("Dragon_whisker").matrix_world = Matrix.Translation((.42, -2.7, .1))
    copy("Dragon_whisker", Matrix.Translation((-.42, -2.7, .1)) @ Matrix.Diagonal((-1, 1, 1, 1)))
    at, way = Vector((0, .7, 0)), 0
    for k in range(18):
        pitch = -.35 + .5 * math.sin(k * .55)
        yaw = .6 * math.sin(k * .38)
        m = Matrix.Translation(at) @ rot(pitch, 0, yaw)
        copy("Dragon_segment", m @ Matrix.Scale(1.0 - .02 * k, 4))
        if k in (3, 12):
            copy("Dragon_leg", m @ Matrix.Translation((.7, 0, -.4)))
            copy("Dragon_leg", m @ Matrix.Translation((-.7, 0, -.4)) @ Matrix.Diagonal((-1, 1, 1, 1)))
        at = at + (m.to_3x3() @ Vector((0, 1.08, 0)))
    get("Dragon_tail").matrix_world = Matrix.Translation(at) @ rot(pitch, 0, yaw)
    get("Dragon_segment").hide_render = get("Dragon_leg").hide_render = True
    for k in range(3):
        copy("Dragon_back", Matrix.Translation((8.5, 1 + 2 * k, -3)))
    get("Dragon_back").hide_render = True
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.location = (4.5, -9.5, 2.6)
    look = Vector((1.6, .5, .2))
    if os.environ.get("CLOSE"):
        cam.location, look = (2.2, -7.2, 1.2), Vector((0, -.6, .4))
    cam.rotation_euler = (look - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.7, 0.3, 0.4)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[
        0].default_value = (0.45, 0.6, 0.75, 1)
    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            pass
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 720, 560
    scene.render.filepath = os.environ["PREVIEW"]
    bpy.ops.render.render(write_still=True)
