"""
Le Capitaine, « Gardien de phare » : un ciré jaune à brandebourgs, un suroît au long
couvre-nuque, une marinière et des bottes ; une lanterne verte à la ceinture, et son phare
peint dans le dos. Son crâne aux yeux verts et sa barbe de cordages restent.
"""
ID, NAME = "capitaine-fantome", "CapitaineFantome"
col = fresh(NAME)
M = colours(ID, {
    "bone": "#e6dcc0", "shade": "#b9ab8a", "rope": "#b98d52", "tie": "#c8382f", "dark": "#1a1f2a",
    "glow": "#46f0a0", "core": "#d8ffe8", "oil": "#ffc81e", "oilDark": "#e09a10", "navy": "#24406e",
    "sailor": "#f6f4ea", "boot": "#24406e", "bootTop": "#e8e2d0", "gold": "#e0aa3a", "red": "#d8342c",
    "white": "#fdf8ea", "beam": "#fff2a0", "sea": "#2f78b8",
})
original("capitaine_fantome.py", "V, E, J = humanoid", "# ses couleurs")
half = lambda y: 0.02 + 0.5 * max(0, y - 0.42)


def zone(x, y, z):
    if y > 0.6:
        return "shade"  # le cou
    if z > 0 and y > 0.42 and abs(x) < half(y):
        return "navy" if int(y / 0.025) % 2 else "sailor"
    return "oil"


body = T.build(NAME, col, {"oil": M["oil"]}, lambda y, a: "oil", YS)
cuts(body, planes=[((s * 0.02, 0, 0.42), (s, 0, -0.5)) for s in (-1, 1)], where=lambda x, y, z: z > 0 and 0.42 < y < 0.6)
cuts(body, ys=(0.45, 0.475, 0.5, 0.525, 0.55, 0.575), where=lambda x, y, z: z > 0 and abs(x) < half(y))
paint(body, {k: M[k] for k in ("oil", "sailor", "navy", "shade")}, zone)
torso_panel(T, "skirt", M["oil"], col, 7, 353, 0.05, 0.2, 0.018, na=24, ny=4, edge=0.1)
torso_panel(T, "skirtEdge", M["oilDark"], col, 7, 353, 0.04, 0.065, 0.021, na=24, ny=2)
on = tree(body)
# la patte, les brandebourgs de corde, le col, l'ourlet des manches
decal(on, [(-0.012, -0.13), (0.012, -0.13), (0.012, 0.12), (-0.012, 0.12)][::-1], g(0, 0.31, 0.22), (0, -1, 0), M["oilDark"], lift=0.005)
for k in range(2):
    at_ = T.at(0.285 + k * 0.075, 0, 0.012)
    cp("toggle", sphere(0.016, 8, 5), M["rope"], at_, "chest", scale=(2.2, 0.8, 0.8))
    for s in (-1, 1):
        cp("loop", box, M["navy"], at_ + Vector((s * 0.05, 0.006, 0)), "chest", rot=(0, 0, s * 0.25), scale=(0.055, 0.014, 0.014), smooth=False)
for s in (-1, 1):
    cp("collar", plate([(0, 0), (s * 0.12, 0.05), (s * 0.15, -0.035), (s * 0.06, -0.14)], 0.018), M["navy"], g(s * 0.04, 0.575, 0.118), rot=(-0.45, 0, s * 0.5), smooth=False)
    arm(s, J, col, {k: M[k] for k in ("oil", "oilDark", "bone")},
        [(-0.6, 0.052), (-0.2, 0.08), (0.1, 0.087), (0.5, 0.076), (1.0, 0.067), (1.506, 0.06), (1.514, 0.071), (1.75, 0.077), (1.756, 0.03), (2.1, 0.024)],
        ring_steps(1.51, 1.753, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 2.1)), lambda t, a: "oil" if t < 1.51 else "oilDark" if t < 1.753 else "bone")
    hand(s, J, col, M["bone"], k=1.12)
    leg(s, J, col, {k: M[k] for k in ("oil", "bootTop", "boot")},
        [(-0.5, 0.072), (0.0, 0.096), (0.5, 0.09), (1.0, 0.075), (1.176, 0.069), (1.184, 0.083), (1.32, 0.082), (1.326, 0.072), (1.8, 0.062), (2.05, 0.056)],
        ring_steps(1.18, 1.323, extra=(-0.5, -0.2, 0.1, 0.5, 0.85, 1.0, 1.7, 2.05)), lambda t, a: "oil" if t < 1.18 else "bootTop" if t < 1.323 else "boot")
    shoe(s, J, col, M["boot"], M["bootTop"], k=1.2)
