"""
Loki, « Viking en vacances » : chemise turquoise à grandes fleurs ouverte sur le ventre, short
corail, chaussettes blanches dans les sandales, bouée canard autour de la taille, et les
lunettes de soleil relevées sur son casque à cornes. Son visage, sa barbe et ses tresses restent.
"""
ID, NAME = "loki", "Loki"
col = fresh(NAME)
M = colours(ID, {
    "skin": "#f4bd92", "hair": "#e06a22", "gold": "#f2c040", "steel": "#8ba5bd", "band": "#64809b", "horn": "#f6ecd2", "white": "#ffffff",
    "eye": "#1c1420", "mouth": "#5a1e22", "line": "#cf8a62", "iris": "#6a3c1c",
    "shirt": "#17b3bd", "inside": "#0e8a98", "flower": "#fff4e2",
    "heart": "#ff5a5a", "leaf": "#7fd13a", "short": "#ff7a4a", "stripe": "#ffe9c8", "sock": "#f8f4ea",
    "sandal": "#7a4a26", "duck": "#ffd21f", "beak": "#ff8a1f", "shades": "#231a33", "frame": "#ff4f8b",
})
original("loki.py", "J = {", "# its colours")
body = T.build(NAME, col, {k: M[k] for k in ("skin", "short", "stripe")}, lambda y, a: "skin" if y > 0.21 else "stripe" if 0.1 < y < 0.155 else "short", YS)
cp("navel", sphere(0.012, 8, 5), M["heart"], T.at(0.355, 0, 0.0), "spine", scale=(1, 0.4, 1))
# la chemise ouverte à manches courtes, le short, les chaussettes blanches dans les sandales
shirt = [torso_panel(T, "shirt", M["shirt"], col, 26, 334, 0.2, 0.615, 0.022, na=24, ny=5, edge=0.05)]
for s in (-1, 1):
    shirt.append(arm(s, J, col, {k: M[k] for k in ("shirt", "stripe", "skin")},
        [(-0.6, 0.064), (-0.2, 0.1), (0.1, 0.11), (0.5, 0.104), (0.906, 0.101), (0.914, 0.074), (1.2, 0.07), (1.6, 0.056), (1.9, 0.044), (2.1, 0.034)],
        ring_steps(0.84, 0.91, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 1.1, 1.5, 2.1)), lambda t, a: "shirt" if t < 0.84 else "stripe" if t < 0.91 else "skin"))
    hand(s, J, col, M["skin"], k=1.3)
    leg(s, J, col, {k: M[k] for k in ("short", "stripe", "skin", "sock")},
        [(-0.5, 0.082), (0.0, 0.112), (0.4, 0.113), (0.716, 0.112), (0.724, 0.086), (1.0, 0.08), (1.346, 0.07), (1.354, 0.076), (1.5, 0.073), (2.05, 0.064)],
        ring_steps(0.62, 0.72, 1.35, extra=(-0.5, -0.2, 0.1, 0.4, 0.9, 1.1, 2.05)), lambda t, a: "short" if t < 0.62 else "stripe" if t < 0.72 else "skin" if t < 1.35 else "sock")
    shoe(s, J, col, M["sock"], M["sandal"], k=1.3)
    x = J["ankle"].x * s
    for z, y, w in ((0.53, -0.006, 0.07),):  # la bride des sandales
        cp("strap", tube([g(x - w, -0.105, z), g(x - w * 0.72, y - 0.012, z), g(x, y + 0.004, z), g(x + w * 0.72, y - 0.012, z), g(x + w, -0.105, z)], 0.0125, 5), M["sandal"], bone="foot." + side(s))
on = tree(*shirt)
for s in (-1, 1):  # le col, en deux pointes
    cp("collar", plate([(0, 0), (s * 0.12, 0.035), (s * 0.13, -0.05), (s * 0.05, -0.12)], 0.014), M["shirt"], g(s * 0.055, 0.628, 0.118), rot=(-0.55, 0, s * 0.55), smooth=False)


def flower(tree_, at_, out, size=0.06, turn=0.0, src=None):
    """Un hibiscus : deux feuilles, cinq pétales, un cœur"""
    for a in (-0.9, 1.5):
        decal(tree_, [(0.0, 0.0), (0.3 * size, 0.8 * size), (0, 1.75 * size), (-0.3 * size, 0.8 * size)], at_, out, M["leaf"], lift=0.004, turn=turn + a, src=src)
    petals = []
    for i in range(15):
        a = i / 15 * 2 * math.pi
        petals.append((math.sin(a) * size * (0.78 + 0.3 * math.cos(5 * a)), math.cos(a) * size * (0.78 + 0.3 * math.cos(5 * a))))
    decal(tree_, petals, at_, out, M["flower"], lift=0.008, turn=turn, src=src)
    decal(tree_, disc(size * 0.32, 6), at_, out, M["heart"], lift=0.012, turn=turn, src=src)


