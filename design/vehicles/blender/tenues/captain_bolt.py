"""
Captain Bolt, « Chevalier à piles » : son corps bleu dans une armure de fer-blanc rivetée,
heaume ouvert à visière relevée et grand plumet rouge, tabard à l'éclair, et une grosse pile
sanglée dans le dos. Sa bande jaune et ses yeux ronds restent.
"""
ID, NAME = "captain-bolt", "CaptainBolt"
col = fresh(NAME)
M = colours(ID, {
    "body": "#2a7ad8", "joint": "#5d6878", "panel": "#1c2a40", "light": "#40f0a0", "visor": "#f6c62a",
    "bolt": "#f6c62a", "eye": "#1a2232", "white": "#ffffff", "dark": "#1a2232", "steel": "#b9c6d6",
    "steelDark": "#7d8da3", "gold": "#e8b440", "plume": "#e0322c", "plumeDark": "#a81f2a", "cell": "#26242e",
    "copper": "#f08a3a", "cloth": "#1f55b0", "iris": "#4f8fd0",
})
M["chrome"] = M["steelDark"]
V, E, J = humanoid(w=1.25, h=1.1, belly=1.05, chest=1.15)
short_neck(V, J, 0.675, 0.08)
original("captain_bolt.py", "# ---- the body", "# the chest panel in")

# ---- la cuirasse : une coque de fer-blanc bombée, son arête, ses rivets
torso = lambda x, y, z: 0.25 < y < 0.575
plateOn = garment("cuirass", body, torso, {"steel": M["steel"], "gold": M["gold"]}, zone=lambda x, y, z: "gold" if y < 0.29 or y > 0.54 else "steel", off=0.02)
on = tree(plateOn)
for s in (-1, 1):
    for x, y in ((0.13, 0.49), (0.145, 0.41), (0.14, 0.33)):
        hit = on.ray_cast(g(s * x, y, 0.6), Vector((0, 1, 0)))[0]
        if hit:
            cp("rivet", sphere(0.013, 6, 4), M["gold"], hit, "chest")
# le tabard : un pan bleu, l'éclair jaune
torso_panel(T, "tabard", M["cloth"], col, -27, 27, lambda a: 0.3 + 0.045 * abs(a) / 27, 0.53, 0.03, na=6, ny=6, edge=0.06)
torso_patch(T, "bolt", M["bolt"], col, BOLT, 0, 0.42, lift=0.0345, size=1.6)
# la braconnière : trois lames sous la ceinture, les genouillères
for s in (-1, 1):
    cp("tasset", rev([(0.2, 0.05), (0.225, -0.02), (0.222, -0.035)], 5, 18, 88), M["steelDark"], g(0, 0.2, 0.02), "spine", scale=(s * 1.02, 0.98, 1))
    k = joint("knee", s)
    cp("poleyn", sphere(0.088, 10, 7), M["steel"], k + Vector((0, -0.01, 0.02)), "thigh." + side(s), scale=(0.95, 0.95, 0.8))
    cp("poleynRim", sphere(0.022, 8, 5), M["gold"], k + Vector((0, -0.075, 0.055)), "thigh." + side(s))
    # les épaulières : deux lames bordées d'or
    sh = joint("shoulder", s) + Vector((s * 0.025, 0, 0.03))
    for i, (rr, drop, m) in enumerate(((0.125, 0.0, "steel"), (0.112, -0.05, "steelDark"))):
        dome = [(0.0, rr * 0.72), (rr * 0.5, rr * 0.62), (rr * 0.86, rr * 0.34), (rr, 0.0)]
        thick(cp("pauldron", rev(dome, eco(12, 8, 0.65)), M[m], sh + Vector((s * i * 0.03, 0, drop + 0.005)), "chest" if i == 0 else "upperarm." + side(s), rot=(0, s * 0.42, 0)), 0.012, 1)
    cp("pauldronRim", torus(0.126, 0.011, 14, 5), M["gold"], sh + Vector((0, 0, 0.005)), rot=(0, s * 0.42, 0))
    # les gantelets évasés, la cubitière
    thick(on_arm("gauntlet", rev([(0.055, -0.045), (0.068, 0.0), (0.092, 0.055)], eco(10, 7)), M["steel"], 1.72, s), 0.01)
    on_arm("gauntletRim", torus(0.093, 0.009, 12, 4), M["gold"], 1.42, s)
    cp("couter", sphere(0.07, 9, 6), M["steelDark"], joint("elbow", s), "upperarm." + side(s))
    # les manches bleues, les jambières, les poulaines
    arm(s, J, col, {k: M[k] for k in ("body", "steelDark")}, [(-0.6, 0.05), (-0.2, 0.07), (0.1, 0.072), (0.8, 0.064), (1.5, 0.056), (2.1, 0.04)],
        [-0.6, -0.2, 0.1, 0.5, 0.85, 1.0, 1.15, 1.55, 2.1], lambda t, a: "body" if t < 1.55 else "steelDark")
    hand(s, J, col, M["steelDark"], k=1.2)
    leg(s, J, col, {k: M[k] for k in ("body", "steel", "gold")},
        [(-0.5, 0.07), (0.0, 0.094), (0.5, 0.09), (1.0, 0.074), (1.2, 0.07), (1.206, 0.08), (1.3, 0.079), (1.5, 0.074), (1.8, 0.064), (2.05, 0.06)],
        ring_steps(1.2, 1.3, extra=(-0.5, -0.2, 0.1, 0.5, 0.9, 1.5, 1.8, 2.05)), lambda t, a: "body" if t < 1.2 else "gold" if t < 1.3 else "steel")
    shoe(s, J, col, M["steel"], M["steelDark"], k=1.25, toe=1.1)

