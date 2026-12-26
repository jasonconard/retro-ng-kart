"""
Nonna Nitro (light): a purple knitted cardigan open on a cream blouse with a frill, a grey
skirt over the knees, stockings, brown shoes; grey hair swept up in a bun with two pink
knitting needles, round gold glasses over smiling eyes, a pearl necklace, rosy cheeks.
"""
import math
from mathutils import Vector

ID, NAME = "nonna-nitro", "NonnaNitro"
col = fresh(NAME)
M = palette(ID, {
    "cardigan": "#7a3cb0", "rib": "#9458c8", "blouse": "#fbf6ee", "skirt": "#6a6470", "stocking": "#e6c2a8", "shoe": "#6a3a22",
    "skin": "#fcd0b4", "hair": "#cdcdda", "gold": "#d8b040", "pearl": "#f6f0e4", "needle": "#f07ab0",
    "eye": "#3a2420", "white": "#ffffff", "cheek": "#f2989c", "line": "#cf9478", "mouth": "#a8505a",
})
V, E, J = humanoid(w=0.95, h=0.94, belly=1.12, chest=1.0)
short_neck(V, J, 0.565, 0.062)

# ---- the body: small and round, the cardigan open on the blouse
T = Torso([
    (-0.056, 0.0, 0.06, 0.055, 0.055), (-0.045, 0.0, 0.125, 0.105, 0.115), (0.01, 0.0, 0.155, 0.128, 0.138), (0.085, 0.0, 0.155, 0.13, 0.134),
    (0.17, 0.004, 0.142, 0.124, 0.118), (0.24, 0.008, 0.144, 0.128, 0.115), (0.32, 0.01, 0.148, 0.127, 0.113), (0.39, 0.004, 0.147, 0.112, 0.112),
    (0.445, 0.0, 0.128, 0.09, 0.098), (0.49, 0.004, 0.088, 0.067, 0.071), (0.53, 0.01, 0.06, 0.057, 0.059), (0.61, 0.02, 0.056, 0.055, 0.057),
], J)
half = lambda y: 0.02 + 0.17 * (y - 0.15)


def zone(x, y, z):
    if y > 0.53:
        return "skin"
    if y < 0.15:
        return "skirt"
    return "blouse" if z > 0 and abs(x) < half(y) else "cardigan"


body = T.build(NAME, col, {"skin": M["skin"]}, lambda y, a: "skin", (-0.056, -0.045, -0.015, 0.03, 0.085, 0.15, 0.2, 0.25, 0.3, 0.345, 0.39, 0.425, 0.46, 0.495, 0.53, 0.61))
cuts(body, planes=[((s * 0.02, 0, 0.15), (1, 0, -s * 0.17)) for s in (-1, 1)], where=lambda x, y, z: z > 0 and 0.15 < y < 0.53)
paint(body, {k: M[k] for k in ("cardigan", "blouse", "skirt", "skin")}, zone)
torso_panel(T, "waist", M["rib"], col, 9, 351, 0.142, 0.185, 0.009, na=24, ny=4, edge=0.1)
for s in (-1, 1):
    torso_strip(T, "border", M["rib"], col, [(s * (half(y) + 0.008), y) for y in (0.15, 0.21, 0.27, 0.33, 0.39, 0.435, 0.475)], 0.012, 0.009)
for y in (0.2, 0.265, 0.33):
    pad("button", M["gold"], col, T.at(y, T.angle(y, half(y) + 0.008), 0.011), (0.0105, 0.0105, 0.0105), "spine" if y < 0.26 else "chest", seg=8)
for k, (y, w) in enumerate(((0.44, 0.034), (0.405, 0.03), (0.37, 0.025))):  # the frill
    pad("frill", M["blouse"], col, T.at(y, 0, 0.002), (w, 0.014, 0.022), "chest", rot=(0.35, 0, 0))
