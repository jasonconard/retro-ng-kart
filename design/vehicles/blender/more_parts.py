"""
Quatre accessoires de plus (build_more_parts.py), en toon, comme les premiers
(accessories.py) : mêmes axes, leur point d'attache à l'origine, tous à l'arrière (m_wing).

- reacteur : une nacelle sur son mât, l'aube à l'avant, la tuyère qui rougeoie derrière
- ancre : une ancre de marine debout, son jas de bois, sa chaîne lovée au pied
- parapluie : ouvert au-dessus du pilote, ses huit pans, sa poignée courbe
- crete : la crête du Serpent des sables, cinq épines et leurs voiles, une gemme au pied
"""
import math
from mathutils import Vector

TAU = math.tau


def more_mats():
    return palette("acc", {
        "accent": LIVERY["accent"], "stripe": "#fff6e6", "steel": "#aab3be", "chrome": "#d6dce4", "iron": "#4d5664",
        "dark": "#3a3d46", "soot": "#1c1a20", "ember": "#ff9a3c", "wood": "#9a6238", "goldChrome": "#f2bf3f",
        "bone": "#f0dfb8", "sand": "#d9a45c", "gem": "#35c9c0",
    }, metals=("steel", "chrome", "goldChrome"))


def poly(verts, faces):
    def build(bm):
        V = [bm.verts.new(gv(v)) for v in verts]
        for f in faces:
            bm.faces.new([V[i] for i in f])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return build


def lathe_z(profile, seg, mat, col, y, name):
    """Un profil [(z, r)…] tourné autour d'un axe du jeu parallèle à z, à la hauteur y"""
    def build(bm):
        rows = []
        for z, r in profile:
            if r <= 0:
                rows.append([bm.verts.new(gv((0, y, z)))] * seg)
            else:
                rows.append([bm.verts.new(gv((math.cos(TAU * i / seg) * r, y + math.sin(TAU * i / seg) * r, z))) for i in range(seg)])
        for a, b in zip(rows, rows[1:]):
            for i in range(seg):
                f = []
                for v in (a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]):
                    if v not in f:
                        f.append(v)
                bm.faces.new(f)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return mesh_obj(name, build, mat, col)


def jet():
    col = vehicle_scene("acc-reacteur")
    M = more_mats()
    P = []
    y = 0.27
    # (le mât, puis la nacelle : une lèvre chromée, le fût du pilote, la tuyère)
    P.append(taper_box((0, 0.06, -0.04), 0.07, 0.2, 0.24, 0.7, 1, M["dark"], col, "pylon", bevel=0.012, seg=1))
    P.append(lathe_z([(0.2, 0.108), (0.235, 0.122), (0.24, 0.138), (0.2, 0.158)], 18, M["chrome"], col, y, "lip"))
    P.append(lathe_z([(0.2, 0.158), (0.08, 0.176), (-0.08, 0.172), (-0.17, 0.15)], 18, M["accent"], col, y, "cowl"))
    P.append(lathe_z([(0.03, 0.1785), (0.0, 0.179), (-0.035, 0.1775)], 18, M["stripe"], col, y, "band"))
    P.append(lathe_z([(-0.17, 0.15), (-0.18, 0.136), (-0.32, 0.102)], 18, M["steel"], col, y, "nozzle"))
    P.append(lathe_z([(-0.32, 0.102), (-0.325, 0.088), (-0.24, 0.085)], 18, M["soot"], col, y, "throat"))
    P.append(lathe_z([(-0.25, 0.09), (-0.245, 0.0)], 14, M["ember"], col, y, "glow"))
    P.append(lathe_z([(-0.24, 0.045), (-0.36, 0.0)], 10, M["dark"], col, y, "spike"))
    # (l'aube, son moyeu)
    P.append(lathe_z([(0.2, 0.108), (0.13, 0.115), (0.125, 0.0)], 18, M["soot"], col, y, "inlet"))
    n = 9
    for i in range(n):
        a, b = TAU * i / n, TAU * (i + 0.62) / n
        pts = [(math.cos(a) * 0.03, y + math.sin(a) * 0.03, 0.17), (math.cos(a) * 0.106, y + math.sin(a) * 0.106, 0.175),
               (math.cos(b) * 0.106, y + math.sin(b) * 0.106, 0.145), (math.cos(b) * 0.03, y + math.sin(b) * 0.03, 0.15)]
        P.append(mesh_obj("blade", poly(pts, [(0, 1, 2, 3)]), M["steel"], col, smooth=False))
    P.append(lathe_z([(0.235, 0.0), (0.2, 0.03), (0.145, 0.04)], 10, M["stripe"], col, y, "cone"))
    for s in (-1, 1):
        P.append(taper_box((s * 0.185, y, -0.1), 0.1, 0.018, 0.12, 1, 1, M["dark"], col, "fin", bevel=0.005, seg=1))
    join_all(P, "reacteur")


