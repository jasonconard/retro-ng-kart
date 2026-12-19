"""
Wukong, the Monkey King boss (an original toon take on the Journey to the West
hero): golden fur, a light heart-shaped face, a gold circlet, a red and gold
tunic, a cream scarf, a long tail, a red staff with gold ends, and his cloud.

Run inside Blender (e.g. through the Blender MCP), in an EMPTY scene:
    p = "<repo>/design/boss/blender/wukong_kit.py"
    exec(compile(open(p).read(), p, "exec"), {"__file__": p})
It builds everything, then (EXPORT = True, the default) writes
    src/assets/models/boss-wukong.glb        Wukong + staff + faces + rig + actions
    src/assets/models/boss-wukong-far.glb    the same, ~1/3 of the triangles
    src/assets/models/boss-wukong-cloud.glb  the cloud (origin = where he stands)
    src/assets/models/boss-wukong-cloud-far.glb
and saves design/boss/wukong.blend. PREVIEWS = True also renders the PNGs of
docs/boss-wukong/ (blender-*.png).

Conventions (as the pilots, see design/vehicles/blender/pilot_kit.py, whose
helpers are reused): metres, origin between the feet, Blender front = -Y, up = +Z
(glTF: +Z front, +Y up); game (x, y, z) -> Blender (x, -z, y). ~5 m tall.
Meshes (all skinned to "Wukong_rig"):
  Wukong              body, head, armour, scarf, tail
  Wukong_staff        the staff, on the bone m_staff (child of hand.R)
  Wukong_staff_back   the same staff stowed on his back, diagonal, on the bone
                      m_staff_back (child of chest); hidden by default.
                      HAND <-> BACK: the game shows exactly one of the two:
                      Wukong_staff_back (and hides Wukong_staff) while
                      `levitate` plays, Wukong_staff for every other action.
                      Two rigid meshes + a visibility toggle (like the faces):
                      it survives the glTF export as is (an animated Child Of
                      constraint would not), and only one is drawn at a time.
  Wukong_face_calm    eyes, brows, mouth: calm (visible by default)
  Wukong_face_fierce  phase 3: squinting red-gold eyes, frowning brows, fangs
                      (hidden in Blender; the game shows one face or the other)
  *_far               the far versions (in boss-wukong-far.glb)
Materials "wukong_<role>" (fur, fur_dark, face, armor_red, armor_gold, cloth,
cloth_dark, staff, staff_gold, eye, eye_white, eye_iris, eye_fierce,
eye_fierce_gold, mouth, cloud, cloud_gold): toon nodes in Blender, plain albedo in
the glb (the ramp's lit step), the game makes them MeshToonMaterial.
Bones: root (at the feet, moves everything), pelvis, spine, chest, neck, head,
upperarm/forearm/hand.L/R, thigh/shin/foot.L/R, tail_1..4, scarf_1..3, m_staff,
m_staff_back.
Actions: idle_cloud, surf_cloud, perch, staff_ready, staff_swing, cast, levitate, hit, defeat.
  surf_cloud   riding the moving cloud as a surf / skate board: hips turned a quarter
               to his right, feet one before the other along his way (-Y), knees
               bent, face ahead, arms out (staff flat across as a balance pole),
               tail and scarf streaming behind; a 2 s roll / pitch loop. The game
               plays it while he moves on his cloud (crossfaded with idle_cloud)
               and turns him to his true way (and leans him into the turns)
  staff_swing  READY (overhead) -> wind-up out to his right (f5) -> a flat sweep
               at waist height across his front, his right to his left (f7-f11,
               the staff slides to its end in his hand) -> follow-through (f15)
               -> back to READY (f32)
  levitate     the super-hero hover (fists, one raised), staff on his back; the
               hands are scaled into fists (hand.* scale keys, levitate only)
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
KIT = os.path.join(REPO, "design", "vehicles", "blender", "pilot_kit.py")
exec(compile(open(KIT).read(), KIT, "exec"), globals())

EXPORT = globals().get("EXPORT", True)
PREVIEWS = globals().get("PREVIEWS", True)
MODELS = os.path.join(REPO, "src", "assets", "models")
DOCS = os.path.join(REPO, "docs", "boss-wukong")
BLEND = os.path.join(REPO, "design", "boss", "wukong.blend")
FAR = 0.33  # the far models' share of the triangles

ID, NAME = "wukong", "Wukong"

# ------------------------------------------------------------ materials --
M = palette(ID, {
    "fur": "#dca246", "fur_dark": "#a8642a", "face": "#f8dfb8",
    "armor_red": "#c42a2a", "armor_gold": "#f2b630", "cloth": "#f5ead0", "cloth_dark": "#5b2a24",
    "staff": "#b81d24", "staff_gold": "#f5c03a",
    "eye": "#24140c", "eye_white": "#ffffff", "eye_iris": "#c8861c",
    "eye_fierce": "#e3261c", "eye_fierce_gold": "#ffd23a", "mouth": "#5a1a16",
}, metals=("armor_gold", "staff_gold"))
M["cloud"] = toon("wukong_cloud", "#fff4dc", shade=0.8)
M["cloud_gold"] = toon("wukong_cloud_gold", "#f2c14e", metal=True)

# ------------------------------------------------------------- helpers --
Z = Vector((0, 0, 1))


def V3(*a):
    return Vector(a)


def along(name, build, mat, col, a, b, bone=None):
    """A part built along +Z (cylinder, cone) placed from a to b"""
    a, b = Vector(a), Vector(b)
    o = mesh_obj(name, build, mat, col, loc=(a + b) / 2)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Z.rotation_difference((b - a).normalized())
    if bone:
        o["bone"] = bone
    return o


def cone_to(name, base, d, r, length, mat, col, bone, seg=8):
    base, d = Vector(base), Vector(d).normalized()
    return along(name, cyl(r, 0.0, length, seg), mat, col, base, base + d * length, bone)


def part(name, build, mat, col, loc, bone, rot=(0, 0, 0), scale=(1, 1, 1)):
    o = mesh_obj(name, build, mat, col, loc=loc, rot=rot, scale=scale)
    o["bone"] = bone
    return o


def weight_all(o, groups):
    """groups: {bone: weight function (Blender co) or a number}"""
    for bn, w in groups.items():
        vg = o.vertex_groups.get(bn) or o.vertex_groups.new(name=bn)
        for v in o.data.vertices:
            x = w(v.co) if callable(w) else w
            if x > 1e-3:
                vg.add([v.index], x, "REPLACE")


def freeze(o):
    select([o], o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def join_parts(parts, name):
    """Applies, makes the "bone"-tagged parts rigid, joins into one mesh `name`"""
    bpy.context.view_layer.update()  # fresh matrix_world (join_into reads it)
    for o in parts:
        apply_all(o)
        if "bone" in o:
            rigid(o, o["bone"])
    tgt = parts[0]
    if len(parts) > 1:
        join_into(parts[1:], tgt)
    tgt.name = tgt.data.name = name
    freeze(tgt)
    return tgt


def skin_rigid(o, rig):
    o.parent = rig
    md = o.modifiers.new("Armature", "ARMATURE")
    md.object = rig
    return o


# ======================================================== the character --
HC = V3(0, -0.05, 4.15)  # head centre
HR = 0.62                # head radius


def head_deform(co):
    x, y, z = co
    f = -y / HR
    co.z *= 1.08
    if y > 0:
        co.y *= 0.93
    if z < 0:
        k = -z / HR
        co.x *= 1 + 0.06 * k
        co.y -= 0.02 * HR * k * max(f, 0)


def heart(u, v):
    """The light face mask, on the unit sphere's front (u = x, v = z)"""
    if (u - 0.27) ** 2 + (v - 0.16) ** 2 < 0.29 ** 2 or (u + 0.27) ** 2 + (v - 0.16) ** 2 < 0.29 ** 2:
        return True
    return -0.66 < v < 0.16 and abs(u) < 0.56 * ((v + 0.66) / 0.82) ** 0.8


