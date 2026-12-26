"""
Tooney, « Super-Carotte » : un costume de carotte rembourré, bourrelet par bourrelet, une
cagoule orange d'où sortent ses oreilles et une touffe de fanes, un loup vert, une cape de
feuille qui bat au vent. Son museau, ses dents et ses gants blancs restent.
"""
ID, NAME = "tooney", "Tooney"
col = fresh(NAME)
M = colours(ID, {
    "fur": "#f2dcb4", "belly": "#fffaf0", "glove": "#ffffff", "pink": "#f4a2b8", "cheek": "#f7b6c4",
    "eye": "#1c1420", "white": "#ffffff", "nose": "#e2849e", "carrot": "#ff8420", "groove": "#d95a10",
    "mouth": "#a8303c", "iris": "#7a4524", "leaf": "#3fae3a", "leafDark": "#25803a", "gold": "#ffd23a", "boot": "#2f9a38",
})
M["leather"] = M["steel"] = M["glass"] = M["leaf"]
M["skin"] = M["leaf"]  # (ses paupières : le loup vert)
original("tooney.py", "J = {", "# its colours")
body = T.build(NAME, col, {"fur": M["fur"]}, lambda y, a: "fur", YS)
for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("fur", "leaf", "leafDark")},
        [(-0.6, 0.038), (-0.2, 0.053), (0.1, 0.057), (0.5, 0.05), (1.0, 0.045), (1.296, 0.042), (1.304, 0.058), (1.4, 0.056), (1.8, 0.044), (2.1, 0.028)],
        ring_steps(1.3, 1.4, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 1.8, 2.1)), lambda t, a: "fur" if t < 1.3 else "leafDark" if t < 1.4 else "leaf")
    hand(s, J, col, M["glove"], k=1.0)
    leg(s, J, col, {k: M[k] for k in ("fur", "leafDark", "boot")},
        [(-0.5, 0.062), (0.0, 0.086), (0.5, 0.083), (0.896, 0.072), (0.904, 0.086), (1.06, 0.083), (1.066, 0.07), (1.5, 0.058), (2.05, 0.052)],
        ring_steps(0.9, 1.063, extra=(-0.5, -0.2, 0.1, 0.5, 0.7, 1.2, 1.55, 2.05)), lambda t, a: "fur" if t < 0.9 else "leafDark" if t < 1.063 else "boot")
    shoe(s, J, col, M["boot"], M["leafDark"], k=1.05, toe=1.15)

# ---- la carotte : cinq bourrelets, un sillon plus sombre entre chacun
shape = [(0.0, 0.0), (0.02, 0.118), (0.075, 0.178), (0.15, 0.212), (0.24, 0.218), (0.32, 0.198), (0.385, 0.155), (0.43, 0.102)]


def girth(y):
    for (y0, r0), (y1, r1) in zip(shape, shape[1:]):
        if y <= y1:
            return r0 + (r1 - r0) * (y - y0) / (y1 - y0)
    return shape[-1][1]


prof, dark = [(0.0, 0.0), (0.118, 0.018)], [False]
lines = [0.075, 0.15, 0.225, 0.3, 0.37]
for i, y in enumerate(lines):
    y1 = lines[i + 1] if i + 1 < len(lines) else 0.44
    prof += [(girth(y) * 0.955, y - 0.007), (girth(y) * 0.955, y + 0.007), (girth(y + 0.022) * 1.03, y + 0.022), (girth(y1 - 0.022) * 1.03, y1 - 0.022)]
suit = follow(cp("suit", rev(prof, 18), M["carrot"], g(0, 0, 0.012), scale=(1.0, 0.95, 1)), "spine,chest")
suit.data.materials.append(M["groove"])
for p in suit.data.polygons:
    if any(abs(p.center.z - y) < 0.004 for y in lines):
        p.material_index = 1
on = tree(suit)
for s in (-1, 1):  # les emmanchures
    a, b = joint("shoulder", s), joint("elbow", s)
    aim(cp("armhole", torus(0.064, 0.02, 12, 5), M["groove"], a.lerp(b, 0.18)), a - b)
# l'écusson : une carotte d'or
decal(on, disc(0.066, 14), g(0, 0.235, 0.22), (0, -1, 0), M["gold"], lift=0.01)
decal(on, [(-0.023, 0.02), (0.0, 0.028), (0.023, 0.02), (0.012, -0.018), (0.0, -0.05), (-0.012, -0.018)][::-1], g(0, 0.232, 0.22), (0, -1, 0), M["carrot"], lift=0.016)
for a in (-0.6, 0, 0.6):
    decal(on, [(0.007, 0.0), (0.009, 0.018), (0, 0.032), (-0.009, 0.018), (-0.007, 0)], g(0, 0.254, 0.22), (0, -1, 0), M["leaf"], lift=0.018, turn=a)
