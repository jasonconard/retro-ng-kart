"""
Le MASSIF de la Mine de cristaux (crystal_mine.py) : la montagne rocheuse au-dessus de
la caverne et le plafond de la caverne, à la place du plafond plat fait de dalles
toutes pareilles (demande du joueur, 2026-12-22 : « une montagne rocheuse avec des
falaises », « un plafond naturel constitué de divers éboulis et de cristaux »).

La carte des hauteurs n'a qu'une hauteur par point : le terrain fait les FLANCS de la
montagne (`flank` : des corniches et des falaises, un pied irrégulier), deux modèles
d'un seul tenant (`mineprop`, hub-props.ts MINE, une instance chacun au milieu de la
caverne) font le reste, sur la même grille de points décalés au hasard :
- le SOMMET (`summit` : des pics, des arêtes, des falaises en gradins), qui sort de la
  corniche du terrain tout autour, son bord enfoui dessous ;
- la VOÛTE (`vault` : de grandes ondulations, des blocs coincés, des masses qui pendent
  près des parois et des piliers), son bord enfoui dans les parois ; au-dessus de la
  piste elle laisse au moins ROOM px. Des rochers et des cristaux y sont accrochés.

Les points sont écrits pour le moteur dans src/app/engine/hub/hub-mine-massif.data.ts
(`write`, par l'export de l'île).
"""

import json
import math
import os

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "..", "src", "app", "engine", "hub",
                    "hub-mine-massif.data.ts")
SEED = 1987 + 10050

#: Le côté de la caverne, la largeur de ses parois (px : crystal_mine.py BOX, WALL)
SIDE = 1200.0
WALL = 32.0
#: Le haut de l'ombre de la caverne (island.json `caves`) : la voûte reste dessous, la
#: corniche du terrain et le sommet au-dessus (px)
DARK = 306.0
VAULT_MAX = DARK - 8.0
LEDGE = 326.0
#: Le bord des modèles, enfoui dans le terrain (px au-delà de la caverne)
EDGE = 76.0
#: La grille des modèles : ses cases par côté, le décalage de ses points (part de case)
CELLS = 44
JITTER = 0.32
#: Le vide laissé sous la voûte au-dessus de la piste (px), et jusqu'où à côté
ROOM = 78.0
ROOM_NEAR = 70.0
#: Le flanc : la corniche (jusqu'où, px), le pied (au plus près, au plus loin)
RIM = (84.0, 170.0)
FOOT = (178.0, 330.0)
#: L'entrée au sud (crystal_mine.py DOOR_U) et le pied du flanc devant elle (px)
DOOR_U = 200.0
DOOR_FOOT = 226.0
#: Les pics (u, v, hauteur px, pente) : le grand au nord-ouest, une crête vers l'est,
#: deux épaules au sud
PEAKS = [(430, 400, 700, 0.95), (560, 270, 630, 1.0), (330, 560, 590, 0.9),
         (830, 330, 590, 0.9), (1010, 520, 530, 0.8), (640, 760, 540, 0.8),
         (880, 900, 580, 0.95), (300, 960, 480, 0.8), (1060, 1040, 470, 0.8)]


# ---- Le hasard : un bruit de valeurs lissé, le même partout ----

def _hash(i, j, seed):
    n = (np.asarray(i, np.int64) * 374761393 + np.asarray(j, np.int64) * 668265263 +
         int(seed) * 974634777) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff) / float(0xffffff)


