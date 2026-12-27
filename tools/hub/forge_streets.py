"""
Le plan de la cité des forges : ses rues pavées, sa place, ses ateliers, ses quais, son
second pont. forge_city.py nivelle le sol dessous et écrit ce plan, hauteurs comprises,
dans src/app/engine/hub/forges/city.data.ts : le jeu dessine exactement ce qui est nivelé.
"""

import math
import os

import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "../../src/app/engine/hub/forges/city.data.ts")

#: Les rues : la moitié de leur largeur, leurs points (x, y, hauteur)
STREETS = {
    # (de la route à la rivière de lave)
    "entree": (24, [(25084, 7376, 69.6), (25130, 7354, 70), (25200, 7334, 70),
                    (25300, 7324, 70), (25400, 7322, 70), (25476, 7324, 70.8)]),
    # (le quai du sud, ses deux ateliers, puis le tour du petit bassin)
    "sud": (19, [(25425, 7326, 70), (25475, 7362, 70), (25530, 7390, 70), (25600, 7396, 69),
                 (25680, 7376, 67), (25745, 7330, 64.5), (25786, 7270, 61),
                 (25822, 7200, 60), (25872, 7150, 55), (25892, 7080, 48.5),
                 (25896, 7000, 47), (25918, 6942, 47), (25952, 6904, 47),
                 (25974, 6858, 47), (25950, 6806, 47)]),
    # (derrière la fonderie, puis le quai du nord et ses trois ateliers)
    "nord": (19, [(25908, 6849, 47), (25938, 6824, 47), (25942, 6780, 47), (25908, 6712, 47), (25835, 6684, 47),
                  (25740, 6676, 48), (25650, 6668, 53), (25585, 6660, 63),
                  (25530, 6666, 72), (25478, 6693, 75), (25395, 6746, 75), (25300, 6770, 75),
                  (25210, 6812, 75), (25120, 6868, 75), (25046, 6930, 75)]),
    # (du parvis au second pont)
    "plateau": (17, [(25545, 7020, 47), (25505, 6988, 47.5), (25450, 6952, 57),
                     (25416, 6930, 62.6)]),
    # (du premier pont au parvis)
    "pont": (19, [(25531, 7176, 59.4), (25548, 7120, 53), (25560, 7050, 47)]),
    # (la sortie du Gué des Forges)
    "gue": (13, [(25408, 7088, 68.5), (25450, 7068, 63), (25505, 7050, 49.5),
                 (25556, 7040, 47)]),
}
#: La place : un pavage rond au bord de la rue, au nord (centre, rayon, hauteur)
SQUARE = (25245, 7286, 46, 70.0)

#: Les ateliers : le milieu de leur façade, leur sol, vers où l'on entre (degrés, 0 à
#: l'est, 90 au sud), leur profondeur, la moitié de leur largeur
SHOPS = {
    "cloches": (25446, 6676, 75, -113, 72, 44),
    "roues": (25284, 6734, 75, -105, 66, 44),
    "chaudrons": (25142, 6812, 75, -122, 60, 44),
    "armures": (25592, 7430, 69.2, 90, 72, 44),
    "lanternes": (25826, 7278, 61.5, 18, 66, 42),
}
#: Les murets des quais (x, y) : leur hauteur est lue sur le sol nivelé
QUAYS = [
    [(25398, 7266), (25430, 7288), (25449, 7299)],
    [(25506, 7306), (25580, 7298), (25650, 7306), (25712, 7308), (25748, 7284),
     (25764, 7236)],
    # (le virage du petit bassin : à fond, on tombait dans la lave)
    [(25780, 7206), (25808, 7168), (25842, 7134), (25861, 7090), (25868, 7040)],
    [(25624, 6724), (25600, 6702), (25555, 6699), (25510, 6716)],
    [(25476, 6744), (25436, 6764)],
    [(25356, 6788), (25318, 6796), (25280, 6812)],
]
#: Les deux ponts : sur la rivière (foundry-layout.ts BRIDGE), puis au-dessus de la Coulée (x, y, hauteur)
BRIDGE1 = ((25474, 7322, 71), (25533, 7172, 59.4), 21)
BRIDGE2 = ((25416, 6926, 62.6), (25390, 6772, 74.6), 19)
#: Rien ne bouge autour de ça : les bornes et piquets des passages de lave, la cachette
KEEP = [(25312, 7212), (25372, 7232), (25363, 7086), (25410, 7132), (25500, 6860),
        (25590, 6860), (25069, 7080), (25122, 6978), (25251, 6993), (25249, 6867),
        (25377, 6894), (25448, 6800)]