cp("tail", sphere(0.07, 10, 8), M["belly"], g(0, 0.12, -0.205), "spine")

# ---- la tête d'origine, un loup vert peint autour des yeux
original("tooney.py", "# ---- the head: big", "# goggles on the brow")
cuts(head, ys=(-0.016, 0.094), where=lambda x, y, z: z > 0.02)
shaped_normals(head, SHAPE)
head.data.materials.append(M["leaf"])
for p in head.data.polygons:
    p.use_smooth = True
    if p.center.y < -0.02 and -0.016 < p.center.z < 0.094:
        p.material_index = 1
# la cagoule : orange, ouverte sur le visage
R = 0.2


def hood(bm):
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=13, radius=R)
    kill = []
    for f in bm.faces:
        d = f.calc_center_median().normalized()
        if d.z < -0.78 or (-d.y > 0.42 and -0.7 < d.z < 0.56):
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context="FACES")


thick(hp("hood", hood, M["carrot"], (0, 0.008, 0.0), scale=(1.03, 1.0, 0.97)), 0.014)
for z, a0, a1 in ((0.135, 0, 360), (0.03, 66, 294), (-0.075, 66, 294)):  # ses sillons
    k = math.sqrt(R * R - z * z)
    hp("furrow", rev([(k + 0.013, z / 0.97 - 0.006), (k + 0.017, z / 0.97), (k + 0.011, z / 0.97 + 0.006)], 18, a0, a1), M["groove"], (0, 0.008, 0.0), scale=(1.03, 1.0, 0.97))
original("tooney.py", "# ---- the ears: long", "# ---- the scarf")


# les fanes : sept longues feuilles qui retombent
def frond(turn, lean, long, w):
    d = Vector((math.sin(turn), -math.cos(turn), 0))
    pts = []
    for i in range(5):
        t = i / 4
        pts.append(Vector((0, 0.02, 0.185)) + d * (0.015 + lean * long * t ** 1.4) + Vector((0, 0, long * (t - 0.42 * lean * t * t))))
    return pts, [0.012, w * 0.75, w, w * 0.7, 0.008], d


for k, (turn, lean, long, w, m) in enumerate((
    (0.0, 0.3, 0.25, 0.052, "leaf"), (3.14, 0.55, 0.3, 0.058, "leaf"), (2.0, 0.75, 0.28, 0.05, "leafDark"), (-2.0, 0.75, 0.28, 0.05, "leafDark"),
    (2.6, 0.25, 0.32, 0.05, "leafDark"), (-2.6, 0.95, 0.28, 0.048, "leaf"), (0.9, 0.6, 0.19, 0.04, "leafDark"), (-0.9, 0.6, 0.19, 0.04, "leaf"),
)):
    pts, ws, d = frond(turn, lean, long, w)
    o = ribbon("frond", [HC + p for p in pts], ws, [M[m]], nu=2, t=0.012, droop=-0.3, side_at=(math.cos(turn), math.sin(turn), 0))
    o["bone"] = "head"

# ---- la cape : une grande feuille, sa nervure claire
cp("capeCollar", torus(0.1, 0.03, 16, 6), M["leaf"], g(0, 0.442, 0.008), scale=(1.05, 1, 0.9))
cp("clasp", sphere(0.03, 9, 6), M["gold"], g(0, 0.425, 0.108), scale=(1, 0.6, 1))
spine = [g(0, 0.44, -0.1), g(0, 0.425, -0.25), g(0, 0.42, -0.45), g(0, 0.47, -0.66)]
cape = ribbon("cape", spine, [0.13, 0.235, 0.245, 0.035], [M["leaf"], M["leafDark"]], nu=6, along=3, sway=3, droop=0.18, t=0.012)
outward(cape, M["leaf"], M["leafDark"], Vector((0, 0.4, 1)))
rib = tree(cape)
decal(rib, [(-0.007, 0.0), (0.007, 0.0), (0.008, 0.2), (0.0, 0.42), (-0.008, 0.2)][::-1], g(0, 0.43, -0.18), (0, 0, 1), M["gold"], up=(0, 1, 0), lift=0.006, src=cape)

original("tooney.py", "ears = []", "spine = [g(0.06")
finish_tenue(ears + chain_bones(spine), ready=True)
