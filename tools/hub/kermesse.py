"""
La kermesse de Tante Rustine (2026-12-28) : le fond de la cuvette du prélude refait, zone
par zone, SUR L'ÎLE DÉJÀ EXPORTÉE (l'export complet est interdit : docs/nuit/regles-carte.md).
Le plan validé : docs/nuit/kermesse/plan.png.

- le fond aplani à FLOOR_H partout où l'on roule, la falaise reculée là où une piste la
  touchait ; l'étang et sa cascade gardés ;
- les aiguilles, les pins et les buissons enlevés des allées, des pistes et des stands ;
- les allées de terre et les deux pistes ajoutées aux routes de l'île (island.json) ;
- l'arène du Gardien, les parcours des leçons à leurs nouvelles places (les constantes :
  prelude_island.py ; écrites pour le moteur dans prelude-courses.data.ts) ;
- la lumière de la nuit (glow.png) ;
- le pied des falaises, là où des cabanes s'accrochent, pour le décor dessiné par le jeu
  (src/app/engine/hub/kermesse/kermesse-ground.data.ts).

Le dessus de l'anneau, la côte, le tunnel et tout le reste de l'île ne bougent pas. Reparti
de BASE pour la cuvette seulement : le relancer ne cumule rien.

    .venv/bin/python tools/hub/kermesse.py
    (puis far_terrain.py, horizon.py, painted_map.py)
"""

import json
import math
import os
import sys

import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import prelude_island as pre  # noqa: E402
from riviera import OUT, base_dir, read, write  # noqa: E402

#: L'île d'avant la kermesse (la v0.1.76) : sa cuvette, sa lumière
BASE = "9aed03d6"
CELL = 16
FLOOR = pre.FLOOR_H
WATER, TUBE = 0x10, 0x03
GROUND_TS = os.path.join(HERE, "../../src/app/engine/hub/kermesse/kermesse-ground.data.ts")

#: Les allées de terre (px, demi-largeur)
ALLEY = [(9640, 21362), (9790, 21360), (10020, 21352), (10250, 21345), (10500, 21368), (10760, 21400),
         (11060, 21440), (11240, 21422), (11420, 21400), (11620, 21408), (11820, 21420),
         (12060, 21428)]
PATHS = [
    (ALLEY, 30),
    # le tunnel : au pied de la grande roue, puis tout droit vers la porte
    ([(11130, 21436), (11215, 21340), (11330, 21200), (11420, 21040), (11490, 20900),
      (11590, 20760), (11600, 20706)], 30),
    # le saut de l'étang
    ([(12050, 21428), (12105, 21400), (12122, 21340), (12122, 21210)], 23),
    # la loterie, puis le stand de tir
    ([(10250, 21346), (10236, 21240), (10262, 21150)], 23),
    ([(10330, 21060), (10440, 20990), (10560, 20940)], 23),
    # le garage, puis le stand par l'est
    ([(10700, 21393), (10772, 21352), (10822, 21358)], 23),
    ([(10968, 21180), (10946, 21090), (10915, 21010)], 23),
    # le Gardien
    ([(11440, 21005), (11520, 21036), (11590, 21040)], 23),
    ([(11843, 21404), (11850, 21370), (11850, 21300)], 23),
    # le Manège des Drifts, la Course des Voisins
    ([(10520, 21372), (10480, 21420), (10470, 21470)], 23),
    ([(11062, 21440), (11110, 21530), (11170, 21640)], 23),
]
#: Les deux pistes (px, demi-largeur)
RACE = [(11180, 21780), (11300, 21930), (11580, 21960), (11840, 21885), (11975, 21740),
        (11945, 21590), (11780, 21535), (11500, 21530), (11265, 21590)]
