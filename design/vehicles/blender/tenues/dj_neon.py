"""
DJ Néon, « Disco 78 » : une combinaison blanche à pattes d'éléphant et flammes arc-en-ciel,
un immense col pointu, une ceinture d'or, une courte cape rayée à grand soleil ; son
casque est devenu une boule à facettes. Ses yeux de pixels, sa mâchoire à fentes et son
casque audio restent.
"""
ID, NAME = "dj-neon", "DjNeon"
col = fresh(NAME)
M = colours(ID, {
    "suit": "#fbf6ff", "suitShade": "#ddd2f2", "skin": "#2c2a52", "glove": "#ff5fb4", "helmet": "#c4cfe6",
    "face": "#1b1938", "shell": "#dfe2fa", "cup": "#8a4fd8", "disc": "#1d1934", "cyan": "#4be9ff",
    "pink": "#ff5fb4", "gold": "#ffc832", "orange": "#ff8a2a", "yellow": "#ffd84a", "purple": "#8a4fd8",
    "steelA": "#eef4ff", "steelB": "#b4c2de", "steelC": "#8595ba", "shinePink": "#ffb0dc", "shineCyan": "#a4f0ff", "shineGold": "#ffe7a0",
})
original("dj_neon.py", "V, E, J = humanoid", "body = skin_body")
body = skin_body(NAME, V, E, col, sub=2, decimate=0.32)
half = lambda y: 0.012 + 0.32 * max(0, y - 0.29)


def zone(x, y, z):
    if is_arm(x, y, z):
        t = arm_at(x, y, z)[0]
        return "glove" if t > 2.0 else "suit"
    if y > 0.58:
        return "skin"
    if y < 0.02 and z > 0.42:
        return "gold"
    if z > 0 and y > 0.29 and abs(x) < half(y):
        return "skin"
    return "suit"


cuts(body, ys=(0.58,))
cuts(body, planes=[((s * 0.012, 0, 0.29), (s, 0, -0.32)) for s in (-1, 1)], where=lambda x, y, z: z > 0 and y > 0.28 and not is_arm(x, y, z))
arm_cuts(body, (2.0,))
paint(body, {k: M[k] for k in ("suit", "skin", "glove", "gold")}, zone)
on = tree(body)
RAIN = ("pink", "orange", "yellow")
# les flammes arc-en-ciel sur les flancs du torse
for s in (-1, 1):
    for k, m in enumerate(RAIN):
        w = 0.07 - k * 0.021
        decal(on, [(-w * 0.75, -0.075), (w * 0.75, -0.075), (w * 0.4, 0.02), (0, 0.15 - k * 0.032), (-w * 0.4, 0.02)][::-1], g(s * 0.12, 0.315, 0.17), (s * 0.5, -1, 0), M[m], lift=0.006 + 0.004 * k)

# le col : deux longues pointes devant, dressé derrière
def points(s):
    def build(bm):
        pts = [(0.03, 0.585, 0.115), (0.075, 0.6, 0.06), (0.21, 0.545, 0.105), (0.225, 0.43, 0.165), (0.115, 0.505, 0.158)]
        f = bm.faces.new([bm.verts.new(g(s * x, y, z)) for x, y, z in (pts if s > 0 else pts[::-1])])
        made = bmesh.ops.triangulate(bm, faces=[f])["faces"]
        bmesh.ops.solidify(bm, geom=made, thickness=0.018)
    return build


for s in (-1, 1):
    cp("collar", points(s), M["suit"], smooth=False)
    cp("collarTip", sphere(0.015, 7, 5), M["gold"], g(s * 0.217, 0.44, 0.172))
    # les manches qui s'évasent, leur doublure rose ; les franges d'épaule
    thick(on_arm("bell", rev([(0.055, 0.05), (0.072, -0.01), (0.105, -0.06)], 12), M["suit"], 1.62, s), 0.012, 1)
    on_arm("bellTrim", torus(0.108, 0.01, 14, 4), M["gold"], 1.955, s)
    for k in range(5):
        cp("stud", sphere(0.0125, 6, 4), M[("gold", "pink", "gold", "pink", "gold")[k]], joint("shoulder", s) + Vector((s * (-0.045 + k * 0.026), 0.0, 0.074 - (k - 1.4) ** 2 * 0.0056)))
    # les pattes d'éléphant : du genou à la cheville, un éclair de couleur sur le côté
    k_, a_ = joint("knee", s), joint("ankle", s)
    d = (a_ - k_).normalized()
    foot = a_ + d * 0.028
    leg = cp("flare", loft([ring(k_ + Vector((0, 0.02, 0.0)), 0.075, 0.075, 14, d), ring(k_.lerp(foot, 0.45), 0.086, 0.088, 14, d), ring(foot, 0.128, 0.134, 14, d)]), M["suit"], bone="shin." + side(s))
    thick(leg, 0.012, 0)
    aim(cp("hem", torus(0.131, 0.0135, 16, 5), M["pink"], foot, "shin." + side(s)), d)
    fl = tree(leg)
    for i, m in enumerate(RAIN):
        w = 0.052 - i * 0.015
        decal(fl, [(-w, -0.062), (w, -0.062), (0, 0.085 - i * 0.022)][::-1], k_.lerp(foot, 0.6) + Vector((s * 0.09, 0, 0.0)), (s, -0.35, 0.3), M[m], up=-d, lift=0.012 + 0.004 * i, bone="shin." + side(s))
    cp("sole", box, M["gold"], joint("toe", s) + Vector((0, 0.075, -0.048)), "foot." + side(s), scale=(0.1, 0.17, 0.05), smooth=False)
