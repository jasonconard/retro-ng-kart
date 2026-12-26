"""
Les pièces de la boutique (build_shop_parts.py), en toon, comme les premières
(wheels.py, accessories.py) : mêmes axes, mêmes points d'attache.

Trois roues, l'essieu à l'origine, leur côté dehors vers +x :
- flancs-blancs : le grand flanc crème des berlines d'autrefois, un enjoliveur bombé
- pleine : un disque sans un trou, deux quartiers à la couleur du pilote
- rayons : fine et haute, un cercle et douze rayons, on voit au travers

Trois accessoires, leur point d'attache à l'origine :
- cle (m_wing) : la clé à remonter d'un jouet, à l'arrière
- malle (m_wing) : une malle de voyage sanglée, ses coins de laiton
- fer (m_bumper) : un fer à cheval doré, les pointes en l'air pour garder la chance
"""
import math
from mathutils import Vector

TAU = math.tau


def shop_wheel(kind):
    col = vehicle_scene("wheel-" + kind)
    M = palette("wheel", {
        "tyre": "#2a2830", "wall": "#3a3842", "white": "#f6efe0", "rim": "#9aa3ae", "hub": "#d6dce4",
        "dark": "#4a4e58", "disc": "#f3f0e8", "accent": "#e04a3a",
    }, metals=("rim", "hub"))
    r, w = {"flancs-blancs": (0.22, 0.18), "pleine": (0.21, 0.2), "rayons": (0.25, 0.12)}[kind]
    h = w / 2
    rr = r * {"flancs-blancs": 0.56, "pleine": 0.76, "rayons": 0.76}[kind]
    seg = 20
    P = []
    prof = [(-h * 0.94, rr), (-h, r * 0.84), (-h * 0.9, r * 0.95), (-h * 0.6, r), (h * 0.6, r), (h * 0.9, r * 0.95), (h, r * 0.84), (h * 0.94, rr)]
    tyre = lathe_x(prof, seg, M["tyre"], col, "tyre")
    tyre.data.materials.append(M["wall"])
    for p in tyre.data.polygons:
        if abs(p.normal.x) > 0.55:
            p.material_index = 1
    P.append(tyre)

    def spot(a, d, x):
        return (x, math.sin(a) * d, math.cos(a) * d)

    if kind == "flancs-blancs":
        # (le flanc crème, du talon presque à la bande)
        P.append(lathe_x([(h * 0.99, rr * 1.02), (h * 1.08, r * 0.76), (h * 0.97, r * 0.9)], seg, M["white"], col, "white"))
        P.append(lathe_x([(-h * 0.99, rr * 1.02), (-h * 1.08, r * 0.76), (-h * 0.97, r * 0.9)], seg, M["white"], col, "whiteIn"))
        # (l'enjoliveur : une coupole, un anneau, un bouton)
        P.append(lathe_x([(h * 1.18, 0.0), (h * 1.12, rr * 0.34), (h * 0.9, rr * 0.7), (h * 0.8, rr * 0.86), (h * 0.96, rr * 0.94), (h * 0.95, rr * 1.04), (-h * 0.9, rr), (-h * 0.92, rr * 0.4), (-h * 0.92, 0.0)], seg, M["rim"], col, "cap"))
        P.append(mesh_obj("button", cyl(r * 0.17, r * 0.12, h * 0.24, 12), M["accent"], col, loc=(h * 1.22, 0, 0), rot=(0, math.pi / 2, 0)))
        for i in range(8):
            a = TAU * i / 8
            P.append(mesh_obj("slot", lambda bm: bmesh.ops.create_cube(bm, size=1), M["dark"], col, loc=spot(a, rr * 0.8, h * 0.86), rot=(-a, 0, 0), scale=(0.012, 0.016, rr * 0.2), smooth=False))
    elif kind == "pleine":
        # (le disque bombé, ses quartiers ; un liseré sombre au bord)
        disc = lathe_x([(h * 1.06, 0.0), (h * 1.02, rr * 0.3), (h * 0.86, rr * 0.9), (h * 0.88, rr), (-h * 0.9, rr), (-h * 0.92, 0.0)], seg, M["disc"], col, "disc")
        disc.data.materials.append(M["accent"])
        for p in disc.data.polygons:
            c = p.center
            a = math.atan2(c.y, c.z) % TAU
            if c.x > 0 and math.hypot(c.y, c.z) > rr * 0.2 and int(a / (TAU / 4)) % 2 == 0:
                p.material_index = 1
        P.append(disc)
        P.append(mesh_obj("edge", torus(rr * 0.97, 0.009, seg, 4), M["dark"], col, loc=(h * 0.9, 0, 0), rot=(0, math.pi / 2, 0)))
        P.append(mesh_obj("hubC", cyl(r * 0.15, r * 0.11, h * 0.3, 10), M["hub"], col, loc=(h * 1.14, 0, 0), rot=(0, math.pi / 2, 0)))
    else:
        # (le cercle, ouvert au milieu ; les rayons croisés d'un côté à l'autre du moyeu)
        P.append(lathe_x([(h * 0.7, rr * 1.03), (h * 0.7, rr * 0.9), (-h * 0.7, rr * 0.9), (-h * 0.7, rr * 1.03)], seg, M["rim"], col, "rimBand"))
        n = 12
        for i in range(n):
            a = TAU * i / n
            side = 1 if i % 2 else -1
            b = a + side * 0.42
            P.append(tube("spoke", [spot(b, r * 0.15, side * h * 0.7), spot(a, rr * 0.93, side * h * 0.12)], 0.0075, M["hub"], col, res=1, sides=4))
        P.append(mesh_obj("hubC", cyl(r * 0.17, r * 0.17, h * 1.7, 10), M["hub"], col, rot=(0, math.pi / 2, 0)))
        P.append(mesh_obj("nut", cyl(r * 0.12, r * 0.07, h * 0.5, 6), M["accent"], col, loc=(h * 1.0, 0, 0), rot=(0, math.pi / 2, 0)))
    o = join_all(P, "wheel")
    o["r"] = r
    return o


