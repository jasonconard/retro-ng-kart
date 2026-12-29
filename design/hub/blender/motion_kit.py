"""
Le mouvement des personnages à squelette (le voleur de lanternes : singe.py ; Wukong :
design/boss/blender/wukong_moves.py) : des poses calculées à chaque image, puis cuites en
clés. Rien n'est une contrainte de Blender : le .glb a ses rotations, telles quelles.

- mains et pieds posés à un endroit : le coude et le genou s'en déduisent (deux os) ;
- queue, écharpe : chaque os suit le précédent avec du retard ; un objet pendu balance ;
- une boucle est jouée plusieurs fois avant d'être gardée : sa fin rejoint son début.

Repère de Blender : devant -y, haut +z, sa gauche +x. Une pose est un dictionnaire :
  "root": (x, y, z)      tout le corps tourné (degrés) autour de "pivot" (0, 0, h)
  "at": (x, y, z)        le bassin déplacé (depuis sa place au repos)
  "<os>": (x, y, z)      l'os tourné par rapport au précédent (+x penche vers l'avant)
  "abs:<os>": (x, y, z)  l'os tourné dans le repère du corps, quoi que fasse le précédent
  "to:<main|pied>": (x, y, z)   sa place ; "pole:<…>": où pointe le coude ou le genou
  "scl:<os>": k          sa taille
  "slide:<os>": d        l'os glissé le long de lui-même (un bâton dans la main)
  "ground": True         le corps levé ou baissé pour que le plus bas touche le sol
"""
import bpy
import math
from mathutils import Euler, Matrix, Quaternion, Vector


def turn(v):
    """Des degrés (x, y, z), ou un quaternion : une rotation"""
    return v.to_matrix() if isinstance(v, Quaternion) else rot(*v)


def rot(x=0, y=0, z=0):
    return Euler((math.radians(x), math.radians(y), math.radians(z)), "XYZ").to_matrix()


def frame_of(along, pole):
    y = Vector(along).normalized()
    x = y.cross(Vector(pole))
    if x.length < 1e-5:
        x = y.orthogonal()
    x.normalize()
    z = x.cross(y)
    return Matrix((x, y, z)).transposed()