def anchor():
    col = vehicle_scene("acc-ancre")
    M = more_mats()
    P = []
    z = -0.1
    P.append(taper_box((0, 0.0, z + 0.03), 0.2, 0.06, 0.16, 1, 1, M["dark"], col, "foot", bevel=0.014, seg=1))
    # (la verge, l'organeau, le jas de bois cerclé)
    P.append(taper_box((0, 0.32, z), 0.062, 0.56, 0.05, 1, 1, M["iron"], col, "shank", bevel=0.012, seg=1))
    P.append(mesh_obj("ring", torus(0.066, 0.017, 16, 6), M["goldChrome"], col, loc=gv((0, 0.665, z)), rot=(math.pi / 2, 0, 0)))
    P.append(rod("stock", (-0.2, 0.53, z), (0.2, 0.53, z), 0.031, M["wood"], col, sides=8))
    for s in (-1, 1):
        P.append(rod("band", (s * 0.175, 0.53, z), (s * 0.205, 0.53, z), 0.037, M["goldChrome"], col, sides=8))
    # (les bras, en croissant, plus épais au collet ; les pattes)
    n = 14
    vs, fs = [], []
    for i in range(n + 1):
        a = math.radians(-168 + 156 * i / n)
        k = 1 - abs(i / n * 2 - 1)
        c = (math.cos(a) * 0.25, 0.32 + math.sin(a) * 0.26)
        t = 0.018 + 0.026 * k
        d = 0.018 + 0.014 * k
        nx, ny = math.cos(a), math.sin(a)
        vs += [(c[0] + nx * t, c[1] + ny * t, z + d), (c[0] + nx * t, c[1] + ny * t, z - d),
               (c[0] - nx * t, c[1] - ny * t, z - d), (c[0] - nx * t, c[1] - ny * t, z + d)]
    for i in range(n):
        for j in range(4):
            fs.append((i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j))
    fs += [(0, 1, 2, 3), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]
    P.append(mesh_obj("arms", poly(vs, fs), M["iron"], col, smooth=False))
    for s in (-1, 1):
        x, yy = s * 0.245, 0.27
        pts = [(x + s * 0.055, yy + 0.115, z), (x - s * 0.075, yy + 0.03, z + 0.03), (x + s * 0.03, yy - 0.05, z + 0.03),
               (x - s * 0.075, yy + 0.03, z - 0.03), (x + s * 0.03, yy - 0.05, z - 0.03)]
        P.append(mesh_obj("fluke", poly(pts, [(0, 1, 2), (0, 4, 3), (0, 3, 1), (0, 2, 4), (1, 3, 4, 2)]), M["accent"], col, smooth=False))
    # (la chaîne : de l'organeau au pied, un maillon sur deux de côté)
    way = [(0.045, 0.62), (0.085, 0.545), (0.075, 0.455), (0.03, 0.385), (-0.03, 0.32), (-0.06, 0.24), (-0.03, 0.165)]
    for i, (x, yy) in enumerate(way):
        nx, ny = way[min(i + 1, len(way) - 1)]
        px, py = way[max(i - 1, 0)]
        link = mesh_obj("link", torus(0.034, 0.0105, 8, 4), M["chrome"], col, loc=gv((x, yy, z - 0.05)),
                        rot=(math.pi / 2, math.atan2(nx - px, ny - py), 0) if i % 2 else (math.pi / 2, math.atan2(nx - px, ny - py), 0.9))
        link.scale = (0.72, 1.3, 1)
        P.append(link)
    join_all(P, "ancre")