def build_body(col):
    V = {
        "pelvis": (V3(0, 0.02, 1.95), 0.42, 0.36),
        "belly": (V3(0, 0.0, 2.35), 0.45, 0.38),
        "chest": (V3(0, -0.02, 2.8), 0.52, 0.4),
        "upchest": (V3(0, 0.0, 3.15), 0.45, 0.34),
        "neck": (V3(0, 0.0, 3.4), 0.21, 0.21),
        "neck2": (V3(0, -0.02, 3.6), 0.19, 0.19),
    }
    E = [("pelvis", "belly"), ("belly", "chest"), ("chest", "upchest"), ("upchest", "neck"), ("neck", "neck2")]
    for s, n in ((1, "L"), (-1, "R")):
        X = lambda x, y, z: V3(s * x, y, z)
        V.update({
            "hip" + n: (X(0.32, 0.0, 1.85), 0.26, 0.26),
            "thigh" + n: (X(0.36, -0.03, 1.42), 0.24, 0.24),
            "knee" + n: (X(0.4, -0.08, 1.0), 0.18, 0.18),
            "calf" + n: (X(0.41, 0.0, 0.62), 0.19, 0.19),
            "ankle" + n: (X(0.42, 0.02, 0.28), 0.13, 0.13),
            "heel" + n: (X(0.42, 0.08, 0.12), 0.15, 0.13),
            "toe" + n: (X(0.44, -0.38, 0.08), 0.17, 0.1),
            "clav" + n: (X(0.38, 0.0, 3.15), 0.3, 0.26),
            "shoulder" + n: (X(0.72, 0.0, 3.1), 0.22, 0.22),
            "elbow" + n: (X(1.1, 0.0, 2.55), 0.16, 0.16),
            "farm" + n: (X(1.28, -0.02, 2.25), 0.17, 0.17),
            "wrist" + n: (X(1.45, -0.04, 1.98), 0.13, 0.13),
            "hand" + n: (X(1.52, -0.06, 1.82), 0.17, 0.13),
            "fing" + n: (X(1.58, -0.08, 1.62), 0.13, 0.1),
            "thumb" + n: (X(1.43, -0.2, 1.86), 0.07, 0.07),
        })
        E += [("pelvis", "hip" + n), ("hip" + n, "thigh" + n), ("thigh" + n, "knee" + n), ("knee" + n, "calf" + n),
              ("calf" + n, "ankle" + n), ("ankle" + n, "heel" + n), ("heel" + n, "toe" + n),
              ("upchest", "clav" + n), ("clav" + n, "shoulder" + n), ("shoulder" + n, "elbow" + n),
              ("elbow" + n, "farm" + n), ("farm" + n, "wrist" + n), ("wrist" + n, "hand" + n),
              ("hand" + n, "fing" + n), ("hand" + n, "thumb" + n)]
    body = skin_body(NAME, V, E, col, sub=2, decimate=0.32)
    cuts(body, xs=(-1.4, -0.62, 0.62, 1.4), ys=(0.42, 1.72, 3.38))

    def zone(x, y, z):  # game coords from paint(): y up, z forward
        ax = abs(x)
        if ax > 1.4:
            return "face"  # palms and fingers
        if 1.72 < y < 3.38 and ax < 0.62:
            return "armor_red"  # the tunic
        if 0.42 < y < 1.72 and ax < 0.62:
            return "cloth_dark"  # trousers
        return "fur"
    paint(body, {k: M[k] for k in ("fur", "face", "armor_red", "cloth_dark")}, zone)
    return body


def build_head(col):
    parts = []
    head = mesh_obj("head", lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=13, radius=HR), M["fur"], col, loc=HC)
    for v in head.data.vertices:
        head_deform(v.co)
    head["bone"] = "head"
    parts.append(head)

    # the heart-shaped light face, a shell just over the head
    def mask(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=30, radius=HR)
        kill = []
        for f in bm.faces:
            d = f.calc_center_median().normalized()
            if not (d.y < -0.15 and heart(d.x, d.z)):
                kill.append(f)
        bmesh.ops.delete(bm, geom=kill, context="FACES")
        for v in bm.verts:
            head_deform(v.co)
            v.co *= 1.025
    parts.append(part("mask", mask, M["face"], col, HC, "head"))
    # muzzle, nose
    parts.append(part("muzzle", sphere(0.3, 16, 11), M["face"], col, HC + V3(0, -0.47, -0.22), "head", scale=(1.0, 0.72, 0.68)))
    parts.append(part("nose", sphere(0.05, 8, 6), M["eye"], col, HC + V3(0, -0.68, -0.12), "head", scale=(1.5, 0.6, 0.8)))
    # ears: round, the inside light
    for s in (1, -1):
        parts.append(part("ear", sphere(0.19, 10, 8), M["fur"], col, HC + V3(s * 0.64, 0.04, 0.0), "head", rot=(0, 0, -s * 0.35), scale=(0.4, 0.85, 1.0)))
        parts.append(part("earin", sphere(0.13, 10, 8), M["face"], col, HC + V3(s * 0.68, -0.02, 0.0), "head", rot=(0, 0, -s * 0.35), scale=(0.3, 0.8, 0.95)))
        # spiky cheek fur
        for k, (dz, ln) in enumerate(((0.05, 0.34), (-0.15, 0.4), (-0.33, 0.3))):
            parts.append(cone_to("tuft", HC + V3(s * 0.52, -0.2, dz), V3(s, 0.15, -0.35 - 0.25 * k), 0.13, ln, M["fur"], col, "head"))
    # the tuft on top
    for d, ln in (((0, 0.3, 1), 0.42), ((0.45, 0.5, 0.85), 0.32), ((-0.45, 0.5, 0.85), 0.32), ((0, 0.95, 0.5), 0.34), ((0.25, -0.2, 1), 0.3)):
        d = Vector(d).normalized()
        base = HC + V3(d.x * 0.3, d.y * 0.3 + 0.05, 0.5)
        parts.append(cone_to("hair", base, d, 0.16, ln, M["fur_dark"], col, "head"))
    # the gold circlet with a front jewel and two curls
    def band(bm, lo=0.43, hi=0.53, tilt=0.22):
        """a strip of the head's own shape between two tilted planes (front lower)"""
        bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=HR)
        for v in bm.verts:
            head_deform(v.co)
            v.co *= 1.035
        n = Vector((0, -tilt, 1)).normalized()
        for z0 in (lo, hi):
            g = bm.verts[:] + bm.edges[:] + bm.faces[:]
            bmesh.ops.bisect_plane(bm, geom=g, plane_co=(0, 0, z0), plane_no=n)
        kill = [f for f in bm.faces if not lo < n.dot(f.calc_center_median()) / n.z < hi]
        bmesh.ops.delete(bm, geom=kill, context="FACES")
    b = part("band", band, M["armor_gold"], col, HC, "head")
    b.modifiers.new("thick", "SOLIDIFY").thickness = 0.04
    parts.append(b)
    parts.append(part("jewel", sphere(0.09, 10, 8), M["armor_gold"], col, HC + V3(0, -0.55, 0.38), "head", rot=(0.3, 0, 0), scale=(1.1, 0.5, 1.3)))
    for s in (1, -1):
        parts.append(part("curl", torus(0.06, 0.022, 10, 4), M["armor_gold"], col, HC + V3(s * 0.47, -0.3, 0.42), "head", rot=(math.pi / 2, 0, s * 0.75)))
    return parts


