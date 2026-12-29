"""
Les gestes de Wukong (2026-12-29), avec le moteur du singe voleur
(design/hub/blender/motion_kit.py). wukong_kit.py donne ses postures (POSES) ; ici, ce qui
les relie : les pieds plantés au sol, le bassin qui part avant le bras, la queue et
l'écharpe qui traînent, un souffle qui ne s'arrête jamais.

Les temps du combat ne bougent pas : la frappe touche à 9/24 s (SWING_BLOW, wukong-view.ts).
« attente » : debout dans son arène sur l'île, il respire, change de jambe d'appui, regarde
autour de lui (boss-waiting.ts). « tourne_gauche », « tourne_droite » : quatre petits pas sur
place ; le jeu tourne le corps au même rythme (boss-turn.ts), un pied posé ne glisse donc pas.
"""
import bpy
import math
from mathutils import Quaternion, Vector

FPS = 30
CHAINS = ("tail", "scarf")
# le bassin mène, le bâton suit (s d'avance sur le geste)
# le demi-tour : son angle, sa durée, quand le corps tourne, quand chaque pied se lève
# (À GARDER ÉGAL à boss-turn.ts : TURN_ANGLE, TURN_TIME, turned)
TURN_ANGLE, TURN_TIME, TURN_SPAN = 60, 0.9, (0.04, 0.96)
TURN_STEPS = {"first": ((0.04, 0.27), (0.50, 0.73)), "second": ((0.27, 0.50), (0.73, 0.96))}
LEAD = {"pelvis": 0.05, "spine": 0.04, "chest": 0.025, "upperarm": 0.012, "head": 0.03, "neck": 0.03}


