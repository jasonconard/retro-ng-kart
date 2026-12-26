"""
Turbo Tina, « Aviatrice » : blouson de cuir à col, poignets et ourlet de mouton, culotte
crème et hautes bottes, casque souple à oreillettes, grosses lunettes de vol relevées, une
longue écharpe blanche dans le vent. Son sourire et ses couettes restent.
"""
ID, NAME = "turbo-tina", "TurboTina"
col = fresh(NAME)
M = colours(ID, {
    "skin": "#f6cfb0", "hair": "#8a5230", "tie": "#e0322c", "eye": "#1c1420", "cheek": "#f4a0a0",
    "mouth": "#a83848", "iris": "#8a4a22", "tongue": "#ee7f86", "white": "#ffffff", "leather": "#9a4f22", "seam": "#6e3414", "cap": "#7d3f1b",
    "wool": "#fff0d2", "breech": "#e2c68e", "boot": "#4a2814", "glove": "#5a3018", "gold": "#e8b440",
    "glass": "#7fdcf5", "scarf": "#fbfbff", "patch": "#e0322c", "navy": "#24407c",
})
V, E, J = humanoid(w=0.95, h=1.0, belly=0.95, chest=0.98)
short_neck(V, J, 0.595, 0.068)

# ---- le corps : un blouson ample serré à la taille, une culotte bouffante, de hautes bottes
T = Torso([
    (-0.058, 0.0, 0.05, 0.05, 0.05), (-0.045, 0.0, 0.118, 0.1, 0.11), (0.01, 0.0, 0.154, 0.125, 0.135), (0.085, 0.0, 0.155, 0.125, 0.133),
    (0.17, 0.004, 0.14, 0.115, 0.118), (0.215, 0.006, 0.15, 0.122, 0.12), (0.27, 0.01, 0.158, 0.132, 0.12), (0.36, 0.01, 0.162, 0.132, 0.12), (0.42, 0.004, 0.163, 0.122, 0.12),
    (0.475, 0.0, 0.138, 0.098, 0.104), (0.52, 0.004, 0.09, 0.072, 0.076), (0.56, 0.01, 0.064, 0.06, 0.062), (0.64, 0.02, 0.06, 0.058, 0.06),
], J, stripe=0.012)


def zone(y, a):
    if y > 0.575:
        return "skin"
    if y < 0.195:
        return "breech"
    return "seam" if y < 0.53 and min(a, 360 - a) < T.angle(y, 0.0125) else "leather"


body = T.build(NAME, col, {k: M[k] for k in ("leather", "seam", "breech", "skin")}, zone,
               (-0.058, -0.045, -0.015, 0.03, 0.085, 0.135, 0.195, 0.23, 0.28, 0.33, 0.38, 0.42, 0.455, 0.49, 0.53, 0.575, 0.64))
for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("leather", "seam", "glove")},
        [(-0.6, 0.05), (-0.2, 0.072), (0.1, 0.076), (0.5, 0.066), (0.85, 0.062), (1.0, 0.06), (1.5, 0.05), (1.75, 0.047), (1.9, 0.034), (2.1, 0.026)],
        ring_steps(0.46, 0.54, extra=(-0.6, -0.3, -0.1, 0.1, 0.3, 0.7, 0.85, 1.0, 1.15, 1.4, 1.75, 1.9, 2.1)),
        lambda t, a: "glove" if t > 1.8 else "seam" if 0.46 < t < 0.54 else "leather")
    hand(s, J, col, M["glove"], k=0.92)
    leg(s, J, col, {k: M[k] for k in ("breech", "boot", "seam")},
        [(-0.5, 0.062), (0.0, 0.09), (0.45, 0.09), (0.85, 0.071), (1.0, 0.066), (1.116, 0.06), (1.124, 0.071), (1.24, 0.069), (1.5, 0.056), (1.8, 0.047), (2.05, 0.045)],
        ring_steps(1.12, 1.22, extra=(-0.5, -0.2, 0.1, 0.45, 0.8, 1.0, 1.5, 1.78, 2.05)),
        lambda t, a: "breech" if t < 1.12 else "seam" if t < 1.22 else "boot")
    shoe(s, J, col, M["boot"], M["seam"])