RACE_HALF, DRIFT_HALF = 34, 40
#: Le colisée autour du Gardien, ses pierres et un passage (kermesse-layout.ts COLISEUM)
COLISEUM = (pre.GUARDIAN[0], pre.GUARDIAN[1], 304)
#: Les stands d'objets : le Casse-boîtes et la Loterie, le Canon à tomates (fair-stands.ts)
STANDS = [(10560, 20905, 150), (10960, 20880, 150)]
#: Ce qu'on dégage (disques, px) : arrivée, loterie, garage, roue, gare, arènes, étang...
ROOMS = [(9690, 21362, 90), (9930, 21360, 130), (10010, 21268, 60), (10270, 21090, 100), (10890, 21275, 150),
         (11240, 21300, 120), (11260, 21140, 95), pre.RANGE, *STANDS,
         COLISEUM, (12122, 21710, 110), (12122, 21230, 60), (11610, 21725, 300),
         (9990, 21210, 40), (10110, 21480, 40), (10460, 21240, 40), (11590, 21270, 40),
         (11330, 21020, 40), (10090, 21230, 40), (12000, 21350, 40), (9790, 21640, 40),
         (12330, 21300, 40), (11070, 21890, 40)]
#: Les rangées de la carte des lueurs (512 px chacune) : jusqu'au sud de la cuvette
GLOW_ROWS = 44
#: La marge entre une piste et la falaise
WALL_GAP = 44
#: Les cabanes des falaises : l'angle vu du milieu (degrés, 0 à l'est, 90 au sud)
HUTS = [196, 205, 214, 223, 232, 241, 252, 118, 109, 100, 91, 82, 66, 49, 330, 341]


def curve(points, step=24, closed=False):
    """Une ligne douce par ces points (Catmull-Rom), un point tous les `step` px"""
    p = [np.array(q, float) for q in points]
    n = len(p)
    out = []
    for k in range(n if closed else n - 1):
        a, b, c, d = (p[(k + m) % n] if closed else p[min(n - 1, max(0, k + m))]
                      for m in (-1, 0, 1, 2))
        cuts = max(1, int(round(math.dist(b, c) / step)))
        for i in range(cuts):
            t = i / cuts
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 +
                             (3 * b - a - 3 * c + d) * t ** 3))
    out.append(p[0] if closed else p[-1])
    return [[int(round(x)), int(round(y))] for x, y in out]


def ring():
    cx, cy, rx, ry = pre.DRIFT_LOOP
    cuts = 80
    return [[int(round(cx + rx * math.cos(a))), int(round(cy + ry * math.sin(a)))]
            for a in np.linspace(0, 2 * math.pi, cuts + 1)]


def tracks():
    return [(ring(), DRIFT_HALF), (curve(RACE, closed=True), RACE_HALF)]


def paths():
    return [(curve(line), half) for line, half in PATHS]


