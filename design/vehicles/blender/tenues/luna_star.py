"""
Luna Star, « Scaphandrière » : un gros casque de cuivre dont le hublot est ouvert (la vitre
pend sur sa charnière), un plastron boulonné, une combinaison de toile, d'épais gants
orange, des semelles de plomb. Sa frange lilas et son sourire restent.
"""
ID, NAME = "luna-star", "LunaStar"
col = fresh(NAME)
M = colours(ID, {
    "skin": "#f7d8c4", "hair": "#b48ad8", "eye": "#1c1420", "white": "#ffffff", "mouth": "#c0506a",
    "cheek": "#f4a8b4", "canvas": "#f0dcae", "canvasDark": "#cdb27c", "goldCopper": "#d9773a", "goldBrass": "#f2c04a",
    "glove": "#f08a24", "rubber": "#c45f14", "lead": "#6c7686", "teal": "#20b0b0", "port": "#1f5a72", "star": "#ffd84a",
})
V, E, J = humanoid(w=1.05, h=1.06, belly=1.0, chest=1.02)
# (la toile gonflée : plus large que son scaphandre blanc, les mains épaisses)
for k in ("belly", "chest", "pelvis"):
    V[k] = (V[k][0], V[k][1] * 1.06, V[k][2] * 1.05)
for n in "LR":
    for k, m in (("wrist", 1.25), ("hand", 1.3), ("fing", 1.35), ("thumb", 1.4), ("elbow", 1.12), ("knee", 1.12), ("thigh", 1.08), ("heel", 1.2), ("toe", 1.25)):
        V[k + n] = (V[k + n][0], V[k + n][1] * m, V[k + n][2] * m)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.29)


def zone(x, y, z):
    if is_arm(x, y, z, 1.2):
        t = arm_at(x, y, z)[0]
        return "glove" if t > 1.7 else "canvasDark" if 0.9 < t < 1.05 else "canvas"
    if y > 0.6:
        return "skin"
    if y < 0.09 and z > 0.35:
        return "lead" if y < 0.0 else "rubber"
    if y < 0.2 and 0.25 < z < 0.29:
        return "canvasDark"
    return "canvas"


cuts(body, ys=(0.6,))
cuts(body, ys=(0.0, 0.09), zs=(0.35,), where=lambda x, y, z: z > 0.3 and y < 0.2)
cuts(body, zs=(0.25, 0.29), where=lambda x, y, z: y < 0.2)
arm_cuts(body, (0.9, 1.05, 1.7), 1.2)
paint(body, {k: M[k] for k in ("canvas", "canvasDark", "glove", "lead", "rubber", "skin")}, zone)
# ---- le plastron de cuivre, son bord boulonné
top = lambda x, y, z: 0.41 < y < 0.62 and abs(x) < 0.2 and not (is_arm(x, y, z) and arm_at(x, y, z)[0] > 0.3)
cuts(body, ys=(0.41, 0.44), where=lambda x, y, z: abs(x) < 0.24 and 0.36 < y < 0.5)
corselet = garment("corselet", body, top, {"copper": M["goldCopper"], "brass": M["goldBrass"]}, zone=lambda x, y, z: "brass" if y < 0.44 else "copper", off=0.026)
on = tree(corselet)
for i in range(12):
    a = 2 * math.pi * (i + 0.5) / 12
    d = Vector((math.sin(a), -math.cos(a), 0))
    hit = on.ray_cast(g(0, 0.426, 0.01) + d * 0.5, -d)[0]
    if hit and abs(hit.x) < 0.19:
        aim(cp("bolt", cyl(0.017, 0.013, 0.018, 6), M["lead"], hit + d * 0.005), d)
# l'étoile sur le plastron, les plombs de poitrine et de dos, la ceinture lestée
decal(on, star(5, 0.05, 0.022)[::-1], g(0, 0.5, 0.16), (0, -1, 0.25), M["star"], lift=0.008)
cp("backWeight", plate(heart(0.092), 0.05), M["lead"], g(0, 0.475, -0.185), rot=(-0.08, 0, 0), smooth=False)
cp("backStar", plate(star(5, 0.05, 0.022), 0.02), M["star"], g(0, 0.485, -0.213), rot=(-0.08, 0, 0), smooth=False)
cp("belt", torus(0.182, 0.022, 20, 5), M["rubber"], g(0, 0.205, 0.012), "spine", scale=(1.03, 0.92, 1.3))
for a in (-0.55, 0.55, 1.35, -1.35):
    d = Vector((math.sin(a), -math.cos(a), 0))
    o = cp("ingot", box, M["lead"], g(0, 0.205, 0.012) + Vector((d.x * 0.2, d.y * 0.178, 0)), "spine", rot=(0, 0, a), scale=(0.07, 0.04, 0.066), smooth=False)
cp("buckle", cyl(0.032, 0.032, 0.02, 10), M["goldBrass"], g(0, 0.205, 0.195), "spine", rot=(math.pi / 2, 0, 0))
for s in (-1, 1):
    on_arm("cuff", cyl(0.064, 0.072, 0.045, 12), M["rubber"], 1.66, s)
    on_arm("cuffRing", torus(0.07, 0.011, 12, 4), M["goldBrass"], 1.56, s)
    cp("bootStrap", torus(0.066, 0.013, 12, 4), M["goldBrass"], joint("ankle", s) + Vector((0, 0.0, 0.03)), "shin." + side(s), rot=(0.7, 0, 0))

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
fwd = Vector((0, -1, -0.03)).normalized()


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


OFF = Vector((0, 0.012, 0.012))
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
hp("neckRing", torus(0.168, 0.028, 16, 5), M["goldBrass"], (0, 0.008, -0.235))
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

finish_tenue(hidden=lambda x, y, z: 0.45 < y < 0.6 and top(x, y, z))