def fluff(n, k=0.12):
    """Le bord bouclé d'une peau de mouton"""
    return lambda a, i: ((k * 0.09 if int(round(a / (2 * math.pi) * n)) % 2 else -k * 0.05), 0)


def wool(name, R, r0, seg, at_, bone, scale=(1, 1, 1), rot=(0, 0, 0)):
    prof = [(R + r0 * math.cos(b), r0 * math.sin(b)) for b in (2 * math.pi * k / 6 for k in range(7))]

    def build(bm):
        rev(prof, seg, wave=lambda a, i: ((0.2 if round(a / (2 * math.pi) * seg) % 2 else -0.12) * r0, 0))(bm)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    return cp(name, build, M["wool"], at_, bone, scale=scale, rot=rot)


# le mouton : l'ourlet, le grand col rabattu, les poignets
wool("hem", 0.168, 0.034, 22, g(0, 0.2, 0.012), "spine", scale=(1.02, 0.9, 1))
wool("collar", 0.118, 0.05, 20, g(0, 0.545, -0.005), "chest", scale=(1.12, 1.0, 0.95), rot=(0.12, 0, 0))
for s in (-1, 1):
    cp("collarFlap", sphere(0.075, 10, 7), M["wool"], g(s * 0.075, 0.485, 0.128), rot=(0.25, 0, s * 0.35), scale=(0.72, 0.34, 1.0))
    o = on_arm("cuff", torus(0.043, 0.024, 10, 5), M["wool"], 1.82, s)
    # la fermeture des poches, l'écusson d'aile sur l'épaule
    cp("pocket", box, M["seam"], g(s * 0.105, 0.315, 0.142), "spine", rot=(0, s * 0.5, s * 0.5), scale=(0.075, 0.012, 0.014))
    o = cp("roundel", cyl(0.036, 0.036, 0.012, 14), M["navy"], joint("shoulder", s) + Vector((s * 0.078, -0.02, -0.004)))
    aim(o, (s, -0.25, 0.25))
    for rr, m, dd in ((0.024, "white", 0.006), (0.012, "patch", 0.01)):
        aim(cp("roundel", cyl(rr, rr, 0.012, 12), M[m], joint("shoulder", s) + Vector((s * (0.078 + dd), -0.02 - 0.25 * dd, -0.004 + 0.25 * dd))), (s, -0.25, 0.25))
cp("zip", sphere(0.012, 6, 5), M["gold"], g(0, 0.43, 0.16), scale=(0.8, 0.6, 1.8))
# des ailes d'or dans le dos : on la reconnaît de loin
on = tree(body)
for s in (-1, 1):
    for turn, long, wide, dz in ((0.32, 0.135, 0.017, 0.012), (0.0, 0.115, 0.016, 0.0), (-0.32, 0.085, 0.014, -0.012)):
        plume = [(0, wide), (long * 0.6, wide), (long, wide * 0.2), (long * 0.85, -wide * 0.8), (long * 0.4, -wide), (0, -wide)]
        plume = [(-s * (u * math.cos(turn) - v * math.sin(turn)), u * math.sin(turn) + v * math.cos(turn) + dz) for u, v in plume]
        decal(on, plume, g(s * 0.026, 0.365, -0.16), (0, 1, 0.1), M["gold"], lift=0.015 + 0.002 * (turn < 0))
decal(on, disc(0.034, 10), g(0, 0.365, -0.16), (0, 1, 0.1), M["patch"], lift=0.019)
decal(on, star(5, 0.024, 0.01), g(0, 0.365, -0.16), (0, 1, 0.1), M["white"], lift=0.022)

original("turbo_tina.py", "# ---- the head", "# the open-face helmet")
# le casque souple : une calotte de cuir, ses oreillettes, ses coutures, la jugulaire
R = r * 1.13


leather, _ = opening_shell("cap", M["cap"], HC, col, R, (1.02, 1.02, 1.05), (0, -1, -0.16),
                           lambda a: 0.88 if math.sin(a) > 0 else 0.88 + 0.2 * math.sin(a) ** 2, -0.12, rows=5, seg=24, off=(0, 0.012, 0.012))
