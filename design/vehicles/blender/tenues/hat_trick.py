"""
Hat Trick, « Valet de cœur » : une tunique de carte à jouer (la face à grand cœur devant, le
dos rouge à losanges derrière), des manches bouffantes, une couronne, et un col en éventail
de sept cartes. Sa moustache, son monocle et ses gants blancs restent.
"""
ID, NAME = "hat-trick", "HatTrick"
col = fresh(NAME)
M = colours(ID, {
    "skin": "#f0cdb4", "hair": "#c4622a", "gold": "#f0bc38", "eye": "#1c1420", "white": "#ffffff",
    "mouth": "#a8505a", "cheek": "#f0a8a0", "glove": "#ffffff", "card": "#fff8e6", "heart": "#e0263c",
    "back": "#d8283c", "deep": "#a3162e", "sleeve": "#6a35a0", "slash": "#ffcf45", "hose": "#4a2470",
    "shoe": "#a3162e", "black": "#26222e", "line": "#d49070", "iris": "#74431f",
})
M["hat"], M["band"] = M["black"], M["heart"]
V, E, J = humanoid(w=1.05, h=1.08, belly=1.0, chest=1.05)
short_neck(V, J, 0.665, 0.066)
original("hat_trick.py", "# ---- the body", "# its colours")


def zone(x, y, z):
    if y > 0.59:
        return "skin"
    if y < 0.12:
        return "hose"
    return "back" if z < 0 and 0.2 < y < 0.52 and abs(x) < 0.115 else "card"


body = T.build(NAME, col, {"card": M["card"]}, lambda y, a: "card", YS)
cuts(body, ys=(0.2, 0.52), xs=(-0.115, 0.115), where=lambda x, y, z: z < 0 and 0.17 < y < 0.55)
paint(body, {k: M[k] for k in ("card", "back", "hose", "skin")}, zone)
torso_panel(T, "hem", M["card"], col, 0, 360, 0.09, 0.18, 0.016, na=24, ny=4, edge=0.1)
torso_panel(T, "hemEdge", M["gold"], col, 0, 360, 0.08, 0.1, 0.019, na=24, ny=2)
on = tree(body)
# devant : le grand cœur, l'indice « V » et son petit cœur dans les coins ; un galon d'or
decal(on, heart(0.092)[::-1], g(0, 0.36, 0.2), (0, -1, 0), M["heart"], lift=0.007)
decal(on, heart(0.05)[::-1], g(0, 0.363, 0.2), (0, -1, 0), M["slash"], lift=0.012)
for s in (-1, 1):
    decal(on, heart(0.026)[::-1], g(s * 0.105, 0.5, 0.15), (s * 0.3, -1, 0.2), M["heart"], lift=0.007)
    decal(on, heart(0.026), g(s * 0.115, 0.235, 0.15), (s * 0.4, -1, 0), M["heart"], lift=0.007, turn=math.pi)
# derrière : le dos de carte, ses losanges, un cœur
dia = lambda w, h: [(0, h), (w, 0), (0, -h), (-w, 0)][::-1]
decal(on, dia(0.092, 0.135), g(0, 0.385, -0.18), (0, 1, 0), M["card"], lift=0.006)
decal(on, dia(0.077, 0.116), g(0, 0.385, -0.18), (0, 1, 0), M["deep"], lift=0.0095)
decal(on, heart(0.048)[::-1], g(0, 0.388, -0.18), (0, 1, 0), M["card"], lift=0.014)
for sx in (-1, 1):
    for sy in (-1, 1):
        decal(on, dia(0.021, 0.03), g(sx * 0.108, 0.385 + sy * 0.125, -0.17), (sx * 0.4, 1, 0), M["slash"], lift=0.007)
