"""
La lave vivante de la Vallée des forges (src/app/engine/hub/forges/lava-view.ts) : sa nappe
(les facettes du sol, coupées comme hub-shore.ts), son courant de la source aux deux
bassins, ses berges, le chemin des croûtes qui dérivent, sa lueur la nuit. Lancé par
forge_city.py ; les hauteurs et les cases de lave de l'île ne changent pas.
"""

import math
import os

import numpy as np
from scipy import ndimage

import forge_streets as city

CELL = 16
LAVA = 0x80
#: La lave de la vallée tient là (px)
BOX = (24560, 6560, 25936, 7424)
#: La source (elle monte), les deux bassins (elle s'y perd) : centre, rayon
SOURCE = (24720, 7168, 66)
BASINS = ((25552, 6800, 74), (25792, 7120, 60))
#: Le pas des berges, l'écart de leur pied au bord (px)
SHORE, FOOT = 13, 8
DATA = os.path.join(os.path.dirname(__file__), "..", "..", "src", "app", "engine",
                    "hub", "forges", "lava.data.ts")


def window(layers):
    x0, y0, x1, y1 = (n // CELL for n in BOX)
    at = np.s_[y0:y1 + 1, x0:x1 + 1]
    return (layers[1][at] & LAVA) != 0, layers[0][at] * .1


def smooth_edge(hot):
    """hub-shore.ts lavaEdge : la part de lave autour de chaque point, moins la moitié"""
    b, a = np.mgrid[-2:3, -2:3]
    disc = (a * a + b * b <= 6.25).astype(float)
    v = ndimage.convolve(hot.astype(float), disc / disc.sum(), mode="constant") - .5
    return np.where(hot, np.maximum(v, .02), np.minimum(v, -.02))


def current(hot):
    """Le courant (px carte, 1 : la rivière) : ce qui monte à la source sort aux bassins"""
    ids = -np.ones(hot.shape, int)
    ids[hot] = np.arange(hot.sum())
    J, I = np.where(hot)
    X, Y = BOX[0] + I * CELL, BOX[1] + J * CELL
    q = np.zeros(len(I))

    def spread(x, y, r, amount):
        inside = np.hypot(X - x, Y - y) < r
        q[inside] += amount / inside.sum()
    spread(*SOURCE, 1)
    for basin in BASINS:
        spread(*basin, -1 / len(BASINS))
    A = np.zeros((len(I), len(I)))
    links = []
    for n, (j, i) in enumerate(zip(J, I)):
        for axis, (dj, di) in enumerate(((0, 1), (1, 0))):
            if j + dj < hot.shape[0] and i + di < hot.shape[1] and hot[j + dj, i + di]:
                m = ids[j + dj, i + di]
                links.append((n, m, axis))
                A[n, n] += 1
                A[m, m] += 1
                A[n, m] -= 1
                A[m, n] -= 1
    phi = np.linalg.lstsq(A, q, rcond=None)[0]
    flow = np.zeros((len(I), 2))
    for n, m, axis in links:
        f = phi[n] - phi[m]
        flow[n, axis] += f / 2
        flow[m, axis] += f / 2
    speed = np.hypot(*flow.T)
    river = np.median(speed)
    flow *= (np.minimum(speed / river, 1.3) / np.maximum(speed, 1e-9))[:, None]
    out = np.zeros((*hot.shape, 2))
    out[J, I] = flow
    return out


def sheet(hot, high, flow):
    """Les facettes de lave ; les bords (deux points de la ligne de rive, le dehors après)"""
    edge = smooth_edge(hot)
    points, index, faces, rims = [], {}, [], []

    def put(key, x, y, z, f, rim):
        if key not in index:
            index[key] = len(points)
            points.append([x, y, z, f[0], f[1], rim])
        return index[key]

    def corner(c):
        j, i = c
        return put(c, BOX[0] + i * CELL, BOX[1] + j * CELL, high[c], flow[c], False)

    def cut(w, l):
        t = min(.88, max(.12, edge[w] / (edge[w] - edge[l])))
        x = BOX[0] + (w[1] + (l[1] - w[1]) * t) * CELL
        y = BOX[1] + (w[0] + (l[0] - w[0]) * t) * CELL
        return put((w, l), x, y, high[w], flow[w] * .3, True)
    for j, i in np.ndindex(hot.shape[0] - 1, hot.shape[1] - 1):
        for tri in (((j, i), (j, i + 1), (j + 1, i + 1)), ((j, i), (j + 1, i + 1), (j + 1, i))):
            wet = [bool(hot[c]) for c in tri]
            if sum(wet) == 3:
                faces.append([corner(c) for c in tri])
            elif sum(wet) == 1:
                k = wet.index(True)
                a, b, c = tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]
                one, two = cut(a, b), cut(a, c)
                faces.append([corner(a), one, two])
                rims.append((one, two))
            elif sum(wet) == 2:
                k = wet.index(False)
                a, b, c = tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]
                one, two = cut(b, a), cut(c, a)
                faces += [[one, corner(b), corner(c)], [one, corner(c), two]]
                rims.append((two, one))
    return np.array(points, float), faces, rims


