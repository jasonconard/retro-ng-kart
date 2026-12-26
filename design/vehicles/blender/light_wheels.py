"""
Les roues légères (après vehicle_kit.py) : `light_wheel(genre, niveau)`, mêmes mesures et mêmes
couleurs que wheels.py et shop_parts.py. « -eco » : 12 côtés, leurs détails en moins de
facettes ; « -mini », de loin : un pneu à 8 côtés et sa jante, juste ce qui la fait reconnaître
(le flanc crème, les quartiers, le jour entre les rayons).
"""
#: Rayon, largeur, rayon de la jante en part du rayon
SPECS = {
    "classique": (0.22, 0.17, 0.62), "slick": (0.2, 0.24, 0.66), "tout-terrain": (0.27, 0.21, 0.58),
    "flancs-blancs": (0.22, 0.18, 0.56), "pleine": (0.21, 0.2, 0.76), "rayons": (0.25, 0.12, 0.76),
}


def light_wheel(kind, level):
    col = vehicle_scene("wheel-" + kind)
    M = palette("wheel", {
        "tyre": "#2a2830", "wall": "#3a3842", "groove": "#18171d", "white": "#f6efe0", "rim": "#9aa3ae", "hub": "#d6dce4",
        "dark": "#4a4e58", "disc": "#f3f0e8", "accent": "#e04a3a",
    }, metals=("rim", "hub"))
    r, w, share = SPECS[kind]
    h, rr, far = w / 2, r * share, level == "-mini"
    out = h * 0.35
    grip = 1.05 if kind == "tout-terrain" else 1  # (de loin : la hauteur des crampons)
    seg = (10 if kind == "tout-terrain" else 8) if far else 12
    parts = []

    def facing(o, side):
        """Une face à un seul côté, vue du dehors (+x) ou du dedans"""
        for p in o.data.polygons:
            if p.normal.x * side < 0:
                p.flip()
        o.data.update()
        parts.append(o)
        return o

    def bar(mat, x, d, size, a):
        parts.append(mesh_obj("bar", lambda bm: bmesh.ops.create_cube(bm, size=1), M[mat], col, loc=(x, math.sin(a) * d, math.cos(a) * d), rot=(-a, 0, 0), scale=size, smooth=False))

    def hub(mat, x, r1, r2, depth):
        parts.append(mesh_obj("hubC", cyl(r1, r2, depth, 6), M[mat], col, loc=(x, 0, 0), rot=(0, math.pi / 2, 0)))

    # ---- le pneu
    if far:
        prof = [(-h, rr), (-h * 0.8, r * grip), (h * 0.8, r * grip), (h, rr)]
    elif kind == "classique":
        prof = [(-h * 0.94, rr), (-h * 0.95, r * 0.9), (-h * 0.62, r), (-h * 0.14, r), (h * 0.14, r), (h * 0.62, r), (h * 0.95, r * 0.9), (h * 0.94, rr)]
    else:
        prof = [(-h * 0.94, rr), (-h * 0.95, r * 0.9), (-h * 0.62, r), (h * 0.62, r), (h * 0.95, r * 0.9), (h * 0.94, rr)]
    if kind == "rayons":  # (ouverte : le dedans du cercle se voit)
        prof += [(-h * 0.94, rr)] if far else []
    tyre = lathe_x(prof, seg, M["tyre"], col, "tyre")
    for m in ("wall", "groove", "white", "rim"):
        tyre.data.materials.append(M[m])
    for p in tyre.data.polygons:
        d = math.hypot(p.center.y, p.center.z)
        if abs(p.normal.x) > 0.55:
            p.material_index = 3 if kind == "flancs-blancs" else 1
        elif kind == "rayons" and d < rr * 1.05:
            p.material_index = 4
        elif kind == "classique" and not far and abs(p.center.x) < h * 0.1:
            p.material_index = 2
    parts.append(tyre)
    if kind == "tout-terrain" and not far:
        n = 10
        for i in range(n):
            for row, x in enumerate((-h * 0.42, h * 0.42)):
                bar("tyre", x, r + 0.008, (w * 0.38, 0.07, 0.036), math.tau * (i + row / 2) / n)

    # ---- la jante
    face = h if far else h * 0.94
    if kind == "rayons":
        if far:
            for a in (0.4, 0.4 + math.pi / 2):
                bar("hub", 0, 0, (0.03, 0.03, rr * 1.9), a)
        else:
            parts.append(lathe_x([(h * 0.7, rr * 1.03), (h * 0.7, rr * 0.9), (-h * 0.7, rr * 0.9), (-h * 0.7, rr * 1.03)], seg, M["rim"], col, "rimBand"))
            for i in range(8):
                a, side = math.tau * i / 8, 1 if i % 2 else -1
                b = a + side * 0.42
                parts.append(tube("spoke", [(side * h * 0.7, math.sin(b) * r * 0.15, math.cos(b) * r * 0.15), (side * h * 0.12, math.sin(a) * rr * 0.93, math.cos(a) * rr * 0.93)], 0.0075, M["hub"], col, res=1, sides=4))
            hub("hub", 0, r * 0.17, r * 0.17, h * 1.7)
            hub("accent", h, r * 0.12, r * 0.07, h * 0.5)
    else:
        facing(lathe_x([(-face, rr), (-face, 0.0)], seg, M["disc" if kind == "pleine" else "rim"], col, "back"), -1)
        if kind == "pleine":
            bulge = [(face, rr), (h * 1.06, 0.0)] if far else [(face, rr), (h * 1.02, rr * 0.3), (h * 1.06, 0.0)]
            disc = facing(lathe_x(bulge, seg, M["disc"], col, "disc"), 1)
            disc.data.materials.append(M["accent"])
            for p in disc.data.polygons:
                a = math.atan2(p.center.y, p.center.z) % math.tau
                if int(a / (math.tau / 4)) % 2 == 0:
                    p.material_index = 1
            if not far:
                hub("hub", h * 1.14, r * 0.15, r * 0.11, h * 0.3)
        elif kind == "flancs-blancs":
            cap = [(face, rr), (h * 1.12, 0.0)] if far else [(face, rr), (h * 0.8, rr * 0.86), (h * 1.12, rr * 0.34), (h * 1.18, 0.0)]
            facing(lathe_x(cap, seg, M["rim"], col, "cap"), 1)
            if not far:
                hub("accent", h * 1.22, r * 0.17, r * 0.12, h * 0.24)
        else:
            facing(lathe_x([(face, rr), (out, 0.0)] if far else [(face, rr), (out, rr * 0.86), (out, 0.0)], seg, M["rim"], col, "rim"), 1)
            if not far:
                if kind == "classique":
                    for i in range(5):
                        bar("hub", out + 0.012, rr * 0.55, (0.014, 0.03, rr * 0.8), math.tau * i / 5)
                elif kind == "slick":
                    for i in range(6):
                        a = math.tau * i / 6
                        parts.append(mesh_obj("hole", cyl(rr * 0.15, rr * 0.15, 0.01, 6), M["dark"], col, loc=(out + 0.006, math.sin(a) * rr * 0.6, math.cos(a) * rr * 0.6), rot=(0, math.pi / 2, 0)))
                else:
                    parts.append(mesh_obj("bead", torus(rr * 0.9, 0.014, 12, 4), M["dark"], col, loc=(out + 0.01, 0, 0), rot=(0, math.pi / 2, 0)))
                hub("hub", out + h * 0.2, r * 0.13, r * 0.16, h * 0.5)
    whl = join_all(parts, "wheel")
    whl["r"] = r
    return whl