def make(rig, poses, kit):
    """poses : {geste: [(image à 24/s, posture, au sol)]} ; kit : motion_kit"""
    ease, mix, path, rot, wave = kit.ease, kit.mix, kit.path, kit.rot, kit.wave
    bpy.context.scene.render.fps = FPS
    body = kit.Body(
        rig, "pelvis",
        {"hand.L": ("upperarm.L", "forearm.L", (0.5, 1, 0.2)), "hand.R": ("upperarm.R", "forearm.R", (-0.5, 1, 0.2)),
         "foot.L": ("thigh.L", "shin.L", (0.15, -1, 0)), "foot.R": ("thigh.R", "shin.R", (-0.15, -1, 0))},
        chains=[{"name": "tail", "bones": [f"tail_{i}" for i in range(1, 5)], "lag": 0.11, "curl": [(0, 0, 0)]},
                {"name": "scarf", "bones": [f"scarf_{i}" for i in range(1, 4)], "lag": 0.14, "curl": [(0, 0, 0)]}],
        contacts=[(f"{b}.{n}", at, r) for n in "LR" for b, at, r in (("shin", "head", 0.18), ("foot", "head", 0.25), ("foot", "tail", 0.08))],
    )
    body.scaled = ("hand.L", "hand.R")
    body.slides = ("m_staff",)
    slack = [0.0]

    def fk(P, ground):
        """Une posture de wukong_kit -> chaque os par rapport au précédent, et leurs places"""
        pose = {k: v for k, v in P.items() if not k.startswith("loc:")}
        pose["shift"] = P.get("loc:root", (0, 0, 0))
        pose["at"] = P.get("loc:pelvis", (0, 0, 0))
        pose["ground"] = ground
        for name in CHAINS:
            pose["curl:" + name] = [P.get(b, (0, 0, 0)) for b in body.bones if b.startswith(name + "_")]
        body.reset()
        G, H = body.solve(pose)
        lift = Vector(pose["shift"]) if ground else Vector((0, 0, 0))
        local = {}
        for b in body.bones:
            p = body.parent[b]
            local[b] = ((G[p].inverted() @ G[b]) if p else G[b]).to_quaternion()
        return {
            "local": local,
            "whole": {b: G[b].to_quaternion() for b in ("m_staff", "foot.L", "foot.R")},
            "pelvis": tuple(H["pelvis"] + lift - body.P["pelvis"]),
            "foot": {n: tuple(H["foot." + n] + lift) for n in "LR"},
            "knee": {n: tuple(G["shin." + n] @ Vector((0, -1, 0))) for n in "LR"},
            "slide": P.get("slide:m_staff", 0.0),
            "scale": {n: P.get("scl:hand." + n, (1, 1, 1)) for n in "LR"},
        }

    def turned(keys, t, loop, pick):
        """Une rotation le long des clés, douce, du même côté"""
        out, last = [], None
        for when, key in keys:
            q = pick(key).copy()
            if last is not None and last.dot(q) < 0:
                q.negate()
            last = q
            out.append((when, tuple(q)))
        return Quaternion(path(out, t, loop)).normalized()

    def keyed(name):
        """Le geste des postures : (durée, pose(t)), le corps en vagues, les pieds plantés"""
        frames = poses[name]
        # (la dernière image d'une boucle : la première)
        loop = frames[0][1] is frames[-1][1] and name in ("levitate", "surf_cloud")
        start = frames[0][0] if loop else 0
        seconds = (frames[-1][0] - start) / 24
        used = frames[:-1] if loop else frames
        keys = [((f - start) / 24 / seconds, fk(P, ground)) for f, P, ground in used]

        def at(t):
            place = lambda pick, late=0.0: path([(w, pick(k)) for w, k in keys], t + late / seconds if loop else max(0, min(1, t + late / seconds)), loop)
            pose = {"at": place(lambda k: k["pelvis"], 0.03)}
            for b in body.bones[1:]:
                lead = LEAD.get(b.split(".")[0], 0.0) / seconds
                when = t + lead if loop else max(0, min(1, t + lead))
                pose[b] = turned(keys, when, loop, lambda k, b=b: k["local"][b])
            pose["abs:m_staff"] = turned(keys, t, loop, lambda k: k["whole"]["m_staff"])
            pose["slide:m_staff"] = place(lambda k: k["slide"])
            for chain in CHAINS:
                pose["curl:" + chain] = [pose.pop(b) for b in body.bones if b.startswith(chain + "_")]
            for n in "LR":
                pose["to:foot." + n] = place(lambda k: k["foot"][n])
                pose["pole:foot." + n] = place(lambda k: k["knee"][n])
                pose["abs:foot." + n] = turned(keys, t, loop, lambda k: k["whole"]["foot." + n])
                pose["scl:hand." + n] = place(lambda k: k["scale"][n])
            return pose

        return seconds, at, loop, keys

    def add(pose, b, *xyz):
        """Un petit mouvement par-dessus une posture"""
        old = pose.get(b, (0, 0, 0))
        q = old if isinstance(old, Quaternion) else rot(*old).to_quaternion()
        pose[b] = rot(*xyz).to_quaternion() @ q

    def ripple(pose, name, t, size, turns=1, up=0.0):
        """Une vague qui descend la queue ou l'écharpe"""
        curl = pose["curl:" + name]
        for i, one in enumerate(curl):
            q = one if isinstance(one, Quaternion) else rot(*one).to_quaternion()
            a = size * (0.5 + 0.35 * i)
            curl[i] = rot(up * wave(turns * t, 0.3 - 0.13 * i), 0, a * wave(turns * t, -0.14 * i)).to_quaternion() @ q

    def breathe(pose, t, size=1.0):
        """Le souffle : le ventre, puis la poitrine, puis la tête qui compense"""
        add(pose, "spine", 0.9 * size * wave(t), 0, 0)
        add(pose, "chest", -2.6 * size * wave(t, -0.06), 0, 0)
        add(pose, "head", 1.8 * size * wave(t, -0.12), 0, 0)
        for n, s in (("L", 1), ("R", -1)):
            add(pose, "upperarm." + n, 0, -s * 1.8 * size * wave(t, -0.1), 0)

    def still(name):
        key = fk(poses[name][0][1], poses[name][0][2])

        def base():
            pose = {b: key["local"][b] for b in body.bones[1:]}
            pose["at"] = key["pelvis"]
            pose["abs:m_staff"] = key["whole"]["m_staff"]
            pose["slide:m_staff"] = key["slide"]
            for chain in CHAINS:
                pose["curl:" + chain] = [pose.pop(b) for b in body.bones if b.startswith(chain + "_")]
            for n in "LR":
                pose["to:foot." + n] = key["foot"][n]
                pose["pole:foot." + n] = key["knee"][n]
                pose["abs:foot." + n] = key["whole"]["foot." + n]
                pose["scl:hand." + n] = (1, 1, 1)
            return pose

        return base

    def moved(pose, x=0.0, y=0.0, z=0.0):
        a = pose["at"]
        pose["at"] = (a[0] + x, a[1] + y, a[2] + z)

    def grip(pose, foot, top, hand):
        """La main droite sur le bâton planté : `foot` son bout au sol, `top` là où elle le tient"""
        foot, top = Vector(foot), Vector(top)
        along = (top - foot).normalized()
        staff = Vector((0, 0, 1)).rotation_difference(along)
        G = rot(*hand)
        wrist = top - G @ (body.P["m_staff"] - body.P["hand.R"])
        pose["to:hand.R"] = tuple(wrist)
        pose["abs:hand.R"] = hand
        pose["abs:m_staff"] = staff
        pose["slide:m_staff"] = body.P["m_staff"].z - (top - foot).length

    # ------------------------------------------------------------- les gestes
    on_cloud, on_perch, ready = still("idle_cloud"), still("perch"), still("staff_ready")

    def idle_cloud(t):
        """Debout sur son nuage : il garde l'équilibre, un genou puis l'autre"""
        pose = on_cloud()
        sway = wave(t)
        moved(pose, 0.07 * sway, 0.02 * wave(2 * t), -0.07 - 0.035 * wave(2 * t, 0.1))
        add(pose, "pelvis", 1.5 * wave(2 * t, 0.1), 3.0 * sway, 4 * wave(t, 0.1))
        add(pose, "spine", 0, -2.5 * wave(t, -0.04), -2 * wave(t, 0.06))
        add(pose, "chest", 0, -2.5 * wave(t, -0.08), -2 * wave(t, 0.02))
        add(pose, "head", 0, 1.5 * wave(t, -0.12), 7 * wave(t, -0.2))
        add(pose, "forearm.L", -7 - 6 * wave(2 * t, -0.15), 0, 0)
        add(pose, "upperarm.L", 0, -5 - 4 * wave(t, -0.1), 0)
        pose["abs:m_staff"] = (2 * wave(t, -0.1), 3 * wave(t, -0.15), 0)
        breathe(pose, 2 * t)
        ripple(pose, "tail", t, 13, 1, 5)
        ripple(pose, "scarf", t, 9, 2, 6)
        return pose

    def perch(t):
        """Accroupi sur sa perche : il souffle fort, guette d'un côté puis de l'autre"""
        pose = on_perch()
        look = path([(0.0, 0.0), (0.14, -24.0), (0.36, -26.0), (0.52, 22.0), (0.80, 25.0)], t)
        moved(pose, 0.05 * wave(t, -0.05), 0, 0.03 * wave(3 * t, 0.1))
        add(pose, "pelvis", 1.5 * wave(3 * t), 2.5 * wave(t, -0.05), 0)
        add(pose, "chest", 0, 0, look * 0.25)
        add(pose, "head", 0, look * 0.12, look)
        breathe(pose, 3 * t, 1.7)
        ripple(pose, "tail", t, 15, 1, 8)
        ripple(pose, "scarf", t, 9, 2, 6)
        return pose

    def staff_ready(t):
        """Prêt à frapper : souple sur ses jambes, le bout du bâton qui tourne"""
        pose = ready()
        moved(pose, 0.04 * wave(t), -0.05 * wave(t, 0.25), -0.05 - 0.05 * wave(2 * t))
        add(pose, "pelvis", 1.5 * wave(2 * t, 0.1), 2 * wave(t), 3 * wave(t, 0.2))
        add(pose, "chest", -2 * wave(2 * t, -0.08), 0, -2.5 * wave(t, 0.15))
        add(pose, "head", 1.5 * wave(2 * t, -0.15), 0, 0)
        add(pose, "upperarm.L", 4 * wave(2 * t, -0.1), 3 * wave(t, -0.1), 0)
        add(pose, "hand.L", 10 * wave(2 * t, -0.2), 0, 0)
        add(pose, "upperarm.R", 2 * wave(2 * t, -0.06), 0, 0)
        add(pose, "abs:m_staff", 4 * wave(t, 0.0), 3.5 * wave(t, 0.25), 0)
        ripple(pose, "tail", t, 12, 1, 5)
        ripple(pose, "scarf", t, 9, 2, 5)
        return pose

    swing_time, swing_at, _, swing_keys = keyed("staff_swing")
    home = swing_keys[0][1]

    def staff_swing(t):
        """La frappe : il recule sur sa jambe arrière, s'arme, avance d'un pas dedans, le
        bâton passe, l'élan l'emporte, il se rattrape"""
        pose = swing_at(t)
        s = t * swing_time
        left, right = home["foot"]["L"], home["foot"]["R"]
        # (le pas du pied avant : levé pendant l'armé, posé juste avant la touche)
        k = ease(0.17, 0.35, s) * (1 - ease(0.88, 1.18, s))
        lift = 0.20 * math.sin(math.pi * ease(0.15, 0.35, s)) + 0.13 * math.sin(math.pi * ease(0.88, 1.18, s))
        pose["to:foot.L"] = (left[0] + 0.08 * k, left[1] - 0.42 * k, left[2] + lift)
        # (le pied arrière pivote sur sa pointe)
        heel = ease(0.30, 0.45, s) * (1 - ease(0.85, 1.15, s))
        pose["to:foot.R"] = (right[0], right[1] - 0.05 * heel, right[2] + 0.10 * heel)
        for n in "LR":
            pose["pole:foot." + n] = home["knee"][n]
            pose["abs:foot." + n] = home["whole"]["foot." + n]
        add(pose, "abs:foot.L", -24 * math.sin(math.pi * ease(0.15, 0.35, s)), 0, 0)
        add(pose, "abs:foot.R", 22 * heel, 0, 22 * heel)
        hx, hy, hz = home["pelvis"]
        push = path([(0.0, 0.0), (0.17, 0.16), (0.30, -0.06), (0.42, -0.30), (0.62, -0.33), (0.92, -0.14), (1.333, 0.0)], s, loop=False)
        low = path([(0.0, 0.0), (0.17, -0.10), (0.30, -0.16), (0.42, -0.20), (0.62, -0.13), (0.92, -0.03), (1.333, 0.0)], s, loop=False)
        pose["at"] = (hx + 0.10 * k, hy + push, hz + low)
        return pose

    cast_time, cast_at, _, cast_keys = keyed("cast")

    def cast(t):
        """L'appel à la foudre : il se ramasse, lance le bras au ciel, tremble de l'effort"""
        pose = cast_at(t)
        s = t * cast_time
        k = ease(0.12, 0.34, s) * (1 - ease(1.12, 1.45, s))
        dip = math.sin(math.pi * ease(0.0, 0.26, s)) + 0.6 * math.sin(math.pi * ease(1.15, 1.5, s))
        base = cast_keys[0][1]
        pose["at"] = (base["pelvis"][0] - 0.05 * k, base["pelvis"][1] + 0.06 * k, base["pelvis"][2] - 0.20 * dip - 0.03 + 0.03 * k)
        for n in "LR":
            pose["to:foot." + n], pose["pole:foot." + n] = base["foot"][n], base["knee"][n]
            pose["abs:foot." + n] = base["whole"]["foot." + n]
        add(pose, "spine", 9 * dip, 0, 0)
        add(pose, "head", 8 * dip, 0, 0)
        shake = k * math.sin(2 * math.pi * 7 * s)
        add(pose, "upperarm.L", 0, 1.6 * shake, 0)
        add(pose, "chest", 0.8 * shake, 0, 0)
        ripple(pose, "scarf", s, 16 * k, 2.2, 14 * k)
        ripple(pose, "tail", s, 9 * k, 1.6, 6 * k)
        return pose

    hit_time, hit_at, _, hit_keys = keyed("hit")

    def hit(t):
        """Touché : le coup part de la poitrine, la tête et les bras suivent, un pas en arrière"""
        pose = hit_at(t)
        s = t * hit_time
        base = hit_keys[0][1]
        k = ease(0.0, 0.14, s) * (1 - ease(0.45, 0.82, s))
        for n, late in (("R", 0.0), ("L", 0.07)):
            back = ease(0.02 + late, 0.16 + late, s) * (1 - ease(0.50 + late, 0.74 + late, s))
            lift = 0.14 * (math.sin(math.pi * ease(0.02 + late, 0.16 + late, s)) + math.sin(math.pi * ease(0.50 + late, 0.74 + late, s)))
            x, y, z = base["foot"][n]
            pose["to:foot." + n] = (x, y + (0.38 if n == "R" else 0.14) * back, z + lift)
            pose["pole:foot." + n] = base["knee"][n]
            pose["abs:foot." + n] = base["whole"]["foot." + n]
        x, y, z = base["pelvis"]
        pose["at"] = (x, y + 0.30 * k, z - 0.13 * k)
        return pose

    defeat_time, defeat_at, _, _ = keyed("defeat")

    def defeat(t):
        """Vaincu : il encaisse, ses genoux lâchent, il tombe et souffle"""
        pose = defeat_at(t)
        s = t * defeat_time
        k = ease(1.35, 1.6, s)
        thud = math.exp(-9 * max(0.0, s - 1.30)) * math.sin(22 * max(0.0, s - 1.30))
        add(pose, "chest", 6 * thud, 0, 0)
        add(pose, "head", 9 * thud, 0, 0)
        breathe(pose, (s - 1.35) / 0.65, 1.6 * k)
        return pose

    lev_time, lev_at, _, _ = keyed("levitate")

    def levitate(t):
        """Il plane, poing levé : le corps entier ondule, les jambes traînent"""
        pose = lev_at(t)
        moved(pose, 0.06 * wave(t, 0.25), 0.05 * wave(t, 0.1), 0)
        add(pose, "pelvis", 3 * wave(t, -0.05), 3 * wave(t, 0.2), 0)
        add(pose, "chest", -2.5 * wave(t, -0.15), -2 * wave(t, 0.1), 0)
        x, y, z = pose["to:foot.R"]
        pose["to:foot.R"] = (x + 0.05 * wave(t, 0.1), y + 0.12 * wave(t, -0.25), z + 0.05 * wave(t, -0.2))
        x, y, z = pose["to:foot.L"]
        pose["to:foot.L"] = (x, y + 0.06 * wave(t, -0.15), z + 0.05 * wave(t, -0.1))
        ripple(pose, "tail", t, 9, 1, 6)
        ripple(pose, "scarf", t, 10, 2, 9)
        return pose

    surf_time, surf_at, _, _ = keyed("surf_cloud")

    def surf_cloud(t):
        """Sur son nuage lancé : les genoux avalent les bosses, les bras balancent"""
        pose = surf_at(t)
        moved(pose, 0.05 * wave(t, 0.1), 0, -0.07 - 0.07 * wave(2 * t, 0.15))
        add(pose, "spine", 0, 0, 3 * wave(t, -0.05))
        add(pose, "chest", 3 * wave(2 * t, 0.05), 0, 3 * wave(t, -0.1))
        add(pose, "upperarm.L", 5 * wave(2 * t, -0.1), 6 * wave(t, -0.12), 0)
        add(pose, "upperarm.R", 5 * wave(2 * t, -0.15), 6 * wave(t, -0.17), 0)
        ripple(pose, "tail", t, 12, 2, 8)
        ripple(pose, "scarf", t, 13, 3, 10)
        return pose

    def attente(t):
        """Il attend, appuyé d'une main sur son bâton planté, l'autre au creux de la hanche :
        le poids d'une jambe à l'autre, deux coups d'œil, la queue et l'écharpe au vent"""
        # (1 : sur sa jambe droite ; -1 : sur la gauche)
        side = 1 - 2 * ease(0.40, 0.54, t) + 2 * ease(0.86, 1.0, t)
        going = math.sin(math.pi * ease(0.40, 0.54, t)) + math.sin(math.pi * ease(0.86, 1.0, t))
        air = wave(3 * t)
        look = 34 * ease(0.10, 0.17, t) - 34 * ease(0.30, 0.37, t) - 30 * ease(0.58, 0.65, t) + 30 * ease(0.78, 0.85, t)
        pose = {"pelvis": (-3, 5.5 * side, 10 + 3 * side), "scl:hand.L": (1, 1, 1), "scl:hand.R": (1, 1, 1)}
        x, y, z = (-0.13 * side, 0.02 + 0.015 * wave(t, 0.1), -0.055 - 0.02 * going + 0.008 * air)
        pose["at"] = (x, y, z)
        pose["spine"] = (3 + 0.8 * air, -4.5 * side, -3 * side)
        pose["chest"] = (-4 - 2.4 * wave(3 * t, -0.06), -3.5 * side + 1.0 * wave(t, 0.2), -3 + 0.10 * look)
        pose["neck"] = (2, 0.5 * side, 0.2 * look)
        pose["head"] = (2 + 1.7 * wave(3 * t, -0.13) - 3 * ease(0.60, 0.68, t) * (1 - ease(0.76, 0.84, t)), 3 * side - 0.10 * look, 0.62 * look - 5)
        for n, s in (("L", 1), ("R", -1)):
            free = max(0.0, s * side)
            pose["to:foot." + n] = (s * 0.46, -0.14 if n == "L" else 0.10, 0.28)
            pose["abs:foot." + n] = (0, 0, s * 17)
            pose["pole:foot." + n] = (s * (0.3 + 0.15 * free), -1, 0)
        # (la main droite tient le bâton : il ne bouge que d'un rien, le bras suit)
        grip(pose, (-1.22, -0.62, 0.0), (-1.13 + 0.025 * wave(t, 0.1) - 0.02 * side, -0.60 + 0.02 * wave(t, 0.3), 2.62 + 0.012 * air), (-72, 0, 14))
        pose["pole:hand.R"] = (-0.9, 0.7, -0.5)
        # (la gauche, sur la hanche : elle suit le bassin et le souffle)
        pose["to:hand.L"] = (0.69 + x * 0.9 + 0.01 * air, -0.10 + y, 2.06 + z - 0.03 * side)
        pose["pole:hand.L"] = (1, 0.75, 0.05 * air)
        pose["abs:hand.L"] = (10, 62, 0)
        pose["curl:tail"] = [(-20, 0, 9 * wave(2 * t)), (8 + 5 * wave(2 * t, -0.1), 0, 12 * wave(2 * t, -0.13)),
                             (10 + 6 * wave(2 * t, -0.2), 0, 15 * wave(2 * t, -0.27)), (6 + 9 * wave(2 * t, -0.3), 0, 18 * wave(2 * t, -0.42))]
        pose["curl:scarf"] = [(-6 + 6 * wave(3 * t), 0, 6 * wave(2 * t, 0.2)), (5 * wave(3 * t, -0.17), 0, 9 * wave(2 * t, 0.05)),
                              (9 * wave(3 * t, -0.34), 0, 12 * wave(2 * t, -0.1))]
        return pose

    def tourne(way):
        """`way` 1 : vers sa gauche ; le pied de ce côté part le premier"""
        def at(t):
            pose = attente(0.05)
            done = ease(*TURN_SPAN, t)
            busy = ease(0.0, 0.14, t) * (1 - ease(0.86, 1.0, t))
            shift = 0.0
            for n, s in (("L", 1), ("R", -1)):
                steps = TURN_STEPS["first" if s == way else "second"]
                gone = sum(ease(a, b, t) for a, b in steps) / 2
                up = sum(math.sin(math.pi * ease(a, b, t)) for a, b in steps)
                # (dans le repère du corps, qui tourne : le pied posé recule d'autant)
                back = rot(0, 0, way * TURN_ANGLE * (gone - done))
                x, y, z = pose["to:foot." + n]
                p = back @ Vector((x, y, 0))
                pose["to:foot." + n] = (p.x, p.y, z + 0.17 * up)
                pose["abs:foot." + n] = (-16 * up, 0, s * 17 + way * TURN_ANGLE * (gone - done))
                pose["pole:foot." + n] = tuple(back @ Vector((s * 0.35, -1, 0)))
                # (le poids passe sur l'autre jambe)
                shift -= s * 0.10 * up
            x, y, z = pose["at"]
            pose["at"] = (x * (1 - busy) + shift, y, z - 0.05 * busy + 0.02 * abs(shift) / 0.10)
            pose["pelvis"] = (-3 + 4 * busy, 5.5 * (1 - busy) - 26 * shift, 13)
            pose["spine"] = (3, -4.5 * (1 - busy) + 14 * shift, -3 + way * 5 * busy)
            pose["chest"] = (-4, -3.5 * (1 - busy) + 14 * shift, -3 + way * 6 * busy)
            # (la tête est déjà tournée vers toi)
            pose["head"] = (2, 0, -5 + way * 12 * busy)
            # (il soulève son bâton, le repose à la fin)
            lift = 0.20 * busy
            grip(pose, (-1.22, -0.62, lift), (-1.12 + shift * 0.5, -0.60, 2.62 + lift * 0.8), (-72, 0, 14))
            pose["to:hand.L"] = (0.69 + pose["at"][0] * 0.9, -0.10 + y, 2.06 + pose["at"][2])
            pose["curl:tail"] = [(-20, 0, -way * 16 * busy), (8, 0, -way * 14 * busy), (10, 0, -way * 12 * busy), (6, 0, -way * 10 * busy)]
            pose["curl:scarf"] = [(-6, 0, -way * 12 * busy), (0, 0, -way * 10 * busy), (0, 0, -way * 8 * busy)]
            return pose
        return at

    made = [
        # (nom, durée, pose, en boucle, une clé toutes les n images)
        ("idle_cloud", 4.0, idle_cloud, True, 3), ("perch", 4.0, perch, True, 3), ("staff_ready", 1.6, staff_ready, True, 2),
        ("staff_swing", swing_time, staff_swing, False, 1), ("cast", cast_time, cast, False, 1), ("levitate", lev_time, levitate, True, 2),
        ("surf_cloud", surf_time, surf_cloud, True, 2), ("hit", hit_time, hit, False, 1), ("defeat", defeat_time, defeat, False, 1),
        ("attente", 9.6, attente, True, 4),
        ("tourne_gauche", TURN_TIME, tourne(1), False, 1), ("tourne_droite", TURN_TIME, tourne(-1), False, 1),
    ]
    solve = body.solve

    def checked(pose, dt=0.0):
        """(les pieds arrivent-ils où on les veut ?)"""
        G, H = solve(pose, dt)
        for end in body.limbs:
            if "to:" + end in pose:
                slack[0] = max(slack[0], (H[end] - Vector(pose["to:" + end])).length)
        return G, H

    body.solve = checked
    rig.animation_data_create()
    for track in list(rig.animation_data.nla_tracks):
        rig.animation_data.nla_tracks.remove(track)
    for name, seconds, at, loop, every in made:
        old = bpy.data.actions.get(name)
        if old:
            bpy.data.actions.remove(old)
        slack[0] = 0.0
        body.action(name, seconds, at, loop, FPS, 2, every)
        print(f"GESTE {name:12} {seconds:.2f} s, écart des mains et des pieds {slack[0]:.3f} m")
    return [name for name, *_ in made]
