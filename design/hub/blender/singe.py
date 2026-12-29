"""
Chapardeur, le singe voleur de lanternes (engine/hub/challenges/lantern-thief.ts).

    sculta eval --strict --scene --out <tete.glb> design/hub/blender/singe.sculta
    blender -b --factory-startup -P design/hub/blender/singe.py -- <tete.glb> [planche.png]

Écrit src/assets/models/singe-voleur.glb : un corps, son squelette, ses gestes (motion_kit.py).
Debout, 1 unité de haut environ ; devant -y (glTF : +z). Une couleur par matière.
"""
import bpy
import math
import os
import sys
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
ECO = False
for p in (os.path.join(REPO, "design", "vehicles", "blender", "pilot_kit.py"), os.path.join(HERE, "motion_kit.py")):
    exec(compile(open(p).read(), p, "exec"), globals())
ARGS = sys.argv[sys.argv.index("--") + 1:]
OUT = os.path.join(REPO, "src", "assets", "models", "singe-voleur.glb")
bpy.ops.wm.read_factory_settings(use_empty=True)

COLORS = {
    "fur": "#8a5630", "furdark": "#5a351c", "face": "#f0c898", "vest": "#ffb52e", "vestdark": "#c8402a",
    "red": "#d8362a", "gold": "#ffd24a", "dark": "#2a1a14", "white": "#fffdf4", "mouth": "#7a1f22",
    "tongue": "#f0707a", "glow": "#ffe27a",
}
MATS = {}
for k, h in COLORS.items():
    m = bpy.data.materials.new("singe_" + k)
    m.use_nodes = True
    m.diffuse_color = lin(h)
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = lin(h)
    b.inputs["Roughness"].default_value = 1
    MATS[k] = m
COL = collection("Singe")
V3 = lambda *a: Vector(a)

# ---- les articulations
HEAD = V3(0, -0.035, 0.80)
J = {
    "hip": (0.075, 0.01, 0.345), "knee": (0.098, -0.03, 0.195), "ankle": (0.098, 0.015, 0.045), "toe": (0.108, -0.125, 0.02),
    "shoulder": (0.118, 0.0, 0.585), "elbow": (0.252, 0.012, 0.452), "wrist": (0.386, 0.0, 0.32), "hand": (0.45, -0.012, 0.245),
}
TAIL = [V3(0, 0.075, 0.37), V3(0, 0.18, 0.345), V3(0, 0.285, 0.36), V3(0, 0.375, 0.42), V3(0, 0.43, 0.515), V3(0, 0.45, 0.62), V3(0, 0.42, 0.715)]


def side(k, s):
    x, y, z = J[k]
    return (x * s, y, z)


BONES = [("root", (0, 0, 0), (0, 0, 0.1), None, False),
         ("hips", (0, 0.015, 0.37), (0, 0.01, 0.45), "root", False),
         ("spine", (0, 0.01, 0.45), (0, 0.005, 0.535), "hips", False),
         ("chest", (0, 0.005, 0.535), (0, 0, 0.64), "spine", False),
         ("head", (0, 0, 0.655), (0, -0.02, 0.86), "chest", False),
         ("jaw", tuple(HEAD + V3(0, -0.08, -0.075)), tuple(HEAD + V3(0, -0.23, -0.1)), "head", False)]
for s, n in ((1, "L"), (-1, "R")):
    BONES += [("brow" + n, tuple(HEAD + V3(s * 0.064, -0.18, 0.097)), tuple(HEAD + V3(s * 0.064, -0.18, 0.14)), "head", False),
              ("upperarm." + n, side("shoulder", s), side("elbow", s), "chest", False),
              ("forearm." + n, side("elbow", s), side("wrist", s), "upperarm." + n, False),
              ("hand." + n, side("wrist", s), side("hand", s), "forearm." + n, False),
              ("thigh." + n, side("hip", s), side("knee", s), "hips", False),
              ("shin." + n, side("knee", s), side("ankle", s), "thigh." + n, False),
              ("foot." + n, side("ankle", s), side("toe", s), "shin." + n, False)]
for i in range(6):
    BONES.append((f"tail_{i + 1}", tuple(TAIL[i]), tuple(TAIL[i + 1]), f"tail_{i}" if i else "hips", False))
