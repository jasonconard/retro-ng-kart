"""
Chef Pepper, « Pompier du piment » : veste bleu nuit à bandes jaunes et argent, casque de
laiton à haut cimier et long couvre-nuque, un piment sur la plaque ; dans le dos, le tuyau
enroulé et sa petite lance. Sa moustache, ses joues et son foulard rouge à pois restent.
"""
ID, NAME = "chef-pepper", "ChefPepper"
col = fresh(NAME)
M = colours(ID, {
    "skin": "#e8b48a", "scarf": "#d8352a", "dot": "#fff6ec", "hair": "#2a2026", "eye": "#1c1420",
    "white": "#ffffff", "mouth": "#a04848", "cheek": "#f08a80", "chin": "#dba07a", "jacket": "#26345e",
    "jacketDark": "#1a2444", "band": "#ffe03a", "steel": "#d4dce8", "glove": "#c4622a", "boot": "#1d1b26",
    "gold": "#f2b93c", "goldDark": "#c98a22", "red": "#e02a24", "green": "#4faa3a", "leather": "#7a4426",
})
V, E, J = humanoid(w=1.24, h=1.06, belly=1.22, chest=1.08)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.32)


def zone(x, y, z):
    if is_arm(x, y, z, 1.25):
        t = arm_at(x, y, z)[0]
        if t > 1.9:
            return "glove"
        return "band" if 1.2 < t < 1.3 or 1.44 < t < 1.54 else "steel" if 1.3 <= t <= 1.44 else "jacket"
    if y > 0.6:
        return "skin"
    if y < 0.09 and z > 0.33:
        return "boot"
    if y < 0.19:
        return "band" if 0.24 < z < 0.29 else "jacketDark"
    if 0.235 < y < 0.265 or 0.3 < y < 0.33:
        return "band"
    if 0.265 <= y <= 0.3:
        return "steel"
    return "jacket"


cuts(body, ys=(0.19, 0.235, 0.265, 0.3, 0.33, 0.6), where=lambda x, y, z: not is_arm(x, y, z, 1.25))
cuts(body, ys=(0.09,), where=lambda x, y, z: z > 0.3)
cuts(body, zs=(0.24, 0.29, 0.33), where=lambda x, y, z: y < 0.19)
arm_cuts(body, (1.2, 1.3, 1.44, 1.54, 1.9), 1.25)
paint(body, {k: M[k] for k in ("jacket", "jacketDark", "band", "steel", "glove", "boot", "skin")}, zone)
on = tree(body)
# la patte de boutonnage et ses crochets, le piment brodé
decal(on, [(-0.028, -0.17), (0.028, -0.17), (0.028, 0.16), (-0.028, 0.16)][::-1], g(0, 0.39, 0.25), (0, -1, 0), M["jacketDark"], lift=0.006)
for k in range(3):
    cp("hook", box, M["gold"], g(0, 0.27 + k * 0.085, 0.24 - (0.0 if k == 0 else 0.014 * k * k)), "spine" if k == 0 else "chest", scale=(0.072, 0.016, 0.02), smooth=False)
for s in (-1, 1):
    on_arm("gloveCuff", cyl(0.06, 0.074, 0.05, 12), M["glove"], 1.84, s)
    cp("epaulette", box, M["gold"], joint("shoulder", s) + Vector((s * -0.02, 0, 0.082)), rot=(0, s * 0.4, 0), scale=(0.125, 0.06, 0.016), smooth=False)
original("chef_pepper.py", 'mesh_obj("collar", cyl(0.1', "# the wooden spoon")

original("chef_pepper.py", "# ---- the head", "# the toque: a band")
# ---- le casque : une bombe de laiton, son bord (long sur la nuque), le cimier, la plaque
R = r * 1.1


def edge(a, i):
    back = max(0, -math.cos(a))
    return ((0.02 + 0.075 * back ** 1.5) * (1 if i == 5 else 0.96 if i == 6 else 0), (-0.05 * back ** 1.5 - 0.006) * (1 if i in (5, 6) else 0))


