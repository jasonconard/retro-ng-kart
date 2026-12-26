"""
Dark Bald, « Commandant au réveil » : une robe de chambre prune à large col châle, doublée
de cramoisi, un pyjama gris dessous, des chaussons ; le masque de nuit relevé sur le front
et la tasse fumante en équilibre sur le crâne (les mains sont au volant). Son regard rouge,
ses rides et sa couronne de cheveux restent.
"""
ID, NAME = "dark-bald", "DarkBald"
col = fresh(NAME)
M = colours(ID, {
    "shineSkin": "#c8c6cc", "eye": "#1c1420", "white": "#ffffff", "mouth": "#5a2030", "teeth": "#f4f2ee", "line": "#8a8692",
    "hair": "#ffffff", "red": "#c81818", "armor": "#24242c", "robe": "#54306a", "robeDark": "#3c2150",
    "shawl": "#231a2e", "lining": "#c22038", "gold": "#eab840", "pyjama": "#b9bfd2", "pyjamaLine": "#8790ae",
    "slipper": "#c22038", "fluff": "#f6ecf0", "mask": "#2a2140", "cup": "#fff8ea", "coffee": "#5a3018", "steam": "#f4f6ff",
})
M["shine"] = M["skin"] = M["shineSkin"]
V, E, J = humanoid(w=1.12, h=1.08, belly=0.95, chest=1.12)
short_neck(V, J, 0.66, 0.082)

# ---- le corps : une robe de chambre croisée, le pyjama dans l'encolure et aux chevilles
T = Torso([
    (-0.062, 0.0, 0.06, 0.06, 0.06), (-0.048, 0.0, 0.14, 0.12, 0.13), (0.01, 0.0, 0.18, 0.146, 0.156), (0.095, 0.0, 0.178, 0.146, 0.15),
    (0.17, 0.004, 0.162, 0.134, 0.13), (0.225, 0.006, 0.154, 0.128, 0.124), (0.28, 0.008, 0.162, 0.134, 0.126), (0.39, 0.012, 0.195, 0.148, 0.135), (0.455, 0.004, 0.197, 0.138, 0.135),
    (0.515, 0.0, 0.162, 0.108, 0.118), (0.56, 0.004, 0.106, 0.086, 0.094), (0.61, 0.012, 0.077, 0.074, 0.076), (0.72, 0.02, 0.072, 0.07, 0.072),
], J, power=2.4, stripe=0.05)


def zone(y, a):
    if y > 0.6:
        return "shine"
    if 0.28 < y and min(a, 360 - a) < T.angle(y, 0.051):
        return "pyjama"
    return "robeDark" if y < 0.03 else "robe"


body = T.build(NAME, col, {k: M[k] for k in ("robe", "robeDark", "pyjama", "shine")}, zone,
               (-0.062, -0.048, -0.015, 0.03, 0.095, 0.145, 0.19, 0.225, 0.28, 0.33, 0.38, 0.42, 0.46, 0.505, 0.55, 0.6, 0.65, 0.72))
for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("robe", "pyjama", "shine")},
        [(-0.6, 0.06), (-0.2, 0.082), (0.1, 0.087), (0.5, 0.075), (1.0, 0.072), (1.4, 0.071), (1.7, 0.078), (1.716, 0.078), (1.724, 0.046), (1.95, 0.044), (1.97, 0.034), (2.1, 0.028)],
        ring_steps(1.72, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 1.45, 1.95, 1.97, 2.1)),
        lambda t, a: "robe" if t < 1.72 else "pyjama" if t < 1.955 else "shine")
    hand(s, J, col, M["skin"], k=1.02)
    # la robe s'arrête au genou ; dessous, le pyjama rayé
    leg(s, J, col, {k: M[k] for k in ("robe", "robeDark", "pyjama", "pyjamaLine")},
        [(-0.5, 0.07), (0.0, 0.098), (0.5, 0.094), (1.0, 0.085), (1.2, 0.087), (1.236, 0.088), (1.244, 0.064), (1.6, 0.062), (1.85, 0.06), (2.0, 0.05)],
        ring_steps(1.16, 1.24, 1.44, 1.62, 1.8, extra=(-0.5, 0.1, 0.7, 1.0, 2.0)),
        lambda t, a: "robe" if t < 1.16 else "robeDark" if t < 1.24 else "pyjama" if t < 1.44 or 1.62 < t < 1.8 else "pyjamaLine")
    shoe(s, J, col, M["slipper"], M["fluff"], k=1.08)
