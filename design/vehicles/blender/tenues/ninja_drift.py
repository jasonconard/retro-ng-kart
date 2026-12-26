"""
Ninja Drift, « Épouvantail peureux » : une cagoule de toile de jute cousue d'un sourire, un
grand chapeau de paille au ruban rouge qui bat, une chemise de toile rapiécée, de la paille
aux manches et au col, et un corbeau sur l'épaule. Ses yeux inquiets restent les siens.
"""
ID, NAME = "ninja-drift", "NinjaDrift"
col = fresh(NAME)
M = colours(ID, {
    "hood": "#ecd29c", "skin": "#f1c8a8", "glove": "#4a2f22", "eye": "#1c1420", "white": "#ffffff",
    "shirt": "#4468a8", "shirtDark": "#33508a", "trousers": "#7a5230", "rope": "#e3c690", "straw": "#ffd257",
    "strawDark": "#e0a634", "red": "#d42a2a", "patchA": "#e8603a", "patchB": "#5fae52", "thread": "#3a2418",
    "crow": "#26253a", "crowWing": "#3d3c5c", "beak": "#ffb028", "mitt": "#d9b070", "iris": "#6e4020", "seam": "#c9a76a",
})
V, E, J = humanoid(w=0.93, h=1.0, belly=0.92, chest=1.0)
short_neck(V, J, 0.6, 0.066)
original("ninja_drift.py", "# ---- the body", "# its colours")
body = T.build(NAME, col, {k: M[k] for k in ("shirt", "trousers", "hood")}, lambda y, a: "hood" if y > 0.53 else "trousers" if y < 0.135 else "shirt", YS)
torso_panel(T, "hem", M["shirtDark"], col, 0, 360, 0.095, 0.175, 0.014, na=24, ny=4, edge=0.1)
torso_panel(T, "belt", M["rope"], col, 0, 360, 0.16, 0.195, 0.019, na=24, ny=3)
legs = {}
for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("shirt", "shirtDark", "mitt")},
        [(-0.6, 0.046), (-0.2, 0.069), (0.1, 0.075), (0.5, 0.068), (1.0, 0.062), (1.5, 0.059), (1.676, 0.062), (1.8, 0.063), (1.806, 0.04), (2.1, 0.028)],
        ring_steps(1.67, 1.803, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 1.45, 2.1)), lambda t, a: "shirt" if t < 1.67 else "shirtDark" if t < 1.803 else "mitt")
    hand(s, J, col, M["mitt"], k=0.98)
    legs[s] = leg(s, J, col, {k: M[k] for k in ("trousers", "hood")},
        [(-0.5, 0.06), (0.0, 0.084), (0.5, 0.083), (0.9, 0.08), (1.216, 0.079), (1.224, 0.05), (1.6, 0.048), (2.05, 0.046)],
        ring_steps(1.22, extra=(-0.5, -0.2, 0.1, 0.5, 0.85, 1.0, 1.6, 2.05)), lambda t, a: "trousers" if t < 1.22 else "hood")
    shoe(s, J, col, M["glove"], M["thread"], k=1.0)
on = tree(body)


def patch(at_, out, w, h, m, turn):
    """Une pièce cousue : le carré, quatre points de fil"""
    decal(on, [(-w, -h), (0, -h * 1.06), (w, -h), (w * 1.05, 0), (w, h), (0, h), (-w, h), (-w * 1.05, 0)][::-1], at_, out, M[m], lift=0.01, turn=turn)
    c, s_ = math.cos(turn), math.sin(turn)
    out = Vector(out).normalized()
    u = Vector((0, 0, 1)).cross(out).normalized()
    v = out.cross(u)
    for a, b, long in ((-w, 0, 0), (w, 0, 0), (0, -h, 1), (0, h, 1)):
        q = at_ + u * (a * c - b * s_) + v * (a * s_ + b * c)
        decal(on, [(-0.014, -0.0035), (0.014, -0.0035), (0.014, 0.0035), (-0.014, 0.0035)][::-1], q, out, M["thread"], lift=0.0145, turn=turn + (math.pi / 2 if long else 0))


patch(g(-0.07, 0.4, -0.15), (-0.2, 1, 0), 0.058, 0.052, "patchA", 0.18)
patch(g(0.085, 0.28, -0.15), (0.3, 1, 0), 0.046, 0.05, "patchB", -0.25)
patch(g(0.07, 0.29, 0.15), (0.25, -1, 0), 0.042, 0.04, "patchA", 0.2)
cp("beltKnot", sphere(0.03, 8, 6), M["rope"], T.at(0.178, 22, 0.024), "spine")
for dx in (-0.018, 0.02):
    cp("beltEnd", tube([T.at(0.175, 22, 0.03), T.at(0.105, 22 + dx * 400, 0.034)], [0.011, 0.014], 5), M["rope"], bone="spine")


