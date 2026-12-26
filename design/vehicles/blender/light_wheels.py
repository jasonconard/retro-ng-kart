"""
Les roues légères (après vehicle_kit.py) : `light_wheel(genre, niveau)`, mêmes mesures et mêmes
couleurs que wheels.py. « -eco » : 12 côtés, la rainure peinte, les rayons gardés ; « -mini », de
loin : un pneu à 8 côtés et sa jante, rien d'autre.
"""
SPECS = {"classique": (0.22, 0.17)}


def light_wheel(kind, level):
    col = vehicle_scene("wheel-" + kind)
    M = palette("wheel", {
        "tyre": "#2a2830", "wall": "#3a3842", "groove": "#18171d", "rim": "#9aa3ae", "hub": "#d6dce4",
    }, metals=("rim", "hub"))
    r, w = SPECS[kind]
    h, rr = w / 2, r * 0.62
    out = h * 0.35
    if level == "-mini":
        seg = 8
        prof = [(-h, rr), (-h * 0.8, r), (h * 0.8, r), (h, rr)]
    else:
        seg = 12
        prof = [(-h * 0.94, rr), (-h * 0.95, r * 0.9), (-h * 0.62, r), (-h * 0.14, r), (h * 0.14, r), (h * 0.62, r), (h * 0.95, r * 0.9), (h * 0.94, rr)]
    tyre = lathe_x(prof, seg, M["tyre"], col, "tyre")
    tyre.data.materials.append(M["wall"])
    tyre.data.materials.append(M["groove"])
    for p in tyre.data.polygons:
        if abs(p.normal.x) > 0.55:
            p.material_index = 1
        elif level == "-eco" and abs(p.center.x) < h * 0.1:
            p.material_index = 2
    # (la jante : le creux du dehors, le disque du dedans ; ce que le pneu cache n'existe pas)
    face = h if level == "-mini" else h * 0.94
    inner = -face
    parts = [
        tyre,
        lathe_x([(face, rr), (out, rr * 0.86), (out, 0.0)] if level == "-eco" else [(face, rr), (out, 0.0)], seg, M["rim"], col, "rim"),
        lathe_x([(inner, rr), (inner, 0.0)], seg, M["rim"], col, "back"),
    ]
    # (chacun sa face vue : le dehors vers +x, le dedans vers -x)
    for o, side in ((parts[1], 1), (parts[2], -1)):
        for p in o.data.polygons:
            if p.normal.x * side < 0:
                p.flip()
        o.data.update()
    if level == "-eco":
        for i in range(5):
            a = math.tau * i / 5
            sp = mesh_obj("spoke", lambda bm: bmesh.ops.create_cube(bm, size=1), M["hub"], col, loc=(out + 0.012, math.sin(a) * rr * 0.55, math.cos(a) * rr * 0.55), rot=(-a, 0, 0), scale=(0.014, 0.03, rr * 0.8), smooth=False)
            parts.append(sp)
        parts.append(mesh_obj("hubC", cyl(r * 0.13, r * 0.16, h * 0.5, 6), M["hub"], col, loc=(out + h * 0.2, 0, 0), rot=(0, math.pi / 2, 0)))
    whl = join_all(parts, "wheel")
    whl["r"] = r
    return whl