n = eco(16, 10)
for i in range(n):  # the pearls
    a = 360 * i / n
    pad("pearl", M["pearl"], col, T.at(0.5 - 0.02 * max(0, math.cos(math.radians(a))), a, 0.008), (0.0135,) * 3, "chest", seg=6)

for s in (-1, 1):
    arm(s, J, col, {k: M[k] for k in ("cardigan", "rib", "skin")},
        [(-0.6, 0.044), (-0.2, 0.058), (0.1, 0.064), (0.5, 0.059), (1.0, 0.055), (1.5, 0.05), (1.676, 0.049), (1.684, 0.044), (1.9, 0.041), (1.906, 0.028), (2.1, 0.025)],
        ring_steps(1.68, 1.9, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 1.5, 2.0, 2.1)), lambda t, a: "cardigan" if t < 1.68 else "rib" if t < 1.9 else "skin")
    hand(s, J, col, M["skin"], k=0.88)
    leg(s, J, col, {"stocking": M["stocking"]}, [(0.4, 0.06), (1.0, 0.058), (1.5, 0.046), (1.8, 0.04), (2.05, 0.04)], [0.4, 0.8, 1.0, 1.2, 1.5, 1.8, 2.05], lambda t, a: "stocking")
    shoe(s, J, col, M["shoe"], M["eye"], k=0.95)

# the skirt, stretched over the lap to the knees
ss = eco(20, 12)
rows, Z = [], []
for z, w, h, y in ((-0.03, 0.15, 0.085, 0.055), (0.06, 0.18, 0.09, 0.062), (0.14, 0.188, 0.088, 0.068), (0.21, 0.19, 0.084, 0.074), (0.268, 0.194, 0.084, 0.076), (0.276, 0.186, 0.076, 0.076), (0.24, 0.176, 0.07, 0.074)):
    row = []
    for j in range(ss):
        q = 2 * math.pi * j / ss
        m = (abs(math.sin(q)) ** 2.8 + abs(math.cos(q)) ** 2.8) ** (-1 / 2.8)
        x, up = math.sin(q) * m * w, math.cos(q) * m * h
        dip = 0.016 * (1 - min(1, abs(x) / 0.09)) * smooth(0.05, 0.25, z) if up > 0 else 0  # (the cloth sags between the knees)
        row.append(g(x, y + up - dip, z))
    rows.append(row)
    Z.append(z)


def lap(i, j):
    k, left = smooth(0.0, 0.2, Z[i]), smooth(-0.07, 0.07, rows[i][j].x)
    return {"root": 1 - k, "thigh.L": k * left, "thigh.R": k * (1 - left)}


weighted("skirt", rows, col, {"m": M["skirt"]}, lambda i, j: "m", lap, caps=False)

# ---- the head: an old round face, full cheeks, eyes closed in a smile
r = 0.17
HC = g(0, 0.688, 0.03)
head, hp = sculpt_head(col, HC, M["skin"], [
    ball((0, 0.012, 0.03), (0.152, 0.156, 0.15)),
    ball((0, -0.022, -0.062), (0.122, 0.12, 0.094), 0.05),
    *both(ball, (0.076, -0.082, -0.05), (0.05, 0.05, 0.042), 0.04),
    ball((0, -0.102, -0.126), (0.038, 0.034, 0.026), 0.045),
    *both(ball, (0.055, -0.118, 0.012), (0.034, 0.024, 0.026), 0.02),
    stick((0, -0.142, 0.002), (0, -0.168, -0.034), 0.0085, 0.019, 0.022),
], budget=1050, hidden=lambda x, y, z: z > 0.115 or y > 0.05 and z > 0.0)
for s in (-1, 1):
    skin_line([(s * 0.03, 0.004), (s * 0.042, 0.016), (s * 0.057, 0.02), (s * 0.073, 0.014), (s * 0.085, 0.0)], M["eye"], HC, col, w=0.0068, lift=0.003, n=11, name="shut")
    skin_line([(s * 0.038, -0.012), (s * 0.057, -0.019), (s * 0.077, -0.012)], M["line"], HC, col, w=0.0028)
    skin_line([(s * 0.098, 0.022), (s * 0.108, 0.026), (s * 0.117, 0.036)], M["line"], HC, col, w=0.0026, n=5)
    skin_line([(s * 0.1, 0.008), (s * 0.111, 0.008), (s * 0.121, 0.012)], M["line"], HC, col, w=0.0026, n=5)
    skin_line([(s * 0.032, -0.046), (s * 0.052, -0.064), (s * 0.06, -0.09)], M["line"], HC, col, w=0.0034)
    skin_disc("cheek", s * 0.094, -0.042, 0.024, 0.017, M["cheek"], HC, col)
    skin_patch("brow", [(s * 0.028, 0.064), (s * 0.058, 0.076), (s * 0.092, 0.062)], [(s * 0.03, 0.054), (s * 0.058, 0.064), (s * 0.092, 0.057)], M["hair"], HC, col, lift=0.003, n=7, rows=3, puff=0.006)
