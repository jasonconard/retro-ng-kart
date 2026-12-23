"""
La traversée des Cimes : un sentier de montagne en trois étapes (LEGS), de la Bergerie des
Estives au Refuge du Grand Névé, à l'Ermitage des Nuées, puis à la Tour de guet.

Chaque étape part du bout du sentier qui mène déjà au premier lieu et finit à celui du
suivant : le plus court chemin en coût (house_paths.py : `Field`, la pente et le dévers
coûtent, l'eau, les bâtiments et les pistes barrent), donc des lacets dans les pentes. Là
où elle suit une route ou un sentier déjà tracé, rien n'est posé deux fois : seuls ses
tronçons neufs le sont, leurs bouts sur l'axe de ce qu'ils rejoignent. Le sol est lissé
dessous en rampe, les plantes ôtées (`house_paths.settle`).

Des cairns le jalonnent (CAIRN_STEP), d'un côté puis de l'autre ; un banc au point le plus
haut de chaque étape, face à la pente.

Appelé par l'export après les chemins des maisons, avant les revêtements et l'éclairage.
"""

import math

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

import house_paths as hp
from alpine_north import CAIRN
from bare_slopes import COURSE_CLEAR, course_points
from trails import BENCH, facing

LEGS = (("alpine-bergerie", "alpine-refuge"), ("alpine-refuge", "alpine-ermitage"),
        ("alpine-ermitage", "alpine-tour"))
#: px : la fenêtre de recherche autour d'une étape ; le bout de sentier d'un lieu, au plus
PAD, NEAR = 900, 420
#: px dans le ruban d'une route : là, le sentier la suit ; un tronçon neuf, au moins
FOLLOW, LEAST = 3.0, 160.0
#: px : un tronçon neuf s'écarte au moins d'autant des chemins déjà là
ASIDE = 80.0
#: Le coût d'un chemin déjà tracé, en plus de sa longueur (sous 0 : préféré)
KNOWN = -0.7
#: px : une étape est arrivée à moins de ça du bout de sentier du lieu
ARRIVED = 60.0
#: px : entre deux cairns ; du bord du sentier ; des autres routes
CAIRN_STEP, CAIRN_OUT, CAIRN_CLEAR = 250.0, 13.0, 40.0
#: px : la cour d'un lieu, sans cairn de plus
YARD = 240.0
#: La pente du sol sous un cairn ou un banc, au plus
STAND = 0.35
#: px : la pente d'un sentier se mesure sur cette longueur
RUN = 48.0


def _head(site, roads, styles):
    """Le bout de sentier le plus proche d'un lieu"""
    ends = [e for r, s in zip(roads, styles) if s == "trail" for e in (r[0], r[-1])]
    end = min(ends, key=lambda e: math.dist(e[:2], site))
    return tuple(end[:2]) if math.dist(end[:2], site) < NEAR else tuple(site)


def _new_runs(pts, segs):
    """Les tronçons hors des routes, leurs deux bouts posés sur l'axe rejoint"""
    off = np.array([hp._edge(segs, *p) > -FOLLOW for p in pts])
    marks = np.flatnonzero(np.diff(np.concatenate([[0], off.astype(int), [0]])))
    for a, b in zip(marks[::2], marks[1::2]):
        run = pts[max(0, a - 1):b + 1]
        # (une petite boucle au ras d'un chemin déjà là : on suit le chemin)
        if len(run) < 3 or np.hypot(*np.diff(run, axis=0).T).sum() < LEAST or \
                max(hp._edge(segs, *p) for p in run) < ASIDE:
            continue
        for _ in range(2):
            if hp._edge(segs, *run[-1]) < 12:
                run = hp._snap(run, segs)[0]
            run = run[::-1]
        yield run


def grade(h, cell, pts):
    """La pente la plus raide d'un sentier, mesurée sur RUN px"""
    pts = hp.resample(pts, 8.0)
    z = ndimage.map_coordinates(h, [pts[:, 1] / cell, pts[:, 0] / cell], order=1)
    n = int(RUN / 8)
    return float(np.abs(z[n:] - z[:-n]).max() / RUN) if len(z) > n else 0.0