torso_panel(T, "belt", M["gold"], col, 0, 360, 0.165, 0.205, 0.02, na=24, ny=3)
cp("buckle", plate(heart(0.045), 0.02), M["heart"], T.at(0.186, 0, 0.026), "spine", smooth=False)
# les manches : deux ballons à crevés d'or, un poignet de dentelle ; des chausses, des souliers
for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("sleeve", "slash", "gold")},
        [(-0.6, 0.05), (-0.25, 0.08), (0.1, 0.1), (0.4, 0.099), (0.7, 0.07), (0.716, 0.062), (0.84, 0.062), (0.85, 0.053), (1.2, 0.053), (1.6, 0.048), (1.8, 0.044), (2.1, 0.028)],
        ring_steps(0.71, 0.845, extra=(-0.6, -0.35, -0.15, 0.1, 0.3, 0.5, 1.0, 1.15, 1.5, 1.8, 2.1)),
        lambda t, a: "gold" if 0.71 < t < 0.845 else "slash" if t < 0.71 and int(a // 36) % 3 == 0 else "sleeve")
    hand(s, J, col, M["glove"], k=1.0)
    thick(on_arm("lace", rev([(0.045, 0.0), (0.075, -0.03)], 12, wave=lambda q, i: ((0.008 if round(q / (2 * math.pi) * 12) % 2 else -0.004) * i, 0)), M["card"], 1.8, s), 0.01, 0)
    leg(s, J, col, {k: M[k] for k in ("hose", "slash", "heart")},
        [(-0.5, 0.07), (0.0, 0.096), (0.45, 0.096), (0.8, 0.075), (0.816, 0.066), (0.92, 0.066), (0.93, 0.06), (1.5, 0.05), (2.05, 0.044)],
        ring_steps(0.81, 0.925, extra=(-0.5, -0.2, 0.1, 0.45, 0.65, 1.05, 1.2, 1.5, 2.05)),
        lambda t, a: "slash" if 0.81 < t < 0.925 or (t < 0.81 and int(a // 36) % 3 == 0) else "hose" if t < 0.81 else "heart")
    shoe(s, J, col, M["shoe"], M["gold"], k=1.0)

# ---- le col : sept cartes en éventail, inclinées vers l'arrière
C = g(0, 0.585, -0.1)
lean = 0.3
for k in range(7):
    a = math.radians(-84 + 28 * k)
    d = Vector((math.sin(a), 0, math.cos(a)))
    face = Matrix.Rotation(-lean, 4, "X") @ Matrix.Rotation(a, 4, "Y")
    out = 0.013 * (k % 2)
    pts = [(-0.05, 0.12), (-0.042, 0.128), (0.042, 0.128), (0.05, 0.12), (0.05, 0.268), (0.042, 0.276), (-0.042, 0.276), (-0.05, 0.268)]
    pts = pts[:4] + pts[4:]
    here = Matrix.Translation(C + Vector((0, out, 0))) @ face
    c = cp("fan", plate(pts, 0.011), M["card"], smooth=False)
    c.data.transform(here)

    def sheet(shape, z, dy, m):
        def build(bm):
            f = bm.faces.new([bm.verts.new((x, dy, z + y)) for x, y in shape])
            f.normal_update()
            if f.normal.y * dy < 0:
                f.normal_flip()
        o = cp("fanPrint", build, M[m], smooth=False)
        o.data.transform(here)
    sheet(heart(0.03, 5) if k % 2 == 0 else dia(0.026, 0.038), 0.205, -0.0075, "heart" if k % 2 == 0 else "black")
    sheet([(-0.04, -0.064), (0.04, -0.064), (0.04, 0.064), (-0.04, 0.064)], 0.2, 0.0075, "back")
    sheet(dia(0.027, 0.046), 0.2, 0.0095, "card")
cp("ruff", rev([(0.075, 0.03), (0.1, 0.012), (0.14, 0.02), (0.14, 0.008), (0.095, -0.012)], 20, wave=lambda a, i: (0, (0.014 if round(a / (2 * math.pi) * 20) % 2 else -0.01) if i in (2, 3) else 0)), M["card"], g(0, 0.578, 0.012))

# les pans de la tunique, qui battent derrière
spine = [g(0, 0.36, -0.135), g(0, 0.4, -0.25), g(0, 0.36, -0.38), g(0, 0.34, -0.5)]
tails = ribbon("tails", spine, [0.15, 0.17, 0.175, 0.165], [M["back"], M["card"]], nu=6, along=3, sway=3, droop=0.15, t=0.014)
outward(tails, M["back"], M["card"], Vector((0, 0.5, 0.85)))
for p in tails.data.polygons:  # le liseré de la carte
    if p.center.y > 0.46 or abs(p.center.x) > 0.115:
        p.material_index = 1
under = tree(tails)
for x, y in ((-0.06, 0.3), (0.06, 0.3), (0.0, 0.4)):
    decal(under, heart(0.034)[::-1], g(x, 0.4, -y), (0, 0.2, 1), M["card"], up=(0, -1, 0), lift=0.006, src=tails)

# ---- la tête d'origine, la couronne à la place du chapeau
original("hat_trick.py", "# ---- the head", "# the top hat, jaunty")


def crown(bm):
    n = 20
    low, mid, top = [], [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        peak = 0.105 if i % 4 == 0 else 0.045 if i % 2 == 0 else 0.07
        for row, rr, z in ((low, 0.156, 0.0), (mid, 0.162, 0.045), (top, 0.176, peak)):
            row.append(bm.verts.new((math.sin(a) * rr, -math.cos(a) * rr, z)))
    for p, q in ((low, mid), (mid, top)):
        for i in range(n):
            bm.faces.new((p[i], p[(i + 1) % n], q[(i + 1) % n], q[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


CR, TILT = Vector((0.012, 0.012, r * 0.72)), (0.04, 0.12, 0)
turn = Matrix.Rotation(0.12, 3, "Y") @ Matrix.Rotation(0.04, 3, "X")
thick(hp("crown", crown, M["gold"], CR, rot=TILT), 0.012, 0)
hp("crownCap", sphere(0.158, 12, 6), M["heart"], CR + Vector((0, 0, 0.01)), rot=TILT, scale=(1, 1, 0.52))
hp("crownBand", torus(0.161, 0.014, 20, 5), M["gold"], CR, rot=TILT)
for i in range(5):
    a = 2 * math.pi * i / 5
    p = turn @ Vector((math.sin(a) * 0.178, -math.cos(a) * 0.178, 0.118))
    hp("pearl", sphere(0.022, 6, 4, fine=True), M["card"], CR + p)
    p = turn @ Vector((math.sin(a) * 0.17, -math.cos(a) * 0.17, 0.042))
    aim(hp("gem", cyl(0.022, 0.014, 0.014, 6), M["heart"], CR + p), (math.sin(a), -math.cos(a), 0.1))

finish_tenue(chain_bones(spine, parent="spine"), ready=True)