cp("collarBack", rev([(0.1, 0.03), (0.135, 0.0), (0.175, -0.05)], 12, 65, 295), M["navy"], g(0, 0.6, -0.008))
torso_panel(T, "belt", M["navy"], col, 0, 360, 0.185, 0.235, 0.022, na=24, ny=3)
cp("buckle", box, M["gold"], T.at(0.21, 0, 0.026), "spine", scale=(0.07, 0.02, 0.06), smooth=False)
# la lanterne, à la ceinture, sur la hanche gauche (vue de dos aussi)
L = g(0.242, 0.27, -0.075)
cp("lampFoot", cyl(0.05, 0.046, 0.022, 8), M["gold"], L + Vector((0, 0, -0.07)), "spine", smooth=False)
cp("lamp", cyl(0.039, 0.039, 0.1, 8), M["glow"], L + Vector((0, 0, -0.012)), "spine")
cp("lampCore", sphere(0.023, 8, 6), M["core"], L + Vector((0, 0, -0.012)), "spine", scale=(1.8, 1.8, 1.3))
cp("lampTop", cyl(0.054, 0.018, 0.036, 8), M["gold"], L + Vector((0, 0, 0.055)), "spine", smooth=False)
cp("lampRing", torus(0.022, 0.006, 10, 4), M["dark"], L + Vector((0, 0, 0.088)), "spine", rot=(math.pi / 2, 0, 0))
for k in range(4):
    a = math.pi / 4 + k * math.pi / 2
    cp("lampBar", box, M["dark"], L + Vector((math.cos(a) * 0.043, math.sin(a) * 0.043, -0.008)), "spine", rot=(0, 0, a), scale=(0.009, 0.009, 0.108), smooth=False)
cp("lampHook", tube([g(0.17, 0.215, -0.05), g(0.215, 0.3, -0.066), L + Vector((0, 0, 0.1))], 0.0085, 4), M["dark"], bone="spine")
# le phare, peint dans le dos : la tour rayée, sa lampe, ses rayons, la mer
B, OUT = g(0, 0.41, -0.17), (0, 1, 0.05)
for s in (-1, 1):
    decal(on, [(s * 0.012, 0.004), (s * 0.115, 0.034), (s * 0.115, -0.018)][::-s], B + Vector((0, 0, 0.085)), OUT, M["beam"], lift=0.011)
wide = lambda v: 0.034 - 0.014 * (v + 0.1) / 0.16
for i in range(5):
    v0, v1 = -0.1 + 0.032 * i, -0.1 + 0.032 * (i + 1)
    decal(on, [(-wide(v0), v0 - (v0 + v1) / 2), (wide(v0), v0 - (v0 + v1) / 2), (wide(v1), v1 - (v0 + v1) / 2), (-wide(v1), v1 - (v0 + v1) / 2)][::-1], B + Vector((0, 0, (v0 + v1) / 2)), OUT, M["white" if i % 2 else "red"], lift=0.0085)
decal(on, [(-0.024, -0.016), (0.024, -0.016), (0.02, 0.014), (0, 0.034), (-0.02, 0.014)][::-1], B + Vector((0, 0, 0.082)), OUT, M["navy"], lift=0.0095)
decal(on, disc(0.0125, 7), B + Vector((0, 0, 0.083)), OUT, M["glow"], lift=0.0135)
decal(on, [(-0.1, -0.02), (0.1, -0.02), (0.1, 0.004), (0.066, 0.016), (0.033, 0.002), (0, 0.014), (-0.033, 0.002), (-0.066, 0.016), (-0.1, 0.004)][::-1], B + Vector((0, 0, -0.105)), OUT, M["sea"], lift=0.0125)

# ---- la tête d'origine : le crâne, la barbe de cordages
original("capitaine_fantome.py", "# ---- la tête : un crâne", "# ---- la barque retournée")
# ---- le suroît : une calotte à côtes, un bord court devant, long et tombant derrière
def brim(a, i):
    back = max(0, -math.cos(a)) ** 1.3
    k = {4: 0.55, 5: 1, 6: 0.96}.get(i, 0)
    return ((0.012 + 0.115 * back) * k, (-0.105 * back + 0.02 * max(0, math.cos(a))) * k)


HAT, TILT = (0, 0.014, 0.07), (-0.1, 0.04, 0)
hat = hp("souwester", rev([(0.0, 0.16), (0.09, 0.142), (0.158, 0.085), (0.188, 0.015), (0.23, -0.004), (0.262, -0.02), (0.26, -0.03), (0.18, -0.006)], 22, wave=brim), M["oil"], HAT, rot=TILT)
hat.data.materials.append(M["oilDark"])
for p in hat.data.polygons:  # le dessous du bord
    if p.normal.z < -0.25:
        p.material_index = 1
turn = Matrix.Rotation(0.04, 3, "Y") @ Matrix.Rotation(-0.1, 3, "X")
for a in (0, 60, 120, 180, 240, 300):  # les coutures de la calotte
    a = math.radians(a)
    pts = [Vector((math.sin(a) * rr, -math.cos(a) * rr, z)) for rr, z in ((0.02, 0.163), (0.092, 0.146), (0.161, 0.088), (0.191, 0.018))]
    hp("rib", tube([turn @ p + Vector(HAT) for p in pts], 0.0085, 4), M["oilDark"], (0, 0, 0))
hp("button", sphere(0.022, 8, 5), M["navy"], turn @ Vector((0, 0, 0.165)) + Vector(HAT), scale=(1, 1, 0.6))
hp("hatBand", torus(0.19, 0.012, 22, 4), M["navy"], turn @ Vector((0, 0, 0.018)) + Vector(HAT), rot=TILT)

# ---- les pans du ciré, qui battent
spine = [g(0, 0.29, -0.145), g(0, 0.325, -0.27), g(0, 0.31, -0.4), g(0, 0.31, -0.53)]
tail = ribbon("cape", spine, [0.17, 0.2, 0.225, 0.235], [M["oil"], M["navy"]], nu=6, along=2, sway=3, droop=0.18, t=0.016)
outward(tail, M["oil"], M["navy"], Vector((0, 0.5, 1)))

finish_tenue(chain_bones(spine), ready=True)