def straw(at_, out, n, long, spread, bone, r0=0.011, seed=0):
    """Un bouquet de brins de paille autour de `out`"""
    out = Vector(out).normalized()
    u = out.orthogonal().normalized()
    v = out.cross(u)
    for i in range(n):
        a = 2 * math.pi * (i + 0.37 * seed) / n
        d = (out + (u * math.cos(a) + v * math.sin(a)) * spread * (0.75 + 0.25 * math.sin(i * 2.7 + seed))).normalized()
        q = at_ + (u * math.cos(a) + v * math.sin(a)) * spread * 0.045
        aim(cp("straw", cyl(r0, 0.003, long * (0.8 + 0.28 * math.sin(i * 1.9 + seed)), 4), M["straw" if i % 3 else "strawDark"], q + d * long * 0.38, bone), d)


for s in (-1, 1):
    w, e, h = joint("wrist", s), joint("elbow", s), joint("hand", s)
    on_arm("cuff", torus(0.056, 0.013, 10, 5), M["rope"], 1.78, s)
    straw(w.lerp(e, 0.16), w - e, 9, 0.085, 0.8, "forearm." + side(s), seed=s)
    straw(joint("knee", s).lerp(joint("ankle", s), 0.35) + Vector((0, 0, 0.0)), joint("ankle", s) - joint("knee", s), 7, 0.075, 0.9, "shin." + side(s), seed=s + 2)
# la paille du col, le foulard rouge
for i in range(13):
    a = 2 * math.pi * i / 13
    d = Vector((math.sin(a), -math.cos(a), -0.42 + 0.2 * math.sin(i * 2.3))).normalized()
    aim(cp("straw", cyl(0.015, 0.003, 0.125, 4), M["straw" if i % 3 else "strawDark"], g(0, 0.515, 0.008) + d * 0.125), d)
cp("neckerchief", torus(0.076, 0.028, 14, 6), M["red"], g(0, 0.54, 0.012), scale=(1.05, 1, 0.85))

# ---- la tête d'origine, en toile de jute : de grands yeux inquiets, un sourire cousu
M["skin"] = M["hood"]
carve = sculpt_head
sculpt_head = lambda *a, hidden=None, **k: carve(*a, hidden=lambda x, y, z: z > 0.125, **k)
original("ninja_drift.py", "# ---- the head", "for s in (-1, 1):")
for s in (-1, 1):
    eye(s, (0.061, -0.11, 0.014), 0.05, (0.96, 0.78, 1.08), HC, col, M, M["iris"], open_=(0.9, 0.86, 0.72), slant=(0.7, -0.25), yaw=0.3,
        look=(0.1, 0.05), size=0.48, pupil=0.55, lash=0.12, glint=0.2, tip=0.08, soft=True)
    skin_patch("brow", [(s * 0.026, 0.092), (s * 0.066, 0.084), (s * 0.108, 0.062)], [(s * 0.026, 0.079), (s * 0.066, 0.07), (s * 0.11, 0.055)], M["thread"], HC, col, lift=0.003, n=7, rows=3, puff=0.005)
    skin_disc("cheek", s * 0.098, -0.05, 0.022, 0.017, M["patchA"], HC, col)
mouth = arc(0, -0.052, 0.062, 0.036, 200, 340, 9)
skin_line(mouth, M["thread"], HC, col, w=0.0062, lift=0.003, n=11, name="mouth")
for i in (0, 2, 4, 6, 8):
    x, z = mouth[i]
    skin_line([(x, z - 0.012), (x, z), (x, z + 0.012)], M["thread"], HC, col, w=0.0048, lift=0.0045, n=4, name="stitch")

# ---- le chapeau : un grand bord mou, une calotte pointue cassée
def brim(a, i):
    k = min(1, i / 2)
    return (0.014 * math.sin(a * 5 + 1) * k, (0.016 * math.sin(a * 3) + 0.012 * math.sin(a * 7 + 2)) * k)


HAT = (0, 0.02, 0.112)
TILT = (-0.24, 0.05, 0)
hat = hp("hatBrim", rev([(0.165, 0.012), (0.23, 0.004), (0.3, -0.014), (0.3, -0.028), (0.23, -0.012), (0.165, -0.004)], 22, wave=lambda a, i: brim(a, 2 if i in (2, 3) else 1 if i in (1, 4) else 0)), M["straw"], HAT, rot=TILT)