def shop_mats():
    return palette("acc", {
        "accent": LIVERY["accent"], "goldChrome": "#f2bf3f", "steel": "#aab3be", "dark": "#3a3d46",
        "leather": "#8a5230", "leatherLit": "#a5683d", "strap": "#4a2c1c", "label": "#f6efe0", "stamp": "#2f7f8f",
    }, metals=("goldChrome", "steel"))


def key():
    col = vehicle_scene("acc-cle")
    M = shop_mats()
    P = []
    # (la tige sort de la carrosserie vers l'arrière, une bague, puis les deux oreilles)
    P.append(rod("shaft", (0, 0.06, 0.12), (0, 0.1, -0.2), 0.026, M["steel"], col, sides=10))
    P.append(mesh_obj("collar", cyl(0.05, 0.05, 0.035, 12), M["dark"], col, loc=gv((0, 0.075, 0.0)), rot=(math.pi / 2, 0, 0)))
    for s in (-1, 1):
        ring = mesh_obj("ear", torus(0.105, 0.034, 18, 6), M["goldChrome"], col, loc=gv((s * 0.125, 0.13, -0.24)), rot=(math.pi / 2, 0, 0))
        ring.scale = (1.0, 1.18, 1.0)
        P.append(ring)
    P.append(taper_box((0, 0.11, -0.24), 0.1, 0.13, 0.075, 1, 1, M["goldChrome"], col, "heart", bevel=0.02, seg=2))
    P.append(mesh_obj("stud", cyl(0.028, 0.02, 0.03, 10), M["accent"], col, loc=gv((0, 0.115, -0.285)), rot=(math.pi / 2, 0, 0)))
    join_all(P, "cle")