on = tree(body)
# le col châle : un gros bourrelet du dos de la nuque à la ceinture ; le pyjama et ses boutons
for s in (-1, 1):
    path = [g(0, 0.64, -0.115), g(s * 0.075, 0.638, -0.09), g(s * 0.128, 0.622, -0.01), g(s * 0.128, 0.56, 0.095), g(s * 0.098, 0.47, 0.168), g(s * 0.06, 0.37, 0.19), g(s * 0.02, 0.27, 0.19)]
    cp("shawl", tube(path, [0.036, 0.038, 0.042, 0.042, 0.04, 0.034, 0.02], 7), M["shawl"])
    cp("pyjamaCollar", plate([(0, 0), (s * 0.055, 0.0), (s * 0.05, -0.045)], 0.012), M["pyjama"], g(s * 0.008, 0.59, 0.105), rot=(-0.4, 0, s * 0.4), smooth=False)
    # le bout de la ceinture nouée, les galons d'or du commandant
    cp("beltEnd", tube([g(s * 0.02, 0.22, 0.195), g(s * 0.055, 0.17, 0.225), g(s * 0.06, 0.125, 0.25)], [0.015, 0.02, 0.022], 6), M["lining"], bone="spine")
    cp("bow", sphere(0.04, 8, 6), M["lining"], g(s * 0.05, 0.232, 0.195), "spine", rot=(0, s * -0.4, 0), scale=(1.2, 0.5, 0.75))
    sh = joint("shoulder", s)
    cp("epaulette", sphere(0.082, 12, 7), M["gold"], sh + Vector((s * 0.012, 0, 0.05)), rot=(0, s * 0.3, 0), scale=(1.1, 0.92, 0.36))
    for k in range(5):
        a = (k / 4 - 0.5) * 2.5 + (0 if s > 0 else math.pi)
        cp("fringe", cyl(0.013, 0.01, 0.052, 5), M["gold"], sh + Vector((s * 0.02 + math.cos(a) * 0.084, math.sin(a) * 0.072, 0.012)))
    on_arm("cuff", torus(0.079, 0.016, 10, 4), M["lining"], 1.7, s)
    cp("slipperFluff", sphere(0.036, 8, 6), M["fluff"], joint("toe", s) + Vector((0, 0.075, 0.045)), "foot." + side(s))
cp("belt", torus(0.177, 0.024, 20, 5), M["lining"], g(0, 0.225, 0.008), "spine", scale=(1.02, 0.86, 1.15))
cp("knot", sphere(0.026, 8, 6), M["lining"], g(0, 0.23, 0.2), "spine")
for k in range(2):
    decal(on, disc(0.0105, 6), g(0, 0.4 + 0.075 * k, 0.2), (0, -1, 0), M["shawl"], lift=0.006)
aim(cp("medal", cyl(0.026, 0.026, 0.012, 12), M["gold"], g(0.155, 0.42, 0.133)), (0.55, -1, 0))
cp("ribbonBar", box, M["lining"], g(0.152, 0.46, 0.136), rot=(0, 0, 0.5), scale=(0.035, 0.012, 0.04), smooth=False)
# un écusson dans le dos : une lune d'or
moon = [(math.sin(a) * 0.075, math.cos(a) * 0.075) for a in (math.radians(20 + 32 * i) for i in range(11))]
decal(on, disc(0.078, 14), g(0, 0.45, -0.17), (0, 1, 0.1), M["gold"], lift=0.006)
decal(on, disc(0.064, 12), g(-0.028, 0.462, -0.17), (0, 1, 0.1), M["robe"], lift=0.011)
decal(on, star(5, 0.026, 0.011), g(-0.03, 0.462, -0.17), (0, 1, 0.1), M["gold"], lift=0.016)

# la robe de chambre qui vole derrière
spine = [g(0, 0.4, -0.135), g(0, 0.42, -0.26), g(0, 0.39, -0.4), g(0, 0.37, -0.54), g(0, 0.39, -0.67)]
cape = ribbon("cape", spine, [0.17, 0.21, 0.235, 0.25, 0.255], [M["robe"], M["lining"]], nu=8, along=2, sway=4, droop=0.2, t=0.014)
outward(cape, M["robe"], M["lining"], Vector((0, 0.5, 1)))
for p in cape.data.polygons:
    if p.center.y > 0.61:
        p.material_index = 1