thick(leather, 0.016)
for x in (0, -0.085, 0.085):  # les coutures, du front à la nuque
    pts = []
    for i in range(8):
        a = math.radians(62 + i * 19)
        k = math.sqrt(max(0, 1 - (x / R) ** 2))
        pts.append((x * 1.02, -math.cos(a) * R * k * 1.02 + 0.012, math.sin(a) * R * k * 1.05 + 0.012))
    hp("seam", tube([Vector(p) * 1.075 for p in pts], 0.0085, 5), M["seam"], (0, 0, 0))
for s in (-1, 1):
    hp("earPad", cyl(0.05, 0.042, 0.03, 12), M["seam"], (s * (R + 0.022), 0.0, -0.035), rot=(0, s * math.pi / 2, 0))
    hp("earWool", torus(0.045, 0.017, 9, 4), M["wool"], (s * (R + 0.016), 0.0, -0.035), rot=(0, s * math.pi / 2, 0))
hp("chinStrap", tube([(s, -0.055 - 0.03 * (1 - (s / 0.16) ** 2), -0.125 - 0.075 * (1 - (abs(s) / 0.16) ** 2.5)) for s in (-0.16, -0.12, -0.06, 0, 0.06, 0.12, 0.16)], 0.0105, 5), M["seam"], (0, 0, 0))
hp("buckle", box, M["gold"], (0.075, -0.09, -0.185), rot=(0, -0.5, 0.35), scale=(0.03, 0.018, 0.026))
# les grosses lunettes de vol, relevées sur le front
hp("strap", torus(R + 0.02, 0.016, 26, 5), M["seam"], (0, 0.012, 0.062), rot=(-0.38, 0, 0), scale=(1.02, 1.0, 1.3))
for s in (-1, 1):
    d = Vector((s * 0.37, -0.78, 0.6)).normalized()
    p = Vector((0, 0.012, 0.012)) + d * (R + 0.03)
    aim(hp("rim", cyl(0.074, 0.064, 0.05, 14), M["gold"], p), d)
    aim(hp("lens", cyl(0.058, 0.052, 0.014, 14), M["glass"], p + d * 0.026), d)
    aim(hp("glint", cyl(0.011, 0.011, 0.004, 6), M["white"], p + d * 0.034 + Vector((-0.02, 0, 0.024))), d)
hp("nosePiece", tube([(-0.03, -R * 0.88 - 0.02, 0.128), (0.03, -R * 0.88 - 0.02, 0.128)], 0.014, 6), M["seam"], (0, 0, 0))
original("turbo_tina.py", "# pigtails out of", "finish(NAME")

# l'écharpe : un tour sous le col, deux pans qui filent derrière
cp("scarfRing", torus(0.088, 0.034, 16, 7), M["scarf"], g(0, 0.592, 0.012), scale=(1.05, 1.0, 0.9))
cp("scarfKnot", sphere(0.036, 9, 7), M["scarf"], g(0.05, 0.578, -0.105))
for pts, w in (
    ([(0.05, 0.6, -0.09), (0.09, 0.62, -0.22), (0.14, 0.585, -0.37), (0.17, 0.61, -0.52), (0.165, 0.67, -0.66)], 0.075),
    ([(0.02, 0.59, -0.09), (-0.01, 0.57, -0.22), (0.01, 0.52, -0.36), (-0.005, 0.53, -0.5)], 0.066),
):
    tail = ribbon("scarfTail", [g(*p) for p in pts], [w * 0.55] + [w] * (len(pts) - 1), [M["scarf"]], nu=2, along=2, t=0.016, droop=0.25)
    tail.data.materials.append(M["patch"])
    # (le bout suit un peu la tête : l'écharpe bouge quand elle tourne)
    a, b = g(*pts[0]), g(*pts[-1])
    along = lambda p: max(0.0, min(1.0, (p - a).dot(b - a) / (b - a).length_squared))
    groups = [tail.vertex_groups.new(name=n) for n in ("chest", "head")]
    for v in tail.data.vertices:
        groups[0].add([v.index], 1 - 0.55 * along(v.co), "REPLACE")
        groups[1].add([v.index], 0.55 * along(v.co), "REPLACE")
    for p in tail.data.polygons:  # deux rayures rouges au bout
        p.material_index = 1 if 0.76 < along(p.center) < 0.9 else 0

finish_tenue(ready=True)
