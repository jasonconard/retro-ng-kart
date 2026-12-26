"""
Luna Star, « Scaphandrière » : un gros casque de cuivre dont le hublot est ouvert (la vitre
pend sur sa charnière), un plastron boulonné, une combinaison de toile, d'épais gants
orange, des semelles de plomb. Sa frange lilas et son sourire restent.
"""
ID, NAME = "luna-star", "LunaStar"
col = fresh(NAME)
M = colours(ID, {
    "skin": "#f7d0b4", "hair": "#b48ad8", "eye": "#1c1420", "white": "#ffffff", "mouth": "#c0506a",
    "cheek": "#f4a0a4", "canvas": "#f0dcae", "canvasDark": "#cdb27c", "goldCopper": "#d9773a", "goldBrass": "#f2c04a",
    "glove": "#f08a24", "rubber": "#c45f14", "lead": "#6c7686", "teal": "#20b0b0", "port": "#1f5a72", "star": "#ffd84a",
    "iris": "#4474c0", "brow": "#8a5cb4",
})
V, E, J = humanoid(w=1.05, h=1.06, belly=1.0, chest=1.02)
short_neck(V, J, 0.655, 0.066)
M["suit"] = M["canvas"]
original("luna_star.py", "# ---- the body", 'torso_panel(T, "belt"')
# ---- le plastron de cuivre, son bord boulonné
top = lambda x, y, z: 0.425 < y < 0.59
corselet = garment("corselet", body, top, {"copper": M["goldCopper"], "brass": M["goldBrass"]}, zone=lambda x, y, z: "brass" if y < 0.466 else "copper", off=0.026)
on = tree(corselet)
for i in range(12):
    a = 2 * math.pi * (i + 0.5) / 12
    d = Vector((math.sin(a), -math.cos(a), 0))
    hit = on.ray_cast(g(0, 0.447, 0.01) + d * 0.5, -d)[0]
    if hit and abs(hit.x) < 0.19:
        aim(cp("bolt", cyl(0.017, 0.013, 0.018, 6), M["lead"], hit + d * 0.005), d)
# l'étoile sur le plastron, les plombs de poitrine et de dos, la ceinture lestée
decal(on, star(5, 0.05, 0.022)[::-1], g(0, 0.5, 0.16), (0, -1, 0.25), M["star"], lift=0.008)
cp("backWeight", plate(heart(0.092), 0.05), M["lead"], g(0, 0.475, -0.185), rot=(-0.08, 0, 0), smooth=False)
cp("backStar", plate(star(5, 0.05, 0.022), 0.02), M["star"], g(0, 0.485, -0.213), rot=(-0.08, 0, 0), smooth=False)
cp("belt", torus(0.182, 0.022, 20, 5), M["rubber"], g(0, 0.205, 0.012), "spine", scale=(0.9, 0.8, 1.3))
for a in (-0.55, 0.55, 1.35, -1.35):
    d = Vector((math.sin(a), -math.cos(a), 0))
    o = cp("ingot", box, M["lead"], g(0, 0.205, 0.012) + Vector((d.x * 0.174, d.y * 0.15, 0)), "spine", rot=(0, 0, a), scale=(0.07, 0.04, 0.066), smooth=False)
cp("buckle", cyl(0.032, 0.032, 0.02, 10), M["goldBrass"], g(0, 0.205, 0.168), "spine", rot=(math.pi / 2, 0, 0))
for s in (-1, 1):
    on_arm("cuff", cyl(0.064, 0.072, 0.045, 12), M["rubber"], 1.66, s)
    on_arm("cuffRing", torus(0.07, 0.011, 12, 4), M["goldBrass"], 1.56, s)
    # la toile épaisse, les gants et les bottes de caoutchouc aux semelles de plomb
    arm(s, J, col, {k: M[k] for k in ("canvas", "canvasDark", "glove")},
        [(-0.6, 0.05), (-0.2, 0.076), (0.1, 0.081), (0.5, 0.077), (0.9, 0.066), (1.06, 0.066), (1.35, 0.068), (1.66, 0.056), (1.9, 0.04), (2.1, 0.034)],
        ring_steps(0.9, 1.06, 1.66, extra=(-0.6, -0.3, -0.1, 0.12, 0.5, 0.75, 1.3, 1.9, 2.1)), lambda t, a: "glove" if t > 1.66 else "canvasDark" if 0.9 < t < 1.06 else "canvas")
    hand(s, J, col, M["glove"], k=1.22)
    leg(s, J, col, {k: M[k] for k in ("canvas", "canvasDark", "rubber", "goldBrass")},
        [(-0.5, 0.068), (0.0, 0.092), (0.5, 0.09), (0.86, 0.08), (1.06, 0.078), (1.3, 0.074), (1.446, 0.066), (1.454, 0.077), (1.54, 0.076), (1.8, 0.063), (2.05, 0.06)],
        ring_steps(0.86, 1.06, 1.45, 1.53, extra=(-0.5, -0.2, 0.1, 0.5, 1.25, 1.8, 2.05)),
        lambda t, a: "canvas" if t < 0.86 else "canvasDark" if t < 1.06 else "canvas" if t < 1.45 else "goldBrass" if t < 1.53 else "rubber")
    shoe(s, J, col, M["rubber"], M["lead"], k=1.22, cap=M["lead"])

