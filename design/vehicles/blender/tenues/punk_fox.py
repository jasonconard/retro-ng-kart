"""
Punk Fox, « Chef d'orchestre » : une queue-de-pie bleu nuit doublée de rouge, plastron et nœud
papillon blancs, pantalon rayé ; la crête peignée en vague, une baguette derrière l'oreille.
Ses lunettes, ses oreilles et sa queue de renard restent.
"""
ID, NAME = "punk-fox", "PunkFox"
col = fresh(NAME)
M = colours(ID, {
    "fur": "#e8782a", "white": "#fbf4ea", "paw": "#2a2228", "mohawk": "#1e1c24", "shades": "#141218",
    "nose": "#1a1418", "eye": "#1c1420", "inner": "#3a2a2a", "mouth": "#5a2a2a", "red": "#d42a2a",
    "coat": "#27336e", "satin": "#141a3c", "vest": "#f6e7c8", "trousers": "#4b4f66", "line": "#2b2e44",
    "shoe": "#16141c", "gold": "#e8b83a", "stick": "#fff3d8", "cork": "#c8874a", "streak": "#d42a2a",
})
M["skin"] = M["fur"]
V, E, J = humanoid(w=1.06, h=1.06, belly=0.95, chest=1.05)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.36)
OPEN = 0.13 / 0.3  # l'ouverture de l'habit : de plus en plus large vers le cou
half = lambda y: 0.03 + OPEN * (y - 0.27)


def zone(x, y, z):
    if is_arm(x, y, z, 1.1):
        t = arm_at(x, y, z)[0]
        return "paw" if t > 2.0 else "white" if t > 1.72 else "coat"
    if y > 0.58:
        return "fur"
    if y < 0.07 and z > 0.35:
        return "shoe"
    if y < 0.2:
        return "line" if abs(abs(x) - 0.112) < 0.014 else "trousers"
    if z > 0 and y > 0.27 and abs(x) < half(y):
        return "white"
    if z > 0 and y > 0.27 and abs(x) < half(y) + 0.045:
        return "satin"
    if z > 0 and abs(x) < 0.075 and y < 0.27:
        return "vest"
    return "coat"


cuts(body, ys=(0.2, 0.27, 0.58))
cuts(body, ys=(0.07,), where=lambda x, y, z: z > 0.3)
cuts(body, xs=(-0.126, -0.098, 0.098, 0.126), where=lambda x, y, z: y < 0.2 and z > 0.05)
cuts(body, xs=(-0.075, 0.075), where=lambda x, y, z: 0.19 < y < 0.27 and z > 0)
arm_cuts(body, (1.72, 2.0))
cuts(body, planes=[((s * (0.03 + w), 0, 0.27), (s, 0, -OPEN)) for s in (-1, 1) for w in (0, 0.045)], where=lambda x, y, z: z > 0 and y > 0.26 and not is_arm(x, y, z))
paint(body, {k: M[k] for k in ("fur", "white", "paw", "coat", "satin", "vest", "trousers", "line", "shoe")}, zone)
for s in (-1, 1):
    # le gilet et ses pointes, les boutons d'or, le nœud papillon, le col cassé
    cp("button", sphere(0.0135, 8, 5), M["gold"], g(s * 0.115, 0.3, 0.158), "spine", scale=(1, 0.5, 1))
    cp("buttonBack", sphere(0.018, 8, 5), M["gold"], g(s * 0.045, 0.3, -0.158), "spine", scale=(1, 0.5, 1))
    cp("bow", tube([g(s * 0.008, 0.555, 0.135), g(s * 0.082, 0.566, 0.118)], [0.014, 0.05], 6, flat=1.0), M["red"])
    cp("wingCollar", plate([(0, 0), (s * 0.05, -0.005), (s * 0.055, 0.05), (0.0, 0.055)], 0.012), M["white"], g(s * 0.022, 0.572, 0.11), rot=(-0.25, 0, s * 0.45), smooth=False)
    # les revers de satin, qui dépassent un peu
    cp("lapel", plate([(s * 0.0, 0), (s * 0.085, 0.1), (s * 0.045, 0.125), (s * 0.075, 0.17), (s * 0.02, 0.2), (s * -0.012, 0.1)], 0.014), M["satin"], g(s * 0.075, 0.36, 0.158), rot=(-0.22, 0, s * 0.42), smooth=False)
cp("bowKnot", sphere(0.022, 8, 6), M["red"], g(0, 0.555, 0.142))
for k in range(2):
    cp("stud", sphere(0.0095, 6, 4), M["gold"], g(0, 0.4 + k * 0.065, 0.172 - k * 0.014), scale=(1, 0.5, 1))
cp("pocket", plate([(-0.03, 0), (0.03, 0), (0.024, 0.035), (0.004, 0.02), (-0.016, 0.042)], 0.012), M["red"], g(-0.142, 0.445, 0.118), rot=(-0.15, 0, -0.7), smooth=False)

# le col rabattu de satin, liseré de blanc, et la couture du dos
cp("shirtCollar", rev([(0.078, -0.01), (0.075, 0.04)], 12, 55, 305), M["white"], g(0, 0.585, 0.015))
thick(cp("coatCollar", rev([(0.086, 0.03), (0.115, 0.0), (0.135, -0.035)], 12, 60, 300), M["satin"], g(0, 0.578, 0.01), scale=(1.12, 0.95, 1)), 0.012)
decal(tree(body), [(-0.006, 0.1), (0.006, 0.1), (0.006, -0.11), (-0.006, -0.11)], g(0, 0.41, -0.15), (0, 1, 0), M["satin"], lift=0.005)

original("punk_fox.py", "# the tail, from under", "# ---- the head")
# les deux pans de l'habit, qui battent avec la queue, de part et d'autre
for s in (-1, 1):
    pan = ribbon("pan", [g(s * 0.082, 0.37, -0.125), g(s * 0.1, 0.345, -0.27), g(s * 0.115, 0.305, -0.41), g(s * 0.125, 0.285, -0.54), g(s * 0.115, 0.3, -0.65)],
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
original("punk_fox.py", "# the ears: tall", "# the mohawk")
# la baguette, derrière l'oreille gauche : un manche de liège, une pointe claire
stick = Vector((0.14, -0.07, 0.115)), Vector((0.24, 0.24, 0.23))
d = stick[1] - stick[0]
cp("stick", tube([HC + stick[0], HC + stick[1]], [0.0095, 0.006], 6), M["stick"], bone="head")
cp("cork", tube([HC + stick[0] - d * 0.24, HC + stick[0] - d * 0.12, HC + stick[0]], [0.012, 0.024, 0.012], 7), M["cork"], bone="head")

original("punk_fox.py", "ears = []", "finish(NAME")
finish_tenue(chain_bones(spine, parent="spine") + ears)