def shores(points, rims):
    """Les rives, d'un seul tenant : tous les SHORE px, adoucies"""
    after = dict(rims)
    lines = []
    while after:
        first = next(iter(after))
        chain = [first]
        while chain[-1] in after:
            chain.append(after.pop(chain[-1]))
        line = points[chain][:, :3]
        closed = chain[0] == chain[-1]
        if len(line) < 6:
            continue
        for _ in range(2):
            mid = line.copy()
            if closed:
                ring = line[:-1]
                mid[:-1] = (np.roll(ring, 1, 0) + 2 * ring + np.roll(ring, -1, 0)) / 4
                mid[-1] = mid[0]
            else:
                mid[1:-1] = (line[:-2] + 2 * line[1:-1] + line[2:]) / 4
            line = mid
        far = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))])
        steps = np.linspace(0, far[-1], max(4, int(far[-1] / SHORE)) + 1)
        lines.append(np.column_stack([np.interp(steps, far, line[:, k]) for k in range(3)]))
    return lines


def bank(line, height):
    """Le pied de la berge, du côté de la terre : (x, y, sol), la bordure y tient-elle"""
    way = np.gradient(line[:, :2], axis=0)
    way /= np.hypot(*way.T)[:, None]
    return np.column_stack([way[:, 1], -way[:, 0]])


def paths(hot, high, flow, away):
    """Le chemin de quelques croûtes, de la source à un bassin"""
    at = lambda grid, x, y: ndimage.map_coordinates(
        grid, [[(y - BOX[1]) / CELL], [(x - BOX[0]) / CELL]], order=1, mode="nearest")[0]
    # (la hauteur de la lave la plus proche, hors d'elle)
    near = ndimage.distance_transform_edt(~hot, return_distances=False, return_indices=True)
    level = high[tuple(near)]
    push = np.gradient(ndimage.gaussian_filter(away, 1))
    out = []
    for k in range(12):
        a = k / 12 * math.tau + .2
        x, y = SOURCE[0] + math.cos(a) * 30, SOURCE[1] + math.sin(a) * 30
        line, turn = [], 0
        for n in range(400):
            if n % 3 == 0:
                line.append((x, y, at(level, x, y)))
            fx, fy = at(flow[..., 0], x, y), at(flow[..., 1], x, y)
            long = math.hypot(fx, fy)
            if long < .1 and n > 20:
                break
            dx, dy = fx / max(long, 1e-6), fy / max(long, 1e-6)
            shy = max(0, 13 - at(away, x, y)) / 13
            gx, gy = at(push[1], x, y), at(push[0], x, y)
            g = max(math.hypot(gx, gy), 1e-6)
            dx, dy = dx + gx / g * shy * 1.4, dy + gy / g * shy * 1.4
            long = max(math.hypot(dx, dy), 1e-6)
            x, y = x + dx / long * 8, y + dy / long * 8
            if any(math.hypot(x - b[0], y - b[1]) < b[2] * .35 for b in BASINS):
                line.append((x, y, at(level, x, y)))
                break
        if len(line) > 20:
            out.append(line)
    return out