BONES.append(("lantern", tuple(TAIL[6]), tuple(TAIL[6] + V3(0, 0, -0.2)), "tail_6", False))

# ---- le corps d'un seul tenant : une peau autour des os
V = {"hips": (V3(0, 0.02, 0.36), 0.105, 0.092), "belly": (V3(0, -0.005, 0.455), 0.112, 0.104), "chest": (V3(0, 0.005, 0.56), 0.108, 0.088),
     "neck": (V3(0, 0.0, 0.645), 0.062, 0.06), "top": (V3(0, -0.01, 0.70), 0.06, 0.06)}
EDG = [("hips", "belly"), ("belly", "chest"), ("chest", "neck"), ("neck", "top")]
for s, n in ((1, "L"), (-1, "R")):
    X = lambda k, dx=0, dy=0, dz=0: Vector(side(k, s)) + V3(s * dx, dy, dz)
    V.update({"hip" + n: (X("hip"), 0.066, 0.068), "knee" + n: (X("knee"), 0.046, 0.046), "ankle" + n: (X("ankle"), 0.032, 0.034),
              "heel" + n: (X("ankle", 0, 0.02, -0.018), 0.036, 0.026), "ball" + n: (X("toe", 0, 0.045, 0.004), 0.05, 0.024),
              "toe" + n: (X("toe", 0.004, -0.01, 0), 0.045, 0.02),
              "shoulder" + n: (X("shoulder"), 0.058, 0.055), "elbow" + n: (X("elbow"), 0.037, 0.037), "wrist" + n: (X("wrist"), 0.031, 0.031),
              "palm" + n: (X("wrist", 0.034, -0.004, -0.036), 0.044, 0.032), "fing" + n: (X("hand", 0, 0, 0), 0.036, 0.024),
              "thumb" + n: (X("wrist", 0.012, -0.058, -0.03), 0.019, 0.019)})
    EDG += [("hips", "hip" + n), ("hip" + n, "knee" + n), ("knee" + n, "ankle" + n), ("ankle" + n, "heel" + n), ("ankle" + n, "ball" + n),
            ("ball" + n, "toe" + n), ("chest", "shoulder" + n), ("shoulder" + n, "elbow" + n), ("elbow" + n, "wrist" + n),
            ("wrist" + n, "palm" + n), ("palm" + n, "fing" + n), ("palm" + n, "thumb" + n)]
prev = "hips"
for i, p in enumerate(TAIL):
    r = 0.03 - 0.0022 * i
    V[f"t{i}"] = (p, r, r)
    EDG.append((prev, f"t{i}"))
    prev = f"t{i}"
body = skin_body("Singe", V, EDG, COL, sub=2, decimate=0.33)
cuts(body, ys=(0.405, 0.432, 0.63), zs=(0.045,), xs=(-0.155, -0.045, 0.045, 0.155),
     where=lambda x, y, z: abs(x) < 0.17 and 0.37 < y < 0.67)


def zone(x, y, z):
    ax = abs(x)
    if y > 0.405 and y < 0.63 and ax < 0.155 and z > -0.09:
        # (le gilet, ouvert sur le ventre clair)
        return "face" if z > 0.045 and ax < 0.045 else "vestdark" if y < 0.432 else "vest"
    if ax > 0.395 or (y < 0.036 and z > 0.02):
        return "face"
    if z < -0.40 and y > 0.6:
        return "furdark"
    return "fur"


paint(body, {k: MATS[k] for k in ("fur", "furdark", "face", "vest", "vestdark")}, zone)

rig = build_rig("Singe_rig", BONES, COL)

# ---- les poids : chaque point suit les os les plus proches, de son côté du corps
SEG = {b[0]: (Vector(b[1]), Vector(b[2])) for b in BONES}
SOFT = [b[0] for b in BONES if b[0] not in ("root", "head", "jaw", "browL", "browR", "lantern")] + ["head"]


def gap(p, a, b):
    d = b - a
    k = max(0, min(1, (p - a).dot(d) / d.length_squared))
    return (p - a - d * k).length


for n in SOFT:
    body.vertex_groups.new(name=n)