class Body:
    """`limbs` : bout -> (haut, bas, sens du coude au repos) ; `chains` : listes d'os qui
    traînent {"bones", "lag" (s), "curl" [rotations], "wind"} ; `hung` : os pendu ;
    `contacts` : (os, "tail"|"head", épaisseur) qui peuvent toucher le sol"""

    def __init__(self, rig, pelvis, limbs, chains=(), hung=None, contacts=()):
        self.rig, self.pelvis, self.limbs = rig, pelvis, limbs
        self.chains, self.hung, self.contacts = chains, hung, contacts
        self.bones = [b.name for b in rig.data.bones]  # (les parents d'abord)
        self.P = {b.name: b.matrix_local.translation.copy() for b in rig.data.bones}
        self.T = {b.name: b.tail_local.copy() for b in rig.data.bones}
        self.parent = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}
        self.rest = {b.name: b.matrix_local.to_3x3() for b in rig.data.bones}
        self.loose = {b: c for c in chains for b in c["bones"]}
        self.reset()

    def reset(self):
        self.dirs, self.swing = {}, None

    # ---- une pose -> l'orientation (G) et la place (H) de chaque os
    def solve(self, pose, dt=0.0):
        G, H = {}, {}
        limb_of = {}
        for end, (up, low, out) in self.limbs.items():
            if "to:" + end in pose:
                limb_of[up] = (end, up, low, out)
        for b in self.bones:
            p = self.parent[b]
            if p is None:
                G[b] = rot(*pose.get("root", (0, 0, 0)))
                pv = Vector((0, 0, pose.get("pivot", 0)))
                H[b] = pv + G[b] @ (self.P[b] - pv) + Vector(pose.get("shift", (0, 0, 0)))
                continue
            if b not in H:
                H[b] = H[p] + G[p] @ (self.P[b] - self.P[p])
            if b == self.pelvis:
                H[b] += G[p] @ Vector(pose.get("at", (0, 0, 0)))
            if b in G:
                pass
            elif b in limb_of:
                self.bend(limb_of[b], pose, G, H, G[self.bones[0]])
            elif "abs:" + b in pose:
                G[b] = G[self.bones[0]] @ turn(pose["abs:" + b])
            elif b in self.loose:
                self.trail(b, pose, G, H, dt)
            elif b == self.hung:
                self.hang(b, G, H, dt)
            else:
                G[b] = G[p] @ turn(pose.get(b, (0, 0, 0)))
            if "slide:" + b in pose:
                H[b] += G[b] @ (self.T[b] - self.P[b]).normalized() * pose["slide:" + b]
        if pose.get("ground"):
            low = min((H[b] + G[b] @ (self.T[b] - self.P[b]) if at == "tail" else H[b]).z - r
                      for b, at, r in self.contacts)
            for b in H:
                H[b].z -= low
        return G, H

    def bend(self, limb, pose, G, H, base):
        end, up, low, out = limb
        a = H[up]
        root = H[self.bones[0]]
        target = root + base @ (Vector(pose["to:" + end]) - self.P[self.bones[0]])
        l1 = (self.P[low] - self.P[up]).length
        l2 = (self.P[end] - self.P[low]).length
        d = target - a
        far = max(abs(l1 - l2) * 1.05 + 1e-4, min(d.length, (l1 + l2) * 0.995))
        d.normalize()
        pole = base @ Vector(pose.get("pole:" + end, out))
        side = pole - d * pole.dot(d)
        side = side.normalized() if side.length > 1e-4 else d.orthogonal().normalized()
        cos = (l1 * l1 + far * far - l2 * l2) / (2 * l1 * far)
        knee = a + d * l1 * cos + side * l1 * math.sqrt(max(0, 1 - cos * cos))
        foot = a + d * far
        for b, start, stop in ((up, a, knee), (low, knee, foot)):
            nxt = low if b == up else end
            G[b] = frame_of(stop - start, side) @ frame_of(self.P[nxt] - self.P[b], out).inverted()
            H[b] = start
        H[end] = foot

    def trail(self, b, pose, G, H, dt):
        """L'os d'une chaîne : vers sa courbe, avec du retard, poussé par le vent"""
        c = self.loose[b]
        i = c["bones"].index(b)
        curl = pose.get("curl:" + c["name"], c["curl"])
        want = G[self.parent[b]] @ turn(curl[min(i, len(curl) - 1)])
        rest = (self.T[b] - self.P[b]).normalized()
        d = want @ rest
        wind = Vector(pose.get("wind", (0, 0, 0)))
        d = (d + wind * (0.35 + 0.2 * i)).normalized()
        old = self.dirs.get(b)
        if old is not None and dt > 0:
            k = 1 - math.exp(-dt / c["lag"])
            d = old.lerp(d, k).normalized()
        self.dirs[b] = d.copy()
        G[b] = (want @ rest).rotation_difference(d).to_matrix() @ want

    def hang(self, b, G, H, dt):
        """L'objet pendu : un pendule amorti sous sa place"""
        length = (self.T[b] - self.P[b]).length
        top = H[b]
        if self.swing is None or dt <= 0:
            self.swing = [top + Vector((0, 0, -length)), Vector((0, 0, 0))]
        pos, v = self.swing
        g = self.gravity * dt
        v = (v + Vector((0, 0, -g))) * math.exp(-self.damping * dt)
        nxt = pos + v * dt
        d = nxt - top
        # (jamais plus haut que l'horizontale : il ne se retourne pas)
        d = d.normalized() if d.length > 1e-5 else Vector((0, 0, -1))
        flat = math.hypot(d.x, d.y)
        if d.z > -0.72 and flat > 1e-5:
            d = Vector((d.x / flat * 0.694, d.y / flat * 0.694, -0.72))
        nxt = top + d * length
        self.swing = [nxt, (nxt - pos) / dt if dt > 0 else v]
        G[b] = Vector((0, 0, -1)).rotation_difference(d).to_matrix()

    gravity = 14.0
    damping = 7.0

    # ---- cuire une pose dans le squelette, à une image
    def key(self, pose, G, H, f, last):
        for b in self.bones:
            pb = self.rig.pose.bones[b]
            p = self.parent[b]
            Gp = G[p] if p else Matrix.Identity(3)
            local = Gp.inverted() @ G[b]
            q = (self.rest[b].inverted() @ local @ self.rest[b]).to_quaternion()
            if b in last and last[b].dot(q) < 0:
                q.negate()
            last[b] = q
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = q
            pb.keyframe_insert("rotation_quaternion", frame=f, group=b)
            place = H[b] - (H[p] + Gp @ (self.P[b] - self.P[p])) if p else H[b] - self.P[b]
            if b in (self.bones[0], self.pelvis, *self.slides):
                pb.location = self.rest[b].inverted() @ Gp.inverted() @ place
                pb.keyframe_insert("location", frame=f, group=b)
            if "scl:" + b in pose or b in self.scaled:
                k = pose.get("scl:" + b, 1)
                pb.scale = k if isinstance(k, tuple) else (k, k, k)
                pb.keyframe_insert("scale", frame=f, group=b)

    scaled = ()
    slides = ()

    def action(self, name, seconds, pose_at, loop=True, fps=30, sub=3, every=1):
        """pose_at(t de 0 à 1) -> une action du squelette, une clé toutes les `every` images
        (un geste lent se passe des autres)"""
        n = max(4, round(seconds * fps / every))
        sub *= every
        dt = seconds / n / sub
        self.reset()
        for lap in range(6 if loop else 1):
            for i in range(n * sub):
                self.solve(pose_at(i / (n * sub)), dt if lap or i else 0)
        if not loop:
            self.reset()
            for _ in range(90):
                self.solve(pose_at(0), dt)
        self.rig.animation_data_create()
        ad = self.rig.animation_data
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        ad.action = act
        last = {}
        first = None
        for i in range(n + 1):
            pose = pose_at(i / n if i < n or not loop else 1.0)
            for s in range(sub if i else 1):
                G, H = self.solve(pose_at(max(0, (i - 1 + (s + 1) / sub) / n)) if i else pose, dt)
            # (la dernière image d'une boucle : la première, exactement)
            if loop and i == 0:
                first = (pose, G, H)
            if loop and i == n:
                pose, G, H = first
            self.key(pose, G, H, i * every, last)
        for curve in curves_of(act):
            for k in curve.keyframe_points:
                k.interpolation = "LINEAR"
        ad.action = None
        track = ad.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, act)
        track.mute = True
        return act