def crown(bm):
    rev([(0.0, 0.225), (0.03, 0.215), (0.07, 0.165), (0.12, 0.1), (0.152, 0.04), (0.168, 0.0)], 16)(bm)
    for v in bm.verts:  # la pointe retombe en arrière
        k = max(0, v.co.z - 0.12) / 0.105
        v.co.y += 0.075 * k * k
        v.co.x += 0.03 * k * k
        v.co.z -= 0.03 * k * k


hp("hatCrown", crown, M["straw"], HAT, rot=TILT)
hp("hatPatch", box, M["patchB"], (0.075, 0.13, 0.19), rot=(-1.1, 0.2, -0.6), scale=(0.055, 0.05, 0.02), smooth=False)
hp("band", cyl(0.17, 0.153, 0.042, 18, caps=False), M["red"], (HAT[0], HAT[1] - 0.004, HAT[2] + 0.026), rot=TILT, scale=(1.03, 1.03, 1))
hp("bandKnot", sphere(0.032, 8, 6), M["red"], (0, 0.185, 0.1))
q = Matrix.Rotation(-0.24, 3, "X")
for i in range(12):  # les brins qui dépassent du bord
    a = 2 * math.pi * (i + 0.3) / 12
    d = Vector((math.sin(a), -math.cos(a), -0.12))
    d.rotate(q)
    p = Vector((math.sin(a) * 0.295, -math.cos(a) * 0.295, -0.021 + 0.016 * math.sin(a * 3)))
    p.rotate(q)
    aim(hp("straw", cyl(0.012, 0.003, 0.075, 4), M["strawDark" if i % 2 else "straw"], p + Vector(HAT) + d * 0.02), d + Vector((0.3 * math.sin(i * 2.1), 0.3 * math.cos(i * 1.3), 0)))
for s in (-1, 1):  # la paille sous le chapeau, sur les tempes et la nuque
    for k in range(3):
        d = Vector((s * (0.55 - 0.2 * k), 0.15 + 0.4 * k, -0.95)).normalized()
        aim(hp("straw", cyl(0.015, 0.003, 0.12, 4), M["straw" if k % 2 else "strawDark"], Vector((s * (0.165 - 0.045 * k), 0.03 + 0.06 * k, 0.05))), d)
spine = [HC + Vector(p) for p in ((0, 0.19, 0.1), (0.02, 0.33, 0.085), (0.04, 0.46, 0.09), (0.05, 0.58, 0.12))]
tails = chain_strip("bandTails", spine, [0.045, 0.05, 0.05, 0.046], col, mats=[M["red"]], nu=4, thick=0.012)

# ---- le corbeau, sur l'épaule gauche, qui regarde devant
S = joint("shoulder", 1) + Vector((0.035, 0.015, 0.075))


def bird(name, build, mat, off, **k):
    return cp(name, build, mat, S + Vector(off), **k)


bird("crowBody", sphere(0.058, 10, 7), M["crow"], (0, 0.012, 0.045), rot=(-0.5, 0, 0), scale=(0.82, 1.25, 0.95))
bird("crowHead", sphere(0.042, 10, 7), M["crow"], (0, -0.042, 0.105))
bird("crowBeak", cyl(0.017, 0.002, 0.062, 6), M["beak"], (0, -0.1, 0.1), rot=(math.pi / 2 + 0.12, 0, 0), scale=(0.85, 1.1, 1))
bird("crowTail", box, M["crow"], (0, 0.105, 0.022), rot=(-0.35, 0, 0), scale=(0.05, 0.09, 0.014), smooth=False)
for s in (-1, 1):
    bird("crowWing", sphere(0.046, 8, 6), M["crowWing"], (s * 0.043, 0.03, 0.048), rot=(-0.45, 0, 0), scale=(0.34, 1.5, 0.85))
    bird("crowEye", sphere(0.0135, 8, 5), M["white"], (s * 0.031, -0.066, 0.115))
    bird("crowPupil", sphere(0.0072, 6, 4), M["eye"], (s * 0.037, -0.075, 0.116))
    bird("crowLeg", cyl(0.006, 0.006, 0.04, 4), M["beak"], (s * 0.018, 0.0, -0.01))
for k in (-1, 0, 1):
    aim(bird("crowTuft", cyl(0.01, 0.001, 0.045, 4), M["crow"], (k * 0.012, -0.03, 0.155)), (k * 0.4, 0.5, 1))

finish_tenue(chain_bones(spine, parent="head"), ready=True)