for v in body.data.vertices:
    p = v.co
    W = {}
    arm, tail = abs(p.x) > 0.15 and p.z > 0.2, p.y > 0.1
    for n in SOFT:
        if n[-2:] in (".L", ".R") and (p.x > 0) != n.endswith(".L") and abs(p.x) > 0.012:
            continue
        is_arm, is_leg = n[:4] in ("uppe", "fore", "hand"), n[:4] in ("thig", "shin", "foot")
        if (arm and (is_leg or n.startswith(("tail", "hips")))) or (tail and p.z > 0.12 and not n.startswith(("tail", "hips"))):
            continue
        if p.z < 0.3 and abs(p.x) < 0.2 and not tail and (is_arm or n in ("spine", "chest", "head")):
            continue
        if n == "head" and p.z < 0.63 or n.startswith("tail") and p.y < 0.06:
            continue
        d = gap(p, *SEG[n])
        W[n] = 1 / (d + 0.012) ** 5
    top = sorted(W.items(), key=lambda q: -q[1])[:4]
    total = sum(w for _, w in top)
    for n, w in top:
        if w / total > 0.02:
            body.vertex_groups[n].add([v.index], w / total, "REPLACE")

# ---- la tête et la lanterne sculptées (singe.sculta)
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=ARGS[0])
parts = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
BUDGET = {"crane": 1.0, "museau": 0.7, "menton": 0.7, "verre": 1.0}
for o in parts:
    piece, color, bone = o.name.split(".")[0].split("__")
    # (deux pièces en miroir partagent leur maillage : chacune le sien)
    o.data = o.data.copy()
    o.data.transform(o.matrix_world)
    o.parent = None
    o.matrix_world = Matrix.Identity(4)
    o.data.transform(Matrix.Translation(TAIL[6] if bone == "lantern" else HEAD))
    if len(o.data.polygons) > 90 and piece not in ("crane", "face"):
        o.modifiers.new("dec", "DECIMATE").ratio = 0.62
        apply_all(o)
    o.data.materials.clear()
    o.data.materials.append(MATS[color])
    for poly in o.data.polygons:
        poly.material_index = 0
    link(o, COL)
    rigid(o, bone)
for o in [o for o in bpy.data.objects if o not in before and o.type == "EMPTY"]:
    bpy.data.objects.remove(o)
join_into(parts, body)
md = body.modifiers.new("Armature", "ARMATURE")
md.object = rig
body.parent = rig
print("TRIANGLES", tris(body), "SOMMETS", len(body.data.vertices), "OS", len(rig.data.bones))

# ============================================================== les gestes
B = Body(
    rig, "hips",
    {"hand.L": ("upperarm.L", "forearm.L", (0.2, 1, 0.1)), "hand.R": ("upperarm.R", "forearm.R", (-0.2, 1, 0.1)),
     "foot.L": ("thigh.L", "shin.L", (0.25, -1, 0)), "foot.R": ("thigh.R", "shin.R", (-0.25, -1, 0))},
    chains=[{"name": "tail", "bones": [f"tail_{i}" for i in range(1, 7)], "lag": 0.055, "curl": [(0, 0, 0)]}],
    hung="lantern",
    contacts=[("foot.L", "tail", 0.02), ("foot.R", "tail", 0.02), ("foot.L", "head", 0.045), ("foot.R", "head", 0.045),
              ("hand.L", "tail", 0.02), ("hand.R", "tail", 0.02)],
)
B.scaled = ("jaw",)


def both(name, xyz):
    x, y, z = xyz
    return {name + ".L": (x, y, z), name + ".R": (x, -y, -z)}


def to(end, x, y, z):
    return {f"to:{end}.L": (x, y, z), f"to:{end}.R": (-x, y, z)}


def face(open_=0.0, brow=0.0, up=0.0):
    """La bouche ouverte (0..1), les sourcils froncés (+) ou levés"""
    return {"jaw": (26 * open_, 0, 0), "browL": (0, 20 * brow, 0), "browR": (0, -20 * brow, 0)}


STAND = {**to("foot", 0.1, 0.015, 0.045), "at": (0, 0, -0.025)}