flower(on, g(-0.12, 0.53, -0.2), (-0.35, 1, 0.15), 0.068, 0.2)
flower(on, g(0.13, 0.5, -0.2), (0.35, 1, 0.1), 0.062, 0.9)
flower(on, g(0.19, 0.56, 0.12), (0.5, -1, 0.5), 0.045, 0.4)
flower(on, g(-0.18, 0.4, 0.17), (-0.55, -1, 0.1), 0.052, 0.8)
flower(on, g(0.2, 0.36, 0.13), (0.7, -1, 0), 0.042, 0.1)
for s in (-1, 1):
    flower(on, joint("shoulder", s) + Vector((s * 0.09, -0.03, 0.02)), (s, -0.1, 0.45), 0.05, s * 0.5)

# le bas de la chemise, qui bat au vent
spine = [g(0, 0.5, -0.15), g(0, 0.45, -0.27), g(0, 0.42, -0.37), g(0, 0.42, -0.47), g(0, 0.44, -0.56)]
tail = ribbon("cape", spine, [0.2, 0.225, 0.235, 0.24, 0.235], [M["shirt"], M["inside"]], nu=6, along=2, sway=4, droop=0.12)
outward(tail, M["shirt"], M["inside"], Vector((0, 0.6, 1)))
back = tree(tail)
flower(back, g(-0.09, 0.42, -0.35), (0, 0.15, 1), 0.075, 0.3, src=tail)
flower(back, g(0.11, 0.42, -0.46), (0, 0.1, 1), 0.06, 1.2, src=tail)

# ---- la bouée canard : dodue devant et sur les côtés, plate dans le dos (le siège)
def buoy(bm):
    rows = []
    for i in range(18):
        a = 2 * math.pi * i / 18
        r = 0.082 - 0.034 * max(0, -math.cos(a)) ** 1.2
        c = g(math.sin(a) * 0.262, 0.25, 0.035 + math.cos(a) * 0.235)
        out = Vector((math.sin(a), -math.cos(a), 0))
        rows.append([bm.verts.new(c + out * math.cos(b) * r + Vector((0, 0, 1)) * math.sin(b) * r) for b in (2 * math.pi * k / 8 for k in range(8))])
    for i in range(18):
        p, q = rows[i], rows[(i + 1) % 18]
        for k in range(8):
            bm.faces.new((p[k], q[k], q[(k + 1) % 8], p[(k + 1) % 8]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


ringed = cp("buoy", buoy, M["duck"], bone="spine")
DH = g(0, 0.405, 0.345)
cp("duckNeck", tube([g(0, 0.28, 0.3), g(0, 0.35, 0.335), DH], [0.06, 0.045, 0.045], 8), M["duck"], bone="spine")
cp("duckHead", sphere(0.066, 12, 9), M["duck"], DH, "spine")
cp("duckBill", sphere(0.036, 10, 6), M["beak"], DH + Vector((0, -0.066, -0.012)), "spine", scale=(1.1, 1.0, 0.42))
cp("duckTuft", cyl(0.018, 0.0, 0.05, 5), M["duck"], DH + Vector((0, 0.02, 0.075)), "spine", rot=(-0.6, 0, 0))
for s in (-1, 1):
    cp("duckEye", sphere(0.0115, 8, 6), M["eye"], DH + Vector((s * 0.034, -0.05, 0.02)), "spine")
    cp("duckWing", sphere(0.075, 8, 5), M["white"], g(s * 0.335, 0.262, 0.03), "spine", scale=(0.32, 1.15, 0.62), rot=(0.25, 0, 0))

# ---- la tête d'origine ; les lunettes de soleil, relevées sur le casque
original("loki.py", "# ---- the head", "finish(NAME")
for s in (-1, 1):
    d = Vector((s * 0.4, -0.9, 0.3)).normalized()
    p = HAT + Vector((s * 0.088, -0.186, 0.066))
    aim(cp("frame", cyl(0.084, 0.077, 0.026, 14), M["frame"], p, "head", scale=(1.08, 0.86, 1)), d)
    aim(cp("lens", cyl(0.067, 0.064, 0.022, 14), M["shades"], p + d * 0.01, "head", scale=(1.08, 0.86, 1)), d)
    aim(cp("glint", cyl(0.012, 0.012, 0.004, 6), M["white"], p + d * 0.022 + Vector((-0.02, 0, 0.022)), "head"), d)
    cp("arm", tube([HAT + Vector((s * 0.155, -0.145, 0.075)), HAT + Vector((s * 0.196, -0.075, 0.062)), HAT + Vector((s * 0.2, -0.03, 0.055))], 0.011, 5), M["frame"], bone="head")
cp("bridge", tube([HAT + Vector((-0.03, -0.212, 0.07)), HAT + Vector((0, -0.218, 0.078)), HAT + Vector((0.03, -0.212, 0.07))], 0.011, 5), M["frame"], bone="head")

finish_tenue(chain_bones(spine), ready=True)
