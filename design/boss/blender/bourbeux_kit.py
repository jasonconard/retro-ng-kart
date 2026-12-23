"""
Le Grand Bourbeux, the swamp's boss: a big glutton of a slime, yellow eyes, a wide mouth
and its pink tongue, a crown of woven reeds and cattails, a crate and stones swallowed
(seen through it). After its PixelLab portrait (src/assets/img/boss/bourbeux.png).

    /Applications/Blender.app/Contents/MacOS/Blender -b -P design/boss/blender/bourbeux_kit.py

writes src/assets/models/boss-bourbeux.glb, design/boss/bourbeux.blend and, with
PREVIEW=<file.png> in the environment, a render of it.

Conventions (as wukong_kit.py): origin at its foot's middle, Blender front = -Y, up = +Z
(glTF: +Z front, +Y up). Units: its foot's radius = 1 (bourbeux-view.ts scales it to
BODY_RADIUS px and squashes it: no skeleton, everything rides its group). Its objects, shown
or hidden by the game: Bourbeux_body (translucent), _inside, _eyes, _smile, _gape (the mouth
wide open), _crown, and furious (its last phase): _brows, _frown. Materials "bourbeux_<role>".
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)

COLORS = {
    "jelly": (0.27, 0.62, 0.16), "eye": (1.0, 0.78, 0.12), "pupil": (0.015, 0.02, 0.015),
    "glint": (1, 1, 1), "mouth": (0.02, 0.09, 0.045), "tongue": (0.93, 0.25, 0.27),
    "band": (0.42, 0.25, 0.1), "band_dark": (0.27, 0.15, 0.06), "stem": (0.16, 0.38, 0.1),
    "leaf": (0.25, 0.52, 0.13), "cattail": (0.36, 0.14, 0.05),
    # (swallowed: tinted by its jelly)
    "crate": (0.3, 0.33, 0.1), "crate_dark": (0.16, 0.21, 0.06), "stone": (0.32, 0.46, 0.27),
    "shine": (0.72, 1.0, 0.55), "brow": (0.03, 0.12, 0.05),
}
MATERIALS = {}


def material(role):
    if role not in MATERIALS:
        m = bpy.data.materials.new("bourbeux_" + role)
        m.use_nodes = True
        node = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        node.inputs["Base Color"].default_value = (*COLORS[role], 1)
        node.inputs["Roughness"].default_value = 1
        if role == "jelly":
            node.inputs["Alpha"].default_value = 0.6
        MATERIALS[role] = m
    return MATERIALS[role]


class Part:
    """An object built piece by piece, a material a piece"""

    def __init__(self, name):
        self.name, self.bm, self.roles = name, bmesh.new(), []

    def paint(self, faces, role):
        if role not in self.roles:
            self.roles.append(role)
        for f in faces:
            f.material_index = self.roles.index(role)
            f.smooth = True

    def ball(self, role, at, size, turn=None, segs=14, rings=9):
        m = Matrix.Translation(at) @ (turn or Matrix.Identity(4)) @ \
            Matrix.Diagonal((*size, 1))
        made = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=rings,
                                         radius=1, matrix=m)
        self.paint({f for v in made["verts"] for f in v.link_faces}, role)

    def box(self, role, matrix):
        made = bmesh.ops.create_cube(self.bm, size=1, matrix=matrix)
        faces = {f for v in made["verts"] for f in v.link_faces}
        self.paint(faces, role)
        for f in faces:
            f.smooth = False

    def tube(self, role, points, radii, segs=6):
        rings = []
        for k, p in enumerate(points):
            way = (points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]).normalized()
            side = way.cross(Vector((0.3, 0.9, 0.2))).normalized()
            up = way.cross(side)
            rings.append([self.bm.verts.new(p + (side * math.cos(a) + up * math.sin(a)) *
                                            radii[k])
                          for a in (s / segs * 2 * math.pi for s in range(segs))])
        faces = []
        for a, b in zip(rings, rings[1:]):
            faces += [self.bm.faces.new((a[s], a[(s + 1) % segs], b[(s + 1) % segs], b[s]))
                      for s in range(segs)]
        faces += [self.bm.faces.new(rings[0][::-1]), self.bm.faces.new(rings[-1])]
        self.paint(faces, role)

    def done(self):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        for role in self.roles:
            mesh.materials.append(material(role))
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


# ---- Its body: a drop sagging on the ground ----
PROFILE = [(0.0, 0.0), (0.7, 0.0), (1.0, 0.02), (1.07, 0.1), (1.05, 0.22), (1.01, 0.4),
           (0.96, 0.58), (0.89, 0.76), (0.78, 0.93), (0.63, 1.09), (0.44, 1.21), (0.22, 1.29),
           (0.0, 1.31)]
SEGS = 28


def radius_at(z):
    side = PROFILE[3:]
    for (r0, z0), (r1, z1) in zip(side, side[1:]):
        if z0 <= z <= z1:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return 0


def on_skin(angle, z, out=0.0):
    """A point of its skin; angle 0: its front (-Y), + to its left (+X)"""
    r = radius_at(z) + out
    return Vector((math.sin(angle) * r, -math.cos(angle) * r, z))


body = Part("Bourbeux_body")
rings = []
for k, (r, z) in enumerate(PROFILE):
    if r == 0:
        rings.append([body.bm.verts.new((0, 0, z))])
        continue
    ring = []
    for s in range(SEGS):
        a = s / SEGS * 2 * math.pi
        # (its foot spreads in lobes)
        lobe = 1 + (0.06 * math.sin(a * 5 + 0.6) + 0.03 * math.sin(a * 3)) * \
            max(0, 1 - z / 0.4)
        ring.append(body.bm.verts.new((math.cos(a) * r * lobe, math.sin(a) * r * lobe, z)))
    rings.append(ring)
faces = []
for a, b in zip(rings, rings[1:]):
    for s in range(SEGS):
        t = (s + 1) % SEGS
        if len(a) == 1:
            faces.append(body.bm.faces.new((a[0], b[t], b[s])))
        elif len(b) == 1:
            faces.append(body.bm.faces.new((a[s], a[t], b[0])))
        else:
            faces.append(body.bm.faces.new((a[s], a[t], b[t], b[s])))
body.paint(faces, "jelly")
body.done()

# ---- What it swallowed ----
inside = Part("Bourbeux_inside")
crate = Matrix.Translation((-0.62, -0.36, 0.3)) @ Matrix.Rotation(0.5, 4, "Z") @ \
    Matrix.Rotation(0.18, 4, "X")
inside.box("crate", crate @ Matrix.Diagonal((0.34, 0.34, 0.34, 1)))
for axis in range(3):
    for u in (-1, 1):
        for v in (-1, 1):
            size = [0.07, 0.07, 0.07]
            size[axis] = 0.39
            at = [u * 0.17, v * 0.17]
            at.insert(axis, 0)
            inside.box("crate_dark", crate @ Matrix.Translation(at) @
                       Matrix.Diagonal((*size, 1)))
for at, size in (((0.2, -0.72, 0.17), 0.12), ((0.66, -0.34, 0.27), 0.16), ((0.1, 0.4, 0.35), 0.17),
                 ((-0.4, 0.35, 0.22), 0.12)):
    inside.ball("stone", at, (size, size * 0.85, size * 0.7), segs=8, rings=5)
inside.done()

# ---- Its eyes ----
eyes = Part("Bourbeux_eyes")
for side, size, z in ((1, 0.215, 0.93), (-1, 0.185, 0.96)):
    at = on_skin(side * 0.44, z, -0.05)
    way = Vector((at.x, at.y, 0.25)).normalized()
    eyes.ball("eye", at, (size, size, size), segs=16, rings=10)
    look = (Vector((-side * 0.06, -1, 0.02)) + way * 0.35).normalized()
    pupil = at + look * size * 0.8
    turn = look.to_track_quat("Y", "Z").to_matrix().to_4x4()
    eyes.ball("pupil", pupil, (size * 0.5, size * 0.3, size * 0.58), turn, 12, 7)
    eyes.ball("glint", at + look * size * 1.06 + Vector((size * 0.2, 0, size * 0.26)),
              (size * 0.15,) * 3, segs=6, rings=4)
eyes.done()

# ---- Its brows, furious (its last phase) ----
brows = Part("Bourbeux_brows")
for side, size, z in ((1, 0.215, 0.93), (-1, 0.185, 0.96)):
    at = on_skin(side * 0.44, z, 0.05) + Vector((-side * 0.03, -0.04, size * 0.72))
    brows.box("brow", Matrix.Translation(at) @ Matrix.Rotation(-side * 0.5, 4, "Y") @
              Matrix.Rotation(side * 0.42, 4, "Z") @
              Matrix.Diagonal((size * 2.5, size * 1.7, size * 0.62, 1)))
brows.done()


# ---- Its mouths ----
def lips(part, role, half, top, bottom, out, columns=16, rows=4):
    """A patch of its skin: at each angle of [-half, half], between two heights"""
    grid = []
    for c in range(columns + 1):
        u = c / columns * 2 - 1
        hi, lo = top(u), bottom(u)
        grid.append([part.bm.verts.new(on_skin(u * half, lo + (hi - lo) * r / rows,
                                               out * (1 - u * u * 0.4)))
                     for r in range(rows + 1)])
    made = [part.bm.faces.new((a[r], b[r], b[r + 1], a[r + 1]))
            for a, b in zip(grid, grid[1:]) for r in range(rows)]
    part.paint(made, role)


smile = Part("Bourbeux_smile")
lips(smile, "mouth", 0.72, lambda u: 0.66 + 0.12 * u * u, lambda u: 0.42 + 0.35 * u * u, 0.03)
at = on_skin(0.1, 0.47, 0.03)
smile.ball("tongue", at, (0.2, 0.09, 0.09), segs=12, rings=7)
smile.ball("tongue", at + Vector((0.05, -0.11, -0.15)), (0.15, 0.065, 0.17),
           Matrix.Rotation(-0.25, 4, "X"), 12, 7)
smile.done()

frown = Part("Bourbeux_frown")
lips(frown, "mouth", 0.66, lambda u: 0.64 - 0.24 * u * u, lambda u: 0.47 - 0.2 * u * u, 0.03)
frown.done()

gape = Part("Bourbeux_gape")
lips(gape, "mouth", 0.86, lambda u: 0.5 + 0.27 * math.sqrt(max(0, 1 - u * u)),
     lambda u: 0.5 - 0.42 * math.sqrt(max(0, 1 - u * u)), 0.05, 20, 7)
gape.ball("tongue", on_skin(0, 0.2, 0.04), (0.33, 0.13, 0.09), segs=14, rings=7)
gape.done()

# ---- Its crown ----
crown = Part("Bourbeux_crown")
tilt = Matrix.Translation((0, 0, 1.1)) @ Matrix.Rotation(0.1, 4, "Y") @ \
    Matrix.Rotation(0.12, 4, "X")
for k in range(3):
    pts = [tilt @ Vector((math.cos(a) * (0.6 - 0.05 * k), math.sin(a) * (0.6 - 0.05 * k),
                          0.065 * k + 0.02 * math.sin(a * 6 + k * 2)))
           for a in (s / 20 * 2 * math.pi for s in range(21))]
    crown.tube("band" if k != 1 else "band_dark", pts, [0.048] * 21, 5)
for k in range(11):
    a = (k + random.uniform(-0.25, 0.25)) / 11 * 2 * math.pi
    lean = random.uniform(0.12, 0.3)
    tall = random.uniform(0.34, 0.62)
    foot = Vector((math.cos(a) * 0.55, math.sin(a) * 0.55, 0.05))
    tip = foot + Vector((math.cos(a) * lean, math.sin(a) * lean, tall))
    if k % 2 == 0:
        crown.tube("stem", [tilt @ foot, tilt @ tip], [0.022, 0.018], 5)
        way = (tip - foot).normalized()
        turn = way.to_track_quat("Z", "Y").to_matrix().to_4x4()
        crown.ball("cattail", tilt @ (tip + way * 0.06), (0.062, 0.062, 0.15), turn, 8, 6)
        crown.tube("stem", [tilt @ (tip + way * 0.18), tilt @ (tip + way * 0.28)],
                   [0.014, 0.004], 4)
    else:
        mid = (foot + tip) / 2 + Vector((0, 0, 0.05))
        end = tip + Vector((math.cos(a) * 0.14, math.sin(a) * 0.14, -0.05))
        crown.tube("leaf", [tilt @ foot, tilt @ mid, tilt @ tip, tilt @ end],
                   [0.035, 0.045, 0.028, 0.004], 4)
crown.done()

triangles = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
print("bourbeux: %d triangles" % triangles)
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "src/assets/models/boss-bourbeux.glb"),
                          export_format="GLB", export_yup=True, export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "design/boss/bourbeux.blend"))

if os.environ.get("PREVIEW"):
    scene = bpy.context.scene
    bpy.data.objects["Bourbeux_gape"].hide_render = os.environ.get("GAPE") is None
    angry = os.environ.get("ANGRY") is not None
    bpy.data.objects["Bourbeux_smile"].hide_render = angry or os.environ.get("GAPE") is not None
    bpy.data.objects["Bourbeux_frown"].hide_render = not angry
    bpy.data.objects["Bourbeux_brows"].hide_render = not angry
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.location = (1.3, -4.6, 1.9)
    cam.rotation_euler = (Vector((0, 0, 0.78)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.7, 0.3, 0.4)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[
        0].default_value = (0.35, 0.45, 0.5, 1)
    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            pass
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = 640
    scene.render.filepath = os.environ["PREVIEW"]
    bpy.ops.render.render(write_still=True)