# ---- la tête d'origine (son casque de verre en moins), dans le casque de cuivre
original("luna_star.py", "# ---- the head", "def bubble(bm)")
bc.modifiers["thick"].thickness = 0.03
bm = bmesh.new()  # (l'arrière du bol de cheveux, caché dans le casque)
bm.from_mesh(bc.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y > 0.02], context="FACES")
bm.to_mesh(bc.data)
bm.free()
R = 0.288
OPEN = 0.74  # le hublot : au-delà de ce cosinus vers l'avant, ouvert
fwd = Vector((0, -1, -0.12)).normalized()


inner = False


def dome(bm):
    """Une sphère tournée vers l'avant : ses méridiens finissent sur le hublot, rond"""
    ring0 = math.acos(OPEN)
    n, m = (22, 10) if not inner else (14, 5)
    rows = []
    for j in range(m + 1):
        t = ring0 + (math.pi - ring0) * j / m
        if j == m:
            rows.append([bm.verts.new(-fwd * R)])
            continue
        row = []
        for i in range(n):
            a = 2 * math.pi * i / n
            row.append(bm.verts.new(Vector((math.sin(t) * math.sin(a), 0, math.sin(t) * math.cos(a))) * R + fwd * math.cos(t) * R))
        rows.append(row)
    for p, q in zip(rows, rows[1:]):
        for i in range(n):
            if len(q) == 1:
                bm.faces.new((p[i], p[(i + 1) % n], q[0]))
            else:
                bm.faces.new((p[i], p[(i + 1) % n], q[(i + 1) % n], q[i]))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < -R * 0.82], context="FACES")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if inner:  # (l'intérieur du casque, sombre)
        bmesh.ops.reverse_faces(bm, faces=bm.faces)


OFF = Vector((0, 0.012, 0.038))
hp("helmet", dome, M["goldCopper"], OFF)
inner = True
hp("lining", dome, M["port"], OFF, scale=(0.96, 0.96, 0.96))
rim = R * math.sin(math.acos(OPEN))
P = OFF + fwd * R * OPEN
aim(hp("portRim", torus(rim + 0.004, 0.026, 24, 6), M["goldBrass"], P), fwd)
for i in range(8):
    a = 2 * math.pi * (i + 0.5) / 8
    d = Vector((math.sin(a), 0, math.cos(a)))
    aim(hp("portBolt", cyl(0.015, 0.012, 0.03, 6), M["lead"], P + d * (rim + 0.004) + fwd * 0.024), fwd)
hp("neckRing", torus(0.168, 0.028, 16, 5), M["goldBrass"], (0, 0.008, -0.205))
# les petits hublots : les côtés et le dessus, grillagés
for d in (Vector((-0.97, 0.12, 0.1)), Vector((0.97, 0.12, 0.1)), Vector((0, 0.2, 1))):
    d.normalize()
    c = OFF + d * R * 0.975
    aim(hp("side", cyl(0.075, 0.068, 0.03, 14), M["goldBrass"], c), d)
    aim(hp("sideGlass", cyl(0.054, 0.054, 0.01, 12), M["port"], c + d * 0.016), d)
    u = d.cross(Vector((0, 1, 0.01))).normalized()
    v = d.cross(u)
    for w in (u, v):
        hp("grid", tube([c + d * 0.026 - w * 0.06, c + d * 0.026 + w * 0.06], 0.0075, 4), M["goldBrass"], (0, 0, 0))
# la vitre ouverte, sur sa charnière, à sa droite
hinge = P + Vector((-rim - 0.02, 0.01, 0))
door = Vector((-0.86, -0.5, 0)).normalized()  # le sens dans lequel elle s'ouvre
face = Vector((-0.5, 0.86, 0)).normalized()
c = hinge + door * 0.115
aim(hp("doorRim", torus(0.092, 0.018, 16, 5), M["goldBrass"], c), face)
M["glass"] = toon_glass(ID + "_glass", "#9ad8ee", alpha=0.4)
aim(hp("doorGlass", cyl(0.09, 0.09, 0.008, 16), M["glass"], c), face)
hp("hinge", cyl(0.015, 0.015, 0.07, 6), M["lead"], hinge)
# le tuyau d'air : du haut du dos au flanc
hp("valve", cyl(0.042, 0.034, 0.05, 10), M["goldBrass"], OFF + Vector((0.09, R * 0.9, 0.05)), rot=(-math.pi / 2, 0, 0.3))
hose = tube([HC + OFF + Vector((0.095, R * 0.95, 0.045)), HC + Vector((0.15, R + 0.055, -0.03)), HC + Vector((0.2, R + 0.02, -0.14)), g(0.215, 0.55, -0.17), g(0.2, 0.46, -0.16)], 0.021, 7)
cp("hose", hose, M["teal"])

finish_tenue(hidden=lambda x, y, z: 0.47 < y < 0.585, ready=True)
