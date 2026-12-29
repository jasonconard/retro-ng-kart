"""
Les planches des peintures des karts, dessinées ici de A à Z.

  python design/paints/draw_paints.py [noms…]   → src/assets/img/paints/<id>.webp
                                                  et thumbs/<id>.webp (la boutique)

Une planche (1 024 × 1 024) est la carrosserie dépliée, l'arrière à gauche, le nez à
droite : le milieu est le dessus, les deux bords les flancs (kart-paint.ts, paintUv).
On dessine la moitié, `s` vers le nez (0…1024) et `t` en montant : 0 le bas du flanc,
256 l'arête, 512 l'axe du kart ; l'autre moitié est son reflet. Un motif sans reflet
(`whole`) a `t` de 0 à 1024.

Des formes d'au moins 80 px : elles se lisent d'un kart à l'autre, en course.
"""

import math
import random
import sys

from PIL import Image, ImageDraw

from render_paints import ROOT, hues

OUT = ROOT / "src" / "assets" / "img" / "paints"
SIZE = 1024
# (dessinée deux fois plus grande : des bords nets une fois réduite)
K = 2
# (où prendre la vignette, quand le capot ne dit pas le motif)
THUMBS = {"flammes": 340, "pixels": 200, "zone-sakura-koi": 330}


class Sheet:
    def __init__(self, ground, whole=False):
        self.whole = whole
        self.high = SIZE if whole else SIZE // 2
        self.image = Image.new("RGB", (SIZE * K, self.high * K), ground)
        self.pen = ImageDraw.Draw(self.image)

    def poly(self, points, color):
        self.pen.polygon([(x * K, y * K) for x, y in points], fill=color)

    def disc(self, s, t, r, color, squash=1.0):
        self.pen.ellipse(
            [(s - r) * K, (t - r * squash) * K, (s + r) * K, (t + r * squash) * K],
            fill=color,
        )

    def ring(self, s, t, r, width, color):
        self.pen.ellipse(
            [(s - r) * K, (t - r) * K, (s + r) * K, (t + r) * K],
            outline=color,
            width=round(width * K),
        )

    def rect(self, s0, t0, s1, t1, color):
        self.pen.rectangle([s0 * K, t0 * K, s1 * K - 1, t1 * K - 1], fill=color)

    def line(self, points, width, color, round_ends=True):
        scaled = [(x * K, y * K) for x, y in points]
        self.pen.line(scaled, fill=color, width=round(width * K), joint="curve")
        if round_ends:
            r = width * K / 2
            for x, y in (scaled[0], scaled[-1]):
                self.pen.ellipse([x - r, y - r, x + r, y + r], fill=color)

    def shape(self, points, s, t, size, turn, color):
        """Un dessin (autour de 0, en unités de `size`), tourné de `turn` degrés"""
        c, d = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        self.poly(
            [(s + (x * c - y * d) * size, t + (x * d + y * c) * size) for x, y in points],
            color,
        )

    def save(self, name, thumb=True):
        image = Image.new("RGB", (SIZE * K, SIZE * K))
        image.paste(self.image, (0, 0))
        if not self.whole:
            flipped = self.image.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
            image.paste(flipped, (0, self.high * K))
        image = image.resize((SIZE, SIZE), Image.Resampling.BOX)
        # (quelques teintes seulement : une vingtaine de Ko)
        flat = image.quantize(48, dither=Image.Dither.NONE).convert("RGB")
        flat.save(OUT / f"{name}.webp", lossless=True, quality=100, method=6)
        if not thumb:
            return
        # (la vignette de la boutique : le capot, le nez en haut)
        s = THUMBS.get(name, 594)
        hood = image.crop((s, 297, s + 430, 727)).rotate(90)
        hood.resize((128, 128), Image.Resampling.LANCZOS).save(
            OUT / "thumbs" / f"{name}.webp", quality=86, method=6
        )