def umbrella():
    col = vehicle_scene("acc-parapluie")
    M = more_mats()
    P = []
    top = Vector((0, 1.32, 0.16))
    foot = Vector((0, 0.0, -0.1))
    up = (top - foot).normalized()
    side = Vector((1, 0, 0))
    ahead = up.cross(side) * -1

    def at(r, a, h):  # (autour du manche, h le long depuis la pointe)
        p = top + up * h + side * (math.cos(a) * r) + ahead * (math.sin(a) * r)
        return tuple(p)

    P.append(rod("pole", tuple(foot), tuple(top + up * 0.05), 0.017, M["chrome"], col, sides=7))
    P.append(rod("ferrule", tuple(top + up * 0.02), tuple(top + up * 0.12), 0.013, M["goldChrome"], col, sides=6))
    # (la poignée courbe, et les deux sangles qui la tiennent)
    P.append(tube("grip", [tuple(foot + up * 0.17), tuple(foot), (0, -0.06, -0.14), (0, -0.055, -0.2), (0, -0.005, -0.215)], 0.03, M["wood"], col, res=3, sides=8))
    P.append(taper_box((0, 0.03, -0.06), 0.13, 0.05, 0.13, 1, 1, M["dark"], col, "clamp", bevel=0.012, seg=1))
    # (la toile : huit pans bombés, leur bord creusé entre deux baleines ; dessus et dessous)
    n = 8
    rings = [(0.0, 0.0), (0.2, -0.035), (0.37, -0.12), (0.47, -0.235)]
    for tone in (0, 1):
        vs, fs = [], []
        for i in range(tone, n, 2):
            base = len(vs)
            for r, h in rings:
                for k in range(3):
                    a = TAU * (i + k / 2) / n
                    dip = 0.93 if k == 1 else 1
                    lift = 0.03 if k == 1 and r > 0.4 else 0
                    vs.append(at(r * dip, a, h + lift))
            for q in range(len(rings) - 1):
                for k in range(2):
                    a, b = base + q * 3 + k, base + q * 3 + 3 + k
                    fs.append((a, b, b + 1) if q == 0 else (a, a + 1, b + 1, b))
        cloth = mesh_obj("cloth", poly(vs, fs), M["stripe" if tone else "accent"], col, smooth=False)
        solid = cloth.modifiers.new("thick", "SOLIDIFY")
        solid.thickness = 0.012
        apply_all(cloth)
        P.append(cloth)
    for i in range(n):
        a = TAU * i / n
        P.append(rod("rib", at(0.05, a, -0.33), at(0.3, a, -0.1), 0.006, M["steel"], col, sides=3))
        P.append(mesh_obj("bead", cyl(0.016, 0.0, 0.03, 4), M["goldChrome"], col, loc=gv(at(0.472, a, -0.24))))
    P.append(rod("runner", tuple(top - up * 0.36), tuple(top - up * 0.3), 0.032, M["dark"], col, sides=8))
    join_all(P, "parapluie")


def crest():
    col = vehicle_scene("acc-crete")
    M = more_mats()
    P = []
    z = -0.06
    P.append(taper_box((0, 0.02, z), 0.46, 0.09, 0.15, 0.92, 0.9, M["sand"], col, "base", bevel=0.03, seg=2))
    spines = [(-62, 0.36), (-32, 0.5), (0, 0.6), (32, 0.5), (62, 0.36)]
    tips = []
    for deg, long in spines:
        a = math.radians(deg)
        root = Vector((math.sin(a) * 0.16, 0.05, z))
        way = Vector((math.sin(a), math.cos(a), 0))
        # (une corne : à quatre faces, qui se recourbe vers l'arrière)
        vs = []
        rows = [(0, 0.042), (0.4, 0.034), (0.75, 0.02)]
        cross = Vector((way.y, -way.x, 0))
        for k, r in rows:
            c = root + way * (long * k) + Vector((0, 0, -0.16 * k * k))
            vs += [tuple(c + cross * r), tuple(c + Vector((0, 0, r))), tuple(c - cross * r), tuple(c - Vector((0, 0, r)))]
        tip = root + way * long + Vector((0, 0, -0.18))
        vs.append(tuple(tip))
        fs = [(q * 4 + j, q * 4 + (j + 1) % 4, q * 4 + 4 + (j + 1) % 4, q * 4 + 4 + j) for q in range(2) for j in range(4)]
        fs += [(8 + j, 8 + (j + 1) % 4, 12) for j in range(4)]
        P.append(mesh_obj("spine", poly(vs, fs), M["bone"], col, smooth=False))
        tips.append((root, root + way * (long * 0.42) + Vector((0, 0, -0.03)), root + way * (long * 0.8) + Vector((0, 0, -0.11))))
    for (r0, m0, t0), (r1, m1, t1) in zip(tips, tips[1:]):
        # (la voile entre deux épines, son bord creusé)
        dip = (t0 + t1) / 2 * 0.72 + (r0 + r1) / 2 * 0.28
        pts = [tuple(p) for p in (r0, m0, t0, dip, t1, m1, r1)]
        veil = mesh_obj("veil", poly(pts, [(0, 1, 5, 6), (1, 2, 3), (1, 3, 5), (3, 4, 5)]), M["accent"], col, smooth=False)
        solid = veil.modifiers.new("thick", "SOLIDIFY")
        solid.thickness = 0.014
        apply_all(veil)
        P.append(veil)
    for i in range(-2, 3):
        P.append(taper_box((i * 0.085, 0.0, z - 0.085), 0.07, 0.07, 0.03, 0.7, 0.7, M["bone"], col, "scale", bevel=0.01, seg=1))
    c = (0, 0.1, z - 0.075)
    gem = [(0, 0.075), (0.052, 0.0), (0, -0.075), (-0.052, 0.0)]
    pts = [(c[0] + x, c[1] + yy, c[2]) for x, yy in gem] + [(c[0], c[1], c[2] - 0.05), (c[0], c[1], c[2] + 0.03)]
    P.append(mesh_obj("gem", poly(pts, [(i, (i + 1) % 4, k) for i in range(4) for k in (4, 5)]), M["gem"], col, smooth=False))
    join_all(P, "crete")
