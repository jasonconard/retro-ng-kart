"""
Rex Rumble, « Rex au dodo » : un pyjama rayé à passepoil, un long bonnet de nuit à étoiles
et à pompon, les paupières lourdes, les pieds nus, et son doudou volcan sanglé dans le dos.
Son museau, ses dents, ses griffes et sa queue restent.
"""
ID, NAME = "rex-rumble", "RexRumble"
col = fresh(NAME)
M = colours(ID, {
    "white": "#ffffff", "scales": "#5fae36", "belly": "#d8d890", "tooth": "#fbfaf2", "eye": "#1c1420",
    "nostril": "#1e2a14", "ridge": "#2f6e22", "mouth": "#4a1c1e", "iris": "#6a4a12", "lid": "#79bd4a", "stripe": "#6fb7ee", "cloth": "#f6fbff", "pipe": "#2f58b8",
    "cap": "#3a5fc8", "fluff": "#ffffff", "star": "#ffd84a", "rock": "#8a5a48", "rockDark": "#6b4238",
    "lava": "#ff7a2a", "lavaLight": "#ffc83a", "strap": "#f05a7a",
})
M["skin"] = M["scales"]
original("rex_rumble.py", "V, E, J = humanoid", "# its colours")
BAND = 0.062
edges = [0.012 + BAND * i for i in range(-1, 10)]


def zone(y, a):
    if y > 0.61:
        return "belly" if a < 70 or a > 290 else "scales"
    return "stripe" if int(math.floor((y - 0.012) / BAND)) % 2 == 0 else "cloth"


body = T.build(NAME, col, {k: M[k] for k in ("cloth", "stripe", "scales", "belly")}, zone, (-0.062, *edges, 0.61, 0.74))
# les manches et les jambes rayées, leur passepoil, les pieds nus griffus
band = lambda t: "stripe" if int(math.floor(t / 0.3 + 10)) % 2 else "cloth"
for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("cloth", "stripe", "pipe", "scales")},
        [(-0.6, 0.056), (-0.2, 0.085), (0.1, 0.092), (0.5, 0.082), (1.0, 0.074), (1.5, 0.066), (1.66, 0.066), (1.78, 0.066), (1.786, 0.046), (2.1, 0.034)],
        ring_steps(1.66, 1.783, extra=(-0.6, -0.3, 0.0, 0.3, 0.6, 0.9, 1.05, 1.2, 1.5, 2.1)), lambda t, a: band(t) if t < 1.66 else "pipe" if t < 1.783 else "scales")
    hand(s, J, col, M["scales"], k=1.18, tips=M["tooth"])
    leg(s, J, col, {k: M[k] for k in ("cloth", "stripe", "pipe", "scales")},
        [(-0.5, 0.074), (0.0, 0.1), (0.5, 0.094), (1.0, 0.084), (1.3, 0.08), (1.52, 0.082), (1.526, 0.056), (2.05, 0.058)],
        ring_steps(1.36, 1.523, extra=(-0.5, -0.3, 0.0, 0.3, 0.6, 0.9, 1.05, 1.2, 2.05)), lambda t, a: band(t) if t < 1.36 else "pipe" if t < 1.523 else "scales")
    shoe(s, J, col, M["scales"], M["scales"], k=1.22)
    for i in range(3):
        at_ = joint("toe", s) + Vector(((i - 1) * 0.04 + s * 0.008, -0.058 + 0.012 * abs(i - 1), -0.022))
        cp("toe", sphere(0.027, 7, 5), M["scales"], at_, "foot." + side(s))
        aim(cp("toeClaw", cyl(0.013, 0.0, 0.036, 5), M["tooth"], at_ + Vector((0, -0.034, -0.004)), "foot." + side(s)), (0, -1, -0.15))
# le col à revers, le passepoil, les boutons
on = tree(body)
for s in (-1, 1):
    cp("collar", plate([(0, 0), (s * 0.12, 0.035), (s * 0.13, -0.045), (s * 0.055, -0.115)], 0.018), M["pipe"], g(s * 0.012, 0.598, 0.116), rot=(-0.6, 0, s * 0.42), smooth=False)
cp("collarBack", torus(0.116, 0.024, 18, 5), M["pipe"], g(0, 0.6, 0.005), scale=(1.06, 0.98, 0.9))
torso_strip(T, "placket", M["pipe"], col, [(0, y) for y in (0.2, 0.28, 0.36, 0.44, 0.52)], 0.008, 0.005)
for k in range(3):
    cp("button", sphere(0.018, 8, 5), M["star"], T.at(0.25 + k * 0.1, 0, 0.006), "spine" if k == 0 else "chest", scale=(1, 0.5, 1))