def build_face(col, fierce):
    """The swappable expression: eyes, brows, mouth (all on the head bone)"""
    P = []
    for s in (1, -1):
        E = HC + V3(s * 0.22, -0.585, 0.05)
        if not fierce:
            P.append(part("eyeW", sphere(0.17, 12, 8, fine=True), M["eye_white"], col, E, "head", rot=(0, 0, s * 0.12), scale=(0.78, 0.35, 1.12)))
            P.append(part("iris", sphere(0.115, 10, 7, fine=True), M["eye_iris"], col, E + V3(-s * 0.025, -0.05, -0.01), "head", scale=(0.78, 0.3, 1.12)))
            P.append(part("pupil", sphere(0.065, 8, 6, fine=True), M["eye"], col, E + V3(-s * 0.03, -0.075, -0.01), "head", scale=(0.8, 0.3, 1.1)))
            P.append(part("hl", sphere(0.03, 8, 6), M["eye_white"], col, E + V3(-s * 0.06, -0.092, 0.05), "head", scale=(1, 0.3, 1)))
            P.append(part("brow", sphere(0.1, 8, 6), M["fur_dark"], col, E + V3(s * 0.02, -0.01, 0.22), "head", rot=(0, s * 0.12, s * 0.12), scale=(1.5, 0.4, 0.42)))
        else:
            tilt = -s * 0.32
            P.append(part("eyeW", sphere(0.17, 12, 8, fine=True), M["eye_white"], col, E, "head", rot=(0, tilt, s * 0.12), scale=(0.82, 0.35, 0.8)))
            P.append(part("iris", sphere(0.105, 10, 7, fine=True), M["eye_fierce"], col, E + V3(-s * 0.03, -0.05, -0.02), "head", scale=(0.8, 0.3, 0.95)))
            P.append(part("pupil", sphere(0.06, 8, 6, fine=True), M["eye_fierce_gold"], col, E + V3(-s * 0.035, -0.075, -0.02), "head", scale=(0.35, 0.3, 1.25)))
            P.append(part("lid", sphere(0.18, 10, 6), M["fur_dark"], col, E + V3(0, -0.012, 0.1), "head", rot=(0, tilt, s * 0.12), scale=(0.9, 0.38, 0.38)))
            P.append(part("brow", sphere(0.11, 8, 6), M["fur_dark"], col, E + V3(-s * 0.01, -0.02, 0.2), "head", rot=(0, -s * 0.5, s * 0.12), scale=(1.65, 0.45, 0.5)))
    MC, a, b, c = HC + V3(0, -0.47, -0.22), 0.3, 0.3 * 0.72, 0.3 * 0.68

    def on_muzzle(dx, dz, lift=0.008):
        k = max(0.0, 1 - (dx / a) ** 2 - (dz / c) ** 2)
        return V3(MC.x + dx, MC.y - b * math.sqrt(k) - lift, MC.z + dz)
    if not fierce:  # a confident lopsided smirk
        pts = [on_muzzle(x, -0.07 + 0.05 * (x / 0.15) ** 2 + 0.03 * max(x, 0) / 0.15) for x in [-0.15 + 0.32 * i / 8 for i in range(9)]]
        verts, faces = [], []
        for i, p in enumerate(pts):
            w = 0.012 + 0.012 * math.sin(math.pi * i / (len(pts) - 1))
            verts += [p + V3(0, 0, w), p - V3(0, 0, w)]
            if i:
                faces.append((2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1))
        me = bpy.data.meshes.new("mouth")
        me.from_pydata([tuple(v) for v in verts], [], faces)
        o = link(bpy.data.objects.new("mouth", me), col)
        me.materials.append(M["mouth"])
        o["bone"] = "head"
        P.append(o)
    else:  # an open snarl with two fangs
        P.append(part("mouth", sphere(0.1, 12, 8), M["mouth"], col, on_muzzle(0, -0.075, -0.005), "head", scale=(1.35, 0.35, 0.7)))
        for s in (1, -1):
            P.append(cone_to("fang", on_muzzle(s * 0.07, -0.04, 0.01), V3(0, -0.1, -1), 0.024, 0.06, M["eye_white"], col, "head", seg=6))
    return P


def build_armour(col):
    P = []
    for s in (1, -1):
        n = "L" if s > 0 else "R"
        P.append(part("pauldron", sphere(0.32, 14, 9), M["armor_gold"], col, V3(s * 0.8, 0, 3.2), "upperarm." + n, rot=(0, s * 0.5, 0), scale=(1.0, 0.95, 0.55)))
        P.append(part("pauldron2", sphere(0.3, 12, 8), M["armor_red"], col, V3(s * 0.86, 0, 3.08), "upperarm." + n, rot=(0, s * 0.6, 0), scale=(1.0, 0.95, 0.5)))
        P.append(along("bracer", cyl(0.205, 0.175, 0.48, 14), M["armor_gold"], col, V3(s * 1.13, 0, 2.5), V3(s * 1.43, -0.04, 2.08), "forearm." + n))
        P.append(part("cuff", torus(0.16, 0.045, 14, 5), M["armor_gold"], col, V3(s * 0.42, 0.01, 0.42), "shin." + n))
        P.append(part("knee", sphere(0.15, 10, 7), M["armor_gold"], col, V3(s * 0.4, -0.22, 1.0), "shin." + n, scale=(1, 0.5, 1)))
    P.append(part("belt", torus(0.47, 0.08, 22, 6), M["armor_gold"], col, V3(0, 0.0, 1.98), "pelvis", scale=(1.0, 0.86, 1.0)))
    P.append(part("buckle", sphere(0.12, 10, 8), M["armor_gold"], col, V3(0, -0.42, 1.98), "pelvis", scale=(1.1, 0.45, 1.0)))
    P.append(part("medal", sphere(0.15, 12, 8), M["armor_gold"], col, V3(0, -0.4, 2.85), "chest", scale=(1.0, 0.4, 1.0)))
    # a gold V collar on the tunic
    for s in (1, -1):
        P.append(along("trim", cyl(0.045, 0.045, 0.6, 6), M["armor_gold"], col, V3(s * 0.38, -0.3, 3.3), V3(s * 0.04, -0.43, 2.82), "chest"))
    P.append(part("scarfring", torus(0.27, 0.11, 18, 6), M["cloth"], col, V3(0, 0.0, 3.42), "chest", rot=(0.12, 0, 0)))
    # the tunic's four flaps (front and back, left and right), gold hems; they
    # follow the thighs a little
    for s in (1, -1):
        for back in (False, True):
            def flap(bm, s=s, back=back):
                rows, cols = 4, 4
                grid = []
                for j in range(rows + 1):
                    t = j / rows
                    z = 2.05 - 0.62 * t
                    R = 0.5 + 0.2 * t
                    row = []
                    for i in range(cols + 1):
                        a = math.radians(4 + 52 * i / cols) * s
                        y = -math.cos(a) * R * 0.88
                        if back:
                            y = -y
                        row.append(bm.verts.new((math.sin(a) * R, y, z)))
                    grid.append(row)
                for j in range(rows):
                    for i in range(cols):
                        q = (grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])
                        bm.faces.new(q if (s > 0) != back else q[::-1])
            o = mesh_obj("flap", flap, M["armor_red"], col)
            o.data.materials.append(M["armor_gold"])
            sol = o.modifiers.new("thick", "SOLIDIFY")
            sol.thickness = 0.035
            apply_all(o)
            for p in o.data.polygons:
                p.material_index = 1 if p.center.z < 1.56 else 0
            n = "L" if s > 0 else "R"
            k = lambda co: max(0.0, min(1.0, (2.05 - co.z) / 0.62)) * (0.75 if not back else 0.5)
            weight_all(o, {"thigh." + n: k, "pelvis": lambda co, k=k: 1 - k(co)})
            P.append(o)
    return P


SCARF = [V3(0, 0.26, 3.4), V3(0.15, 0.75, 3.15), V3(0.35, 1.25, 2.95), V3(0.5, 1.75, 2.85)]
TAIL = [V3(0, 0.3, 1.85), V3(0, 0.85, 1.55), V3(0, 1.35, 1.85), V3(0, 1.5, 2.6), V3(0, 1.22, 3.15)]


