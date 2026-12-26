"""
Punk Fox, « Chef d'orchestre » : une queue-de-pie bleu nuit doublée de rouge, plastron et nœud
papillon blancs, pantalon rayé ; la crête peignée en vague, une baguette derrière l'oreille.
Ses lunettes, ses oreilles et sa queue de renard restent.
"""
ID, NAME = "punk-fox", "PunkFox"
col = fresh(NAME)
M = colours(ID, {
    "fur": "#f08028", "white": "#fbf4ea", "paw": "#2a2228", "mohawk": "#1e1c24", "shades": "#16141c",
    "nose": "#1a1418", "eye": "#1c1420", "inner": "#f3c9a8", "mouth": "#4a1c22", "steel": "#c9d1da", "glint": "#8f93a6", "red": "#d42a2a",
    "coat": "#27336e", "satin": "#141a3c", "vest": "#f6e7c8", "trousers": "#4b4f66", "line": "#2b2e44",
    "shoe": "#16141c", "gold": "#e8b83a", "stick": "#fff3d8", "cork": "#c8874a", "streak": "#d42a2a",
})
M["skin"] = M["fur"]
original("punk_fox.py", "V, E, J = humanoid", "# its colours")
OPEN = 0.13 / 0.3  # l'ouverture de l'habit : de plus en plus large vers le cou
half = lambda y: 0.03 + OPEN * (y - 0.27)


def zone(x, y, z):
    if y > 0.575:
        return "white" if z > 0.03 else "fur"
    if y < 0.11:
        return "trousers"
    if z > 0 and y > 0.27 and abs(x) < half(y):
        return "white"
    return "vest" if z > 0 and abs(x) < 0.08 and y < 0.27 else "coat"


body = T.build(NAME, col, {"coat": M["coat"]}, lambda y, a: "coat", YS)
cuts(body, planes=[((s * 0.03, 0, 0.27), (1, 0, -s * OPEN)) for s in (-1, 1)], where=lambda x, y, z: z > 0 and 0.275 < y < 0.575)
cuts(body, xs=(-0.08, 0.08), ys=(0.11, 0.27), where=lambda x, y, z: 0.09 < y < 0.275 and z > 0)
cuts(body, zs=(0.03,), where=lambda x, y, z: y > 0.57)
paint(body, {k: M[k] for k in ("fur", "white", "coat", "vest", "trousers")}, zone)
torso_panel(T, "hem", M["coat"], col, 40, 320, 0.1, 0.2, 0.013, na=20, ny=4, edge=0.1)
for s in (-1, 1):
    # les revers de satin, le gilet et ses pointes, les boutons d'or, le nœud papillon, le col cassé
    torso_strip(T, "lapel", M["satin"], col, [(s * (half(y) + 0.02), y) for y in (0.27, 0.33, 0.39, 0.44, 0.485, 0.52)], 0.024, 0.012)
    torso_strip(T, "vestEdge", M["satin"], col, [(s * 0.008, 0.272), (s * 0.04, 0.262), (s * 0.078, 0.245)], 0.006, 0.006)
    cp("button", sphere(0.0135, 8, 5), M["gold"], T.at(0.3, s * 44, 0.006), "spine", scale=(1, 0.7, 1))
    cp("buttonBack", sphere(0.018, 8, 5), M["gold"], T.at(0.23, 180 - s * 22, 0.016), "spine", scale=(1, 0.5, 1))
    cp("vestButton", sphere(0.0095, 6, 4), M["gold"], T.at(0.185 + 0.045 * (s + 1) / 2, 0, 0.003), "spine", scale=(1, 0.6, 1))
    cp("bow", tube([g(s * 0.008, 0.56, 0.104), g(s * 0.078, 0.57, 0.09)], [0.014, 0.046], 6, flat=1.0), M["red"])
    cp("wingCollar", plate([(0, 0), (s * 0.05, -0.005), (s * 0.055, 0.05), (0.0, 0.055)], 0.012), M["white"], g(s * 0.02, 0.58, 0.084), rot=(-0.25, 0, s * 0.45), smooth=False)
    arm(s, J, col, {k: M[k] for k in ("coat", "satin", "white")},
        [(-0.6, 0.047), (-0.2, 0.068), (0.1, 0.074), (0.5, 0.064), (1.0, 0.057), (1.5, 0.052), (1.506, 0.057), (1.65, 0.058), (1.656, 0.05), (1.8, 0.05), (1.806, 0.036), (2.1, 0.028)],
        ring_steps(1.503, 1.653, 1.803, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 2.1)), lambda t, a: "coat" if t < 1.503 else "satin" if t < 1.653 else "white")
    hand(s, J, col, M["paw"], k=1.02)
    leg(s, J, col, {k: M[k] for k in ("trousers", "line")},
        [(-0.5, 0.06), (0.0, 0.083), (0.5, 0.077), (1.0, 0.066), (1.6, 0.058), (1.9, 0.062), (2.05, 0.05)], (-0.5, -0.2, 0.1, 0.5, 0.85, 1.0, 1.15, 1.6, 1.9, 2.05), lambda t, a: "line" if 72 < a < 108 else "trousers")
    shoe(s, J, col, M["shoe"], M["line"], k=1.08)
