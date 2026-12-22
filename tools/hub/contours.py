"""
Les contours d'un champ (une distance signée sur une grille : négative dedans) en
polygones : marching squares, lignes simplifiées, les trous rattachés à leur contour.
Une droite du champ reste une droite exacte (l'interpolation est linéaire).
"""

import numpy as np


def loops(field, x0, y0, step):
    """Les contours fermés du champ < 0 : [points (n, 2)], le dedans toujours du même
    côté (l'aire signée d'un contour extérieur et celle d'un trou de signes opposés)"""
    f = np.pad(np.where(field == 0, 1e-6, field), 1, constant_values=1.0)
    rows, cols = f.shape
    inside = f < 0
    a, b = inside[:-1, :-1], inside[:-1, 1:]
    c, d = inside[1:, 1:], inside[1:, :-1]
    code = a * 1 + b * 2 + c * 4 + d * 8
    jj, ii = np.nonzero((code > 0) & (code < 15))
    nxt = {}
    # (les arêtes d'une case : 0 haut, 1 droite, 2 bas, 3 gauche ; le dedans à droite)
    table = {1: [(3, 0)], 2: [(0, 1)], 3: [(3, 1)], 4: [(1, 2)], 6: [(0, 2)],
             7: [(3, 2)], 8: [(2, 3)], 9: [(2, 0)], 11: [(2, 1)], 12: [(1, 3)],
             13: [(1, 0)], 14: [(0, 3)]}

    def edge(j, i, e):
        # (la clé d'une arête : 2 × case + (0 horizontale, 1 verticale))
        if e == 0:
            return 2 * (j * cols + i)
        if e == 2:
            return 2 * ((j + 1) * cols + i)
        return 2 * (j * cols + i + (e == 1)) + 1

    for j, i, k in zip(jj.tolist(), ii.tolist(), code[jj, ii].tolist()):
        if k in (5, 10):
            mid = f[j, i] + f[j, i + 1] + f[j + 1, i] + f[j + 1, i + 1] < 0
            if k == 5:
                pairs = [(3, 2), (1, 0)] if mid else [(3, 0), (1, 2)]
            else:
                pairs = [(0, 3), (2, 1)] if mid else [(0, 1), (2, 3)]
        else:
            pairs = table[k]
        for p, q in pairs:
            nxt[edge(j, i, p)] = edge(j, i, q)
    out = []
    while nxt:
        start, at = nxt.popitem()
        keys = [start]
        while at != start:
            keys.append(at)
            at = nxt.pop(at)
        k = np.array(keys[::-1])
        vertical = k % 2 == 1
        j, i = np.divmod(k // 2, cols)
        f0 = f[j, i]
        f1 = np.where(vertical, f[np.minimum(j + 1, rows - 1), i],
                      f[j, np.minimum(i + 1, cols - 1)])
        t = f0 / (f0 - f1)
        px = i + np.where(vertical, 0, t) - 1
        py = j + np.where(vertical, t, 0) - 1
        out.append(np.stack([x0 + px * step, y0 + py * step], 1))
    return out


def area(p):
    q = np.roll(p, -1, axis=0)
    return float((p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]).sum() / 2)


def _open(p, tol):
    """Douglas-Peucker sur une ligne ouverte"""
    keep = np.zeros(len(p), bool)
    keep[[0, -1]] = True
    todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        d = p[b] - p[a]
        n = np.hypot(*d)
        q = p[a + 1:b] - p[a]
        off = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / n if n > 1e-9 else \
            np.hypot(q[:, 0], q[:, 1])
        k = int(np.argmax(off))
        if off[k] > tol:
            k += a + 1
            keep[k] = True
            todo += [(a, k), (k, b)]
    return p[keep]


def simplify(p, tol):
    """Un contour fermé simplifié (`tol` px d'écart au plus)"""
    if len(p) < 8:
        return p
    # (coupé en deux aux points les plus éloignés l'un de l'autre)
    a = int(np.argmin(p[:, 0] + p[:, 1]))
    p = np.roll(p, -a, axis=0)
    b = int(np.argmax(np.hypot(*(p - p[0]).T)))
    first, second = _open(p[:b + 1], tol), _open(np.vstack([p[b:], p[:1]]), tol)
    return np.vstack([first[:-1], second[:-1]])


def contains(ring, x, y):
    a, b = ring, np.roll(ring, -1, axis=0)
    cross = (a[:, 1] > y) != (b[:, 1] > y)
    p, q = a[cross], b[cross]
    at = p[:, 0] + (y - p[:, 1]) / (q[:, 1] - p[:, 1]) * (q[:, 0] - p[:, 0])
    return bool(np.count_nonzero(at > x) % 2)


def polygons(field, x0, y0, step, tol=0.12, least=0.0, least_hole=0.0):
    """Les polygones du champ < 0 : [[contour, trou, ...]] (points (n, 2) px), ceux de
    moins de `least` px² laissés, les trous de moins de `least_hole` px² bouchés, leurs
    contours tournant comme dessinés sur la carte
    (aire > 0 : y vers le sud), leurs trous à l'envers"""
    outs, holes = [], []
    for loop in loops(field, x0, y0, step):
        a = area(loop)
        if abs(a) < 1.0:
            continue
        ring = simplify(loop, tol)
        if len(ring) < 3:
            continue
        (outs if a > 0 else holes).append((abs(a), ring))
    outs = [o for o in outs if o[0] >= least]
    outs.sort(key=lambda o: o[0])
    boxes = [(r.min(0), r.max(0)) for _, r in outs]
    result = [[r] for _, r in outs]
    for a, hole in holes:
        if a < least_hole:
            continue
        x, y = hole[0]
        for n, (lo, hi) in enumerate(boxes):
            if outs[n][0] > a and lo[0] <= x <= hi[0] and lo[1] <= y <= hi[1] and \
                    contains(result[n][0], x, y):
                result[n].append(hole)
                break
    return result