def path(points, step=12.0):
    """Une courbe douce par les points (Catmull-Rom), un point tous les `step` px"""
    p = np.array([points[0], *points, points[-1]], float)
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        n = max(2, int(math.hypot(c[0] - b[0], c[1] - b[1]) / 4))
        t = np.arange(n)[:, None] / n
        xy = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 +
                   (3 * b - a - 3 * c + d) * t ** 3)
        # (les hauteurs tout droit : pas de bosse entre deux points)
        xy[:, 2] = (b + (c - b) * t)[:, 2]
        out.append(xy)
    line = np.vstack([*out, p[-1:]])
    along = np.concatenate([[0], np.hypot(*np.diff(line[:, :2], axis=0).T).cumsum()])
    at = np.linspace(0, along[-1], max(2, int(round(along[-1] / step)) + 1))
    line = np.column_stack([np.interp(at, along, line[:, n]) for n in range(3)])
    z = np.pad(line[:, 2], 3, mode="edge")
    smooth = np.convolve(z, np.ones(7) / 7, "valid")
    smooth[[0, -1]] = line[[0, -1], 2]
    line[:, 2] = smooth
    return line


def to_shop(shop, x, y):
    fx, fy, _, way = shop[:4]
    c, s = math.cos(math.radians(way)), math.sin(math.radians(way))
    return (x - fx) * c + (y - fy) * s, (y - fy) * c - (x - fx) * s