def build_scarf_tail(col):
    sc = chain_strip("scarf", SCARF, [0.3, 0.27, 0.24, 0.2], col, mats=[M["cloth"]], nu=4, thick=0.035)
    for vg in sc.vertex_groups:
        vg.name = vg.name.replace("cape_", "scarf_")
    tl = chain_tube("tail", TAIL, [0.12, 0.1, 0.09, 0.08, 0.06], col, [M["fur"], M["fur_dark"]], tip=0.82)
    for vg in tl.vertex_groups:
        vg.name = vg.name.replace("cape_", "tail_")
    return [sc, tl]


GRIP = V3(-1.53, -0.08, 1.78)
STAFF_L = 4.6
# the staff stowed on the back, diagonal (bottom at his right hip, top over his
# left shoulder), a little off the tunic so the scarf and the tail pass in front
BACK_C = V3(0.0, 0.52, 2.75)  # its middle
BACK_D = V3(math.sin(math.radians(35)), 0.12, math.cos(math.radians(35))).normalized()  # bottom -> top


def build_staff(col, bottom=None, d=Z, bone="m_staff"):
    """The staff from `bottom` along d (default: upright in the right hand)"""
    P = []
    L = STAFF_L
    b0 = Vector(bottom) if bottom is not None else V3(GRIP.x, GRIP.y, 0.0)
    d = Vector(d).normalized()
    at = lambda s: b0 + d * s
    P.append(along("shaft", cyl(0.07, 0.07, L - 0.9, 12), M["staff"], col, at(0.45), at(L - 0.45), bone))
    for s0, s1 in ((0.0, 0.45), (L - 0.45, L)):
        P.append(along("cap", cyl(0.09, 0.09, 0.45, 10), M["staff_gold"], col, at(s0), at(s1), bone))
    q = Z.rotation_difference(d).to_euler()
    for s in (0.45, L - 0.45, 0.02, L - 0.02):
        P.append(part("ring", torus(0.1, 0.03, 10, 4), M["staff_gold"], col, at(s), bone, rot=tuple(q)))
    return P


def bones():
    B = [
        ("root", (0, 0, 0), (0, 0, 0.6), None, False),
        ("pelvis", (0, 0, 1.75), (0, 0, 2.15), "root", False),
        ("spine", (0, 0, 2.15), (0, 0, 2.75), "pelvis", True),
        ("chest", (0, 0, 2.75), (0, 0, 3.35), "spine", True),
        ("neck", (0, 0, 3.35), (0, -0.02, 3.62), "chest", True),
        ("head", (0, -0.02, 3.62), (0, -0.02, 4.8), "neck", True),
    ]
    for s, n in ((1, "L"), (-1, "R")):
        X = lambda x, y, z: (s * x, y, z)
        B += [
            ("upperarm." + n, X(0.7, 0, 3.12), X(1.1, 0, 2.55), "chest", False),
            ("forearm." + n, X(1.1, 0, 2.55), X(1.45, -0.04, 1.98), "upperarm." + n, True),
            ("hand." + n, X(1.45, -0.04, 1.98), X(1.58, -0.08, 1.62), "forearm." + n, True),
            ("thigh." + n, X(0.33, 0, 1.82), X(0.4, -0.08, 1.0), "pelvis", False),
            ("shin." + n, X(0.4, -0.08, 1.0), X(0.42, 0.02, 0.28), "thigh." + n, True),
            ("foot." + n, X(0.42, 0.02, 0.28), X(0.44, -0.38, 0.08), "shin." + n, True),
        ]
    B += [(f"tail_{k + 1}", tuple(TAIL[k]), tuple(TAIL[k + 1]), "pelvis" if k == 0 else f"tail_{k}", k > 0) for k in range(4)]
    B += [(f"scarf_{k + 1}", tuple(SCARF[k]), tuple(SCARF[k + 1]), "chest" if k == 0 else f"scarf_{k}", k > 0) for k in range(3)]
    B.append(("m_staff", tuple(GRIP), tuple(GRIP + V3(0, 0, 0.5)), "hand.R", False))
    # where the staff hangs on the back (Wukong_staff_back is skinned to it)
    B.append(("m_staff_back", tuple(BACK_C), tuple(BACK_C + BACK_D * 0.5), "chest", False))
    return B


AUTO = ("pelvis", "spine", "chest", "neck", "head") + tuple(
    f"{b}.{n}" for b in ("upperarm", "forearm", "hand", "thigh", "shin", "foot") for n in "LR")


def build_character():
    col = collection(NAME)
    B = bones()
    rig = build_rig(NAME + "_rig", B, col)
    body = build_body(col)
    skin_to(body, rig, AUTO)
    parts = build_head(col) + build_armour(col) + build_scarf_tail(col)
    bpy.context.view_layer.update()
    for o in parts:
        apply_all(o)
        if "bone" in o:
            rigid(o, o["bone"])
    join_into(parts, body)
    body.name = body.data.name = NAME
    loose = [v.index for v in body.data.vertices if not any(x.weight > 1e-3 for x in v.groups)]
    if loose:
        body.vertex_groups["pelvis"].add(loose, 1.0, "REPLACE")
    staff = skin_rigid(join_parts(build_staff(col), NAME + "_staff"), rig)
    back = skin_rigid(join_parts(build_staff(col, BACK_C - BACK_D * (STAFF_L / 2), BACK_D, "m_staff_back"), NAME + "_staff_back"), rig)
    calm = skin_rigid(join_parts(build_face(col, False), NAME + "_face_calm"), rig)
    fierce = skin_rigid(join_parts(build_face(col, True), NAME + "_face_fierce"), rig)
    for o in (back, fierce):
        o.hide_set(True)
        o.hide_render = True
    return col, rig, body, staff, back, calm, fierce


# ============================================================== the cloud --
def build_cloud():
    col = collection("Cloud")
    P = []
    puffs = [((0, 0.1, -0.5), 1.05, (1.55, 1.25, 0.55)), ((1.35, -0.25, -0.45), 0.75, (1, 1, 0.6)), ((-1.35, -0.25, -0.45), 0.75, (1, 1, 0.6)),
             ((0.8, 0.85, -0.5), 0.8, (1, 1, 0.6)), ((-0.85, 0.8, -0.5), 0.75, (1, 1, 0.6)), ((0.05, -1.0, -0.42), 0.72, (1.1, 1, 0.6)),
             ((0.55, 1.75, -0.55), 0.55, (1, 1, 0.65)), ((1.0, 2.35, -0.45), 0.36, (1, 1, 0.7)), ((1.25, 2.75, -0.3), 0.22, (1, 1, 0.8))]
    for c, r, sc in puffs:
        P.append(mesh_obj("puff", lambda bm, r=r: bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=7, radius=r), M["cloud"], col, loc=c, scale=sc))
    for s in (1, -1):  # gold-rimmed volutes curling on both sides
        cu = bpy.data.curves.new("volute", "CURVE")
        cu.dimensions = "3D"
        cu.bevel_depth = 0.07
        cu.bevel_resolution = 0
        cu.resolution_u = 2
        sp = cu.splines.new("POLY")
        n = 14
        sp.points.add(n - 1)
        for i in range(n):
            t = i / (n - 1)
            a = math.pi * 3.2 * t
            r = 0.5 * (1 - t) + 0.06
            sp.points[i].co = (s * (2.0 - 0.15 * t), -0.25 + r * math.cos(a), -0.42 + r * math.sin(a) * 0.8, 1)
        cu.splines[0].type = "BEZIER" if False else "POLY"
        o = link(bpy.data.objects.new("volute", cu), col)
        o.data.materials.append(M["cloud_gold"])
        select([o], o)
        bpy.ops.object.convert(target="MESH")
        P.append(bpy.context.view_layer.objects.active)
    cloud = join_parts(P, "WukongCloud")
    return col, cloud