def galop(t):
    """À quatre pattes, comme un vrai singe pressé : les pieds poussent ensemble, le corps
    s'allonge en l'air, les mains se posent, l'échine s'arrondit et ramène les pieds"""
    pose = {}
    # (l'échine : tendue en l'air à 0,3 ; ronde quand les pieds passent devant, à 0,85)
    arch = math.cos(2 * math.pi * (t - 0.85))
    lift = path([(0.0, 0.0), (0.14, 0.02), (0.32, 0.12), (0.5, 0.03), (0.68, -0.01), (0.84, 0.07)], t)
    pitch = path([(0.0, 58), (0.18, 52), (0.36, 68), (0.56, 82), (0.78, 74)], t)
    pose["at"] = (0, 0.12 - 0.03 * arch, -0.06 + lift + 0.02 * arch)
    pose["hips"] = (pitch - 8 + 16 * arch, 2 * wave(t), 3 * wave(t, 0.1))
    pose["spine"] = (4 + 15 * arch, 0, -3 * wave(t))
    pose["chest"] = (-6 + 9 * arch, 0, -4 * wave(t, 0.05))
    # (la tête reste droite : il regarde où il va)
    pose["abs:head"] = (6 + 5 * wave(t, 0.1), 3 * wave(t, 0.2), 4 * wave(t))
    pose.update(face(0.35 + 0.25 * wave(t, 0.3), 0.7))
    for n, s, late in (("L", 1, 0.0), ("R", -1, 0.05)):
        u = (t - late) % 1
        # (le pied : posé loin devant à 0,93, il pousse jusqu'à 0,17, puis revient plié)
        pose["to:foot." + n] = path([(0.05, (s * 0.115, 0.12, 0.045)), (0.17, (s * 0.10, 0.40, 0.07)), (0.32, (s * 0.09, 0.47, 0.24)),
                                     (0.52, (s * 0.11, 0.26, 0.22)), (0.74, (s * 0.15, -0.10, 0.15)), (0.93, (s * 0.14, -0.13, 0.05))], u)
        pose["abs:foot." + n] = (path([(0.05, 5), (0.17, 55), (0.32, 95), (0.52, 60), (0.74, 0), (0.93, -14)], u), 0, 0)
        w = (t - late * 1.6) % 1
        # (la main : elle se pose loin devant à 0,46, tire jusqu'à 0,70)
        pose["to:hand." + n] = path([(0.02, (s * 0.13, -0.24, 0.26)), (0.22, (s * 0.12, -0.62, 0.36)), (0.36, (s * 0.12, -0.72, 0.20)),
                                     (0.47, (s * 0.12, -0.64, 0.075)), (0.58, (s * 0.12, -0.38, 0.07)), (0.70, (s * 0.12, -0.10, 0.09)),
                                     (0.86, (s * 0.14, -0.06, 0.20))], w)
        pose["abs:hand." + n] = (path([(0.02, 35), (0.22, 10), (0.36, -12), (0.47, -40), (0.58, -30), (0.70, 20), (0.86, 48)], w), s * 32, 0)
        pose["pole:hand." + n] = (s * 0.45, 1, 0.25)
    # (la queue haute, en crosse, la lanterne au bout)
    a = 6 * wave(t, 0.15)
    pose["curl:tail"] = [(-62 + a, 0, 5 * wave(t)), (-12 + a, 0, 4 * wave(t)), (2 + a, 0, 0), (14 + a, 0, 0), (24, 0, 0), (28, 0, 0)]
    pose["wind"] = (0, 0.10, 0)
    return pose