def noise(U, V, size, seed):
    """Un bruit lisse (-1..1), ses bosses de `size` px"""
    x, y = np.asarray(U, float) / size, np.asarray(V, float) / size
    i, j = np.floor(x), np.floor(y)
    fx, fy = x - i, y - j
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = _hash(i, j, seed), _hash(i + 1, j, seed)
    c, d = _hash(i, j + 1, seed), _hash(i + 1, j + 1, seed)
    return 2 * ((a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy) - 1


def blocks(U, V, size, seed):
    """Des blocs (0..1) : à chaque point la valeur de la graine la plus proche, d'un
    seul tenant sur le bloc, cassée net entre deux blocs"""
    x, y = np.asarray(U, float) / size, np.asarray(V, float) / size
    i, j = np.floor(x), np.floor(y)
    best = np.full(x.shape, np.inf)
    value = np.zeros(x.shape)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            a, b = i + di, j + dj
            d = np.hypot(a + _hash(a, b, seed) - x, b + _hash(a, b, seed + 1) - y)
            near = d < best
            best = np.where(near, d, best)
            value = np.where(near, _hash(a, b, seed + 2), value)
    return value


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def terraces(z, step, flat):
    """z en gradins de `step` : plat sur `flat` de la marche, une falaise ensuite"""
    k = np.floor(z / step)
    t = z / step - k
    return step * (k + 0.22 * t + 0.78 * smooth((t - flat) / (1 - flat)))


def outside(U, V):
    """La distance (px) à la caverne (0 dedans)"""
    return np.hypot(np.maximum(np.maximum(-U, U - SIDE), 0),
                    np.maximum(np.maximum(-V, V - SIDE), 0))


# ---- Les flancs (le terrain) ----

def ledge(U, V):
    """La corniche du terrain tout autour du sommet (px)"""
    # (sa crête en dents : des épaules hautes, des brèches, jamais sous LEDGE)
    high = smooth(0.5 + 0.8 * noise(U, V, 260, SEED) + 0.35 * noise(U, V, 95, SEED + 3))
    return LEDGE + 110 * high + 22 * blocks(U, V, 90, SEED + 5)


def feet(U, V):
    """Le flanc à chaque point : (jusqu'où va la corniche, jusqu'où va le pied), px
    au-delà de la caverne"""
    # (les contreforts : 0 un creux, 1 un éperon ; la corniche les suit)
    spur = smooth(0.5 + 0.75 * noise(U, V, 230, SEED + 10) +
                  0.4 * noise(U, V, 110, SEED + 11))
    # (à l'entrée, le pied juste au portique)
    door = smooth((230 - np.abs(U - DOOR_U)) / 110) * (V > SIDE)
    foot = FOOT[0] + (FOOT[1] - FOOT[0]) * spur
    foot = foot + (DOOR_FOOT - foot) * door
    rim = RIM[0] + (RIM[1] - RIM[0]) * smooth(0.5 + 0.9 * noise(U, V, 200, SEED + 12)) \
        * (0.35 + 0.65 * spur)
    return np.minimum(rim, foot - 62), foot


def flank(U, V, ground):
    """La montagne au-delà des parois de la caverne (px) : la corniche, puis des
    falaises et des replats jusqu'au désert (`ground`) ; un pied irrégulier : des
    contreforts qui avancent jusqu'à FOOT px, des creux où la falaise tombe tout
    droit"""
    d = outside(U, V)
    rim, foot = feet(U, V)
    t = np.clip((d - rim) / (foot - rim), 0, 1)
    # (chaque pan de roche a ses propres marches : pas de courbes de niveau)
    pan = blocks(U, V, 105, SEED + 14)
    fall = (1 - t) ** 1.15 + 0.10 * noise(U, V, 75, SEED + 15) * smooth(t / 0.12) * \
        smooth((1 - t) / 0.12)
    shift = 0.33 * pan
    stepped = terraces(np.clip(fall, 0, 1) + shift, 1 / 3.0, 0.5) - \
        terraces(shift, 1 / 3.0, 0.5)
    down = np.clip(np.where(t < 1, stepped, 0), 0, 1)
    down = np.where(t <= 0, 1.0, down)
    # (le long du bord et du pied, sans marche)
    edge = smooth(t / 0.1) * smooth((1 - t) / 0.1)
    down = down * edge + np.clip(fall, 0, 1) * (1 - edge)
    return ground + (ledge(U, V) - ground) * down


# ---- Le sommet et la voûte (les modèles) ----

def summit(U, V):
    """Le dessus de la montagne au-dessus de la caverne (px)"""
    d = outside(U, V)
    inner = np.minimum(np.minimum(U, SIDE - U), np.minimum(V, SIDE - V))
    pu = U + 60 * noise(U, V, 190, SEED + 20) + 22 * noise(U, V, 70, SEED + 21)
    pv = V + 60 * noise(U, V, 190, SEED + 22) + 22 * noise(U, V, 70, SEED + 23)
    # (le corps de la montagne, bombé, ses ravins ; les pics par-dessus)
    body = ledge(U, V) + 14 + 130 * smooth((inner + 40) / 330.0)
    z = body - 60 * (1 - np.abs(noise(U, V, 230, SEED + 24))) ** 3 * \
        smooth((inner + 20) / 150)
    for a, b, high, slope in PEAKS:
        z = np.maximum(z, high - slope * np.hypot(pu - a, pv - b))
    z = z + 16 * noise(U, V, 80, SEED + 25)
    shift = 62 * blocks(U, V, 150, SEED + 26)
    z = z * 0.25 + (terraces(z + shift, 62, 0.5) - shift) * 0.75
    z = np.maximum(z, np.minimum(ledge(U, V), LEDGE + 60))
    # (le bord, enfoui sous la corniche du terrain)
    k = smooth((EDGE - d) / 26.0)
    return (ledge(U, V) - 26) * (1 - k) + z * k


def vault(U, V, track, pillars):
    """La voûte (px) : `track` les points de la piste (u, v, hauteur), `pillars` les
    piliers (u, v, rayon haut, rayon bas)"""
    from scipy.spatial import cKDTree
    inner = np.minimum(np.minimum(U, SIDE - U), np.minimum(V, SIDE - V))
    z = 276 + 34 * noise(U, V, 300, SEED + 30) + 7 * noise(U, V, 60, SEED + 31)
    # (les éboulis : des blocs coincés de deux tailles, chacun à sa hauteur)
    z = z - 52 * blocks(U, V, 165, SEED + 32) - 26 * blocks(U, V, 88, SEED + 36)
    # (des masses qui pendent : par endroits, plus bas près des parois)
    hang = np.maximum(0, noise(U, V, 170, SEED + 40) - 0.12) / 0.88
    z = z - 75 * hang
    z = z - 42 * smooth(1 - inner / 110)
    for a, b, top, foot in pillars:
        z = z - 46 * np.exp(-(np.hypot(U - a, V - b) / 52.0) ** 2)
    # (la piste : au moins ROOM px au-dessus d'elle, adouci à côté)
    tree = cKDTree(track[:, :2])
    pts = np.stack([np.ravel(U), np.ravel(V)], 1)
    low = np.full(len(pts), 0.0)
    for k, near in enumerate(tree.query_ball_point(pts, ROOM_NEAR + 60)):
        if near:
            q = track[near]
            r = np.hypot(q[:, 0] - pts[k, 0], q[:, 1] - pts[k, 1])
            low[k] = np.max(q[:, 2] + ROOM - 1.1 * np.maximum(0, r - ROOM_NEAR))
    z = np.maximum(z, low.reshape(np.shape(U)) + 8 * noise(U, V, 40, SEED + 41))
    return np.clip(z, 88, VAULT_MAX)


def grid():
    """Les points de la grille (u, v), décalés au hasard, le bord droit"""
    step = (SIDE + 2 * EDGE) / CELLS
    j, i = np.mgrid[0:CELLS + 1, 0:CELLS + 1]
    inside = (i > 0) & (i < CELLS) & (j > 0) & (j < CELLS)
    U = -EDGE + step * (i + inside * JITTER * (2 * _hash(i, j, SEED + 50) - 1))
    V = -EDGE + step * (j + inside * JITTER * (2 * _hash(i, j, SEED + 51) - 1))
    return U, V


def massif(track, pillars):
    """Les modèles : les points (u, v, sommet, voûte) de la grille, les rochers
    coincés [u, v, z, taille] et les cristaux [u, v, z, taille, teinte 0..2] de la
    voûte"""
    from scipy.spatial import cKDTree
    U, V = grid()
    top, low = summit(U, V), vault(U, V, track, pillars)
    rng = np.random.default_rng(SEED)
    tree = cKDTree(track[:, :2])

    def at(u, v):
        # (la voûte au point (u, v) : celle du point de la grille le plus proche)
        k = int(np.argmin(np.hypot(U - u, V - v)))
        return float(U.flat[k]), float(V.flat[k]), float(low.flat[k])

    def room(u, v, z):
        # (la place sous la voûte jusqu'à la piste, px)
        near = tree.query_ball_point((u, v), 80)
        return z - (float(track[near][:, 2].max()) if near else 8.0)
    stones, crystals, taken = [], [], []
    for _ in range(4000):
        u, v = rng.uniform(25, SIDE - 25, 2)
        u, v, z = at(u, v)
        gems = len(crystals) < 34
        if not gems and len(stones) >= 60:
            break
        apart = 78 if gems else 34
        if not (20 < u < SIDE - 20 and 20 < v < SIDE - 20) or \
                any(math.hypot(u - a, v - b) < apart for a, b in taken):
            continue
        space = room(u, v, z)
        if gems:
            size = min(rng.uniform(26, 62), (space - 60) * 0.8)
            if size < 18:
                continue
            crystals.append([u, v, z, size, int(rng.integers(0, 3))])
        else:
            size = min(rng.uniform(12, 30), (space - 58) * 0.7)
            if size < 9:
                continue
            stones.append([u, v, z, size])
        taken.append((u, v))
    return {"U": U, "V": V, "top": top, "low": low, "stones": stones,
            "crystals": crystals}


def write(m, path=DATA):
    """Les points pour le moteur (px autour du milieu de la caverne, x vers l'est, y
    vers le NORD comme les modèles ; les hauteurs au-dessus de la mer)"""
    half = SIDE / 2

    def rows(a):
        return ",\n".join("  \"%s\"" % " ".join(str(int(round(x))) for x in row)
                          for row in a)

    def pieces(items):
        return ",\n".join("  " + json.dumps(
            [int(round(p[0] - half)), int(round(half - p[1]))] +
            [int(round(x)) for x in p[2:]]) for p in items)
    text = """// Généré par tools/hub/mine_massif.py (l'export de l'île) : ne pas modifier à la main
/** Les cases par côté de la grille du massif de la Mine de cristaux */
export const MASSIF_CELLS = %d;
/** Par rangée (du nord au sud), les x, y (px, du milieu de la caverne) de ses points */
export const MASSIF_X = [
%s,
];
export const MASSIF_Y = [
%s,
];
/** Le dessus de la montagne, le dessous de la voûte (px au-dessus de la mer) */
export const MASSIF_TOP = [
%s,
];
export const MASSIF_LOW = [
%s,
];
/** Les rochers coincés dans la voûte : x, y, z, taille (px) */
export const MASSIF_STONES: readonly (readonly number[])[] = [
%s,
];
/** Les cristaux de la voûte : x, y, z, longueur (px), teinte (0..2) */
export const MASSIF_CRYSTALS: readonly (readonly number[])[] = [
%s,
];
""" % (CELLS, rows(m["U"] - half), rows(half - m["V"]), rows(m["top"]), rows(m["low"]),
       pieces(m["stones"]), pieces(m["crystals"]))
    if not os.path.exists(path) or open(path).read() != text:
        with open(path, "w") as out:
            out.write(text)