# ============================================================== animation --
def E(x=0, y=0, z=0):
    return Euler((math.radians(x), math.radians(y), math.radians(z)), "XYZ").to_matrix()


def mir(v):
    return (v[0], -v[1], -v[2])


def sym(**kw):
    """bone=(x, y, z) for the left side -> both sides mirrored (armature axes)"""
    P = {}
    for k, v in kw.items():
        P[k + ".L"] = v
        P[k + ".R"] = mir(v)
    return P


def set_pose(rig, P, ground=False):
    """P: {bone: (x, y, z) degrees, rotation about armature axes relative to the
    parent (+X tips an upward bone forward), "abs:bone": absolute orientation,
    "loc:bone": offset in armature space (metres), "scl:bone": the bone's own
    scale (y = along the bone; the fists are shortened hands), "slide:bone": a
    shift (metres) along the bone once turned (the staff sliding in the hand)}. ground: the
    pelvis moves so the lowest of knees / ankles / toes touches z = 0"""
    pbs = rig.pose.bones
    for pb in pbs:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
        pb.scale = P.get("scl:" + pb.name, (1, 1, 1))
    G = {}
    for b in rig.data.bones:  # parents before children
        rest = b.matrix_local.to_3x3()
        Gp = G[b.parent.name] if b.parent else Matrix.Identity(3)
        if "abs:" + b.name in P:
            D = Gp.inverted() @ E(*P["abs:" + b.name])
        else:
            D = E(*P.get(b.name, (0, 0, 0)))
        G[b.name] = Gp @ D
        pbs[b.name].rotation_quaternion = (rest.inverted() @ D @ rest).to_quaternion()
    for k, v in P.items():
        if k.startswith("loc:") and k != "loc:root":
            bn = k[4:]
            pbs[bn].location = rig.data.bones[bn].matrix_local.to_3x3().inverted() @ Vector(v)
        if k.startswith("slide:"):  # along the bone itself, once turned (the staff in the hand)
            bn = k[6:]
            pbs[bn].location = pbs[bn].rotation_quaternion @ Vector((0, v, 0))
    if ground:
        bpy.context.view_layer.update()
        low = min(min(pbs["shin." + n].head.z - 0.18, pbs["shin." + n].tail.z - 0.25, pbs["foot." + n].tail.z - 0.08) for n in "LR")
        pel = rig.data.bones["pelvis"].matrix_local.to_3x3().inverted()
        pbs["pelvis"].location = Vector(pbs["pelvis"].location) + pel @ Vector((0, 0, -low))
    if "loc:root" in P:
        pbs["root"].location = rig.data.bones["root"].matrix_local.to_3x3().inverted() @ Vector(P["loc:root"])


def merge(*ds):
    out = {}
    for d in ds:
        out.update(d)
    return out


# --- the poses
STAFF_UP = {"abs:m_staff": (0, 0, 0)}
IDLE = merge(
    {"spine": (2, 0, 0), "chest": (-4, 0, 0), "head": (3, 0, 0), "tail_1": (-25, 0, 0), "tail_2": (10, 0, 0), "tail_3": (10, 0, 0),
     "scarf_1": (0, 0, 0)},
    {"upperarm.L": (-5, 28, 0), "forearm.L": (-25, 0, 0), "hand.L": (0, 0, 0)},
    {"upperarm.R": (-15, -22, 0), "forearm.R": (-45, 0, 10)}, STAFF_UP,
    sym(thigh=(0, -3, 0), shin=(4, 0, 0), foot=(-4, 0, 0)),
)
FIST = sym(hand=(25, 0, 0))
CROUCH_LEGS = {"thigh.L": (-95, -22, 0), "shin.L": (135, 0, 0), "foot.L": (-40, 0, 0),
               "thigh.R": (-95, 22, 0), "shin.R": (135, 0, 0), "foot.R": (-40, 0, 0)}
PERCH = merge(CROUCH_LEGS, {
    "pelvis": (25, 0, 0), "spine": (12, 0, 0), "chest": (5, 0, 0), "head": (-30, 0, 0),
    "upperarm.L": (-55, 30, 0), "forearm.L": (-35, 0, 0), "hand.L": (20, 0, 0),
    "upperarm.R": (-10, -50, 0), "forearm.R": (-100, 0, 0), "abs:m_staff": (75, 0, -25),
    "tail_1": (40, 0, 0), "tail_2": (-40, 0, 20), "tail_3": (-40, 0, 20), "tail_4": (-30, 0, 0),
})
READY = merge({
    "pelvis": (0, 0, 15), "spine": (10, 0, -10), "chest": (5, 0, -15), "head": (-5, 0, 22),
    "thigh.L": (-35, -18, 0), "shin.L": (50, 0, 0), "foot.L": (-15, 0, 0),
    "thigh.R": (15, 22, 0), "shin.R": (30, 0, 0), "foot.R": (-20, 0, 0),
    "upperarm.R": (30, 115, 0), "forearm.R": (-30, 0, 0), "abs:m_staff": (-20, 70, 0),
    "upperarm.L": (-75, -10, 0), "forearm.L": (-10, 0, 0), "hand.L": (-30, 0, 0),
    "tail_1": (-50, 0, 0), "tail_2": (30, 0, -10), "tail_3": (20, 0, -10), "scarf_1": (0, 0, 10), "scarf_2": (10, 0, 10),
})
def aim(rest, target):
    """abs: rotation (degrees, XYZ) turning the rest direction `rest` to `target`"""
    e = Vector(rest).normalized().rotation_difference(Vector(target).normalized()).to_euler("XYZ")
    return tuple(math.degrees(x) for x in e)


def flat(psi, drop=0.0):
    """a direction at azimuth psi (degrees, 0 = in front of him (-Y), + = to his
    left (+X)), drop degrees under the horizontal"""
    p, d = math.radians(psi), math.radians(drop)
    return Vector((math.sin(p) * math.cos(d), -math.cos(p) * math.cos(d), -math.sin(d)))


def swing_pose(staff, arm, twist, crouch=0.0, **extra):
    """The horizontal sweep: the staff flat at azimuth `staff` (its long end
    out), the right arm reaching at azimuth `arm` (hand at about waist
    height), the hips + chest turned by `twist` (all degrees, + = to his left)"""
    t = twist
    P = merge(READY, {
        "pelvis": (0, 0, t * 0.35), "spine": (8, 0, t * 0.3), "chest": (4, 0, t * 0.35), "head": (-4, 0, -t * 0.6),
        "abs:upperarm.R": aim((-0.4, 0, -0.57), flat(arm, 38)),
        "abs:forearm.R": aim((-0.35, -0.04, -0.57), flat(arm + 8, 22)),
        "abs:hand.R": aim((-0.13, -0.04, -0.36), flat(arm + 12, 30)),
        "abs:m_staff": aim((0, 0, 1), flat(staff, 0)), "slide:m_staff": 1.25,  # held near its end
        # the free arm out for balance, opposite the staff
        "abs:upperarm.L": aim((0.4, 0, -0.57), flat(arm + 160, 30)),
        "forearm.L": (-35, 0, 0), "hand.L": (10, 0, 0),
        "thigh.L": (-35 - crouch, -18, t * 0.2), "shin.L": (50 + crouch, 0, 0),
        "thigh.R": (15 - crouch * 0.5, 22, t * 0.2), "shin.R": (30 + crouch, 0, 0),
        "tail_1": (-40, 0, -t * 0.4), "tail_2": (25, 0, -t * 0.4), "tail_3": (20, 0, -t * 0.3),
        "scarf_1": (-10, 0, -t * 0.5), "scarf_2": (5, 0, -t * 0.4),
    })
    for k, v in extra.items():
        P[k.replace("__", ".")] = v
    return P