original("rex_rumble.py", "# the tail, behind the seat", "# ---- the head")
# ---- sa tête, les paupières lourdes, les arcades qui tombent
carve = sculpt_head
sculpt_head = lambda *a, hidden=None, **k: carve(*a, hidden=lambda x, y, z: z > 0.118, **k)
original("rex_rumble.py", "# ---- the head", "# the eyes, under heavy brows")
for s in (-1, 1):
    eye(s, (0.076, -0.108, 0.036), 0.047, (0.94, 0.86, 1.02), HC, col, M, M["iris"], open_=(0.88, 0.14, 0.6), yaw=0.42,
        look=(-0.1, -0.16), size=0.5, pupil=0.6, lash=0.16, glint=0.15, lid=M["lid"])
    skin_patch("ridge", [(s * 0.03, 0.1), (s * 0.075, 0.1), (s * 0.122, 0.078)], [(s * 0.032, 0.084), (s * 0.077, 0.082), (s * 0.127, 0.06)], M["ridge"], HC, col, lift=0.004, n=8, rows=4, puff=0.008)
# une petite crête sur la nuque, sous le bonnet
for i in range(3):
    a = math.radians(160 + i * 22)
    d = Vector((0, -math.cos(a), math.sin(a)))
    aim(hp("spine", cyl(0.036, 0.0, 0.07, 5), M["ridge"], Vector(SHAPE.radial([tuple(d)])[0]) + d * 0.026, scale=(0.5, 1, 1)), d)

# ---- le bonnet : un bord de peluche, un long cône qui retombe à gauche, le pompon
hp("capRim", torus(0.16, 0.034, 20, 6), M["fluff"], (0, 0.022, 0.104), rot=(-0.22, 0, 0), scale=(1.03, 1.03, 1.05))
path = [(0, 0.02, 0.085), (0.002, 0.036, 0.16), (0.012, 0.055, 0.235), (0.05, 0.085, 0.295), (0.125, 0.125, 0.3), (0.2, 0.165, 0.235), (0.242, 0.19, 0.14), (0.252, 0.2, 0.05)]
capo = hp("nightcap", tube(path, [0.162, 0.156, 0.134, 0.106, 0.08, 0.058, 0.038, 0.02], 12), M["cap"], (0, 0, 0))
hp("pompom", sphere(0.06, 10, 7), M["fluff"], (0.254, 0.203, 0.01))
on = tree(capo)
for a, z, size, turn in ((0.35, 0.18, 0.03, 0.2), (-0.7, 0.2, 0.026, 0.5), (3.3, 0.17, 0.034, 0.1), (2.35, 0.2, 0.026, 0.7), (-2.0, 0.17, 0.028, 0.3)):
    d = Vector((math.sin(a), -math.cos(a), 0.45)).normalized()
    p = Vector((0.004, 0.045, z)) + Vector((math.sin(a), -math.cos(a), 0)) * 0.145
    decal(on, star(5, size, size * 0.45)[::-1], HC + p, d, M["star"], lift=0.005, turn=turn, bone="head")

# ---- le doudou volcan, dans le dos (au-dessus du dossier) : il sourit à qui suit
C = g(0, 0.425, -0.285)
SQ = (1.0, 0.82, 1)
cp("volcano", rev([(0.0, 0.0), (0.105, 0.002), (0.128, 0.03), (0.112, 0.085), (0.082, 0.14), (0.062, 0.18), (0.05, 0.186), (0.0, 0.17)], 14), M["rock"], C, scale=SQ)


def drip(a, i):
    k = [1.0, 0.25, 0.75, 0.1, 0.9, 0.35, 0.6][int(round(a / (2 * math.pi) * 14)) % 7]
    return (0.032 * k, -0.062 * k) if i == 2 else (0, 0)


cp("lava", rev([(0.0, 0.2), (0.045, 0.2), (0.071, 0.17)], 14, wave=drip), M["lava"], C, scale=SQ)
for x, y, z, k in ((0, 0, 0.215, 0.036), (0.022, 0.01, 0.245, 0.024), (-0.02, 0.0, 0.25, 0.018)):
    cp("puff", sphere(k, 8, 6), M["lavaLight" if k < 0.03 else "lava"], C + Vector((x, y, z)))
plush = tree(bpy.data.objects["volcano"])
for s in (-1, 1):
    decal(plush, disc(0.0135, 8, 0.85), C + Vector((s * 0.034, 0.1, 0.078)), (0, 1, 0.3), M["eye"], lift=0.004, bone="chest")
    decal(plush, disc(0.011, 6, 1.3), C + Vector((s * 0.062, 0.1, 0.055)), (s * 0.3, 1, 0.3), M["strap"], lift=0.004, bone="chest")
    cp("plushArm", sphere(0.026, 7, 5), M["rock"], C + Vector((s * 0.125, 0.0, 0.075)), scale=(1.35, 0.9, 0.85), rot=(0, s * -0.5, 0))
    cp("strap", tube([C + Vector((s * 0.09, 0.03, 0.03)), C + Vector((s * 0.15, -0.06, 0.05)), g(s * 0.175, 0.56, -0.135), g(s * 0.165, 0.62, -0.04), g(s * 0.16, 0.585, 0.1), g(s * 0.165, 0.47, 0.185)], 0.017, 5), M["strap"])
decal(plush, [(-0.022, 0.004), (-0.012, -0.012), (0, -0.017), (0.012, -0.012), (0.022, 0.004), (0, -0.006)][::-1], C + Vector((0, 0.1, 0.06)), (0, 1, 0.3), M["eye"], lift=0.004, bone="chest")

finish_tenue(chain_bones(spine, parent="spine"), ready=True)