# ---- la pile, dans le dos : un gros cylindre noir et cuivre, son plot, un « + », ses sangles
# (au-dessus des dossiers, qui montent à 0.41)
C = g(0, 0.525, -0.27)
cp("cellBody", cyl(0.105, 0.105, 0.15, 16), M["cell"], C + Vector((0, 0, -0.03)))
cp("cellTop", cyl(0.107, 0.107, 0.085, 16), M["copper"], C + Vector((0, 0, 0.087)))
cp("cellRim", cyl(0.098, 0.09, 0.018, 16), M["steel"], C + Vector((0, 0, 0.138)))
cp("cellNub", cyl(0.04, 0.036, 0.045, 10), M["steelDark"], C + Vector((0, 0, 0.162)))
for sx, sz in ((0.07, 0.022), (0.022, 0.07)):
    cp("plus", box, M["white"], C + Vector((0, 0.1, 0.087)), scale=(sx, 0.022, sz))
decal(tree(bpy.data.objects["cellBody"]), [(a * 1.05, b * 1.05) for a, b in ((-0.02, 0.06), (0.03, 0.06), (0.008, 0.012), (0.035, 0.012), (-0.025, -0.07), (-0.004, -0.012), (-0.034, -0.012))][::-1], C + Vector((0, 0.105, -0.03)), (0, 1, 0), M["bolt"], lift=0.006, bone="chest")
for s in (-1, 1):
    cp("strap", tube([g(s * 0.095, 0.47, -0.29), g(s * 0.165, 0.49, -0.2), g(s * 0.165, 0.6, -0.09)], 0.016, 5, flat=1.4), M["gold"])

# ---- la tête d'origine, sans son antenne, dans un heaume ouvert
original("captain_bolt.py", "# ---- the head", 'hp("antenna", cyl')
for o in list(col.objects):
    if o.name.startswith("earBolt"):
        bpy.data.objects.remove(o)
R = r * 1.16


def helm(bm):
    prof = [(0.0, R * 1.12), (R * 0.42, R * 1.03), (R * 0.78, R * 0.78), (R * 1.02, R * 0.36), (R * 1.06, -R * 0.1), (R * 1.04, -R * 0.55), (R * 0.98, -R * 0.86)]
    rev(prof, eco(20, 14, 0.7))(bm)
    kill = []
    for f in bm.faces:
        c = f.calc_center_median()
        if c.y < -R * 0.42 and -R * 0.8 < c.z < R * 0.5:
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context="FACES")


thick(hp("helm", helm, M["steel"], (0, 0.008, 0.0)), 0.014)
hp("crestRib", tube([(0, -math.cos(a) * R * 1.03, math.sin(a) * R * 1.1) for a in (math.radians(52 + 17 * i) for i in range(9))], 0.017, 6), M["gold"], (0, 0.008, 0.0))
hp("gorget", torus(R * 0.98, 0.022, 20, 6), M["gold"], (0, 0.008, -R * 0.86))
# la visière relevée, percée de fentes
vis = hp("visorUp", rev([(R * 1.14, -0.055), (R * 1.24, 0.0), (R * 1.14, 0.065)], 10, -62, 62), M["steelDark"], (0, 0.004, R * 0.72), rot=(-0.42, 0, 0))
thick(vis, 0.014)
for k in range(5):
    a = (k - 2) * 0.27
    p = Vector((math.sin(a) * R * 1.235, -math.cos(a) * R * 1.235, 0.005))
    p.rotate(Matrix.Rotation(-0.42, 3, "X"))
    hp("slit", box, M["dark"], p + Vector((0, 0.0, R * 0.72)), rot=(-0.42, 0, a), scale=(0.018, 0.02, 0.055))
for s in (-1, 1):
    hp("pivot", cyl(0.04, 0.034, 0.03, 10), M["gold"], (s * (R * 1.08 + 0.012), 0.0, 0.06), rot=(0, s * math.pi / 2, 0))
# le plumet : trois plumes qui retombent derrière
for k, (x, long, m) in enumerate(((0, 1.0, "plume"), (-0.045, 0.82, "plumeDark"), (0.045, 0.82, "plumeDark"))):
    pts = [(x * 0.3, 0.03, 0.2), (x * 0.7, 0.05, 0.2 + 0.105 * long), (x, 0.12 * long + 0.02, 0.2 + 0.14 * long), (x * 1.2, 0.22 * long, 0.2 + 0.09 * long), (x * 1.3, 0.285 * long, 0.2 - 0.02 * long), (x * 1.3, 0.3 * long, 0.2 - 0.12 * long)]
    hp("plume", tube(pts, [0.016, 0.045, 0.06, 0.062, 0.048, 0.012], 7), M[m], (0, 0, 0))
hp("plumeRoot", cyl(0.032, 0.024, 0.05, 8), M["gold"], (0, 0.03, R * 1.12))

finish_tenue(ready=True)