cp("collarStand", thick_ := rev([(0.082, -0.005), (0.1, 0.045), (0.128, 0.08)], 12, 70, 290), M["suit"], g(0, 0.575, 0.005))
thick(bpy.data.objects["collarStand"], 0.013)
# la ceinture d'or et sa boucle étoilée, le médaillon
cp("belt", torus(0.168, 0.03, 20, 5), M["gold"], g(0, 0.2, 0.012), "spine", scale=(1.02, 0.9, 1.0))
aim(cp("buckle", cyl(0.052, 0.046, 0.026, 12), M["purple"], g(0, 0.2, 0.182), "spine"), (0, -1, 0))
cp("buckleStar", plate(star(5, 0.042, 0.018), 0.014), M["yellow"], g(0, 0.2, 0.2), "spine", smooth=False)
cp("chain", tube([g(-0.055, 0.565, 0.105), g(-0.035, 0.47, 0.158), g(0, 0.415, 0.176), g(0.035, 0.47, 0.158), g(0.055, 0.565, 0.105)], 0.0075, 4), M["gold"])
aim(cp("medal", cyl(0.03, 0.03, 0.014, 12), M["gold"], g(0, 0.4, 0.182)), (0, -1, 0.1))

# ---- la tête d'origine, sa coque changée en boule à facettes
original("dj_neon.py", "# ---- la tête : un casque lisse", "# ---- la crête")
shine = ["steelA", "steelB", "steelC", "shinePink", "shineCyan", "shineGold"]
for k in shine:
    head.data.materials.append(M[k])
for v in head.data.vertices:  # (un peu plus grosse : une vraie boule)
    if not (v.co.y < -r * 0.4 and -0.08 < v.co.z < 0.09):
        v.co *= 1.045
for p in head.data.polygons:
    p.use_smooth = False
    if p.material_index == 0:
        c = p.center
        i, j = int(round(math.atan2(c.x, -c.y) / (2 * math.pi) * 20 - 0.5)) % 20, int(round(math.asin(max(-1, min(1, c.z / r / 1.05))) / math.pi * 14))
        p.material_index = 2 + (0, 1, 2, 0, 3, 1, 0, 4, 2, 1, 0, 5, 1)[(i * 5 + j * 4) % 13]
# un reflet en étoile, sur le côté de la boule
for x, y, z, k in ((-0.1, -0.13, 0.13, 0.05), (0.075, 0.15, 0.115, 0.045)):
    d = Vector((x, y, z)).normalized()
    f = aim(hp("glint", plate(star(4, k, k * 0.2), 0.006), M["suit"], d * r * 1.085, smooth=False), (0, 0, 1))
    f.rotation_quaternion = Vector((0, -1, 0)).rotation_difference(d)

# ---- la courte cape, doublée d'or, rayée comme un arc-en-ciel
spine = [g(0, 0.55, -0.12), g(0, 0.47, -0.25), g(0, 0.44, -0.37), g(0, 0.45, -0.48)]
cape = ribbon("cape", spine, [0.15, 0.2, 0.235, 0.255], [M["suit"], M["gold"]], nu=8, along=3, sway=3, droop=0.2, t=0.013)
outward(cape, M["suit"], M["gold"], Vector((0, 0.5, 1)))
first = len(cape.data.materials)
for m in RAIN:
    cape.data.materials.append(M[m])
for p in cape.data.polygons:
    if p.material_index == 0 and p.center.y > 0.27:
        p.material_index = first + min(2, int((p.center.y - 0.27) / 0.072))
# le soleil, au milieu de la cape
sky = tree(cape)
B, OUT, UP = g(0, 0.49, -0.215), (0, 0.45, 1), (0, -1, 0.5)
for shape, m, up_by in ((star(12, 0.098, 0.06), "pink", 0.005), (star(12, 0.076, 0.048, 0.26), "orange", 0.009), (disc(0.042, 12), "yellow", 0.013), (star(5, 0.031, 0.013), "suit", 0.017)):
    decal(sky, shape, B, OUT, M[m], up=UP, lift=up_by, src=cape)

finish_tenue(chain_bones(spine))