for zz, w in ((0.09, 0.044), (0.103, 0.032)):
    skin_line([(-w, zz - 0.003), (0, zz + 0.002), (w, zz - 0.003)], M["line"], HC, col, w=0.0025, n=7)
skin_line([(-0.042, -0.072), (-0.024, -0.086), (0, -0.09), (0.024, -0.086), (0.042, -0.072)], M["mouth"], HC, col, w=0.0055, lift=0.003, n=11, name="smile")
ears(M, 0.148, 0.004, -0.012, 0.95)
# the hair swept up in thick locks, the bun, the needles through it
lock = lambda a: abs(math.sin(math.radians(a * 5)))
head_shell("hair", M["hair"], HC, col, 0, 360,
           lambda a: float(np.interp(min(a, 360 - a), [0, 30, 55, 75, 90, 110, 180], [47, 43, 28, 12, 6, -22, -36])) - 3 * lock(a), lambda a: 86,
           lambda a, f: 0.024 + 0.02 * lock(a), na=36, ne=6, fade=0.2)
hp("bun", sphere(0.074, 16, 10, fine=not ECO), M["hair"], (0, 0.04, 0.224), scale=(1.05, 1, 0.86))
turned("bunRoll", [(0.05, -0.02), (0.07, -0.024), (0.082, -0.006), (0.076, 0.014), (0.055, 0.02)], M["hair"], col, HC + Vector((0, 0.038, 0.19)), "head", seg=16)
for s in (-1, 1):
    th, tx = s * 1.2, 0.25
    c = Vector((s * 0.012, 0.04, 0.232))
    d = Vector((math.cos(tx) * math.sin(th), -math.sin(tx), math.cos(tx) * math.cos(th)))
    hp("needle", cyl(0.007, 0.007, 0.26, 6), M["needle"], tuple(c), rot=(tx, th, 0))
    hp("knob", sphere(0.017, 8, 6), M["needle"], tuple(c + d * 0.13))
# round gold glasses, low on the nose
GLASS = [Vector((s * 0.058, on_skin(s * 0.058, 0.0, 0).y - 0.016, 0.002)) for s in (-1, 1)]
for s, p in zip((-1, 1), GLASS):
    hp("rim", torus(0.042, 0.0058, 18, 5), M["gold"], tuple(p), rot=(math.pi / 2, 0, s * 0.22))
    a, b = p + Vector((s * 0.041, 0.01, 0.008)), Vector((s * 0.15, -0.01, 0.012))
    o = hp("temple", cyl(0.0048, 0.0048, (b - a).length, 5), M["gold"], tuple((a + b) / 2))
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
hp("bridge", cyl(0.0048, 0.0048, 0.036, 5), M["gold"], (0, GLASS[0].y - 0.004, 0.01), rot=(0, math.pi / 2, 0))

finish(NAME, col, body, J, ready=True)