def survey(layers):
    hot, high = window(layers)
    flow = current(hot)
    points, faces, rims = sheet(hot, high, flow)
    # (la distance à la rive, en chaque point)
    rim = points[points[:, 5] > 0][:, :2]
    seg = np.array([[*points[a][:2], *points[b][:2]] for a, b in rims])
    dx, dy = seg[:, 2] - seg[:, 0], seg[:, 3] - seg[:, 1]
    P = points[:, None, :2]
    t = np.clip(((P[..., 0] - seg[:, 0]) * dx + (P[..., 1] - seg[:, 1]) * dy) /
                np.maximum(dx * dx + dy * dy, 1e-9), 0, 1)
    d = np.hypot(P[..., 0] - seg[:, 0] - dx * t, P[..., 1] - seg[:, 1] - dy * t).min(1)
    d[points[:, 5] > 0] = 0
    away = np.zeros(hot.shape)
    for (x, y), one in zip(points[:, :2], d):
        if one > 0:
            away[int(round((y - BOX[1]) / CELL)), int(round((x - BOX[0]) / CELL))] = one
    return dict(points=points, faces=faces, away=d, shores=shores(points, rims),
                paths=paths(hot, high, flow, away))


def lights(found):
    """Sa lueur, la nuit, le long des rives : (x, y, couleur, force, rayon en cellules)"""
    return [(x, y, (255, 96, 28), .55, 3.4) for line in found["shores"]
            for x, y, _ in line[::3]]


def write_data(found, height, path_out=DATA):
    ox, oy = (BOX[0] + BOX[2]) // 2, (BOX[1] + BOX[3]) // 2
    num = lambda n, digits=1: "%g" % round(float(n), digits)
    flat = lambda rows: ", ".join(rows)
    rows = ["/* eslint-disable */",
            "// Écrit par tools/hub/forge_city.py (tools/hub/forge_lava.py)", "",
            "/** Son repère : (x, y) de la carte */",
            "export const LAVA = [%d, %d] as const;" % (ox, oy), "",
            "/** Ses points, six nombres chacun : x, y (de LAVA), z, courant x, y, loin de la rive */",
            "export const LAVA_POINTS: readonly number[] = ["]
    for (x, y, z, fx, fy, _), d in zip(found["points"], found["away"]):
        rows.append("  %s," % flat([num(x - ox), num(y - oy), num(z), num(fx, 2), num(fy, 2),
                                    num(d)]))
    rows += ["];", "/** Ses facettes, trois points chacune */",
             "export const LAVA_FACES: readonly number[] = ["]
    rows += ["  %s," % flat(map(str, f)) for f in found["faces"]]
    rows += ["];", "", "/** Ses rives, tous les %d px : x, y (carte), la lave, le dehors (x, y), le sol" % SHORE,
             " *  à %d px de là, 1 si la bordure de basalte y tient */" % FOOT,
             "export const LAVA_SHORES: readonly (readonly (readonly number[])[])[] = ["]
    clear = [*city.KEEP]
    for line in found["shores"]:
        out = bank(line, height)
        row = []
        for (x, y, z), (nx, ny) in zip(line, out):
            fx, fy = x + nx * FOOT, y + ny * FOOT
            keep = all(math.hypot(x - a, y - b) > 9 for a, b in clear) and all(
                float(city.nearest(city.path([(*p, 0) for p in q]), np.array([[fx]]),
                                   np.array([[fy]]))[0][0, 0]) > 8 for q in city.QUAYS)
            row.append("[%s]" % flat([num(x), num(y), num(z), num(nx, 2), num(ny, 2),
                                      num(max(height(fx, fy), z)), "%d" % keep]))
        rows.append("  [%s]," % flat(row))
    rows += ["];", "", "/** Le chemin des croûtes, tous les 24 px : x, y (carte), la lave */",
             "export const LAVA_PATHS: readonly (readonly (readonly [number, number, number])[])[] = ["]
    rows += ["  [%s]," % flat("[%s]" % flat(map(num, p)) for p in line) for line in found["paths"]]
    rows += ["];", ""]
    with open(path_out, "w") as f:
        f.write("\n".join(rows))