# wind-up (staff out to his right, behind), the strike across his front at waist
# height (right -> left, ~125 deg) and the follow-through: always flat, so the
# chase camera in front of him sees it side-on (it crosses his axis between
# two frames, in a blur)
SWING_WIND = swing_pose(-115, -100, -40, crouch=10)
SWING_A = swing_pose(-50, -55, -20, crouch=15)
SWING_B = swing_pose(45, 30, 25, crouch=15)
SWING_END = swing_pose(75, 60, 45, crouch=10)
SWING_FOLLOW = swing_pose(85, 70, 52, crouch=8)


CAST = merge(IDLE, FIST, {
    "spine": (-5, 0, 0), "chest": (-10, 0, 0), "head": (-30, 0, 0),
    "upperarm.L": (0, -125, 0), "forearm.L": (0, -10, 0), "hand.L": (0, 0, 0),
    "upperarm.R": (-25, -30, 0), "forearm.R": (-50, 0, 0), "abs:m_staff": (0, 0, 0),
    "tail_1": (-45, 0, 0), "tail_2": (-20, 0, 0), "tail_3": (-20, 0, 0),
    "scarf_1": (-25, 0, 0), "scarf_2": (-15, 0, 0),
})
# phase 3, the super-hero hover: left fist punched up and out, right fist
# clenched low at his side, chest out, chin down (glare), left knee drawn up, right
# leg hanging, toes pointed; the staff is on his back (the game shows
# Wukong_staff_back and hides Wukong_staff during this action)
FISTS = {"hand.L": (40, 0, 0), "hand.R": (40, 0, 0), "scl:hand.L": (1.15, 0.6, 1.15), "scl:hand.R": (1.15, 0.6, 1.15)}
LEVITATE = merge(FISTS, {
    "loc:root": (0, 0, 1.4), "pelvis": (4, 0, 0), "spine": (-8, 0, 0), "chest": (-14, 0, 0), "neck": (6, 0, 0), "head": (10, 0, 0),
    "upperarm.L": (-25, -112, 0), "forearm.L": (-5, 0, 0),
    "upperarm.R": (5, -5, 0), "forearm.R": (-30, 0, 0),
    "abs:m_staff": (0, 0, 0),
    "thigh.L": (-75, -8, 0), "shin.L": (115, 0, 0), "foot.L": (40, 0, 0),
    "thigh.R": (12, 6, 0), "shin.R": (28, 0, 0), "foot.R": (50, 0, 0),
    "tail_1": (-20, 0, 0), "tail_2": (25, 0, 20), "tail_3": (25, 0, 20), "tail_4": (20, 0, 10),
    "scarf_1": (-35, 0, 10), "scarf_2": (-20, 0, 15), "scarf_3": (-15, 0, 15),
})
HIT = merge(IDLE, {
    "loc:root": (0, 0.35, 0), "pelvis": (-8, 0, 0), "spine": (-15, 0, 5), "chest": (-18, 0, 0), "head": (-28, 0, 8),
    "upperarm.L": (-30, -45, 0), "forearm.L": (-40, 0, 0), "upperarm.R": (-40, 10, 0), "forearm.R": (-50, 0, 0),
    "tail_1": (-60, 0, 0), "tail_2": (-30, 0, 0),
})
KNEEL = {"thigh.L": (-90, -10, 0), "shin.L": (95, 0, 0), "foot.L": (20, 0, 0),
         "thigh.R": (-10, 10, 0), "shin.R": (100, 0, 0), "foot.R": (40, 0, 0)}
DEFEAT_END = merge(KNEEL, {
    "pelvis": (5, 0, 0), "spine": (12, 0, 0), "chest": (8, 0, 0), "head": (28, 0, 0),
    "upperarm.L": (-10, 50, 0), "forearm.L": (-20, 0, 0), "upperarm.R": (-15, -50, 0), "forearm.R": (-20, 0, 0),
    "abs:m_staff": (80, 0, 70), "tail_1": (40, 0, 0), "tail_2": (30, 0, 0), "tail_3": (20, 0, 0), "tail_4": (10, 0, 0),
    "scarf_1": (40, 0, 0), "scarf_2": (30, 0, 0),
})
# on his moving cloud, the surfer's / skater's stance: the hips turned a quarter to
# his right (chest to -X), so his feet are one before the other ALONG his way (-Y,
# the glb's front: left foot ahead, right foot behind), knees bent, hips low; the
# spine, chest and neck turn back so his face looks ahead (-Y); the front (left)
# arm reaches ahead, the back (right) arm out behind, low, the staff flat ACROSS
# his way as a balance pole (read side-on by the chase camera behind him); tail and
# scarf streaming behind (+Y). The game turns him to his true way while he moves.
SURF = {
    "pelvis": (0, 0, -90), "spine": (14, 0, 18), "chest": (6, 0, 14), "neck": (4, 0, 22), "abs:head": (8, 0, 0),
    "thigh.L": (-55, -30, 0), "shin.L": (98, 0, 0), "foot.L": (-38, 0, 0),
    "thigh.R": (-50, 30, 0), "shin.R": (90, 0, 0), "foot.R": (-36, 0, 0),
    "abs:upperarm.L": aim((0.4, 0, -0.57), (-0.25, -0.9, -0.05)),
    "abs:forearm.L": aim((0.35, -0.04, -0.57), (-0.15, -0.95, 0.15)),
    "abs:hand.L": aim((0.13, -0.04, -0.36), (-0.1, -0.9, 0.1)),
    "abs:upperarm.R": aim((-0.4, 0, -0.57), (-0.2, 0.85, -0.35)),
    "abs:forearm.R": aim((-0.35, -0.04, -0.57), (-0.3, 0.8, -0.1)),
    "abs:hand.R": aim((-0.13, -0.04, -0.36), (-0.3, 0.8, -0.2)),
    "abs:m_staff": aim((0, 0, 1), (1, 0.05, 0)),
    "abs:tail_1": aim((0, 0.55, -0.3), (0.35, 0.8, -0.3)), "abs:tail_2": aim((0, 0.5, 0.3), (0.2, 1, 0.15)),
    "abs:tail_3": aim((0, 0.15, 0.75), (0.1, 0.8, 0.5)), "abs:tail_4": aim((0, -0.28, 0.55), (0, 0.4, 0.8)),
    "abs:scarf_1": aim((0.15, 0.49, -0.25), (0.45, 0.85, -0.15)), "abs:scarf_2": aim((0.2, 0.5, -0.2), (0.25, 1, 0.0)),
    "abs:scarf_3": aim((0.15, 0.5, -0.1), (0.1, 1, 0.12)),
}


def bob(P, dz=0.0, **extra):
    Q = dict(P)
    if dz:
        x, y, z = Q.get("loc:root", (0, 0, 0))
        Q["loc:root"] = (x, y, z + dz)
    for k, v in extra.items():
        k = k.replace("__", ".")
        a = Q.get(k, (0, 0, 0))
        Q[k] = tuple(a[i] + v[i] for i in range(3))
    return Q