def nearest(line, X, Y):
    """La distance à une rue, sa hauteur là"""
    best, high = np.full(X.shape, 1e9), np.zeros(X.shape)
    for a, b in zip(line, line[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = np.clip(((X - a[0]) * dx + (Y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(X - a[0] - dx * t, Y - a[1] - dy * t)
        near = d < best
        best, high = np.where(near, d, best), np.where(near, a[2] + (b[2] - a[2]) * t, high)
    return best, high


#: Le palier pavé devant un pont (px)
LANDING = 16


def landings():
    """Les quatre bouts de pont : le point, le sens où l'on en sort, la moitié du tablier"""
    for a, b, half in (BRIDGE1, BRIDGE2):
        for p, q in ((a, b), (b, a)):
            yield p, math.atan2(p[1] - q[1], p[0] - q[0]), half


def to_landing(at, way, X, Y):
    c, s = math.cos(way), math.sin(way)
    return (X - at[0]) * c + (Y - at[1]) * s, (Y - at[1]) * c - (X - at[0]) * s


def box(u, v, u0, u1, half):
    """La distance (négative dedans) à un rectangle"""
    a, b = np.maximum(u0 - u, u - u1), np.abs(v) - half
    return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0)


def surfaces(X, Y, to_hall):
    """Tout ce qui est pavé : (distance signée, ce qui le couvre déjà, sans bordure)"""
    for half, points in STREETS.values():
        yield nearest(path(points), X, Y)[0] - half, True, False
    x, y, r, _ = SQUARE
    yield np.hypot(X - x, Y - y) - r, True, False
    # (la route de l'île, d'où l'on arrive)
    a, b = STREETS["entree"][1][:2]
    u, v = to_landing(a[:2], math.atan2(a[1] - b[1], a[0] - b[0]), X, Y)
    yield box(u, v, -2, 60, 25), True, True
    u, v = to_hall(X, Y)
    yield box(u, v, -112, 0, 66), True, True
    yield box(u, v, 0, 280, 103), True, True
    for shop in SHOPS.values():
        yield box(*to_shop(shop, X, Y), -12, shop[4], shop[5] + 1), True, True
    for a, b, half in (BRIDGE1, BRIDGE2):
        u, v = to_landing(a[:2], math.atan2(b[1] - a[1], b[0] - a[0]), X, Y)
        yield box(u, v, 0, math.hypot(b[0] - a[0], b[1] - a[1]), half + 5), True, True
    for (x, y, _), way, half in landings():
        u, v = to_landing((x, y), way, X, Y)
        yield box(u, v, -4, LANDING, half + 5), False, False


#: Les creux entre deux pavages se comblent jusqu'à deux fois ça ; le pas du maillage
FILL, MESH = 26, 8


def joints(height, away, to_hall):
    """Ce qui comble les carrefours (des polygones), et la bordure autour de tout"""
    x0, y0, x1, y1, step = 24960, 6512, 26080, 7632, 2
    Y, X = np.mgrid[y0:y1 + 1:step, x0:x1 + 1:step].astype(float)
    shapes = list(surfaces(X, Y, to_hall))
    union = np.min([d for d, _, _ in shapes], axis=0)
    # (fermeture : on enfle de FILL, on dégonfle d'autant ; les angles rentrants s'arrondissent)
    swollen = union <= FILL
    closed = FILL - ndimage.distance_transform_edt(swollen) * step
    # (ni sur la lave, ni sur ce qui ne bouge pas)
    keep = 16 - away(X, Y)
    for gx, gy in KEEP:
        keep = np.maximum(keep, 16 - np.hypot(X - gx, Y - gy))
    for line in QUAYS:
        keep = np.maximum(keep, 3 - nearest(path([(*p, 0) for p in line]), X, Y)[0])
    field = ndimage.gaussian_filter(np.minimum(np.maximum(closed, keep), 40), 1.5)
    field = np.minimum(field, union)
    n = MESH // step
    F, GX, GY = field[::n, ::n], X[::n, ::n], Y[::n, ::n]
    # (une rue s'arrête net : au-delà de ses bouts, rien n'est encore pavé)
    drawn = [d for d, over, _ in shapes[len(STREETS):] if over]
    for (half, points), (d, _, _) in zip(STREETS.values(), shapes):
        line = path(points)
        for end, before in ((line[0], line[1]), (line[-1], line[-2])):
            u, v = to_landing(end, math.atan2(end[1] - before[1], end[0] - before[0]), X, Y)
            d = np.where(np.hypot(u, v) < half + 8, np.maximum(d, u), d)
        drawn.append(d)
    covered = np.min(drawn, axis=0)
    bare = np.min([d for d, _, plain in shapes if plain], axis=0)
    spots = {}

    def high(x, y):
        key = round(x, 1), round(y, 1)
        if key not in spots:
            spots[key] = max(height(x + a, y + b) for a in (-5, 0, 5) for b in (-5, 0, 5)) + .25
        return spots[key]

    def at(d, p):
        return d[int(round((p[1] - y0) / step)), int(round((p[0] - x0) / step))]
    fill, links = [], {}
    for j, i in np.ndindex(F.shape[0] - 1, F.shape[1] - 1):
        ring = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]
        f = [F[c] for c in ring]
        if min(f) >= 0:
            continue
        shape, cuts = [], []
        for k in range(4):
            a, b = ring[k], ring[(k + 1) % 4]
            fa, fb = f[k], f[(k + 1) % 4]
            if fa < 0:
                shape.append((GX[a], GY[a]))
            if (fa < 0) != (fb < 0):
                t = fa / (fa - fb)
                p = (round(GX[a] + (GX[b] - GX[a]) * t, 1), round(GY[a] + (GY[b] - GY[a]) * t, 1))
                shape.append(p)
                cuts.append((p, fa < 0))
        if len(cuts) == 2:
            # (le pavé à gauche du sens de marche)
            out, back = (cuts if cuts[0][1] else cuts[::-1])
            if out[0] != back[0]:
                links[out[0]] = back[0]
        # (un seul point nu dans la case, et elle est comblée)
        case = np.s_[j * n:(j + 1) * n + 1, i * n:(i + 1) * n + 1]
        if len(shape) > 2 and np.any((covered[case] > .3) & (field[case] < .5)):
            fill.append([(x, y, high(x, y)) for x, y in shape])
    curbs, starts = [], set(links) - set(links.values())
    while links:
        p = next(iter(starts)) if starts else next(iter(links))
        starts.discard(p)
        chain = [p]
        while p in links:
            p = links.pop(p)
            chain.append(p)
        # (pas de bordure contre un pont, un atelier, le parvis)
        run = []
        for q in [*chain, None]:
            if q is not None and at(bare, q) > 2.5:
                run.append((*q, high(*q)))
            else:
                if len(run) > 2:
                    (ax, ay, _), (bx, by, _) = run[0], run[2]
                    long = math.hypot(bx - ax, by - ay) or 1
                    side = run[1][0] + (by - ay) / long * 5, run[1][1] - (bx - ax) / long * 5
                    curbs.append(run if at(field, side) > 0 else run[::-1])
                run = []
    return fill, curbs


def fields(X, Y):
    """Ce qu'il faut niveler : (distance au bord, hauteur), rue par rue, atelier par atelier"""
    for half, points in STREETS.values():
        d, z = nearest(path(points), X, Y)
        yield d - half - 9, z
    x, y, r, z = SQUARE
    yield np.hypot(X - x, Y - y) - r - 8, np.full(X.shape, z)
    # (devant chaque pont, à la hauteur du tablier)
    for (x, y, z), way, half in landings():
        u, v = to_landing((x, y), way, X, Y)
        yield np.hypot(np.maximum(np.maximum(-u, u - LANDING), 0),
                       np.maximum(np.abs(v) - half - 5, 0)), np.full(X.shape, float(z))
    for shop in SHOPS.values():
        _, _, z, _, deep, half = shop
        u, v = to_shop(shop, X, Y)
        out = np.hypot(np.maximum(np.maximum(-14 - u, u - deep - 12), 0),
                       np.maximum(np.abs(v) - half - 12, 0))
        yield out, np.full(X.shape, float(z))


def keep_clear(x, y, more=0.0):
    """Un décor est-il dans une rue, sur la place, dans un atelier ?"""
    X, Y = np.array([[float(x)]]), np.array([[float(y)]])
    if any(float(d[0, 0]) < more for d, _ in fields(X, Y)):
        return True
    return any(math.hypot(x - a, y - b) < 14 for line in QUAYS for a, b in line)


#: Les points d'un bord à l'autre d'une rue
COLUMNS = 7


def paving(line, half, height):
    """Le dessus des pavés, assez haut pour que le sol ne les perce pas"""
    way = np.gradient(line[:, :2], axis=0)
    way /= np.hypot(*way.T)[:, None]
    side = np.column_stack([-way[:, 1], way[:, 0]])
    fine = 4
    off = np.linspace(-half, half, (COLUMNS - 1) * fine + 1)
    ground = []
    for k in range((len(line) - 1) * fine + 1):
        n = min(k // fine, len(line) - 2)
        t = k / fine - n
        c, s = (line[n] * (1 - t) + line[n + 1] * t)[:2], side[n] * (1 - t) + side[n + 1] * t
        ground.append([height(*(c + s * o)) for o in off])
    high = ndimage.maximum_filter(np.array(ground), size=(fine + 1, fine + 1), mode="nearest")
    return high[::fine, ::fine] + .35


def write_data(height, away, to_hall, path_out=DATA):
    """Le plan pour le jeu ; `height(x, y)` : le sol nivelé"""
    def points(line, digits=1):
        return "[" + ", ".join("[%s]" % ", ".join(
            "%g" % round(float(n), digits) for n in p) for p in line) + "]"
    rows = ["/* eslint-disable */",
            "// Écrit par tools/hub/forge_city.py (le plan : tools/hub/forge_streets.py)",
            "type P3 = readonly [x: number, y: number, z: number];", "",
            "/** Les rues : la moitié de leur largeur, leur axe (carte, hauteur) */",
            "export const STREETS: readonly { half: number; line: readonly P3[] }[] = ["]
    rows += ["  { half: %d, line: %s }," % (half, points(path(p)))
             for half, p in STREETS.values()]
    rows += ["];", "", "/**", " * Le dessus des pavés : pour chaque point de l'axe, sa hauteur en COLUMNS points d'un",
             " * bord à l'autre (le sol nivelé, un rien au-dessus)", " */",
             "export const COLUMNS = %d;" % COLUMNS,
             "export const PAVING: readonly (readonly number[])[] = ["]
    rows += ["  [%s]," % ", ".join("%g" % round(float(z), 1) for z in paving(path(p), half, height).ravel())
             for half, p in STREETS.values()]
    rows += ["];", "export const SQUARE = { x: %d, y: %d, r: %d, z: %g } as const;" % SQUARE,
             "", "/** Les ateliers : le milieu de leur façade, leur sol, le sens de l'entrée */",
             "export const SHOPS = {"]
    rows += ["  %s: { x: %d, y: %d, z: %g, way: %.4f, deep: %d, half: %d }," % (
        name, x, y, z, math.radians(way), deep, half)
        for name, (x, y, z, way, deep, half) in SHOPS.items()]
    rows += ["} as const;", "",
             "/** Ce qui comble les carrefours, polygone par polygone */",
             "export const JOINTS: readonly (readonly P3[])[] = ["]
    fill, curbs = joints(height, away, to_hall)
    rows += ["  %s," % points(p) for p in fill]
    rows += ["];", "", "/** La bordure ; en la suivant (x, y), le dehors est du côté (dy, -dx) */",
             "export const CURBS: readonly (readonly P3[])[] = ["]
    rows += ["  %s," % points(p) for p in curbs]
    rows += ["];", "",
             "/** Les murets des quais, sur le sol nivelé */",
             "export const QUAYS: readonly (readonly P3[])[] = ["]
    rows += ["  %s," % points([(x, y, height(x, y)) for x, y in path(
        [(*p, 0) for p in line], 14)[:, :2]]) for line in QUAYS]
    (a, b, half) = BRIDGE2
    rows += ["];", "/** Le second pont */", "export const BRIDGE2 = {",
             "  a: [%g, %g], b: [%g, %g], za: %g, zb: %g, half: %d," % (
                 a[0], a[1], b[0], b[1], a[2], b[2], half), "} as const;", ""]
    with open(path_out, "w") as f:
        f.write("\n".join(rows))