cp("bowKnot", sphere(0.021, 8, 6), M["red"], g(0, 0.56, 0.108))
for y in (0.36, 0.425, 0.49):
    cp("stud", sphere(0.0095, 6, 4), M["gold"], T.at(y, 0, 0.002), scale=(1, 0.6, 1))
cp("pocket", plate([(-0.03, 0), (0.03, 0), (0.024, 0.035), (0.004, 0.02), (-0.016, 0.042)], 0.012), M["red"], T.at(0.42, -58, 0.008), rot=(-0.1, 0, -0.85), smooth=False)

# le col rabattu de satin, liseré de blanc, et la couture du dos
cp("shirtCollar", rev([(0.078, -0.01), (0.075, 0.04)], 12, 55, 305), M["white"], g(0, 0.585, 0.015))
thick(cp("coatCollar", rev([(0.086, 0.03), (0.115, 0.0), (0.135, -0.035)], 12, 60, 300), M["satin"], g(0, 0.578, 0.01), scale=(1.12, 0.95, 1)), 0.012)
decal(tree(body), [(-0.006, 0.1), (0.006, 0.1), (0.006, -0.11), (-0.006, -0.11)], g(0, 0.41, -0.15), (0, 1, 0), M["satin"], lift=0.005)

original("punk_fox.py", "# the tail, from under", "# ---- the head")
# les deux pans de l'habit, qui battent avec la queue, de part et d'autre
for s in (-1, 1):
    pan = ribbon("pan", [g(s * 0.082, 0.4, -0.115), g(s * 0.1, 0.415, -0.24), g(s * 0.115, 0.385, -0.38), g(s * 0.125, 0.345, -0.51), g(s * 0.115, 0.34, -0.63)],
                 [0.085, 0.092, 0.088, 0.072, 0.014], [M["coat"], M["red"]], nu=4, along=1, sway=3, droop=0.25, t=0.014)
    outward(pan, M["coat"], M["red"], Vector((0, 0.35, 1)))

original("punk_fox.py", "# ---- the head", "# the mohawk")
# la crête, peignée : une vague laquée du front à la nuque, une mèche rouge
def wave(x0, w, low):
    rows = []
    for i in range(9):
        a = math.radians(52 + i * 17)
        h = (0.085 * math.sin(math.pi * min(1, (i + 0.8) / 8)) ** 0.8 + (0.045 if i == 1 else 0.02 if i in (0, 2) else 0)) * low
        d = Vector((0, -math.cos(a), math.sin(a)))
        base = d * r * 0.93
        top = d * (r * 1.03 + h) + Vector((0, 0.02, 0))
        ww = w * (0.55 + 0.45 * math.sin(math.pi * (i + 0.5) / 9))
        rows.append([base + Vector((x0 + ww, 0, 0)), top + Vector((x0 + ww * 0.62, 0, -0.012)), top + Vector((x0, 0, 0.008)), top + Vector((x0 - ww * 0.62, 0, -0.012)), base + Vector((x0 - ww, 0, 0))])
    return loft(rows, closed=False, caps=False)


hp("crest", wave(0, 0.075, 1.0), M["mohawk"], (0, 0, 0))
hp("streak", wave(0.03, 0.02, 1.12), M["streak"], (0, 0, 0))
hp("quiff", sphere(0.06, 10, 7), M["mohawk"], (0, -r * 0.6, r * 1.06), rot=(0.5, 0, 0), scale=(1.3, 1.15, 0.8))
# la baguette, derrière l'oreille gauche : un manche de liège, une pointe claire
stick = Vector((0.14, -0.07, 0.115)), Vector((0.24, 0.24, 0.23))
d = stick[1] - stick[0]
cp("stick", tube([HC + stick[0], HC + stick[1]], [0.0095, 0.006], 6), M["stick"], bone="head")
cp("cork", tube([HC + stick[0] - d * 0.24, HC + stick[0] - d * 0.12, HC + stick[0]], [0.012, 0.024, 0.012], 7), M["cork"], bone="head")

original("punk_fox.py", "ears = []", "finish(NAME")
finish_tenue(chain_bones(spine, parent="spine") + ears, ready=True)