def mix(a, b, k):
    """Entre deux teintes : `k` de la seconde"""
    x = [int(a[i : i + 2], 16) for i in (1, 3, 5)]
    y = [int(b[i : i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{round(p + (q - p) * k):02x}" for p, q in zip(x, y))


def wave(s, *parts):
    """Une ondulation : (hauteur, période, décalage)…"""
    return sum(h * math.sin((s / p + o) * math.tau) for h, p, o in parts)


def star_points(n, inner):
    return [
        (
            math.sin(i * math.pi / n) * (1 if i % 2 == 0 else inner),
            math.cos(i * math.pi / n) * (1 if i % 2 == 0 else inner),
        )
        for i in range(2 * n)
    ]


def blob(rng, n=11, rough=0.28):
    """Une tache aux bords ronds"""
    radii = [1 - rng.random() * rough for _ in range(n)]
    points = []
    for i in range(n * 8):
        a = i / (n * 8) * n
        i0, k = int(a), a - int(a)
        k = (1 - math.cos(k * math.pi)) / 2
        r = radii[i0 % n] * (1 - k) + radii[(i0 + 1) % n] * k
        angle = i / (n * 8) * math.tau
        points.append((math.cos(angle) * r, math.sin(angle) * r))
    return points


def scattered(rng, count, gap, whole=True, tries=4000):
    """Des points au hasard, à `gap` au moins les uns des autres"""
    high = SIZE if whole else SIZE // 2
    found = []
    for _ in range(tries):
        p = (rng.uniform(-20, SIZE + 20), rng.uniform(-20, high + 20))
        if all(math.hypot(p[0] - q[0], p[1] - q[1]) >= gap for q in found):
            found.append(p)
            if len(found) == count:
                break
    return found


HEX = [(math.sin(i * math.pi / 3), math.cos(i * math.pi / 3)) for i in range(6)]


# ---- en vente partout ----


def pois(base, band, pin):
    sheet = Sheet(base, whole=True)
    for i in range(-1, 9):
        for j in range(-1, 9):
            s = i * 150 + (75 if j % 2 else 0)
            t = 512 + (j - 4) * 128
            sheet.disc(s, t, 46, band)
    return sheet


def bonbon(base, band, pin):
    sheet = Sheet(base)
    for i in range(-3, 9):
        s = i * 170
        sheet.poly([(s, 0), (s + 85, 0), (s + 85 + 300, 512), (s + 300, 512)], band)
        sheet.poly(
            [(s + 100, 0), (s + 118, 0), (s + 418, 512), (s + 400, 512)], pin
        )
    return sheet


def vache(base, band, pin):
    sheet = Sheet(base, whole=True)
    rng = random.Random(7)
    for s, t in scattered(rng, 17, 215):
        sheet.shape(blob(rng), s, t, rng.uniform(80, 125), rng.uniform(0, 360), band)
    return sheet


def zebre(base, band, pin):
    sheet = Sheet(base)
    rng = random.Random(3)
    for i in range(-1, 10):
        s = i * 118 + 20
        lean = 60
        wide = rng.uniform(26, 34)
        left, right = [], []
        for k in range(17):
            t = k * 32
            bend = lean * math.sin(t / 512 * math.pi * 0.9) + 16 * math.sin(
                t / 90 + i * 1.7
            )
            # (pointues en bas du flanc, larges sur le dos)
            w = wide * min(1, 0.25 + t / 220)
            left.append((s + bend - w, t))
            right.append((s + bend + w, t))
        sheet.poly(left + right[::-1], band)
        if i % 2:
            sheet.poly(
                [(s + 62, -4), (s + 100, -4), (s + 92, 150), (s + 84, 200)], band
            )
    return sheet


def damier(base, band, pin):
    sheet = Sheet(base)
    side = 1024 / 10
    for i in range(10):
        for j in range(6):
            if (i + j) % 2:
                sheet.rect(i * side, 512 - (j + 1) * side, (i + 1) * side, 512 - j * side, band)
    sheet.rect(0, 0, 1024, 30, pin)
    return sheet


def tartan(base, band, pin):
    sheet = Sheet(base)
    dark = mix(base, band, 0.5)
    cross = band
    step = 256
    for i in range(5):
        sheet.rect(i * step, 0, i * step + 96, 512, dark)
    for j in range(3):
        sheet.rect(0, j * step + 80, 1024, j * step + 176, dark)
    for i in range(5):
        for j in range(3):
            sheet.rect(i * step, j * step + 80, i * step + 96, j * step + 176, cross)
    for i in range(5):
        sheet.rect(i * step + 168, 0, i * step + 184, 512, pin)
    for j in range(3):
        sheet.rect(0, j * step - 8, 1024, j * step + 8, pin)
    return sheet


def pixels(base, band, pin):
    sheet = Sheet(base, whole=True)
    rng = random.Random(11)
    side = 64
    for i in range(16):
        # (de plus en plus nombreux vers l'arrière)
        chance = 1 - (i + 0.5) / 13
        for j in range(16):
            if rng.random() < chance:
                sheet.rect(i * side, j * side, (i + 1) * side, (j + 1) * side, band)
            elif rng.random() < 0.12:
                sheet.rect(i * side, j * side, (i + 1) * side, (j + 1) * side, pin)
    return sheet


def pasteque(base, band, pin):
    sheet = Sheet(base)
    rind = "#2f8f3e"
    light = "#8fd45a"
    sheet.rect(0, 0, 1024, 300, light)
    for i in range(-1, 9):
        s = i * 140
        sheet.poly(
            [
                (s + 20, 0),
                (s + 80, 0),
                (s + 100, 80),
                (s + 74, 160),
                (s + 96, 262),
                (s + 30, 262),
                (s + 12, 160),
                (s + 38, 80),
            ],
            rind,
        )
    sheet.rect(0, 262, 1024, 304, band)
    seed = [(0, 1), (0.42, 0.1), (0.3, -0.55), (0, -0.8), (-0.3, -0.55), (-0.42, 0.1)]
    for i in range(8):
        sheet.shape(seed, i * 140 + 40, 385, 34, -90, pin)
        sheet.shape(seed, i * 140 + 110, 480, 34, -90, pin)
    return sheet


def flammes(base, band, pin):
    sheet = Sheet(base)
    # (elles naissent au nez et filent vers l'arrière)
    tongues = [
        (0, 90, 330),
        (92, 100, 170),
        (190, 100, 420),
        (292, 96, 250),
        (390, 120, 80),
        (512, 130, 300),
    ]
    for grow, color in ((34, mix(band, base, 0.45)), (0, band), (-34, pin)):
        sheet.rect(820 - grow * 2.2, 0, 1024, 512, color)
        for t, wide, tip in tongues:
            half = wide * 0.62 + grow * 0.55
            root = 830 - grow * 2.2
            reach = tip - grow * 2.6
            curl = 26 if (t // 90) % 2 else -26
            top = []
            bottom = []
            for k in range(25):
                p = k / 24
                s = root + (reach - root) * p
                w = half * (1 - p) ** 0.72 * (1 + 0.25 * math.sin(p * 7))
                m = t + curl * math.sin(p * math.pi * 1.4) * p
                top.append((s, m + w))
                bottom.append((s, m - w))
            sheet.poly(top + bottom[::-1], color)
    return sheet


def galaxie(base, band, pin):
    sheet = Sheet(base, whole=True)
    rng = random.Random(21)
    glow = mix(base, band, 0.45)
    # (une voie lactée en travers)
    for color, wide in ((mix(base, band, 0.28), 190), (glow, 110)):
        sheet.poly(
            [
                (s, 512 + (s - 512) * 0.55 + sign * (wide + wave(s, (26, 300, 0.1), (16, 170, 0.4))))
                for sign in (1, -1)
                for s in (range(-20, 1060, 20) if sign == 1 else range(1040, -40, -20))
            ],
            color,
        )
    for i, (s, t) in enumerate(scattered(rng, 30, 130)):
        if i % 3 == 0:
            sheet.shape(star_points(4, 0.24), s, t, 58, 0, pin)
        else:
            sheet.shape(star_points(4, 0.3), s, t, 26, 45, "#ffffff")
    # (deux planètes, une par flanc, et une sur le capot)
    for s, t, r in ((300, 130, 78), (700, 880, 78), (800, 520, 92)):
        sheet.disc(s, t, r, band)
        sheet.disc(s - r * 0.25, t + r * 0.25, r * 0.62, mix(band, "#ffffff", 0.35))
        sheet.shape(
            [(math.cos(a) * 1.75, math.sin(a) * 0.36) for a in [i / 24 * math.tau for i in range(24)]],
            s, t, r, 20, pin,
        )
        sheet.shape(
            [(math.cos(a) * 1.4, math.sin(a) * 0.2) for a in [i / 24 * math.tau for i in range(24)]],
            s, t, r, 20, band,
        )
    return sheet


# ---- à gagner contre les champions ----


BOLT = [(0.1, 1), (0.52, 1), (0.2, 0.18), (0.6, 0.18), (-0.28, -1.05), (0.0, -0.16), (-0.42, -0.16)]


def champion_ville(base, band, pin):
    sheet = Sheet(base, whole=True)
    # (Ampère : de grands éclairs jaunes)
    for s, t, size, turn in (
        (160, 512, 190, 96),
        (500, 512, 180, 96),
        (840, 512, 215, 96),
        (330, 150, 125, 20),
        (700, 150, 125, 20),
        (60, 150, 105, 20),
        (330, 874, 125, 200),
        (700, 874, 125, 200),
        (60, 874, 105, 200),
    ):
        sheet.shape(BOLT, s + 14, t - 14, size * 1.12, turn, mix(base, "#000000", 0.45))
        sheet.shape(BOLT, s, t, size, turn, band)
    return sheet


def ear(sheet, s, t, r, turn, color):
    """Un épi de blé, de la tige à la pointe"""
    grain = [(0, 1), (0.42, 0.35), (0.34, -0.45), (0, -0.8), (-0.34, -0.45), (-0.42, 0.35)]
    c, d = math.cos(math.radians(turn)), math.sin(math.radians(turn))

    def at(x, y):
        return s + (x * c - y * d) * r, t + (x * d + y * c) * r

    sheet.line([at(0, -1.5), at(0, 1)], r * 0.13, color)
    for k in range(4):
        y = -0.35 + k * 0.42
        for side in (-1, 1):
            sheet.shape(grain, *at(side * 0.27, y), r * 0.34, turn - side * 26, color)
    sheet.shape(grain, *at(0, 1.35), r * 0.36, turn, color)


def champion_campagne(base, band, pin):
    sheet = Sheet(base, whole=True)
    # (Anselme : son champ de blé mûr, sous un ciel de terre cuite)
    for turned in (False, True):
        def up(t):
            return 1024 - t if turned else t

        for i in range(-1, 9):
            s = i * 128 + (40 if turned else 0)
            ear(sheet, s + 30, up(200 if i % 2 else 170), 84, 188 if turned else -8, band)
        field = [(s, up(96 + wave(s, (12, 256, 0)))) for s in range(0, 1032, 8)]
        sheet.poly([(0, up(-10)), *field, (1032, up(-10))], band)
        for i in range(9):
            sheet.line([(i * 128 - 30, up(0)), (i * 128 + 10, up(78))], 15, pin)
    for s, r in ((160, 110), (500, 110), (850, 138)):
        ear(sheet, s, 512, r, -90, band)
    return sheet


PETAL = [
    (0, 0),
    (0.3, 0.3),
    (0.42, 0.62),
    (0.34, 0.9),
    (0.16, 1.02),
    (0, 0.86),
    (-0.16, 1.02),
    (-0.34, 0.9),
    (-0.42, 0.62),
    (-0.3, 0.3),
]


def blossom(sheet, s, t, r, color, heart, turn=0):
    for k in range(5):
        sheet.shape(PETAL, s, t, r, turn + k * 72, color)
    sheet.disc(s, t, r * 0.2, heart)


def champion_sakura(base, band, pin):
    sheet = Sheet(base, whole=True)
    # (Kaede : des fleurs de cerisier, et leurs pétales au vent)
    for s, t, r, turn in (
        (170, 512, 140, 90),
        (510, 512, 140, 90),
        (850, 512, 170, 90),
        (110, 150, 110, 10),
        (420, 110, 95, 40),
        (760, 150, 110, 0),
        (110, 874, 110, 190),
        (420, 914, 95, 220),
        (760, 874, 110, 180),
    ):
        blossom(sheet, s, t, r, band, pin, turn)
    for s, t, turn in (
        (390, 330, 40), (390, 694, 140), (790, 330, 100), (790, 694, 200),
        (270, 250, 200), (270, 774, 20), (610, 280, 300), (610, 744, 240),
        (930, 270, 20), (930, 754, 160),
    ):
        sheet.shape(PETAL, s, t, 62, turn, pin)
    return sheet


def champion_bambou(base, band, pin):
    sheet = Sheet(base)
    # (Maître Shun : les cannes de sa bambouseraie, droites, serrées de nœuds)
    light = mix(band, "#f4ffd8", 0.45)
    for i in range(5):
        s = i * 218 + 20
        sheet.rect(s - 8, 0, s + 100, 512, pin)
        sheet.rect(s, 0, s + 92, 512, band)
        sheet.rect(s + 58, 0, s + 78, 512, light)
        for t in (60 + (i % 2) * 90, 250 + (i % 2) * 90, 440 + (i % 2) * 90):
            sheet.rect(s - 16, t, s + 108, t + 20, pin)
    leaf = [(0, 0), (0.2, 0.42), (0, 1), (-0.2, 0.42)]
    for i in range(5):
        s = i * 218 + 118
        for t, turns in ((130 + (i % 2) * 200, (-75, -35)), (440 - (i % 2) * 120, (-80, -45))):
            for turn in turns:
                sheet.shape(leaf, s, t, 104, turn, pin)
    return sheet


def fir(sheet, s, t, high, color, snow):
    for k in range(3):
        w = high * (0.36 - k * 0.075)
        t0 = t + high * (0.12 + k * 0.25)
        t1 = t0 + high * 0.4
        sheet.poly([(s - w, t0), (s + w, t0), (s, t1)], color)
        sheet.poly(
            [(s - w * 0.42, t1 - (t1 - t0) * 0.42), (s + w * 0.42, t1 - (t1 - t0) * 0.42), (s, t1)],
            snow,
        )
    sheet.rect(s - high * 0.05, t, s + high * 0.05, t + high * 0.13, "#6b4423")


def fir(sheet, s, t, high, turn, color, snow):
    """Un sapin, trois étages blancs de neige"""
    c, d = math.cos(math.radians(turn)), math.sin(math.radians(turn))

    def at(x, y):
        return s + (x * c - y * d) * high, t + (x * d + y * c) * high

    sheet.poly([at(-0.07, 0), at(0.07, 0), at(0.07, 0.2), at(-0.07, 0.2)], "#7a4a24")
    for y0, y1, w in ((0.14, 0.6, 0.4), (0.36, 0.8, 0.31), (0.58, 1.04, 0.22)):
        sheet.poly([at(-w, y0), at(w, y0), at(0, y1)], color)
        sheet.poly([at(-w, y0), at(-w * 0.42, y0 + 0.07), at(0, y0), at(w * 0.42, y0 + 0.07), at(w, y0), at(w * 0.7, y0 + 0.13), at(-w * 0.7, y0 + 0.13)], mix(color, snow, 0.75))


def champion_nord(base, band, pin):
    sheet = Sheet(base)
    # (Sapinette : un grand sapin sur tout le kart, la forêt sur ses flancs)
    dark = mix(band, "#0a2a20", 0.45)
    for i in range(-1, 9):
        s = i * 146 + 40
        for t0, t1, w in ((-20, 110, 86), (60, 175, 68), (130, 238, 50)):
            sheet.poly([(s - w, t0), (s + w, t0), (s, t1)], dark if i % 2 else band)
    # (la moitié du grand sapin : ses étages, blancs de neige au bord)
    for root, tip, half in ((40, 420, 205), (290, 660, 180), (530, 860, 150), (750, 1010, 112)):
        saw = [(root, 512)]
        for k in range(5):
            t = 512 - half + k * half / 5
            s = root + (tip - root) * k / 5 * 0.96
            saw += [(s - 26, t), (s + (tip - root) / 5, t + half / 5 * 0.5)]
        saw += [(tip, 512)]
        sheet.poly([(s + 30, t) for s, t in saw], pin)
        sheet.poly(saw, band)
        sheet.poly([(root, 512), (root - 20, 512 - half * 0.5), (root + 60, 512 - half * 0.42), (root + 110, 512)], dark)
    return sheet


def flake(sheet, s, t, r, color, width):
    for k in range(6):
        a = k * math.pi / 3
        ex, ey = math.sin(a), math.cos(a)
        sheet.line([(s, t), (s + ex * r, t + ey * r)], width, color)
        for reach, arm in ((0.5, 0.34), (0.76, 0.22)):
            for side in (-1, 1):
                b = a + side * math.pi / 3.4
                x, y = s + ex * r * reach, t + ey * r * reach
                sheet.line(
                    [(x, y), (x + math.sin(b) * r * arm, y + math.cos(b) * r * arm)],
                    width * 0.8,
                    color,
                )


def champion_toundra(base, band, pin):
    sheet = Sheet(base, whole=True)
    # (Ylva : le givre qui prend sur la tôle)
    for side in (0, 1):
        for i in range(-1, 8):
            s = i * 150 + 40
            high = 150 if i % 2 else 95
            points = [(s - 75, -10), (s - 22, high * 0.6), (s, high), (s + 26, high * 0.5), (s + 75, -10)]
            if side:
                points = [(x, 1024 - y) for x, y in points]
            sheet.poly(points, band)
    for s, t, r in (
        (170, 512, 140), (510, 512, 140), (850, 512, 170),
        (390, 270, 95), (390, 754, 95), (790, 270, 95), (790, 754, 95),
        (30, 300, 80), (30, 724, 80),
    ):
        flake(sheet, s, t, r, pin, max(12, r * 0.12))
    return sheet


def champion_montagne(base, band, pin):
    sheet = Sheet(base)
    # (Rocaille : les strates de la roche sur les flancs, la neige des cimes dessus)
    rng = random.Random(8)

    def ridge(high, jag, step):
        points = []
        s = -20
        up = False
        while s < SIZE + step:
            points.append((s, high + (jag if up else -jag) * rng.uniform(0.6, 1)))
            s += step * rng.uniform(0.7, 1.2)
            up = not up
        return [(-20, -10), *points, (points[-1][0], -10)]

    dark = mix(band, "#15141c", 0.4)
    for high, jag, step, tone in (
        (322, 52, 82, dark),
        (292, 46, 92, band),
        (196, 16, 110, dark),
        (176, 16, 120, base),
        (104, 14, 100, mix(base, "#5a2a10", 0.45)),
        (64, 12, 120, band),
    ):
        if high == 322:
            sheet.rect(0, 0, 1024, 512, pin)
        sheet.poly(ridge(high, jag, step), tone)
    # (les arêtes qui percent la neige)
    for s in (150, 430, 690, 930):
        sheet.poly([(s - 60, 512), (s - 6, 452), (s + 74, 512)], band)
        sheet.poly([(s + 6, 512), (s - 6, 452), (s + 74, 512)], dark)
    return sheet


def voronoi(rng, gap, tries=900):
    """Des cellules : (centre, contour) ; pour les roches et les vitraux"""
    from scipy.spatial import Voronoi

    seeds = scattered(rng, 400, gap, tries=tries)
    around = [
        (x + dx, y + dy)
        for x, y in seeds
        for dx in (-1200, 0, 1200)
        for dy in (-1200, 0, 1200)
    ]
    diagram = Voronoi(around)
    cells = []
    for i, (x, y) in enumerate(around):
        region = diagram.regions[diagram.point_region[i]]
        if -1 in region or not region or not (-250 < x < 1274 and -250 < y < 1274):
            continue
        cells.append(((x, y), [tuple(diagram.vertices[v]) for v in region]))
    return cells


def shrunk(center, points, by):
    """Un contour rentré de `by` px (à peu près)"""
    cx, cy = center
    out = []
    for x, y in points:
        d = math.hypot(x - cx, y - cy) or 1
        k = max(0.05, 1 - by / d)
        out.append((cx + (x - cx) * k, cy + (y - cy) * k))
    return out


def champion_volcan(base, band, pin):
    sheet = Sheet(band, whole=True)
    # (Braise : la croûte noire, la lave qui passe dessous)
    rng = random.Random(4)
    for center, points in voronoi(rng, 170):
        sheet.poly(shrunk(center, points, 8), pin) if rng.random() < 0.12 else None
        sheet.poly(shrunk(center, points, 20), base)
        if rng.random() < 0.5:
            sheet.poly(shrunk(center, points, 58), mix(base, "#5b3a34", 0.4))
    for s, t in scattered(rng, 14, 190):
        sheet.disc(s, t, rng.uniform(12, 20), pin)
    return sheet


def champion_basalte(base, band, pin):
    sheet = Sheet(mix(base, "#000000", 0.55), whole=True)
    # (Corentin : les orgues de basalte vues du dessus)
    r = 92
    rng = random.Random(9)
    tones = [base, mix(base, "#ffffff", 0.14), mix(base, "#000000", 0.2)]
    for i in range(-1, 9):
        for j in range(-1, 9):
            s = i * r * 1.5 + 30
            t = 512 + (j - 3.5) * r * 1.732 + (r * 0.866 if i % 2 else 0)
            lucky = rng.random()
            color = band if lucky < 0.2 else pin if lucky < 0.28 else rng.choice(tones)
            sheet.shape(HEX, s, t, r * 0.94, 90, color)
            if color not in (band, pin):
                sheet.shape(HEX, s, t, r * 0.66, 90, mix(color, "#ffffff", 0.1))
    return sheet


def scallops(sheet, t, r, step, color, off=0.0):
    """Un banc de nuages : des bosses rondes, pleines jusqu'au bord"""
    for i in range(-1, SIZE // step + 2):
        s = (i + off) * step
        sheet.disc(s, t, r * (1 if i % 2 else 0.78), color)
    sheet.rect(0, -10, 1024, t, color)


def champion_gres(base, band, pin):
    sheet = Sheet(base)
    # (Mei-Lin : les piliers de grès dressés entre deux mers de nuages)
    shade = mix(band, "#5a2018", 0.4)
    for i in range(5):
        s = i * 214 + 24
        high = 330 if i % 2 else 276
        w = 112
        sheet.poly([(s + 6, 0), (s - 4, high * 0.6), (s + 12, high), (s + w - 8, high), (s + w + 6, high * 0.7), (s + w - 4, 0)], band)
        for t in (0.42, 0.62, 0.82):
            sheet.poly([(s, high * t), (s + w, high * (t + 0.03)), (s + w, high * (t + 0.1)), (s, high * (t + 0.06))], shade)
        # (la touffe de pins, en couronne)
        for dx, r in ((0.12, 26), (0.5, 34), (0.88, 26)):
            sheet.disc(s + w * dx, high + 6, r, "#1c6b4e", 0.7)
    scallops(sheet, 58, 62, 118, pin)
    scallops(sheet, 26, 50, 118, mix(base, pin, 0.45), 0.5)
    # (les nuages du dessus, enroulés autour du capot)
    for s, r in ((150, 74), (500, 74), (850, 96)):
        for ds, dt, k in ((0, 0, 1), (-1.15, -0.1, 0.66), (1.15, -0.1, 0.66), (-1.95, 0, 0.36), (1.95, 0, 0.36)):
            sheet.disc(s + ds * r, 512 + dt * r, r * k, pin)
        sheet.ring(s, 512, r * 0.62, r * 0.17, base)
        sheet.rect(s + r * 0.2, 512 - r * 0.2, s + r * 0.8, 512, pin)
    return sheet


def champion_desert(base, band, pin):
    sheet = Sheet(base)
    # (Barkhane : les dunes qui avancent, le soleil rouge sur le capot)
    dark = mix(band, "#7a3a18", 0.45)
    sheet.disc(730, 512, 150, mix(pin, base, 0.45))
    sheet.disc(730, 512, 112, pin)

    def dune(s, low, wide, high):
        # (le versant doux au vent, le versant raide à l'ombre, la crête en S)
        crest = [(s + wide * 0.62 * p, low + high * (1 - math.cos(p * math.pi)) / 2) for p in [k / 12 for k in range(13)]]
        tip = crest[-1]
        fold = [
            (tip[0] - wide * 0.05, low + high * 0.62),
            (tip[0] + wide * 0.03, low + high * 0.34),
            (tip[0] - wide * 0.1, low),
        ]
        sheet.poly([*crest, *fold, (s, low)], band)
        sheet.poly([tip, (s + wide * 0.8, low + high * 0.4), (s + wide, low), *fold[::-1]], dark)

    for s in (-150, 190, 530, 870):
        dune(s, 296, 330, 128)
    sheet.rect(0, 150, 1024, 160, mix(base, band, 0.6))
    for s in (-260, 110, 480, 850):
        dune(s, 100, 400, 150)
    sheet.rect(0, 0, 1024, 102, dark)
    for s in (-60, 300, 660, 1020):
        dune(s, -40, 380, 130)
    return sheet


def nut(sheet, s, t, r, color, edge, hole, turn):
    sheet.shape(HEX, s, t, r * 1.12, turn, edge)
    sheet.shape(HEX, s, t, r, turn, color)
    sheet.disc(s, t, r * 0.54, edge)
    sheet.disc(s, t, r * 0.44, hole)


def champion_sud(base, band, pin):
    sheet = Sheet(base, whole=True)
    # (Rosalie Boulon : ses écrous, sur son vert acide)
    for s, t, r, turn in (
        (160, 512, 118, 12), (500, 512, 118, 40), (850, 512, 142, 5),
        (350, 280, 78, 30), (350, 744, 78, 10), (700, 280, 78, 0), (700, 744, 78, 40),
        (120, 190, 88, 20), (120, 834, 88, 50), (540, 120, 88, 45), (540, 904, 88, 15),
        (920, 170, 88, 10), (920, 854, 88, 30),
    ):
        nut(sheet, s, t, r, band, pin, base, turn)
    return sheet


def champion_cote(base, band, pin):
    sheet = Sheet(base)
    # (Capitaine Embrun : la houle sur les flancs, son pavillon sur le capot)
    for high, tone, off in ((250, mix(base, band, 0.35), 0.0), (150, band, 0.45)):
        period = 256
        points = []
        for k in range(5):
            s = (k - 1 + off) * period
            # (une vague qui roule vers le nez, sa crête en crochet)
            points += [
                (s, high - 86), (s + 70, high - 66), (s + 130, high - 14), (s + 178, high + 34),
                (s + 226, high + 44), (s + 262, high + 22), (s + 276, high - 14),
                (s + 262, high - 34), (s + 244, high - 8), (s + 214, high),
                (s + 196, high - 30), (s + 212, high - 66),
            ]
        sheet.poly([(-300, -10), *points, (1500, high - 86), (1500, -10)], tone)
    for i in range(3):
        s = 130 + i * 340
        sheet.rect(s, 420, s + 210, 512, pin)
        sheet.poly([(s + 210, 420), (s + 280, 420), (s + 230, 466), (s + 280, 512), (s + 210, 512)], pin)
        sheet.shape(star_points(5, 0.42), s + 105, 512, 62, 90, band)
    return sheet


def quetes_ile(base, band, pin):
    sheet = Sheet(base, whole=True)
    # (le kart du facteur : papier kraft, ficelle, timbres et tampons)
    dark = mix(base, "#5a3a1e", 0.35)
    for i in range(0, 1100, 128):
        sheet.line([(i, 0), (i - 60, 1024)], 5, dark, False)
    stamps = [
        (180, 300, 92, 8, pin), (600, 330, 96, -8, "#2f7f8f"), (960, 320, 84, 8, "#d99a2b"),
        (180, 724, 92, -10, "#d99a2b"), (600, 694, 96, 10, pin), (960, 704, 84, -6, "#2f7f8f"),
        (60, 110, 84, 6, "#2f7f8f"), (480, 100, 88, -8, "#d99a2b"), (720, 110, 88, 8, pin),
        (60, 914, 84, -6, pin), (480, 924, 88, 8, "#2f7f8f"), (720, 914, 88, -8, "#d99a2b"),
    ]
    for n, (s, t, r, turn, color) in enumerate(stamps):
        teeth = []
        for side in range(4):
            for k in range(12):
                p = -1 + k / 6
                out = 1.0 if k % 2 else 0.9
                teeth.append(
                    [(p, -out), (out, p), (-p, out), (-out, -p)][side]
                )
        sheet.shape(teeth, s, t, r, turn, band)
        sheet.shape([(-0.72, -0.72), (0.72, -0.72), (0.72, 0.72), (-0.72, 0.72)], s, t, r, turn, color)
        if n % 3 == 0:
            sheet.shape(star_points(5, 0.45), s, t, r * 0.52, turn, band)
        elif n % 3 == 1:
            sheet.shape([(-0.5, -0.3), (0.5, -0.3), (0, 0.5)], s, t, r, turn, band)
        else:
            sheet.disc(s, t, r * 0.42, band)
    ink = "#4b3f78"
    for s, t in ((420, 420), (420, 640), (240, 130), (940, 120), (240, 894), (940, 904)):
        sheet.ring(s, t, 62, 10, ink)
        sheet.ring(s, t, 38, 7, ink)
        for k in range(3):
            sheet.line([(s + 66, t - 24 + k * 24), (s + 128, t - 32 + k * 24), (s + 160, t - 20 + k * 24)], 8, ink)
    # (la ficelle : en croix, nouée sur le capot)
    for a, b in (((0, 512), (1024, 512)), ((850, 0), (850, 1024)), ((330, 0), (330, 1024))):
        sheet.line([a, b], 26, "#8a2f2a", False)
        sheet.line([a, b], 12, "#e8a08a", False)
    for turn in (35, 145, 215, 325):
        c, d = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        sheet.disc(850 + c * 62, 512 + d * 62, 48, "#8a2f2a")
        sheet.disc(850 + c * 66, 512 + d * 66, 26, base)
    sheet.disc(850, 512, 34, "#8a2f2a")
    return sheet


def kermesse(base, band, pin):
    sheet = Sheet(base, whole=True)
    # (le chapiteau : ses rayures montent des flancs au faîte ; dessous, le feston)
    for i in range(0, 8):
        s = i * 144
        sheet.poly([(s, 0), (s + 72, 0), (s + 72, 1024), (s, 1024)], band)
    blue = "#23536f"
    for low, high, way in ((330, 372, 1), (652, 694, -1)):
        sheet.rect(0, low, SIZE, high, blue)
        edge = high if way > 0 else low
        for i in range(0, 15):
            sheet.disc(i * 72 + 36, edge, 36, blue)
        # (les ampoules de la guirlande)
        for i in range(0, 15):
            sheet.disc(i * 72 + 36, (low + high) / 2, 17, mix(pin, "#ffffff", 0.55))
            sheet.disc(i * 72 + 36, (low + high) / 2, 11, pin)
    # (les fanions, sur les flancs)
    colors = (pin, "#3fa58c", "#f27ea6", "#4f8fd6")
    for t, way in ((150, 1), (874, -1)):
        sheet.line([(0, t), (SIZE, t)], 8, blue, False)
        for i in range(0, 12):
            s = i * 92 + 10
            sheet.poly([(s, t), (s + 72, t), (s + 36, t + way * 88)], colors[i % 4])
    # (sur le dessus : la cocarde de la fête)
    for s in (140, 809, 480):
        sheet.shape(star_points(12, 0.82), s, 512, 104, 0, blue)
        sheet.disc(s, 512, 76, band)
        sheet.shape(star_points(5, 0.45), s, 512, 62, 90, pin)
    return sheet


def meteorite(base, band, pin, night=False):
    # (le cratère : la croûte violette craquelée de lumière, des cristaux plantés dedans)
    rng = random.Random(29)
    dark = "#000000"
    sheet = Sheet(mix(band, "#ffffff", 0.25) if night else band, whole=True)
    for center, points in voronoi(rng, 230):
        sheet.poly(shrunk(center, points, 26 if night else 12), mix(base, dark, 0.3) if night else base)
        if rng.random() < 0.5 and not night:
            sheet.poly(shrunk(center, points, 50), mix(base, band, 0.25))
    tints = (pin, "#ff8fd8", "#7cc4ff")

    def shard(s, t, long, wide, turn, color):
        ratio = 2 * wide / long
        for side, tone in ((0.5, color), (-0.5, mix(color, "#ffffff", 0.5))):
            if night:
                tone = mix(tone, dark, 0.05)
            points = [(0, 1), (side * ratio, 0.1), (0, -0.62)]
            sheet.shape(points, s, t, long, turn, tone)

    # (en gerbes : une grande pointe, deux petites)
    spots = ((800, 512), (440, 512), (110, 512), (260, 150), (600, 140), (920, 170),
             (260, 874), (600, 884), (920, 854))
    for i, (s, t) in enumerate(spots):
        lean = -90 if t == 512 else (0 if t < 512 else 180)
        for k, (turn, long) in enumerate(((46, 104), (-46, 104), (0, 158))):
            shard(s, t, long, 42 if k == 2 else 30, lean + turn, tints[(i + k) % 3])
    return sheet


# ---- les spécialités des zones ----


def zone_ville_metro(base, band, pin):
    sheet = Sheet(base, whole=True)
    lines = [
        ("#e0332c", [(-20, 512), (300, 512), (420, 392), (700, 392), (820, 512), (1050, 512)]),
        ("#1f7ad8", [(-20, 200), (200, 200), (420, 420), (420, 640), (640, 860), (1050, 860)]),
        ("#2fa35a", [(-20, 820), (260, 820), (420, 660), (700, 660), (880, 480), (880, -20)]),
        ("#f0a81e", [(160, 1040), (160, 640), (420, 380), (600, 200), (1050, 200)]),
        ("#e0332c", [(-20, 90), (1050, 90)]),
        ("#1f7ad8", [(-20, 950), (1050, 950)]),
    ]
    for color, points in lines:
        sheet.line(points, 62, color)
    for s, t in (
        (300, 512), (420, 392), (560, 392), (700, 660), (420, 640), (160, 780), (640, 860),
        (820, 512), (880, 300), (700, 200), (200, 200), (880, 860), (300, 90), (760, 90),
        (560, 950), (80, 512), (560, 660),
    ):
        sheet.disc(s, t, 50, pin)
        sheet.disc(s, t, 32, "#ffffff")
    return sheet


def zone_campagne_vichy(base, band, pin):
    sheet = Sheet(base)
    half = mix(base, band, 0.5)
    side = 1024 / 12
    for i in range(12):
        for j in range(7):
            a, b = i % 2, j % 2
            if a or b:
                sheet.rect(
                    i * side, 512 - (j + 0.5) * side, (i + 1) * side, 512 - (j - 0.5) * side,
                    band if a and b else half,
                )
    # (des marguerites cousues dessus)
    for s, t in ((180, 330), (520, 120), (700, 400), (950, 250), (330, 40)):
        for k in range(8):
            a = k * math.tau / 8
            sheet.disc(s + math.cos(a) * 34, t + math.sin(a) * 34, 21, "#ffffff")
        sheet.disc(s, t, 22, pin)
    return sheet


def zone_sakura_koi(base, band, pin):
    sheet = Sheet(base, whole=True)
    rng = random.Random(15)
    spots = scattered(rng, 14, 235)
    for i, (s, t) in enumerate(spots):
        color = pin if i % 4 == 0 else band
        size = rng.uniform(62, 80) if color == pin else rng.uniform(105, 145)
        sheet.shape(blob(rng, 9, 0.35), s, t, size, rng.uniform(0, 360), color)
    # (les écailles, en croissants)
    for i in range(12):
        for j in range(12):
            s = i * 96 + (48 if j % 2 else 0)
            t = j * 92 + 6
            sheet.pen.arc(
                [(s - 42) * K, (t - 42) * K, (s + 42) * K, (t + 42) * K], -60, 60,
                fill=mix(base, band, 0.35), width=6 * K,
            )
    return sheet


def zone_bambou_panda(base, band, pin):
    sheet = Sheet(base, whole=True)

    def head(s, t, r, turn):
        c, d = math.cos(math.radians(turn)), math.sin(math.radians(turn))

        def at(x, y):
            return s + (x * c - y * d) * r, t + (x * d + y * c) * r

        for side in (-1, 1):
            sheet.disc(*at(side * 0.78, 0.72), r * 0.4, band)
        sheet.disc(s, t, r * 1.08, band)
        sheet.disc(s, t, r, "#ffffff")
        for side in (-1, 1):
            sheet.disc(*at(side * 0.42, 0.12), r * 0.29, band)
            sheet.disc(*at(side * 0.38, 0.17), r * 0.1, "#ffffff")
        sheet.disc(*at(0, -0.26), r * 0.14, band)
        sheet.disc(*at(0, -0.52), r * 0.09, band)

    leaf = [(0, 0), (0.2, 0.42), (0, 1), (-0.2, 0.42)]
    for s, t in ((60, 340), (60, 684), (440, 330), (440, 694), (330, 210), (330, 814), (960, 330), (960, 694), (590, 40), (590, 984)):
        for turn in (-40, 5, 50):
            sheet.shape(leaf, s, t, 88, turn, pin)
    head(210, 512, 118, -90)
    head(810, 512, 140, -90)
    for s in (140, 520, 900):
        head(s, 140, 84, 0)
        head(s, 884, 84, 180)
    return sheet


def zone_nord_tricot(base, band, pin):
    sheet = Sheet(base)
    side = 32

    def rows(art, t, color, off=0):
        for j, row in enumerate(art):
            for i in range(-1, SIZE // side + 1):
                if row[(i + off) % len(row)] == "#":
                    s = i * side
                    y = t + (len(art) - 1 - j) * side
                    # (une maille : deux brins en V)
                    sheet.poly([(s, y + side), (s + side / 2, y + side * 0.42), (s + side / 2, y - side * 0.42), (s, y + side * 0.2)], color)
                    sheet.poly([(s + side, y + side), (s + side / 2, y + side * 0.42), (s + side / 2, y - side * 0.42), (s + side, y + side * 0.2)], color)

    rows(["#.#.", ".#.#"], 16, band)
    rows(
        [
            "....#...",
            "...###..",
            "..#####.",
            "...###..",
            "..#####.",
            ".#######",
            "....#...",
        ],
        96, band,
    )
    rows(["########"], 340, pin)
    rows(["#...#...", ".#.#.#.#", "..#...#."], 390, band)
    rows(["########"], 496, pin)
    return sheet


def zone_toundra_aurore(base, band, pin):
    sheet = Sheet(base, whole=True)
    rng = random.Random(2)
    for s, t in scattered(rng, 34, 120):
        sheet.shape(star_points(4, 0.35), s, t, rng.choice([14, 20]), 0, "#dff3ff")
    # (les draperies : trois rubans qui ondulent, du nez à l'arrière)
    for center, off, colors in (
        (512, 0.0, (band, mix(band, "#ffffff", 0.45))),
        (215, 0.35, (pin, mix(pin, "#ffffff", 0.35))),
        (809, 0.35, (pin, mix(pin, "#ffffff", 0.35))),
    ):
        for wide, color in ((95, mix(colors[0], base, 0.55)), (62, colors[0]), (22, colors[1])):
            line = [(s, center + wave(s, (62, 560, off), (20, 240, off * 2))) for s in range(-20, 1060, 14)]
            sheet.poly([(s, t + wide) for s, t in line] + [(s, t - wide) for s, t in line[::-1]], color)
    return sheet


def zone_montagne_fromage(base, band, pin):
    sheet = Sheet(base, whole=True)
    rng = random.Random(6)
    # (la croûte en bas des flancs)
    for t in (0, 1024 - 52):
        sheet.rect(0, t, 1024, t + 52, pin)
    for s, t in scattered(rng, 60, 140):
        r = rng.uniform(34, 74)
        if 60 + r < t < 964 - r:
            sheet.disc(s, t, r, band)
            sheet.disc(s + r * 0.14, t - r * 0.14, r * 0.78, mix(band, "#7a4a10", 0.35))
    return sheet


def zone_volcan_obsidienne(base, band, pin):
    sheet = Sheet(base, whole=True)
    # (des éclats de verre noir : chaque cellule en facettes)
    rng = random.Random(31)
    tones = [base, mix(base, band, 0.35), mix(base, band, 0.6), band, mix(base, "#000000", 0.5)]
    for center, points in voronoi(rng, 210):
        c = (center[0] + rng.uniform(-30, 30), center[1] + rng.uniform(-30, 30))
        for a, b in zip(points, points[1:] + points[:1]):
            sheet.poly([c, a, b], rng.choice(tones))
        if rng.random() < 0.45:
            a, b = points[0], points[1]
            sheet.poly([c, a, (a[0] + (b[0] - a[0]) * 0.22, a[1] + (b[1] - a[1]) * 0.22)], pin)
    return sheet


def zone_basalte_vitrail(base, band, pin):
    sheet = Sheet("#17161c", whole=True)
    rng = random.Random(12)
    glass = [base, band, pin, mix(base, "#ffffff", 0.35), mix(band, "#ffffff", 0.3), "#e8f4ec"]
    last = None
    for center, points in voronoi(rng, 165):
        color = rng.choice([c for c in glass if c != last])
        last = color
        sheet.poly(shrunk(center, points, 13), color)
    return sheet


def zone_gres_ecailles(base, band, pin):
    sheet = Sheet(base)
    # (les écailles du dragon de jade, la crête d'or sur l'axe)
    r = 78
    for i in range(16, -2, -1):
        for j in range(-1, 6):
            s = i * r * 0.92
            t = j * r * 1.36 + (r * 0.68 if i % 2 else 0)
            sheet.disc(s, t, r, pin if (i * 3 + j * 5) % 11 == 0 else mix(base, "#0a2a22", 0.45))
            sheet.disc(s - 3, t, r - 13, band if (i + j) % 3 else mix(band, base, 0.55))
    for i in range(8):
        s = i * 132 + 20
        sheet.poly([(s, 512), (s + 112, 512), (s + 14, 446)], pin)
    return sheet


def zone_desert_tapis(base, band, pin):
    sheet = Sheet(base)
    teal = "#1f7f86"
    # (la frange, la lisière, les losanges du tapis)
    sheet.rect(0, 0, 1024, 60, pin)
    for i in range(16):
        sheet.poly([(i * 64, 0), (i * 64 + 64, 0), (i * 64 + 32, 52)], base)
    sheet.rect(0, 60, 1024, 82, teal)
    for i in range(5):
        s = i * 256 + 0
        for size, color in ((118, band), (92, teal), (62, pin), (30, base)):
            sheet.poly([(s - size, 200), (s, 200 + size), (s + size, 200), (s, 200 - size)], color)
    for i in range(4):
        s = i * 256 + 128
        for size, color in ((62, pin), (36, teal)):
            sheet.poly([(s - size, 200), (s, 200 + size), (s + size, 200), (s, 200 - size)], color)
    sheet.rect(0, 322, 1024, 344, pin)
    for i in range(5):
        s = i * 256 + 128
        for size, color in ((160, teal), (128, band), (92, base), (52, pin)):
            sheet.poly([(s - size, 512), (s, 512 + size), (s + size, 512), (s, 512 - size)], color)
    return sheet


def zone_sud_chantier(base, band, pin):
    sheet = Sheet(base)
    # (les bandes d'un engin de chantier, les rivets, et la bande lisse au milieu)
    for i in range(-3, 9):
        s = i * 160
        sheet.poly([(s, 0), (s + 80, 0), (s + 80 + 190, 250), (s + 190, 250)], band)
    sheet.rect(0, 250, 1024, 272, band)
    for i in range(9):
        sheet.disc(i * 128 + 30, 312, 20, pin)
        sheet.disc(i * 128 + 26, 316, 11, mix(pin, "#ffffff", 0.5))
    for i in range(-1, 5):
        s = i * 256
        sheet.poly([(s, 400), (s + 90, 400), (s + 202, 512), (s + 112, 512)], band)
    return sheet


def anchor(sheet, s, t, r, color, turn=0):
    c, d = math.cos(math.radians(turn)), math.sin(math.radians(turn))

    def at(x, y):
        return s + (x * c - y * d) * r, t + (x * d + y * c) * r

    sheet.disc(*at(0, 0.82), r * 0.24, color)
    sheet.line([at(0, 0.7), at(0, -0.8)], r * 0.2, color)
    sheet.line([at(-0.42, 0.42), at(0.42, 0.42)], r * 0.18, color)
    sheet.line([at(0.78 * math.sin(a), -0.05 - 0.78 * math.cos(a)) for a in [k / 12 * 2.5 - 1.25 for k in range(13)]], r * 0.2, color)
    for side in (-1, 1):
        sheet.poly([at(side * 0.98, -0.32), at(side * 0.52, -0.2), at(side * 0.84, 0.16)], color)


def zone_cote_mariniere(base, band, pin):
    sheet = Sheet(base)
    for j in range(5):
        sheet.rect(0, 20 + j * 74, 1024, 56 + j * 74, band)
    sheet.rect(0, 384, 1024, 512, base)
    sheet.rect(0, 380, 1024, 392, band)
    for i in range(3):
        anchor(sheet, 170 + i * 320, 512, 112, pin, -90)
    return sheet


# ---- l'or d'une coupe ----


def coupe_neon(base, band, pin):
    sheet = Sheet(base)

    def tube(points, color, width=20):
        # (le halo du tube, puis le tube, puis son coeur clair)
        sheet.line(points, width * 2.5, mix(base, color, 0.3))
        sheet.line(points, width, color)
        sheet.line(points, width * 0.35, mix(color, "#ffffff", 0.75))

    # (une ligne de toits le long du flanc, des chevrons vers le nez sur le capot)
    roofs = [(-40, 90), (70, 90), (70, 210), (170, 210), (170, 130), (300, 130), (300, 250), (410, 250),
             (410, 110), (540, 110), (540, 200), (650, 200), (650, 90), (790, 90), (790, 230), (900, 230),
             (900, 140), (1070, 140)]
    tube(roofs, band)
    tube([(-40, 28), (1070, 28)], pin, 16)
    for i in range(5):
        s = i * 220 + 10
        tube([(s, 330), (s + 150, 512)], pin if i % 2 else band, 22)
    return sheet


def coupe_prestige(base, band, pin):
    sheet = Sheet(base)

    def trimmed(edge, far, color):
        # (un aplat, son liseré or, puis un filet or à l'écart)
        sheet.poly(edge + far, color)
        sheet.line(edge, 20, pin)

    # (le flanc : une coque ivoire qui monte de la poupe à l'étrave)
    def swoop(low, high, k=30):
        return [(-40 + 1104 * i / k, low + (high - low) * (i / k) ** 2.2) for i in range(k + 1)]

    trimmed(swoop(84, 214), [(1064, -40), (-40, -40)], band)
    sheet.line(swoop(124, 254), 9, pin)
    # (le capot : une large bande ivoire, en pointe vers le nez, deux filets or)
    trimmed([(-40, 432), (560, 432), (900, 490), (1064, 498)], [(1064, 560), (-40, 560)], band)
    sheet.line([(-40, 396), (560, 396), (900, 458), (1064, 466)], 9, pin)
    # (au milieu, le bleu nuit revient d'un trait)
    sheet.rect(-10, 497, 470, 520, base)
    # (trois chevrons or sur l'arrière du flanc, comme des galons de capitaine)
    for i in range(3):
        s = 150 + i * 74
        sheet.poly([(s, 200), (s + 34, 200), (s + 84, 272), (s + 34, 344), (s, 344), (s + 50, 272)], pin)
    return sheet


def coupe_sauvage(base, band, pin):
    sheet = Sheet(base, whole=True)
    leaf = [(0, 1.15), (0.36, 0.5), (0.42, 0), (0.28, -0.6), (0, -1), (-0.28, -0.6), (-0.42, 0), (-0.36, 0.5)]
    # (la jungle monte le long des flancs)
    for side in (0, 1):
        for i in range(15):
            t = 26 if side == 0 else 998
            turn = (-24 if i % 2 else 22) + (180 if side else 0)
            sheet.shape(leaf, i * 74, t, 118 if i % 2 else 150, turn, mix(pin, "#0d3d12", 0.5 if i % 2 else 0.0))
    # (trois coups de griffes en travers du capot)
    for s in (150, 480, 810):
        for k in range(4):
            at = s + k * 58
            long = 215 if k in (1, 2) else 160
            sheet.poly([(at - 70, 512 - long), (at + 26, 500), (at + 70, 512 + long), (at - 14, 520)], band)
    return sheet


def coupe_galaxie(base, band, pin):
    sheet = Sheet(base, whole=True)
    # (le système en orbite autour du capot)
    for r in (150, 270, 400, 540):
        sheet.ring(850, 512, r, 13, mix(base, pin, 0.5))

    def planet(s, t, r, color, ring=None):
        sheet.disc(s + 6, t - 6, r, mix(base, "#000000", 0.4))
        sheet.disc(s, t, r, color)
        sheet.disc(s - r * 0.2, t + r * 0.24, r * 0.6, mix(color, "#ffffff", 0.28))
        if ring:
            points = []
            for i in range(41):
                a = i / 40 * math.pi * 1.32 + math.pi * 0.84
                x, y = math.cos(a) * r * 1.75, math.sin(a) * r * 0.5
                points.append((s + x * 0.88 - y * 0.47, t + x * 0.47 + y * 0.88))
            sheet.line(points, r * 0.2, ring)

    planet(850, 512, 96, band, pin)
    planet(560, 440, 62, "#5ad8ff")
    planet(300, 560, 74, "#ff7a5c", pin)
    planet(700, 690, 54, "#ff7a5c")
    planet(90, 470, 60, band)
    for s, t, r, color, ring in (
        (150, 200, 92, band, pin), (400, 170, 70, "#ff7a5c", None), (640, 200, 88, "#5ad8ff", pin),
        (880, 170, 74, band, None), (150, 824, 92, "#5ad8ff", pin), (400, 854, 70, band, None),
        (640, 824, 88, "#ff7a5c", pin), (880, 854, 74, "#5ad8ff", None),
    ):
        planet(s, t, r, color, ring)
    return sheet


def coupe_mystere(base, band, pin):
    sheet = Sheet(base, whole=True)
    dark = mix(base, "#04201e", 0.55)

    def question(s, t, r, turn, color):
        c, d = math.cos(math.radians(turn)), math.sin(math.radians(turn))

        def at(x, y):
            return s + (x * c - y * d) * r, t + (x * d + y * c) * r

        hook = [at(-0.46 * math.cos(a), 0.5 + 0.46 * math.sin(a)) for a in [k / 14 * 3.9 - 0.1 for k in range(15)]]
        sheet.line(hook + [at(0, -0.12), at(0, -0.36)], r * 0.27, color)
        sheet.disc(*at(0, -0.8), r * 0.18, color)

    def keyhole(s, t, r, turn, color):
        sheet.disc(s, t, r, color)
        sheet.shape([(-0.45, 0), (0.45, 0), (0.95, -2.1), (-0.95, -2.1)], s, t, r, turn, color)

    # (de grands losanges d'ombre, les questions, les trous de serrure)
    for i in range(6):
        for j in range(5):
            s, t = i * 220 + (110 if j % 2 else 0), j * 256
            sheet.poly([(s - 70, t), (s, t + 84), (s + 70, t), (s, t - 84)], dark)
    for s, r, color in ((170, 130, pin), (500, 130, band), (850, 150, pin)):
        question(s, 512, r, -90, color)
    for i in range(5):
        s = i * 215 + 80
        for t, turn in ((200, 0), (824, 180)):
            if i % 2:
                keyhole(s, t + (30 if turn == 0 else -30), 50, turn, pin)
            else:
                question(s, t, 118, turn, band)
    return sheet



def zone_ciel_aube(base, band, pin):
    sheet = Sheet(base, whole=True)
    # (le ciel qui s'éclaire vers le nez, par grandes bandes)
    sun = (820, 512)
    for r, color in (
        (1000, mix(band, "#a58ae0", 0.75)),
        (800, mix(band, "#a58ae0", 0.35)),
        (610, band),
        (440, mix(band, base, 0.6)),
        (290, base),
    ):
        sheet.disc(*sun, r, color)
    # (ses rayons, puis lui)
    for i in range(12):
        a = i * 30 + 15
        sheet.shape([(150, -14), (262, -34), (262, 34), (150, 14)], *sun, 1, a, pin)
    sheet.disc(*sun, 128, "#fff6d8")
    sheet.disc(*sun, 104, pin)

    def cloud(s, t, r, turn):
        c, d = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        puffs = ((-1.25, 0, 0.62), (-0.45, 0.42, 0.82), (0.5, 0.3, 0.72), (1.25, 0, 0.55), (0, -0.1, 0.8))
        for down, color in ((-0.2, mix(band, "#a58ae0", 0.3)), (0, "#fffaf4")):
            for x, y, k in puffs:
                y += down
                sheet.disc(s + (x * c - y * d) * r, t + (x * d + y * c) * r, k * r, color)

    # (droits sur les flancs, en travers sur le dessus)
    for s, r in ((110, 74), (400, 88), (700, 70), (960, 62)):
        cloud(s, 170, r, 0)
        cloud(s, 854, r, 180)
    cloud(330, 512, 96, -90)
    cloud(80, 430, 66, -90)
    return sheet


def main():
    (OUT / "thumbs").mkdir(parents=True, exist_ok=True)
    wanted = sys.argv[1:]
    for name, colors in hues().items():
        if wanted and name not in wanted:
            continue
        globals()[name.replace("-", "_")](*colors).save(name)
        if name == "meteorite":
            # (ce qui brille la nuit, sur du noir : kart-paint.ts, SHINING)
            meteorite(*colors, night=True).save(f"{name}-nuit", thumb=False)
        print(name, (OUT / f"{name}.webp").stat().st_size // 1024, "Ko")


if __name__ == "__main__":
    main()