ANIMS = {
    # name: [(frame, pose, ground)]
    "idle_cloud": [(1, IDLE, True), (13, bob(IDLE, 0.08, tail_2=(0, 0, 12), tail_3=(0, 0, 12), scarf_2=(0, 0, 10), chest=(-2, 0, 0)), True),
                   (25, bob(IDLE, 0.12, head=(0, 0, 6), tail_2=(0, 0, -6)), True),
                   (37, bob(IDLE, 0.05, tail_2=(0, 0, -12), tail_3=(0, 0, -12), scarf_2=(0, 0, -10)), True), (49, IDLE, True)],
    "perch": [(1, PERCH, True), (25, bob(PERCH, chest=(-4, 0, 0), head=(0, 0, 20), tail_3=(0, 0, -30), tail_4=(0, 0, -25)), True),
              (49, PERCH, True)],
    "staff_ready": [(1, READY, True), (13, bob(READY, chest=(-3, 0, 0), upperarm__R=(0, 5, 0), tail_2=(0, 0, 15)), True), (25, READY, True)],
    "staff_swing": [(1, READY, True), (5, SWING_WIND, True), (7, SWING_A, True), (8, SWING_B, True),
                    (11, SWING_END, True), (15, SWING_FOLLOW, True), (24, bob(SWING_FOLLOW, spine=(-5, 0, -6)), True),
                    (32, READY, True)],
    "cast": [(1, IDLE, True), (8, CAST, True), (14, bob(CAST, upperarm__L=(0, -8, 0), head=(-6, 0, 0)), True),
             (20, CAST, True), (26, bob(CAST, upperarm__L=(0, -8, 0), head=(-6, 0, 0)), True), (36, IDLE, True)],
    # a slow hover (up 0.25 m and back, 2 s loop); the tail and the scarf ripple
    # (a wave running down them), the chest breathes, the raised fist pumps a little
    "levitate": [(1, LEVITATE, False),
                 (13, bob(LEVITATE, 0.14, chest=(-3, 0, 0), upperarm__L=(-4, -4, 0), tail_2=(0, 0, -25), tail_3=(0, 0, -10), tail_4=(0, 0, 15),
                          scarf_2=(0, 0, -20), scarf_3=(0, 0, 10), shin__L=(-8, 0, 0), shin__R=(6, 0, 0)), False),
                 (25, bob(LEVITATE, 0.25, tail_2=(0, 0, -40), tail_3=(0, 0, -35), tail_4=(0, 0, -15),
                          scarf_2=(0, 0, -30), scarf_3=(0, 0, -20), shin__L=(-10, 0, 0)), False),
                 (37, bob(LEVITATE, 0.11, chest=(-3, 0, 0), upperarm__L=(-4, -4, 0), tail_2=(0, 0, -15), tail_3=(0, 0, -30), tail_4=(0, 0, -35),
                          scarf_2=(0, 0, -10), scarf_3=(0, 0, -25), shin__R=(6, 0, 0)), False),
                 (49, LEVITATE, False)],
    # riding the cloud (2 s loop): a slow roll toe <-> heel (pelvis x: about his way)
    # and a nose up / down pitch (pelvis y), the chest balancing against them, the
    # arms see-sawing, a wave running down the tail and the scarf
    "surf_cloud": [(1, SURF, True),
                   (13, bob(SURF, 0.06, pelvis=(5, 0, 0), spine=(-3, 0, 0), chest=(-2, 0, 0),
                            **{"abs:upperarm.L": (0, 6, 0), "abs:upperarm.R": (0, -8, 0), "abs:m_staff": (0, 8, 0),
                               "abs:tail_2": (0, 0, -12), "abs:tail_3": (0, 0, -8), "abs:scarf_2": (0, 0, 10), "abs:scarf_3": (0, 0, -8)}), True),
                   (25, bob(SURF, 0.1, pelvis=(0, 4, 0), chest=(0, -3, 0),
                            **{"abs:tail_3": (0, 0, 10), "abs:tail_4": (0, 0, 12), "abs:scarf_2": (0, 0, -8), "abs:scarf_3": (0, 0, 12)}), True),
                   (37, bob(SURF, 0.04, pelvis=(-5, 0, 0), spine=(3, 0, 0), chest=(2, 0, 0),
                            **{"abs:upperarm.L": (0, -6, 0), "abs:upperarm.R": (0, 8, 0), "abs:m_staff": (0, -8, 0),
                               "abs:tail_2": (0, 0, 12), "abs:tail_3": (0, 0, -6), "abs:scarf_2": (0, 0, -6), "abs:scarf_3": (0, 0, 10)}), True),
                   (49, SURF, True)],
    "hit": [(1, IDLE, True), (4, HIT, True), (10, bob(HIT, -0.0, head=(10, 0, 0)), True), (20, IDLE, True)],
    "defeat": [(1, IDLE, True), (6, HIT, True), (18, merge(bob(HIT, spine=(25, 0, 0)), CROUCH_LEGS), True), (32, DEFEAT_END, True), (48, DEFEAT_END, True)],
}


def bake_actions(rig):
    rig.animation_data_create()
    ad = rig.animation_data
    for t in list(ad.nla_tracks):
        ad.nla_tracks.remove(t)
    for name, keys in ANIMS.items():
        old = bpy.data.actions.get(name)
        if old:
            bpy.data.actions.remove(old)
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        ad.action = act
        prev = {}
        for f, P, ground in keys:
            set_pose(rig, P, ground)
            for pb in rig.pose.bones:
                q = pb.rotation_quaternion.copy()
                if pb.name in prev and prev[pb.name].dot(q) < 0:
                    q.negate()
                    pb.rotation_quaternion = q
                prev[pb.name] = q
                pb.keyframe_insert("rotation_quaternion", frame=f, group=pb.name)
                pb.keyframe_insert("location", frame=f, group=pb.name)
                if pb.name.startswith("hand."):
                    pb.keyframe_insert("scale", frame=f, group=pb.name)
        ad.action = None
        tr = ad.nla_tracks.new()
        tr.name = name
        tr.strips.new(name, int(keys[0][0]), act)
        tr.mute = True
    set_pose(rig, {})


# ================================================================== LODs --
def far_copy(o, ratio, col, rig=None):
    c = o.copy()
    c.data = o.data.copy()
    c.name = c.data.name = o.name + "_far"
    col.objects.link(c)
    c.hide_set(False)
    d = c.modifiers.new("far", "DECIMATE")
    d.ratio = ratio
    select([c], c)
    bpy.ops.object.modifier_move_to_index(modifier="far", index=0)
    bpy.ops.object.modifier_apply(modifier="far")
    return c


# ================================================================ export --
def export_glb(objs, path, rig=None, anims=False):
    mats = {m for o in objs for m in o.data.materials if m and m.use_nodes}
    saved = {}
    for m in mats:
        nt = m.node_tree
        ramp = next(n for n in nt.nodes if n.type == "VALTORGB")
        out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        saved[m.name] = out.inputs[0].links[0].from_socket
        pr = nt.nodes.new("ShaderNodeBsdfPrincipled")
        pr.name = "gltf_export"
        pr.inputs["Base Color"].default_value = list(ramp.color_ramp.elements[1].color)
        pr.inputs["Roughness"].default_value = 1
        nt.links.new(pr.outputs[0], out.inputs[0])
    for o in objs:
        o.data.validate(verbose=False)
    hidden = [o for o in objs if o.hide_get()]
    try:
        for o in hidden:
            o.hide_set(False)
        sel = list(objs) + ([rig] if rig else [])
        select(sel, rig or objs[0])
        bpy.ops.export_scene.gltf(
            filepath=path, export_format="GLB", use_selection=True, export_skins=bool(rig),
            export_animations=anims, export_animation_mode="ACTIONS", export_apply=False, export_texcoords=False,
            export_morph=False,
        )
    finally:
        for o in hidden:
            o.hide_set(True)
        for m in mats:
            nt = m.node_tree
            out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
            nt.links.new(saved[m.name], out.inputs[0])
            nt.nodes.remove(nt.nodes["gltf_export"])
    return path


# ============================================================= previews --
def stage():
    sc = bpy.context.scene
    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            pass
    try:
        sc.view_settings.view_transform = "Standard"
    except TypeError:
        pass
    w = sc.world or bpy.data.worlds.new("World")
    sc.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.62, 0.74, 0.9, 1)
    bg.inputs[1].default_value = 0.35
    sun = bpy.data.objects.get("Sun")
    if not sun:
        sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
        sc.collection.objects.link(sun)
    sun.data.energy = 1.3
    sun.rotation_euler = (math.radians(55), 0, math.radians(50))
    cam = bpy.data.objects.get("Camera")
    if not cam:
        cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
        sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.film_transparent = False
    return cam