def roue(t):
    """La roue : il tend les bras, plante une main puis l'autre, passe, retombe sur ses pieds.
    Une seule fois, de face ; le jeu l'avance vers sa gauche"""
    turn = 360 * path([(0, 0), (0.14, 0.0), (0.32, 0.22), (0.5, 0.5), (0.68, 0.78), (0.86, 1.0), (1, 1)], t, loop=False)
    k = ease(0.0, 0.16, t) * (1 - ease(0.84, 1.0, t))
    dip = math.sin(math.pi * ease(0, 0.16, t)) + math.sin(math.pi * ease(0.84, 1, t))
    spread = 0.25 + 0.75 * k
    pose = {"root": (0, turn, 0), "pivot": 0.42, "ground": True}
    pose["hips"] = (2 + 6 * dip, 0, 0)
    pose["spine"] = (4 * dip, 5 * wave(t) * k, 0)
    pose["chest"] = (-4 * k, 6 * wave(t, 0.05) * k, 0)
    pose["head"] = (-14 * k, -8 * wave(t) * k, 0)
    pose.update(face(0.9 * k + 0.2, -0.6))
    for n, s in (("L", 1), ("R", -1)):
        # (les bras : le long du corps, puis au-dessus de la tête, grands ouverts)
        out = mix((s * 0.30, -0.10, 0.36), (s * 0.26, -0.03, 1.02), k)
        pose["to:hand." + n] = out
        pose["pole:hand." + n] = mix((s * 0.2, 1, 0.1), (s, 0.4, 0), k)
        late = wave(t, 0.25 * s) * 0.10 * k
        leg = mix((s * 0.10, 0.015, 0.045), (s * (0.27 + late), 0.02, 0.085 + 0.05 * abs(late)), k)
        pose["to:foot." + n] = (leg[0], leg[1], leg[2] + 0.0)
        pose["pole:foot." + n] = mix((s * 0.25, -1, 0), (s * 0.7, -0.7, 0), k)
        pose["abs:foot." + n] = (35 * k, 0, s * 25 * k)
    pose["at"] = (0, 0, -0.03 - 0.05 * dip)
    pose["curl:tail"] = [(-30, 0, 0), (6, 0, 0), (12, 0, 0), (12, 0, 0), (12, 0, 0), (10, 0, 0)]
    return pose


def joie(t):
    """Il saute de joie, bras en l'air : il se tasse, bondit, agite les mains, amortit"""
    up = path([(0.0, -0.10), (0.10, -0.13), (0.24, 0.05), (0.42, 0.30), (0.60, 0.06), (0.70, -0.09), (0.84, -0.03)], t)
    air = max(0.0, up)
    squat = max(0.0, -up) / 0.13
    pose = {"at": (0, 0.02 * squat, up), "hips": (10 * squat - 6 * (1 - squat), 0, 0)}
    pose["spine"] = (10 * squat - 6 * air / 0.3, 4 * wave(t), 0)
    pose["chest"] = (4 * squat - 10 * air / 0.3, 4 * wave(t, 0.1), 0)
    pose["head"] = (-8 - 10 * air / 0.3 + 4 * squat, 8 * wave(t, 0.1), 0)
    pose.update(face(0.3 + 0.7 * air / 0.3, -0.8))
    for n, s in (("L", 1), ("R", -1)):
        tuck = max(0, air - 0.03)
        pose["to:foot." + n] = (s * (0.105 + 0.25 * tuck), 0.015 + 0.25 * tuck, 0.045 + max(0, up - 0.01) * 1.05)
        pose["abs:foot." + n] = (110 * tuck, 0, s * 12)
        shake = wave(t * 3, 0.25 * s)
        pose["to:hand." + n] = mix((s * 0.34, 0.06, 0.40 + up), (s * (0.27 + 0.05 * shake), -0.05, 0.98 + up + 0.02 * shake), ease(-0.10, 0.14, up))
        pose["pole:hand." + n] = (s, 0.5, -0.2)
        pose["abs:hand." + n] = (0, -s * (70 + 25 * shake) * ease(-0.05, 0.1, up), 0)
    pose["curl:tail"] = [(-28 + 60 * up, 0, 10 * wave(t)), (0, 0, 8 * wave(t, 0.9)), (8, 0, 0), (10, 0, 0), (12, 0, 0), (12, 0, 0)]
    return pose


