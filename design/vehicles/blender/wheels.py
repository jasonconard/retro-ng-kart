"""
The three wheels (vehicles.blend → models/wheel-<type>.glb), toon. Each spins about
the game x axis, centred on its axle; its outer side faces +x (the game mirrors the
left ones). The rim's colour (material *_rim) is set in the game.

- slick: wide, smooth, a disc rim with round holes
- classique: grooves round the tread, a five-spoke rim
- tout-terrain: big, knobbly blocks, a beadlock rim and its bolts
"""
import math
from mathutils import Vector

SPECS = {"slick": (0.2, 0.24), "classique": (0.22, 0.17), "tout-terrain": (0.27, 0.21)}


def build_wheel(kind):
    col = vehicle_scene("wheel-" + kind)
    M = palette("wheel", {
        "tyre": "#2a2830", "wall": "#3a3842", "groove": "#18171d", "rim": "#9aa3ae", "hub": "#d6dce4", "dark": "#4a4e58",
    }, metals=("rim", "hub"))
    r, w = SPECS[kind]
    h = w / 2
    rr = r * {"tout-terrain": 0.58, "slick": 0.66}.get(kind, 0.62)
    parts = []
    seg = 20
    # the tyre: a rounded tread and its sidewalls (a lathe about x)
    prof = [(-h * 0.94, rr), (-h, r * 0.82), (-h * 0.9, r * 0.95), (-h * 0.62, r), (h * 0.62, r), (h * 0.9, r * 0.95), (h, r * 0.82), (h * 0.94, rr)]
    tyre = lathe_x(prof, seg, M["tyre"], col, "tyre")
    tyre.data.materials.append(M["wall"])
    for p in tyre.data.polygons:  # the sidewalls a touch lighter
        if abs(p.normal.x) > 0.55:
            p.material_index = 1
    parts.append(tyre)
    if kind == "classique":
        # two grooves round the tread
        for x in (-h * 0.3, h * 0.3):
            parts.append(mesh_obj("groove", torus(r * 1.0, 0.009, seg, 4), M["groove"], col, loc=(x, 0, 0), rot=(0, math.pi / 2, 0)))
    elif kind == "tout-terrain":
        # chunky blocks, staggered in two rows
        n = 14
        for i in range(n):
            a = math.tau * i / n
            for row, x in enumerate((-h * 0.42, h * 0.42)):
                aa = a + (math.pi / n if row else 0)
                c = Vector((x, math.sin(aa) * (r + 0.012), math.cos(aa) * (r + 0.012)))
                b = mesh_obj("block", lambda bm: bmesh.ops.create_cube(bm, size=1), M["tyre"], col, loc=c, rot=(-aa, 0, 0), scale=(w * 0.38, 0.055, 0.03), smooth=False)
                parts.append(b)
    # the rim: a dish recessed on the outer side, its barrel, a plain disc inside
    out = h * 0.35
    parts.append(lathe_x([(out, 0.0), (out, rr * 0.25), (out + 0.006, rr * 0.9), (h * 0.9, rr), (-h * 0.9, rr), (-h * 0.94, rr * 0.5), (-h * 0.94, 0.0)], seg, M["rim"], col, "rim"))
    if kind == "classique":
        for i in range(5):
            a = math.tau * i / 5
            sp = mesh_obj("spoke", lambda bm: bmesh.ops.create_cube(bm, size=1), M["hub"], col, loc=(out + 0.012, math.sin(a) * rr * 0.55, math.cos(a) * rr * 0.55), rot=(-a, 0, 0), scale=(0.014, 0.03, rr * 0.8), smooth=False)
            parts.append(sp)
    elif kind == "slick":
        for i in range(6):
            a = math.tau * i / 6
            parts.append(mesh_obj("hole", cyl(rr * 0.15, rr * 0.15, 0.01, 10), M["dark"], col, loc=(out + 0.006, math.sin(a) * rr * 0.6, math.cos(a) * rr * 0.6), rot=(0, math.pi / 2, 0)))
    else:
        parts.append(mesh_obj("bead", torus(rr * 0.92, 0.014, seg, 5), M["dark"], col, loc=(out + 0.01, 0, 0), rot=(0, math.pi / 2, 0)))
        for i in range(8):
            a = math.tau * i / 8
            parts.append(mesh_obj("bolt", cyl(0.009, 0.009, 0.02, 6), M["hub"], col, loc=(out + 0.02, math.sin(a) * rr * 0.92, math.cos(a) * rr * 0.92), rot=(0, math.pi / 2, 0)))
    # the hub and its cap
    parts.append(mesh_obj("hubC", cyl(r * 0.13, r * 0.16, h * 0.5, 10), M["hub"], col, loc=(out + h * 0.2, 0, 0), rot=(0, math.pi / 2, 0)))
    whl = join_all(parts, "wheel")
    whl["r"] = r
    return whl, col


for k in SPECS:
    o, c = build_wheel(k)
    print(k, "tris", tris(o))