def shot(path, center, direction, dist, size=480, lens=50):
    sc = bpy.context.scene
    cam = sc.camera
    cam.data.lens = lens
    d = Vector(direction).normalized()
    cam.location = Vector(center) + d * dist
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "PNG"
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def pose_at(rig, action, frame):
    rig.animation_data.action = bpy.data.actions[action] if action else None
    if not action:
        set_pose(rig, {})
    bpy.context.scene.frame_set(frame)


def board(paths, cols, out):
    import numpy as np
    imgs = [bpy.data.images.load(p, check_existing=False) for p in paths]
    w, h = imgs[0].size
    rows = (len(imgs) + cols - 1) // cols
    big = np.ones((rows * h, cols * w, 4), dtype=np.float32)
    for i, im in enumerate(imgs):
        a = np.empty(w * h * 4, dtype=np.float32)
        im.pixels.foreach_get(a)
        r, c = divmod(i, cols)
        big[(rows - 1 - r) * h:(rows - r) * h, c * w:(c + 1) * w] = a.reshape(h, w, 4)
    res = bpy.data.images.new("board", cols * w, rows * h)
    res.pixels.foreach_set(big.ravel())
    res.filepath_raw = out
    res.file_format = "PNG"
    res.save()
    for im in imgs + [res]:
        bpy.data.images.remove(im)
    for p in paths:
        os.remove(p)
    return out


def staff_on_back(staff, back, on):
    """What the game does for `levitate`: the staff on his back, not in his hand"""
    staff.hide_render, back.hide_render = on, not on


def previews(rig, staff, back, calm, fierce, cloud_col):
    os.makedirs(DOCS, exist_ok=True)
    stage()
    out = lambda n: os.path.join(DOCS, f"blender-{n}.png")
    cloud_col.hide_render = True
    pose_at(rig, "idle_cloud", 1)
    shot(out("face"), (0, 0, 2.6), (0, -1, 0.08), 10.5)
    shot(out("profile"), (0, 0, 2.6), (1, 0, 0.08), 10.5)
    shot(out("three-quarter"), (0, 0, 2.6), (0.75, -1, 0.25), 10.5)
    cloud_col.hide_render = False
    shot(out("cloud"), (0, 0.3, 2.2), (0.8, -1, 0.45), 12.5)
    cloud_col.hide_render = True
    pose_at(rig, "staff_ready", 1)
    shot(out("staff-ready"), (0, 0, 2.8), (0.55, -1, 0.15), 12)
    pose_at(rig, "idle_cloud", 1)
    shot(out("face-calm"), HC, (0.25, -1, 0.05), 3.4, size=400)
    calm.hide_render, fierce.hide_render = True, False
    shot(out("face-fierce"), HC, (0.25, -1, 0.05), 3.4, size=400)
    staff_on_back(staff, back, True)
    pose_at(rig, "levitate", 1)
    lev = [shot(out("lev-0"), (0, 0, 4.0), (0.35, -1, 0.12), 12.5), shot(out("lev-1"), (0, 0, 4.0), (-0.6, 1, 0.2), 12.5)]
    board(lev, 2, out("fierce-levitate"))
    staff_on_back(staff, back, False)
    calm.hide_render, fierce.hide_render = False, True
    # the sweep, frame by frame: from the chase camera (in front of him, a bit
    # above) and from straight above (his front = down)
    swing = (5, 7, 8, 11, 15)
    for name, d, dist in (("staff-swing", (0, -1, 0.25), 16), ("staff-swing-top", (0, -0.001, 1), 18)):
        tiles = []
        for f in swing:
            pose_at(rig, "staff_swing", f)
            tiles.append(shot(out(f"tile-{len(tiles)}"), (0, -0.6, 2.4), d, dist, size=360))
        board(tiles, len(swing), out(name))
    tiles = []
    for name, f in (("idle_cloud", 1), ("perch", 1), ("staff_ready", 1), ("staff_swing", 7),
                    ("staff_swing", 11), ("cast", 8), ("levitate", 1), ("hit", 4), ("defeat", 32)):
        if name == "idle_cloud":
            cloud_col.hide_render = False
        staff_on_back(staff, back, name == "levitate")
        pose_at(rig, name, f)
        far = name == "staff_swing"
        tiles.append(shot(out(f"tile-{len(tiles)}"), (0, -0.6 if far else 0, 2.7 if far else 2.9), (0.3, -1, 0.2) if far else (0.6, -1, 0.15),
                          19 if far else 10.5, size=320))
        cloud_col.hide_render = True
    staff_on_back(staff, back, False)
    board(tiles, 3, out("animations"))
    # riding the cloud: face, profile, 3/4 (from behind, as the chase camera), on the cloud
    pose_at(rig, "surf_cloud", 1)
    surf = [shot(out("surf-0"), (0, 0, 2.3), (0, -1, 0.08), 10.5, size=400),
            shot(out("surf-1"), (0, 0, 2.3), (1, 0, 0.08), 10.5, size=400),
            shot(out("surf-2"), (0, 0, 2.3), (0.45, 1, 0.3), 10.5, size=400)]
    cloud_col.hide_render = False
    surf.append(shot(out("surf-3"), (0, 0.3, 2.0), (0.8, 0.9, 0.45), 12.5, size=400))
    board(surf, 4, out("surf"))
    pose_at(rig, "idle_cloud", 1)
    cloud_col.hide_render = False


# ================================================================= main --
def main():
    col, rig, body, staff, back, calm, fierce = build_character()
    bake_actions(rig)
    ccol, cloud = build_cloud()
    fcol = collection(NAME + "_far")
    far = [far_copy(body, FAR, fcol), far_copy(staff, 0.6, fcol), far_copy(back, 0.6, fcol),
           far_copy(calm, 0.5, fcol), far_copy(fierce, 0.5, fcol)]
    for o in (far[2], far[4]):
        o.hide_set(True)
        o.hide_render = True
    cfcol = collection("Cloud_far")
    cloud_far = far_copy(cloud, FAR, cfcol)
    for c in (fcol, cfcol):
        bpy.context.view_layer.layer_collection.children[c.name].hide_viewport = True
        c.hide_render = True
    report = {
        "near": {o.name: tris(o) for o in (body, staff, back, calm, fierce)},
        "far": {o.name: tris(o) for o in far},
        "cloud": tris(cloud), "cloud_far": tris(cloud_far),
        "bones": len(rig.data.bones), "actions": list(ANIMS),
    }
    # what one sees at once: body + one staff (hand or back) + one face
    report["near_shown"] = report["near"][NAME] + report["near"][NAME + "_staff"] + report["near"][NAME + "_face_fierce"]
    if EXPORT:
        os.makedirs(MODELS, exist_ok=True)
        export_glb([body, staff, back, calm, fierce], os.path.join(MODELS, "boss-wukong.glb"), rig, True)
        bpy.context.view_layer.layer_collection.children[fcol.name].hide_viewport = False
        export_glb(far, os.path.join(MODELS, "boss-wukong-far.glb"), rig, True)
        bpy.context.view_layer.layer_collection.children[fcol.name].hide_viewport = True
        export_glb([cloud], os.path.join(MODELS, "boss-wukong-cloud.glb"))
        bpy.context.view_layer.layer_collection.children[cfcol.name].hide_viewport = False
        export_glb([cloud_far], os.path.join(MODELS, "boss-wukong-cloud-far.glb"))
        bpy.context.view_layer.layer_collection.children[cfcol.name].hide_viewport = True
    if PREVIEWS:
        previews(rig, staff, back, calm, fierce, ccol)
    if EXPORT:
        os.makedirs(os.path.dirname(BLEND), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    print(report)
    return report


REPORT = main()