hp("helmet", rev([(0.0, R * 1.12), (R * 0.5, R * 1.0), (R * 0.86, R * 0.68), (R * 1.02, R * 0.3), (R * 1.04, R * 0.16), (R * 1.17, R * 0.09), (R * 1.15, R * 0.03), (R * 0.98, R * 0.06)], 22, wave=edge), M["gold"], (0, 0.02, 0.058), rot=(-0.16, 0, 0))
hp("helmetBand", torus(R * 1.035, 0.017, 22, 5), M["red"], (0, 0.022, 0.058 + R * 0.21), rot=(-0.16, 0, 0))


def comb(low, high, w0, w1, a0, a1, n=11):
    """Une lame haute, du front à la nuque : le cimier, puis sa brosse"""
    def build(bm):
        rows = []
        for i in range(n):
            t = i / (n - 1)
            a = math.radians(a0 + (a1 - a0) * t)
            k = math.sin(math.pi * (0.1 + 0.86 * t)) ** 0.6
            d = Vector((0, -math.cos(a), math.sin(a)))
            lo, hi = d * (R * 1.0 + low * k), d * (R * 1.06 + high * k)
            rows.append([bm.verts.new(p + Vector((x, 0, 0))) for p, x in ((lo, -w0), (hi, -w1), (hi, w1), (lo, w0))])
        for p, q in zip(rows, rows[1:]):
            for k in range(4):
                bm.faces.new((p[k], q[k], q[(k + 1) % 4], p[(k + 1) % 4]))
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return build


TOP = (0, 0.02, 0.064)
hp("comb", comb(-0.02, 0.05, 0.024, 0.017, 40, 164), M["goldDark"], TOP, smooth=False)
hp("brush", comb(0.05, 0.105, 0.026, 0.03, 50, 156), M["red"], TOP, smooth=False)
hp("badge", plate([(-0.062, 0.05), (0, 0.075), (0.062, 0.05), (0.055, -0.03), (0, -0.065), (-0.055, -0.03)], 0.02), M["steel"], (0, -R * 0.96, 0.165), rot=(-0.36, 0, 0), smooth=False)
hp("chili", tube([(-0.026, -R * 0.96 - 0.004, 0.19), (-0.006, -R * 0.96 - 0.016, 0.18), (0.014, -R * 0.96 - 0.022, 0.16), (0.02, -R * 0.96 - 0.03, 0.13)], [0.012, 0.019, 0.015, 0.003], 7), M["red"], (0, 0, 0))
hp("chiliStem", tube([(-0.026, -R * 0.96 - 0.004, 0.19), (-0.04, -R * 0.96 - 0.0, 0.205)], [0.011, 0.005], 5), M["green"], (0, 0, 0))

# ---- le tuyau enroulé dans le dos et la lance de laiton, qui dépasse
C = g(-0.03, 0.535, -0.255)
coil = []
for i in range(31):  # une spirale serrée, le bout qui monte vers la lance
    a = 2 * math.pi * i / 11
    k = 0.03 + 0.036 * i / 11
    coil.append(C + Vector((math.sin(a) * k, 0.012, math.cos(a) * k)))
cp("hose", tube(coil, 0.0205, 6), M["red"])
cp("hoseStrap", tube([C + Vector((0.0, -0.06, 0.13)), C + Vector((0.0, 0.015, 0.142)), C + Vector((0.0, 0.05, 0.1)), C + Vector((0.0, 0.07, 0.07))], 0.02, 5), M["leather"])
a, b = C + Vector((0.05, 0.03, -0.09)), C + Vector((0.235, 0.045, 0.2))
d = b - a
cp("lance", tube([a, a + d * 0.12, a + d * 0.3, a + d * 0.36, a + d * 0.74, a + d * 0.78, a + d * 0.95, b], [0.026, 0.034, 0.034, 0.026, 0.019, 0.03, 0.033, 0.027], 9), M["gold"])
cp("lanceGrip", tube([a + d * 0.4, a + d * 0.62], 0.027, 8), M["red"])

finish_tenue()