# ---- la tête d'origine
original("dark_bald.py", "# ---- the head: bald", "finish(NAME")
# le masque de nuit, relevé sur le front : l'élastique, le masque, ses yeux clos brodés
hp("elastic", torus(r * 0.97, 0.012, 20, 4), M["lining"], (0, 0.034, 0.112), rot=(-0.2, 0, 0), scale=(0.86, 0.86, 1.25))


def sleep_mask(bm):
    rows = []
    for j in range(5):
        v = j / 4
        row = []
        for i in range(13):
            u = i / 12 * 2 - 1
            a = u * 1.08
            top = 0.068 - 0.016 * abs(u) ** 2
            low = -0.03 - 0.026 * math.sin(math.pi * min(1, abs(u) * 1.15)) + 0.03 * abs(u) ** 4
            z = low + (top - low) * v
            d = Vector((math.sin(a), -math.cos(a), (z + 0.15) / 0.135)).normalized()  # (moulé sur le front)
            row.append(bm.verts.new(Vector(SHAPE.radial([d])[0]) + d * (0.006 + 0.012 * math.sin(math.pi * v) * (1 - u ** 4))))
        rows.append(row)
    for p, q in zip(rows, rows[1:]):
        for i in range(12):
            bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


sleeper = hp("mask", sleep_mask, M["mask"], (0, 0, 0))
thick(sleeper, 0.012, 1)
om = tree(sleeper)
for s in (-1, 1):
    pts = arc(0, 0, 0.034, 0.02, 200, 340, 6)
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        m, d = Vector(((x0 + x1) / 2, (z0 + z1) / 2)), Vector((x1 - x0, z1 - z0))
        t = math.atan2(d.y, d.x)
        decal(om, [(-d.length * 0.55, -0.0042), (d.length * 0.55, -0.0042), (d.length * 0.55, 0.0042), (-d.length * 0.55, 0.0042)][::-1], HC + Vector((s * 0.072 + m.x, -r, 0.153 + m.y)), (s * 0.35, -1, 0.35), M["cup"], lift=0.004, turn=t, bone="head")
    for k in (-1, 0, 1):
        decal(om, [(-0.0035, -0.016), (0.0035, -0.016), (0.0035, 0.004), (-0.0035, 0.004)][::-1], HC + Vector((s * 0.072 + k * 0.022, -r, 0.134 + abs(k) * 0.007)), (s * 0.35, -1, 0.35), M["cup"], lift=0.004, turn=k * 0.4, bone="head")

# ---- la tasse fumante, en équilibre sur le crâne : soucoupe, anse, trois volutes
T = Vector((0.012, 0.045, 0.2))
tip, K = (0.1, 0.07, 0), 1.28
up_ = lambda *p: T + Vector(p) * K
hp("saucer", rev([(0.0, 0.0), (0.05, -0.004), (0.088, 0.014), (0.084, 0.02), (0.045, 0.008), (0.0, 0.01)], 16), M["cup"], T, rot=tip, scale=(K, K, K))
hp("cupBody", rev([(0.03, 0.008), (0.05, 0.03), (0.062, 0.07), (0.066, 0.102), (0.058, 0.102), (0.054, 0.088)], 16), M["cup"], T, rot=tip, scale=(K, K, K))
hp("coffee", cyl(0.056, 0.056, 0.004, 14), M["coffee"], up_(0.006, -0.009, 0.09), rot=tip, scale=(K, K, K))
hp("cupBand", rev([(0.0605, 0.052), (0.0645, 0.07)], 16), M["lining"], T, rot=tip, scale=(K, K, K))
hp("handle", tube([up_(0.056, 0, 0.088), up_(0.098, 0, 0.082), up_(0.102, 0, 0.05), up_(0.05, 0, 0.032)], 0.014, 6), M["cup"], (0, 0, 0))
for x, y, h, ph in ((-0.018, 0.0, 0.125, 0.0), (0.02, 0.012, 0.15, 1.6), (0.004, -0.022, 0.095, 3.0)):
    pts = [up_(x + 0.016 * math.sin(ph + 5.5 * t), y + 0.03 * t, 0.108 + h * t) for t in (0, 0.25, 0.5, 0.75, 1)]
    hp("steam", tube(pts, [0.008, 0.0175, 0.0185, 0.0135, 0.002], 6), M["steam"], (0, 0, 0))

finish_tenue(chain_bones(spine), ready=True)