def off(line, x, y):
    """La distance (px) à une ligne"""
    best = np.full(np.shape(x), np.inf)
    for (ax, ay), (bx, by) in zip(line, line[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / max(dx * dx + dy * dy, 1), 0, 1)
        best = np.minimum(best, np.hypot(x - ax - dx * t, y - ay - dy * t))
    return best


def busy(x, y):
    """À quelle distance de ce qui sert (px, < 0 : dessus)"""
    d = np.full(np.shape(x), np.inf)
    for line, half in tracks() + paths():
        d = np.minimum(d, off(line, x, y) - half)
    for cx, cy, r in ROOMS:
        d = np.minimum(d, np.hypot(x - cx, y - cy) - r)
    return d


def level(layers, unit):
    """Le fond à plat, la falaise reculée des pistes ; rend le masque du fond"""
    heights, flags, biomes, _ = layers
    j0, j1, i0, i1 = pre.WINDOW
    win = np.s_[j0:j1, i0:i1]
    Y, X = np.mgrid[win].astype(float) * CELL
    h = heights[win] * unit
    dry = (flags[win] & (WATER | TUBE)) == 0
    low = (h > 5) & (h < 27) & (biomes[win] == biomes[int(pre.CENTER[1] // CELL),
                                                     int(pre.CENTER[0] // CELL)])
    lab, _ = ndimage.label(low)
    floor = lab == lab[int(pre.CENTER[1] // CELL) - j0, int(pre.CENTER[0] // CELL) - i0]
    ellipse = np.hypot((X - pre.CENTER[0]) / 1600, (Y - pre.CENTER[1]) / 880) < 1
    floor &= ellipse
    room = np.full(X.shape, np.inf)
    for line, half in tracks():
        room = np.minimum(room, off(line, X, Y) - half)
    for cx, cy, r in (pre.RANGE, *STANDS, pre.GUARDIAN, COLISEUM):
        room = np.minimum(room, np.hypot(X - cx, Y - cy) - r)
    # (jamais près de la porte du tunnel : sa paroi est la sienne)
    door = np.hypot(X - pre.TUNNEL_X, Y - 20640) < 150
    cut = (room < WALL_GAP) & ~floor & dry & ellipse & ~door
    # (une pointe restée seule au bord de la découpe, un coin de falaise : à plat aussi)
    for _ in range(4):
        now = np.where(floor | cut, FLOOR, h)
        cut |= ((now - ndimage.median_filter(now, 3) > 50) & ~floor & dry & ~door &
                (room < 2 * WALL_GAP))
    new = np.where((floor | cut) & dry & ~door, FLOOR, h)
    heights[win] = np.where(new != h, np.round(new / unit), heights[win]).astype(np.int16)
    print("fond : %d points à plat, %d pris à la falaise" % (
        int((floor & dry).sum()), int(cut.sum())))
    return floor | cut


#: Six plantes sous un gradin, un totem ou un pneu (kermesse.spec.ts les trouve)
SPOTS = [(12133, 21130), (11725, 21295), (11901, 21518), (11136, 21799), (11208, 21923),
         (10632, 22059)]


def sand(info, layers):
    """Du sable : le colisée, jusque sous ses gradins (le bord ne se voit pas), les stands"""
    names = [b["id"] for b in info["biomes"]]
    rows, cols = layers[2].shape
    Y, X = np.mgrid[0:rows, 0:cols] * CELL
    cx, cy, r = pre.GUARDIAN
    for x, y, reach in [(cx, cy, r + 26)] + [(x, y, r + 28) for x, y, r in STANDS]:
        layers[2][np.hypot(X - x, Y - y) < reach] = names.index("desert")


def tidy(info, layers, props, unit):
    """Rien de planté sur ce qui sert ; le mentor, le tunnel, la cascade restent"""
    types = info["propTypes"]
    plants = {types.index(n) for n in ("sandstoneprop", "grass", "flowers", "fern", "bush")}
    solid = types.index("sandstoneprop")
    x0, y0, x1, y1 = info["prelude"]["box"]
    gone = 0
    for key, region in props.items():
        mine = [p for p in region if p[0] in plants and x0 < p[1] < x1 and y0 < p[2] < y1]
        if not mine:
            continue
        xy = np.array([(p[1], p[2]) for p in mine], float)
        d = busy(xy[:, 0], xy[:, 1])
        ground = layers[0][np.round(xy[:, 1] / CELL).astype(int),
                           np.round(xy[:, 0] / CELL).astype(int)] * unit
        inside = np.hypot((xy[:, 0] - pre.CENTER[0]) / 1600,
                          (xy[:, 1] - pre.CENTER[1]) / 880) < 1
        drop = {id(p) for p, away, z, near in zip(mine, d, ground, inside)
                if near and z < 60 and away < (26 if p[0] == solid else 5)}
        drop |= {id(p) for p in mine if (round(p[1]), round(p[2])) in SPOTS}
        gone += len(drop)
        props[key] = [p for p in region if id(p) not in drop]
    print("décors : %d enlevés" % gone)


def roads(info, base):
    """Les allées et les pistes, après les routes de l'île (celles de la cuvette refaites)"""
    x0, y0, x1, y1 = base["prelude"]["box"]
    keys = [k for k in ("roads", "roadHalves", "roadStyles", "roadSurfaces", "roadTown")
            if k in info]

    def own(line):
        return all(x0 < x < x1 and y0 < y < y1 for x, y in line)

    kept = [k for k, line in enumerate(info["roads"]) if not own(line)]
    for key in keys:
        info[key] = [info[key][k] for k in kept]
    for line, half, style in [(p, h, "trail") for p, h in paths()] + \
            [(p, h, "road") for p, h in tracks()]:
        long = int(sum(math.dist(a, b) for a, b in zip(line, line[1:])))
        add = {"roads": line, "roadHalves": half, "roadStyles": style, "roadTown": [],
               "roadSurfaces": [[0, 1.0], [long, 1.0]] if style == "trail" else None}
        for key in keys:
            info[key].append(add[key])


def lights():
    """La nuit : (x, y, couleur, force, étendue en cases)"""
    warm, amber, rose, blue = (255, 206, 120), (255, 178, 96), (255, 150, 130), (150, 200, 255)
    out = [(x, y, (warm, amber)[k % 2], .42, 2.6)
           for k, (x, y) in enumerate(curve(ALLEY, 80)[::1])]
    for line, half in paths()[1:]:
        out += [(x, y, amber, .3, 2.0) for x, y in line[2::4]]
    for line, half in tracks():
        out += [(x, y, warm, .26, 2.6) for x, y in line[::5]]
    out += [(11240, 21300, warm, .75, 5.5), (10890, 21275, amber, .7, 5.0),
            (11260, 21140, rose, .6, 3.4), (10270, 21090, warm, .6, 3.4),
            (12200, 21584, blue, .4, 4.0), (9790, 21360, warm, .6, 3.0),
            *[(x, y, rose, .35, 5.0) for x, y, _ in STANDS],
            (pre.GUARDIAN[0], pre.GUARDIAN[1], amber, .4, 7.0)]
    return out


def glow(info, base, out):
    """glow.png : la lumière de la kermesse sur celle d'avant (gala_hall.py)"""
    from PIL import Image
    from neon_rooftop import splash_light
    tiles = json.load(open(os.path.join(base, "island.json")))["glow"]["tiles"]
    k, g, ac = tiles["size"] // 16, tiles["gutter"], tiles["across"]
    side = k + 2 * g
    # (la carte des lueurs s'arrêtait au nord de la cuvette : des rangées de plus)
    more = GLOW_ROWS - tiles["rows"]
    tiles["index"] += [0] * more * tiles["columns"]
    tiles["rows"] = GLOW_ROWS
    old = np.asarray(Image.open(os.path.join(base, "glow.png")).convert("RGB"))
    full = np.zeros((tiles["rows"] * k, tiles["columns"] * k, 3), np.uint8)
    for i, t in enumerate(tiles["index"]):
        if t:
            y, x = i // tiles["columns"] * k, i % tiles["columns"] * k
            v, u = t // ac * side + g, t % ac * side + g
            full[y:y + k, x:x + k] = old[v:v + k, u:u + k]
    light, (i, j, w, h) = splash_light(lights(), 16, 1.6, .55, 5)
    now = (full[j:j + h, i:i + w] / 255.) ** 2.2
    lit = 1 - (1 - now) * (1 - light[:now.shape[0], :now.shape[1]])
    full[j:j + h, i:i + w] = np.where(light > 1e-4, np.round(lit ** (1 / 2.2) * 255),
                                      full[j:j + h, i:i + w])
    pad = np.pad(full, ((g, g), (g, g), (0, 0)))
    cells = [(y, x) for y in range(tiles["rows"]) for x in range(tiles["columns"])
             if pad[y * k:y * k + side, x * k:x * k + side].any()]
    ac = math.ceil(math.sqrt(len(cells) + 1))
    atlas = np.zeros((-(-(len(cells) + 1) // ac) * side, ac * side, 3), np.uint8)
    index = [0] * len(tiles["index"])
    for t, (y, x) in enumerate(cells, 1):
        v, u = t // ac * side, t % ac * side
        atlas[v:v + side, u:u + side] = pad[y * k:y * k + side, x * k:x * k + side]
        index[y * tiles["columns"] + x] = t
    Image.fromarray(atlas).save(os.path.join(out, "glow.png"), optimize=True)
    tiles["across"], tiles["index"] = ac, index
    info["glow"]["tiles"] = tiles


def wall_at(h, degrees):
    """Le pied de la falaise à cet angle, sa normale vers la cuvette, sa hauteur"""
    a = math.radians(degrees)
    cx, cy = pre.CENTER
    ux, uy = math.cos(a) * 1480, math.sin(a) * 760
    long = math.hypot(ux, uy)
    ux, uy = ux / long, uy / long

    def z(x, y):
        return float(pre._bilinear(h, CELL, x, y)[0])

    r = 300.0
    while z(cx + ux * r, cy + uy * r) < 40 and r < 1900:
        r += 4
    x, y = cx + ux * r, cy + uy * r
    # (la normale : la pente autour, en moyenne)
    gx = gy = 0.0
    for m in range(24):
        b = 2 * math.pi * m / 24
        v = z(x + math.cos(b) * 70, y + math.sin(b) * 70)
        gx, gy = gx - v * math.cos(b), gy - v * math.sin(b)
    n = math.hypot(gx, gy)
    gx, gy = gx / n, gy / n
    return {"x": round(x), "y": round(y), "nx": round(gx, 3), "ny": round(gy, 3),
            "top": round(z(x - gx * 60, y - gy * 60))}


def solids(info, props):
    """Les rochers restés dans la cuvette (le jeu n'y pose rien) : px, rayon"""
    t = info["propTypes"].index("sandstoneprop")
    return [[p[1], p[2]] for region in props.values() for p in region if p[0] == t and
            np.hypot((p[1] - pre.CENTER[0]) / 1500, (p[2] - pre.CENTER[1]) / 790) < 1]


def ground(h):
    """Le pied des falaises et les lignes, pour le décor dessiné par le jeu"""
    def ts(v):
        return json.dumps(v, separators=(",", ":"))
    walls = [wall_at(h, a) for a in HUTS]
    rim = [wall_at(h, a) for a in range(0, 360, 6)]
    text = ("// Généré par tools/hub/kermesse.py : ne pas modifier à la main.\n"
            "/* eslint-disable */\n\n"
            "export interface CliffFoot {\n  x: number;\n  y: number;\n"
            "  /** Vers la cuvette (carte) */\n  nx: number;\n  ny: number;\n"
            "  /** Le haut de la falaise */\n  top: number;\n}\n\n"
            "/** Le pied des falaises où des cabanes s'accrochent */\n"
            "export const HUT_WALLS: readonly CliffFoot[] = %s;\n\n"
            "/** Le pied des falaises, tout autour (tous les 6 degrés, depuis l'est) */\n"
            "export const CLIFFS: readonly CliffFoot[] = %s;\n\n"
            "/** L'allée principale, d'ouest en est */\n"
            "export const ALLEY: readonly (readonly [number, number])[] = %s;\n"
            "export const ALLEY_HALF = %d;\n\n"
            "/** Toutes les allées et les pistes : leur ligne, leur demi-largeur */\n"
            "export const WAYS: readonly { half: number; line: readonly (readonly [number, "
            "number])[] }[] = %s;\n" % (
                ts(walls), ts(rim), ts(paths()[0][0]), PATHS[0][1],
                ts([{"half": half, "line": line} for line, half in paths() + tracks()])))
    os.makedirs(os.path.dirname(GROUND_TS), exist_ok=True)
    open(GROUND_TS, "w", encoding="utf-8").write(text)


def build(out=OUT):
    base = base_dir(BASE)
    was, was_layers, was_props = read(base)
    info, layers, props = read(out)
    unit = info["heightUnit"]
    # La cuvette et ses décors d'avant, remis d'abord : le relancer ne cumule rien
    j0, j1, i0, i1 = pre.WINDOW
    # (loin de la sortie du tunnel : l'île du prélude seulement)
    for layer, old in zip(layers, was_layers):
        layer[j0:j1, i0:i1] = old[j0:j1, i0:i1]
    x0, y0, x1, y1 = was["prelude"]["box"]

    def own(p):
        return x0 <= p[1] <= x1 and y0 <= p[2] <= y1

    for key in props:
        if any(own(p) for p in props[key]) or any(own(p) for p in was_props[key]):
            props[key] = [p for p in props[key] if not own(p)] + \
                [p for p in was_props[key] if own(p)]
    level(layers, unit)
    sand(info, layers)
    tidy(info, layers, props, unit)
    roads(info, was)
    h = layers[0] * unit
    guard = dict(zip(("x", "y", "radius"), map(int, pre.GUARDIAN)))
    for boss in info["bosses"]:
        if boss["id"] == "gardien":
            boss.update(guard)
    info["prelude"]["guardian"] = guard
    info["prelude"]["spawn"] = dict(zip(("x", "y", "direction"), map(int, pre.SPAWN)))
    glow(info, base, out)
    write(info, layers, props, out)
    pre.write_courses(pre.lessons(h, CELL), info["prelude"])
    ground(h)


if __name__ == "__main__":
    build(*sys.argv[1:2])