def trunk():
    col = vehicle_scene("acc-malle")
    M = shop_mats()
    P = []
    w, hh, d = 0.62, 0.27, 0.3
    y, z = 0.02, 0.0
    P.append(taper_box((0, y + hh * 0.36, z), w, hh * 0.72, d, 1, 1, M["leather"], col, "box", bevel=0.018, seg=1))
    P.append(taper_box((0, y + hh * 0.86, z), w + 0.012, hh * 0.28, d + 0.012, 1, 1, M["leatherLit"], col, "lid", bevel=0.03, seg=2))
    P.append(taper_box((0, y + hh * 0.72, z), w + 0.018, 0.016, d + 0.018, 1, 1, M["strap"], col, "seam", bevel=0.004, seg=1))
    # (deux sangles à la couleur du pilote, leurs boucles)
    for s in (-1, 1):
        P.append(taper_box((s * 0.18, y + hh * 0.5, z), 0.05, hh * 1.05, d + 0.03, 1, 1, M["accent"], col, "strap", bevel=0.008, seg=1))
        P.append(taper_box((s * 0.18, y + hh * 0.62, z - d / 2 - 0.018), 0.066, 0.05, 0.014, 1, 1, M["goldChrome"], col, "buckle", bevel=0.004, seg=1))
        # (les coins)
        for sy in (0.06, 0.94):
            for sz in (-1, 1):
                P.append(taper_box((s * (w / 2 - 0.02), y + hh * sy, z + sz * (d / 2 - 0.02)), 0.066, 0.05, 0.066, 1, 1, M["goldChrome"], col, "corner", bevel=0.008, seg=1))
    # (la poignée dessus, une étiquette et un timbre à l'arrière)
    P.append(tube("handle", [(-0.075, y + hh, z), (-0.06, y + hh + 0.05, z), (0.06, y + hh + 0.05, z), (0.075, y + hh, z)], 0.012, M["strap"], col, res=2, sides=6))
    P.append(taper_box((0.02, y + hh * 0.34, z - d / 2 - 0.004), 0.15, 0.09, 0.01, 1, 1, M["label"], col, "label"))
    P.append(taper_box((-0.05, y + hh * 0.42, z - d / 2 - 0.008), 0.05, 0.05, 0.01, 1, 1, M["stamp"], col, "stamp"))
    join_all(P, "malle")


def horseshoe():
    col = vehicle_scene("acc-fer")
    M = shop_mats()
    P = []

    # (le fer : un arc plat, les pointes en l'air)
    def arc(bm):
        n = 18
        outer, inner = (0.17, 0.19), (0.098, 0.115)
        rows = []
        for i in range(n + 1):
            a = math.radians(-222 + 264 * i / n)
            k = 1 - 0.12 * abs(i / n * 2 - 1) ** 3
            row = []
            for (rx, ry), zz in ((outer, 0.024), (outer, -0.024), (inner, -0.024), (inner, 0.024)):
                kk = k if rx > 0.12 else 1
                row.append(bm.verts.new(gv((math.cos(a) * rx * kk, math.sin(a) * ry * kk, zz))))
            rows.append(row)
        for i in range(n):
            for j in range(4):
                bm.faces.new((rows[i][j], rows[i][(j + 1) % 4], rows[i + 1][(j + 1) % 4], rows[i + 1][j]))
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1][::-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])

    c = Vector((0, 0.17, 0.07))
    shoe = mesh_obj("shoe", arc, M["goldChrome"], col, loc=gv(tuple(c)), smooth=False)
    P.append(shoe)
    for i in range(7):
        a = math.radians(-205 + 230 * i / 6)
        P.append(mesh_obj("nail", cyl(0.013, 0.013, 0.012, 6), M["dark"], col, loc=gv((c.x + math.cos(a) * 0.132, c.y + math.sin(a) * 0.15, c.z + 0.026)), rot=(math.pi / 2, 0, 0)))
    # (sa patte, un ruban noué à la couleur du pilote)
    P.append(taper_box((0, -0.005, 0.03), 0.12, 0.09, 0.05, 1, 1, M["dark"], col, "bracket", bevel=0.01, seg=1))
    P.append(mesh_obj("knot", sphere(0.034, 10, 8), M["accent"], col, loc=gv((0, 0.0, 0.1))))
    for s in (-1, 1):
        P.append(taper_box((s * 0.07, 0.012, 0.095), 0.1, 0.066, 0.024, 1, 1, M["accent"], col, "bow", bevel=0.01, seg=1))
        tail = taper_box((s * 0.034, -0.062, 0.095), 0.034, 0.1, 0.014, 1, 1, M["accent"], col, "tail", bevel=0.004, seg=1)
        P.append(tail)
    join_all(P, "fer")