def nargue(t):
    """« Nananère » : penché vers nous, les pouces aux oreilles, les mains qui battent, la
    langue tirée, il se dandine d'un pied sur l'autre"""
    sway = wave(t)
    pose = {"at": (0.045 * sway, 0.05, -0.055 - 0.018 * abs(wave(t, 0.25))), "hips": (24, 5 * sway, 8 * sway)}
    pose["spine"] = (10, -4 * sway, 4 * sway)
    pose["chest"] = (4, -5 * sway, 4 * sway)
    pose["abs:head"] = (4 + 5 * wave(2 * t, 0.2), 15 * wave(t, -0.08), 4 * sway)
    pose.update(face(1.0, -0.7 + 0.5 * wave(2 * t)))
    pose["scl:jaw"] = (1, 1.18, 1)
    for n, s in (("L", 1), ("R", -1)):
        pose["to:foot." + n] = (s * 0.125, 0.015, 0.045 + 0.055 * max(0, -s * wave(t, -0.02)))
        pose["abs:foot." + n] = (-14 * max(0, -s * sway), 0, s * 16)
        pose["to:hand." + n] = (s * 0.27 + 0.045 * sway + 0.05 * wave(t, -0.08), -0.20, 0.74 - 0.03 * s * wave(t, -0.08))
        pose["pole:hand." + n] = (s, 0.3, -0.5)
        pose["abs:hand." + n] = (-20, -s * (95 + 24 * wave(4 * t, 0.0)), 0)
    pose["curl:tail"] = [(-34, 0, -14 * sway), (-6, 0, -12 * wave(t, -0.08)), (6, 0, -8 * wave(t, -0.15)), (12, 0, 0), (16, 0, 0), (16, 0, 0)]
    return pose


def derriere(t):
    """De dos, penché, il tortille du derrière et se tape la fesse en regardant par-dessus
    son épaule (le jeu le tourne)"""
    sway = wave(2 * t)
    slap = max(0.0, wave(2 * t, -0.15)) ** 2
    pose = {"at": (0.06 * sway, -0.03, -0.045 - 0.015 * abs(sway)), "hips": (46, 9 * sway, 13 * sway)}
    pose["spine"] = (14, -6 * sway, -7 * sway + 8)
    pose["chest"] = (4, -5 * sway, -4 * sway + 18)
    pose["abs:head"] = (6, 12 * wave(t), 138 + 6 * wave(t, 0.1))
    pose.update(face(0.6 + 0.3 * wave(2 * t, 0.2), -0.5))
    for n, s in (("L", 1), ("R", -1)):
        pose["to:foot." + n] = (s * 0.14, 0.02, 0.045 + 0.02 * max(0, -s * sway))
        pose["abs:foot." + n] = (0, 0, s * 18)
    pose["to:hand.L"] = (0.19 + 0.06 * sway + 0.10 * (1 - slap), 0.13 + 0.06 * (1 - slap), 0.40)
    pose["pole:hand.L"] = (1, 0.3, 0.6)
    pose["abs:hand.L"] = (60, 30, 0)
    pose["to:hand.R"] = (-0.17 + 0.03 * sway, -0.19, 0.235)
    pose["pole:hand.R"] = (-1, 0.2, 0.2)
    pose["curl:tail"] = [(-66, 0, 16 * sway), (-14, 0, 12 * wave(2 * t, -0.1)), (4, 0, 8 * wave(2 * t, -0.2)), (16, 0, 0), (22, 0, 0), (24, 0, 0)]
    return pose


def rire(t):
    """Plié de rire : une main sur le ventre, l'autre qui nous montre du doigt"""
    ha = wave(4 * t)
    slow = wave(t)
    pose = {"at": (0.012 * slow, 0.035, -0.05 + 0.010 * ha), "hips": (4 + 8 * slow, 0, -6)}
    pose["spine"] = (4 + 10 * slow + 3 * ha, 0, -4)
    pose["chest"] = (2 + 10 * slow + 5 * ha, 3 * slow, -4)
    pose["head"] = (-22 + 10 * slow - 5 * ha, 8 * slow, 12)
    pose.update(face(0.75 + 0.25 * ha, -0.9))
    pose.update(to("foot", 0.12, 0.015, 0.045))
    pose["abs:foot.L"], pose["abs:foot.R"] = (0, 0, 14), (0, 0, -14)
    pose["to:hand.R"] = (-0.05, -0.145 - 0.02 * slow, 0.46 + 0.008 * ha)
    pose["pole:hand.R"] = (-1, 0.1, -0.1)
    pose["abs:hand.R"] = (-60, 60, 0)
    pose["to:hand.L"] = (0.17, -0.40, 0.60 + 0.02 * ha)
    pose["pole:hand.L"] = (0.8, 0.2, -0.6)
    pose["abs:hand.L"] = (-52, -28, 0)
    pose["curl:tail"] = [(-30, 0, 10 * slow), (0, 0, 9 * wave(t, -0.1)), (8, 0, 7 * wave(t, -0.2)), (12, 0, 0), (14, 0, 0), (14, 0, 0)]
    return pose