def build(fin, hq, attrs, biomes, props, prop_types, names, sites, roads, halves, styles,
          cell, unit, seed):
    """La traversée. Rend {"props", "hq", "ways": [(points px, demi-largeur, revêtement)]}"""
    at = {s["id"]: (s["x"], s["y"]) for s in sites}
    city = biomes == names.index("city")
    where = np.array([(p[1], p[2]) for p in props], float)
    segs = hp._segments(roads, halves, lambda k: halves[k] <= 26)
    tracks = hp._segments(roads, halves, lambda k: halves[k] > 26)
    out, stands, missed = [], [], []
    for first, last in LEGS:
        a, b = _head(at[first], roads, styles), _head(at[last], roads, styles)
        box = (max(0, min(a[0], b[0]) - PAD), max(0, min(a[1], b[1]) - PAD),
               max(a[0], b[0]) + PAD, max(a[1], b[1]) + PAD)
        near = np.flatnonzero((where[:, 0] > box[0] - 60) & (where[:, 0] < box[2] + 60) &
                              (where[:, 1] > box[1] - 60) & (where[:, 1] < box[3] + 60))
        field = hp.Field(box, hq * unit, attrs, fin["circuit"], city, fin.get("farm_taken"),
                         props, prop_types, near, cell, seed)
        field.bar(tracks)
        # (un chemin déjà tracé se suit volontiers, plutôt que d'aller à côté)
        field.reach_goals(segs)
        known = ndimage.binary_dilation(field.goal, iterations=1) & ~field.hard
        field.cost[known] = KNOWN
        goal = np.zeros(field.h.shape, bool)
        win = field._window(*b, ARRIVED)
        goal[win] = np.hypot(field.X[win] - b[0], field.Y[win] - b[1]) <= ARRIVED
        pts = field.route(a, goal, around=8)
        if pts is None:
            missed.append("%s > %s" % (first, last))
            continue
        pts = hp._smooth(field, np.vstack([[a], pts[1:-1], [b]]))
        runs = list(_new_runs(pts, segs))
        stands += _stands(field, runs, segs)
        for run in runs:
            out.append((hp.resample(run, 12.0), hp.TRACK_HALF, "earth"))
        segs = np.vstack([segs, hp._segments(runs, [hp.TRACK_HALF] * len(runs),
                                             lambda _: True)])
    props, hq, moved, cleared, _ = hp.settle(hq, unit, attrs, fin["circuit"], cell, out,
                                             props, prop_types)
    # (un cairn d'une étape jamais sur le sentier d'une autre)
    courses = cKDTree(course_points())
    # (ni sur le parcours d'un défi, ni dans la cour d'un lieu : ses pièces sont comptées, check_island.py)
    stands = [s for s in stands if hp._edge(segs, s[1], s[2]) > 6 and
              all(math.dist(s[1:3], at[k]) > YARD for leg in LEGS for k in leg) and
              courses.query(s[1:3])[0] > COURSE_CLEAR]
    props = props + [[prop_types.index(s[0]), *s[1:]] for s in stands]
    level = hq * unit
    print("traversée des Cimes : %d tronçons, %.1f km, pente %.2f au plus ; %d cairns et "
          "bancs ; %d plantes ôtées, %d points du sol lissés ; étapes sans passage : %s" % (
              len(out), sum(np.hypot(*np.diff(p, axis=0).T).sum() for p, _, _ in out) / 3500,
              max((grade(level, cell, p) for p, _, _ in out), default=0), len(stands),
              cleared, moved, ", ".join(missed) or "aucune"))
    return {"props": props, "hq": hq,
            "ways": [([[int(round(x)), int(round(y))] for x, y in pts], half, surface)
                     for pts, half, surface in out]}


def _stands(field, runs, segs):
    """Les cairns d'une étape et son banc : [type, x, y, échelle, rotation, variante]"""
    gy, gx = np.gradient(ndimage.gaussian_filter(field.h, 1.0), hp.GRID)

    def spot(pts, k, sides, out):
        """À côté du sentier, sur un sol assez plat et libre"""
        tx, ty = pts[min(k + 2, len(pts) - 1)] - pts[max(k - 2, 0)]
        n = math.hypot(tx, ty) or 1
        for side in sides:
            x = pts[k][0] - ty / n * side * (hp.TRACK_HALF + out)
            y = pts[k][1] + tx / n * side * (hp.TRACK_HALF + out)
            j, i = field.index(x, y)
            if field.free(np.array([[x, y]])) and math.hypot(gx[j, i], gy[j, i]) < STAND \
                    and hp._edge(segs, x, y) > CAIRN_CLEAR:
                return x, y, (gx[j, i], gy[j, i])
        return None

    out, side = [], 1
    top = None
    for run in runs:
        pts = hp.resample(run, 10.0)
        step = int(CAIRN_STEP / 10)
        for k in range(step // 2, len(pts) - 4, step):
            found = spot(pts, k, (side, -side), CAIRN_OUT)
            if found:
                out.append(["alpinesite", int(found[0]), int(found[1]), 110,
                            (k * 47) % 360, CAIRN])
                side = -side
        for k in range(6, len(pts) - 6, 3):
            z = field.h[field.index(*pts[k])]
            if top is None or z > top[0]:
                found = spot(pts, k, (1, -1), 16.0)
                if found and all(math.dist(found[:2], c[1:3]) > 30 for c in out):
                    top = (z, found)
    if top:
        x, y, (dx, dy) = top[1]
        out.append(["gardenprop", int(x), int(y), 100, int(facing(-dx, -dy)) % 360, BENCH])
    return out