def curves_of(act):
    if hasattr(act, "fcurves") and act.fcurves:
        return list(act.fcurves)
    out = []
    for layer in getattr(act, "layers", ()):
        for strip in layer.strips:
            for bag in strip.channelbags:
                out += list(bag.fcurves)
    return out


# ---- des courbes de temps
def wave(t, phase=0.0):
    return math.sin(2 * math.pi * (t + phase))


def ease(a, b, t):
    """0 avant a, 1 après b, doux entre les deux"""
    k = max(0.0, min(1.0, (t - a) / (b - a)))
    return k * k * (3 - 2 * k)


def mix(a, b, k):
    return tuple(x + (y - x) * k for x, y in zip(a, b))


def path(keys, t, loop=True):
    """Une courbe lisse (Catmull-Rom) par des points [(temps, valeur ou tuple)]"""
    n = len(keys)
    if loop:
        t %= 1.0
        ks = [(keys[-1][0] - 1, keys[-1][1])] + list(keys) + [(keys[0][0] + 1, keys[0][1]), (keys[1 % n][0] + 1, keys[1 % n][1])]
        if t < keys[0][0]:
            t += 1.0 if t + 1.0 <= ks[-2][0] else 0
    else:
        ks = [keys[0]] + list(keys) + [keys[-1]]
    i = 1
    while i < len(ks) - 2 and t > ks[i + 1][0]:
        i += 1
    (t0, p0), (t1, p1), (t2, p2), (t3, p3) = ks[i - 1], ks[i], ks[i + 1], ks[min(i + 2, len(ks) - 1)]
    k = 0 if t2 <= t1 else max(0, min(1, (t - t1) / (t2 - t1)))
    single = not isinstance(p1, tuple)
    if single:
        p0, p1, p2, p3 = (p0,), (p1,), (p2,), (p3,)
    out = []
    for a, b, c, d in zip(p0, p1, p2, p3):
        m1 = (c - a) / max(t2 - t0, 1e-4) * (t2 - t1)
        m2 = (d - b) / max(t3 - t1, 1e-4) * (t2 - t1)
        k2, k3 = k * k, k * k * k
        out.append((2 * k3 - 3 * k2 + 1) * b + (k3 - 2 * k2 + k) * m1 + (3 * k2 - 2 * k3) * c + (k3 - k2) * m2)
    return out[0] if single else tuple(out)