def recule(t):
    """Il court à reculons, face à nous, à petits pas, et tire la langue"""
    pose = {"at": (0.012 * wave(t), 0.0, -0.045 + 0.022 * wave(2 * t, 0.1)), "hips": (-4, 3 * wave(t), 8 * wave(t))}
    pose["spine"] = (10, 0, -6 * wave(t))
    pose["chest"] = (8, 0, -6 * wave(t))
    pose["abs:head"] = (2, 10 * wave(t, 0.1), 0)
    pose.update(face(1.0, -0.6))
    pose["scl:jaw"] = (1, 1.18, 1)
    for n, s, late in (("L", 1, 0.0), ("R", -1, 0.5)):
        pose["to:foot." + n] = path([(0.0, (s * 0.09, 0.16, 0.05)), (0.25, (s * 0.09, -0.02, 0.045)), (0.5, (s * 0.09, -0.17, 0.05)),
                                     (0.75, (s * 0.10, 0.0, 0.17))], t + late)
        pose["abs:foot." + n] = (path([(0.0, 26), (0.25, 0), (0.5, -8), (0.75, 34)], t + late), 0, s * 6)
        pose["to:hand." + n] = (s * 0.27 + 0.03 * wave(t, 0.1), -0.13, 0.75 + 0.02 * wave(2 * t))
        pose["pole:hand." + n] = (s, 0.3, -0.5)
        pose["abs:hand." + n] = (-20, -s * (95 + 26 * wave(2 * t)), 0)
    pose["curl:tail"] = [(-44, 0, 6 * wave(t)), (-4, 0, 6 * wave(t, -0.1)), (8, 0, 0), (14, 0, 0), (18, 0, 0), (20, 0, 0)]
    return pose


GESTES = [("galop", 0.40, galop, True), ("roue", 0.80, roue, False), ("joie", 0.72, joie, True), ("nargue", 0.90, nargue, True),
          ("derriere", 0.90, derriere, True), ("rire", 1.30, rire, True), ("recule", 0.34, recule, True)]
for name, seconds, fn, loop in GESTES:
    B.action(name, seconds, fn, loop)

for o in bpy.context.view_layer.objects:
    o.select_set(False)
body.select_set(True)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_skins=True, export_animations=True,
                          export_animation_mode="ACTIONS", export_texcoords=False, export_normals=False, export_morph=False, export_force_sampling=True,
                          export_optimize_animation_size=True)
print("ECRIT", OUT, os.path.getsize(OUT))

# ---- la planche : chaque geste, image par image
if len(ARGS) > 1:
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light, sh.color_type, sh.show_cavity = "STUDIO", "MATERIAL", True
    sc.view_settings.view_transform = "Standard"
    cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 1.9
    sc.render.resolution_x = sc.render.resolution_y = 190
    sc.render.film_transparent = True
    ONLY = ARGS[2].split(",") if len(ARGS) > 2 else None
    os.makedirs(ARGS[1], exist_ok=True)
    for name, seconds, fn, loop in GESTES:
        if ONLY and name not in ONLY:
            continue
        rig.animation_data.action = bpy.data.actions[name]
        n = round(seconds * 30)
        for v, d in (("a", V3(1, -0.12, 0.12)), ("b", V3(-0.3, -1, 0.15) if name not in ("galop",) else V3(0.35, 1, 0.3))):
            cam.location = V3(0, 0, 0.6) + d.normalized() * 6
            cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
            for i in range(8):
                f = i * n / (8 if loop else 7)
                sc.frame_set(int(f), subframe=f - int(f))
                sc.render.filepath = os.path.join(ARGS[1], f"{name}-{v}-{i}.png")
                bpy.ops.render.render(write_still=True)
