"""
Le Grand Prix Riviera (id `riviera`), quatrième course de la Coupe Prestige : un quai et un
éperon rocheux gagnés sur la baie au nord de Retro City, la montée en ville, l'épingle du
palace, la corniche en viaduc, la galerie de l'éperon, le grand saut au-dessus de l'entrée
du port, la chicane du môle, l'épingle du port (docs/nuit/circuit-riviera/).

Contrairement aux autres circuits, il se pose SUR L'ÎLE EXPORTÉE, zone par zone : le
générateur et l'île publiée ont divergé, un export complet changerait toute la ville. Il lit
l'île de base (`--base`, celle de `main` par défaut, tirée de git) et n'écrit que sa zone :
relief, drapeaux, biomes et rivage des régions touchées, décors, rues (streets.json),
circulation (traffic.json), island.json (site, tablier), races.json, features.json,
shore.png. Toujours reparti de la base : le relancer ne cumule rien.

La piste est UN tablier (decks.py : `riviera-circuit`), de la réception du saut à son
tremplin ; le reste (dalle du quai, palace, tribunes, port, galerie) est construit par le
jeu : src/app/engine/hub/riviera/.

    .venv/bin/python tools/hub/riviera.py            # pose le circuit
    .venv/bin/python tools/hub/riviera.py --check    # le contrôle seul
    (puis far_terrain.py, horizon.py, painted_map.py)
"""

import io
import json
import math
import os
import subprocess
import sys
import tarfile
import tempfile

import numpy as np
from scipy import ndimage
from scipy.interpolate import splev, splprep
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.abspath(os.path.join(HERE, "../.."))
OUT = os.path.join(ROOT, "src/assets/hub/island1")
#: L'île de base : le dernier commit de main sans le circuit
BASE = "3174c2f4"

ID, NAME, DECK = "riviera", "Grand Prix Riviera", "riviera-circuit"
#: Son aléatoire : SEED de l'île (1987) + 41000
SEED = 1987 + 41000
CELL = 16
HALF, RIM = 40.0, 8.0
SITE = (3240, 11300)
START = (3185.0, 11300.0)
QUAY_Z = 7.0
#: La piste au-dessus du sol qu'on lui prépare
LIFT = 1.5
#: Le terre-plein du quai rentré sous sa dalle, au bord de l'eau (px)
INSET = 14.0

#: L'axe : x, y, hauteur, depuis la ligne de départ
AXIS = [
    (3185, 11300, 8.5), (3155, 11080, 8.5), (3132, 10900, 8.5), (3130, 10760, 8.5),
    (3205, 10650, 8.5), (3350, 10612, 9.5), (3510, 10640, 13), (3660, 10600, 21),
    (3790, 10555, 29), (3882, 10534, 33), (3932, 10450, 36), (3884, 10358, 39.5),
    (3800, 10335, 45), (3690, 10330, 51), (3540, 10370, 58), (3390, 10330, 64),
    (3230, 10290, 70), (3060, 10310, 75), (2900, 10350, 79), (2770, 10440, 82),
    (2690, 10580, 85), (2655, 10720, 88), (2650, 10830, 92), (2650, 10910, 104),
    (2650, 11000, 25), (2650, 11160, 20), (2650, 11350, 12.5), (2672, 11455, 9.5),
    (2680, 11530, 8.5), (2656, 11610, 8.5), (2672, 11690, 8.5), (2752, 11765, 8.5),
    (2850, 11785, 8.5), (2960, 11770, 8.5), (3020, 11690, 8.5), (3030, 11600, 8.5),
    (3090, 11520, 8.5), (3170, 11450, 8.5)]
LIP, CATCH = 23, 24

QUAY = [(3060, 10560), (3250, 10560), (3310, 10860), (3400, 11300), (3400, 11600),
        (3300, 11860), (2800, 11900), (2640, 11800), (2555, 11600), (2570, 11000),
        (2740, 11000), (2760, 11250), (2770, 11480), (2760, 11600), (2820, 11690),
        (2900, 11690), (2950, 11600), (3010, 11480), (3075, 11200), (3045, 10900)]
CAPE = [(3080, 10230), (3010, 10560), (2880, 10640), (2800, 10800), (2740, 10900),
        (2570, 10900), (2560, 10700), (2600, 10520), (2680, 10340), (2850, 10250)]
#: L'entrée du paddock : la rambarde de droite ouverte (y de la ligne droite)
PADDOCK = (10960, 11030)

WATER, WADE, ROAD = 0x10, 0x0C, 0x20
#: La grille qu'on retouche (points) : x0, y0, x1, y1
ZONE = (2300 // 16, 10000 // 16, 4160 // 16, 12080 // 16)


# ---- L'île de base, lue et écrite ----

def base_dir(ref=BASE):
    """L'île de base, tirée de git dans un dossier à part (gardé d'une fois à l'autre)"""
    where = os.path.join(tempfile.gettempdir(), "riviera-base-" + ref)
    done = os.path.join(where, "src/assets/hub/island1/island.json")
    if not os.path.exists(done):
        raw = subprocess.run(["git", "archive", ref, "src/assets/hub/island1"], cwd=ROOT,
                             capture_output=True, check=True).stdout
        tarfile.open(fileobj=io.BytesIO(raw)).extractall(where)
    return os.path.dirname(done)


def read(base):
    info = json.load(open(os.path.join(base, "island.json")))
    n = info["region"]
    shape = (info["rows"] + 1, info["cols"] + 1)
    layers = [np.zeros(shape, t) for t in (np.int16, np.uint8, np.uint8, np.int8)]
    props = {}
    for ry in range(info["regionRows"]):
        for rx in range(info["regionCols"]):
            raw = open(os.path.join(base, "r%d-%d.bin" % (rx, ry)), "rb").read()
            at = np.s_[ry * n:ry * n + n + 1, rx * n:rx * n + n + 1]
            m, k = (n + 1) ** 2, 0
            for layer in layers:
                size = m * layer.itemsize
                layer[at] = np.frombuffer(raw[k:k + size], layer.dtype).reshape(
                    n + 1, n + 1)
                k += size
            props[rx, ry] = json.load(open(os.path.join(
                base, "r%d-%d.props.json" % (rx, ry))))
    return info, layers, props


def dump(path, data, **more):
    with open(path, "w") as f:
        json.dump(data, f, separators=(",", ":"), **more)


def write(info, layers, props, out):
    n = info["region"]
    for ry in range(info["regionRows"]):
        for rx in range(info["regionCols"]):
            raw = b"".join(layer[ry * n:ry * n + n + 1, rx * n:rx * n + n + 1].tobytes()
                           for layer in layers)
            path = os.path.join(out, "r%d-%d.bin" % (rx, ry))
            if open(path, "rb").read() != raw:
                open(path, "wb").write(raw)
            path = os.path.join(out, "r%d-%d.props.json" % (rx, ry))
            if json.load(open(path)) != props[rx, ry]:
                dump(path, props[rx, ry])
    dump(os.path.join(out, "island.json"), info, ensure_ascii=False)


# ---- L'axe ----

def along(xy):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(np.asarray(xy, float), axis=0).T))]


def axis_points():
    """L'axe lissé, un tour depuis le départ : xy (tous les 4 px), hauteur, où sont le
    tremplin et la réception (px le long)"""
    p = np.array(AXIS + AXIS[:1], float)
    tck, u = splprep(p[:, :2].T, s=0, per=1)
    fine = np.array(splev(np.linspace(0, 1, 8001), tck)).T
    s = along(fine)
    knots = np.interp(u, np.linspace(0, 1, 8001), s)
    at = np.linspace(0, s[-1], int(s[-1] / 4) + 1)
    xy = np.stack([np.interp(at, s, fine[:, 0]), np.interp(at, s, fine[:, 1])], 1)
    return xy, at, knots, p[:, 2]


def deck_spec():
    """Le tablier, de la réception au tremplin en passant par la ligne de départ"""
    xy, s, knots, z = axis_points()
    total = s[-1]
    lip, catch = knots[LIP], knots[CATCH]
    dist = np.arange(0, total - (catch - lip), 4.0)
    where = (catch + dist) % total
    line = np.stack([np.interp(where, s, xy[:, 0]), np.interp(where, s, xy[:, 1])], 1)
    end = [np.interp(lip, s, xy[:, 0]), np.interp(lip, s, xy[:, 1])]
    line = np.vstack([line, end])
    # (la réception et le tremplin bien droits)
    line[along(line) < 100, 0] = 2650.0
    line[along(line) > along(line)[-1] - 90, 0] = 2650.0
    profile = sorted(((k - catch) % total, v) for i, (k, v) in enumerate(
        zip(knots[:-1], z[:-1])))
    length = along(line)[-1]
    profile = [(min(d, length), v) for d, v in profile]
    start = (0 - catch) % total
    a, b = ((start + START[1] - y) for y in PADDOCK)
    return {"id": DECK, "style": "stone", "half": HALF, "rim": RIM,
            "line": [tuple(p) for p in line], "profile": profile, "ease": 60.0,
            "lip": "end", "catch": "start", "land": DECK,
            "open": [(min(a, b), max(a, b), "right")]}, start


# ---- Le relief ----

def signed(polygon, X, Y):
    """La distance au contour (px), positive dedans"""
    X, Y = np.asarray(X, float), np.asarray(Y, float)
    p = np.asarray(polygon, float)
    q = np.roll(p, -1, axis=0)
    far = np.full(X.shape, 1e9)
    inside = np.zeros(X.shape, bool)
    for (ax, ay), (bx, by) in zip(p, q):
        dx, dy = bx - ax, by - ay
        t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        far = np.minimum(far, np.hypot(X - ax - t * dx, Y - ay - t * dy))
        if ay != by:
            cut = ((ay > Y) != (by > Y)) & (X < (bx - ax) * (Y - ay) / (by - ay) + ax)
            inside ^= cut
    return np.where(inside, far, -far)


def smooth(points, turns=2):
    p = np.asarray(points, float)
    for _ in range(turns):
        q = np.roll(p, -1, axis=0)
        p = np.stack([.75 * p + .25 * q, .25 * p + .75 * q], 1).reshape(-1, 2)
    return p


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def near_deck(line, X, Y):
    """À chaque point : sa distance à l'axe, la hauteur de la piste au plus près, le rang"""
    d, k = cKDTree(line[:, :2]).query(np.stack([X.ravel(), Y.ravel()], 1))
    return d.reshape(X.shape), line[k, 2].reshape(X.shape), k.reshape(X.shape)


def relief(info, layers, line):
    height, flags, biome, shore = layers
    x0, y0, x1, y1 = ZONE
    at = np.s_[y0:y1, x0:x1]
    X, Y = np.meshgrid(np.arange(x0, x1) * CELL, np.arange(y0, y1) * CELL)
    h = height[at] * .1
    fl, bi, sh = flags[at].copy(), biome[at].copy(), shore[at].copy()
    names = [b["id"] for b in info["biomes"]]
    d, z, _ = near_deck(line, X.astype(float), Y.astype(float))
    noise = ndimage.gaussian_filter(
        np.random.default_rng(SEED).normal(size=X.shape), 1.3) * 4

    # L'éperon : une falaise, un plateau au niveau de la piste, une bosse au-dessus de la
    # galerie du côté de la terre
    cape = signed(smooth(CAPE), X, Y)
    on = cape > 0
    edge = step(0, 52, cape)
    crown = 26 * step(56, 120, d) * step(20, 90, cape) * (X > 2660) * (Y < 10640)
    rock = edge * (z - LIFT) + crown + noise * 5 * step(60, 90, d) * edge
    rock = np.where(d < 54, z - LIFT, np.minimum(rock, z + 40))
    rock = np.where(cape < 30, np.minimum(rock, 4 + cape * 3.2), rock)
    h = np.where(on, np.maximum(h, rock), h)
    # (un sol de plage : la roche prendrait la météo de la montagne, et sa neige)
    bi[on] = names.index("beach")

    # Le quai et le môle : plats, au ras de la dalle
    # (rentré sous la dalle, INSET : ses murs finissent le bord, hub-riviera.ts)
    quay = signed(QUAY, X, Y)
    sea = ndimage.distance_transform_edt((fl & WATER) == 0) * CELL < 60
    quay = np.where(sea & (d > 54), quay - INSET, quay)
    flat = quay > 0
    h = np.where(flat, QUAY_Z - .3, h)
    bi[flat] = names.index("city")
    # (les terres voisines le rejoignent en pente douce)
    land = (fl & WATER) == 0
    ramp = 1 - step(0, 80, -quay)
    h = np.where(land & ~flat & ~on, h + (QUAY_Z - .3 - h) * ramp, h)
    # La rampe de la réception : le môle monte sous la piste
    ground = flat & (Y < 11330)
    h = np.where(ground & (X < 2745), np.maximum(
        h, (z - LIFT) * (1 - step(30, 46, d)) + h * step(30, 46, d)), h)

    # La montée : la rue refaite sous la piste, raccordée aux trottoirs
    fresh = flat | on
    climb = ~fresh & land & (z - h < 9) & (z < 50)
    share = 1 - step(56, 108, d)
    h = np.where(climb, h + (z - LIFT - h) * share, h)
    h = np.where(~on & (d < 58) & (h > z - LIFT), z - LIFT, h)

    # (les flaques prises entre le quai et la ville : comblées)
    label, count = ndimage.label(((fl & WATER) != 0) & ~fresh)
    for k in range(1, count + 1):
        pool = label == k
        if pool.sum() < 60 and (quay[pool] > -160).any():
            fresh |= pool
            h[pool] = QUAY_Z - .3
            bi[pool] = names.index("city")
    fl[fresh] &= 0xFF ^ (WATER | WADE)
    # (le ponceau de la route du port : son bras de mer est comblé, une rue comme une autre)
    fl[(np.abs(X - 3400) < 60) & (np.abs(Y - 11460) < 130)] &= 0xFF ^ 0x40
    # Le rivage : le contour même, au pixel
    line_ = np.maximum(quay, cape)
    v = np.clip(-line_ * 4, -127, 127)
    wet = (fl & WATER) != 0
    v = np.where(fresh, np.minimum(v, -20), v)
    close = (np.abs(line_) < 90) | fresh
    mixed = np.where(wet, np.maximum(np.minimum(v, sh), 4), np.minimum(v, -4))
    sh = np.where(close & (fresh | wet), mixed, sh).astype(np.int8)
    height[at] = np.round(h * 10).astype(np.int16)
    flags[at], biome[at], shore[at] = fl, bi, sh
    print("relief : %d points gagnés sur la mer" % int((fresh & ((layers[1][at] & 16) == 0)).sum()))


def shore_image(base, out, layers):
    """shore.png : la distance au rivage, refaite dans la zone seulement"""
    from PIL import Image
    image = np.array(Image.open(os.path.join(base, "shore.png")))
    pad = 40
    x0, y0, x1, y1 = ZONE
    X0, Y0 = (x0 - pad) // 2 * 2, (y0 - pad) // 2 * 2
    flags = layers[1][Y0:y1 + pad, X0:x1 + pad]
    water = (flags & WATER) != 0
    d = np.where(water, ndimage.distance_transform_edt(water) - .5,
                 .5 - ndimage.distance_transform_edt(~water))
    value = np.clip(np.round(128 + 4 * d), 0, 255).astype(np.uint8)[::2, ::2]
    a, b = np.s_[y0 // 2:y1 // 2], np.s_[x0 // 2:x1 // 2]
    part = value[(y0 - Y0) // 2:, (x0 - X0) // 2:][:y1 // 2 - y0 // 2, :x1 // 2 - x0 // 2]
    if image.ndim == 3:
        image[a, b, 0] = part
        image[a, b, 1] = np.where(part <= 128, 0, image[a, b, 1])
    else:
        image[a, b] = part
    Image.fromarray(image).save(os.path.join(out, "shore.png"))


# ---- La ville autour ----

#: Ce qui s'en va sous la piste ou trop près (px depuis l'axe), par type
BUILDINGS = {"homeprop", "shopprop", "villeprop", "cityprop", "tourplace", "rooftower",
             "roofprop", "tower", "block", "warehouse"}
NEVER = {"foam", "birds", "fish", "hintstele"}


def clear(info, props, line):
    """Les décors du port d'avant, ceux que la piste ou le quai recouvre, s'en vont"""
    types = info["propTypes"]
    quay, cape = np.array(QUAY, float), smooth(CAPE)
    gone = {}
    for key, listed in props.items():
        kept = []
        for p in listed:
            name, x, y = types[p[0]], p[1], p[2]
            if not (2300 < x < 4160 and 10000 < y < 12080):
                kept.append(p)
                continue
            d, z, _ = near_deck(line, np.array([[float(x)]]), np.array([[float(y)]]))
            d = float(d[0, 0])
            over = max(float(signed(c, np.array([[x]]), np.array([[y]]))[0, 0])
                       for c in (quay, cape))
            room = 82 if name in BUILDINGS else 66
            old_port = name == "bridgestone" and math.hypot(x - 3415, y - 11414) < 40 \
                or name in ("portcrane", "pier") and x < 3500
            palace = 3575 < x < 3865 and 10370 < y < 10525
            if d < room or over > -14 or old_port or palace:
                gone[name] = gone.get(name, 0) + 1
            else:
                kept.append(p)
        props[key] = kept
    print("décors retirés :", dict(sorted(gone.items(), key=lambda g: -g[1])))


LOT = 150.0


def dress(info, props, layers, line):
    """La ville refaite autour : aux îlots vidés, des immeubles clairs là où ils tiennent
    encore, sinon un jardin de palmiers ; les façades du quartier rhabillées ; une
    promenade plantée le long du quai et du môle. Renvoie les îlots en jardin"""
    from boost_pads import height_at
    from city_life import (HOMES, LOOSE, MODULE, ROAD_CLEAR, SLOTS, UNIT, facing,
                           road_points)
    types = info["propTypes"]
    kind = {n: types.index(n) for n in ("homeprop", "palm", "flowers", "hedge",
                                        "streetprop", "lamppost", "bush")}
    built = {types.index(n) for n in BUILDINGS if n in types}
    loose = {types.index(n) for n in LOOSE if n in types}
    h, flags = layers[0] * .1, layers[1]
    tree = cKDTree(line[:, :2])
    avenues = cKDTree(road_points(info["roads"]))
    rng = np.random.default_rng(SEED + 1)
    n = info["region"] * CELL
    quay, cape = np.array(QUAY, float), smooth(CAPE)
    before = [p for listed in props.values() for p in listed
              if 2300 < p[1] < 4300 and 9900 < p[2] < 12200]
    solid = [p for p in before if p[0] in built]
    small = cKDTree([(p[1], p[2]) for p in before if p[0] not in loose])
    new = []

    def room(x, y):
        return float(tree.query([x, y])[0])

    def add(name, x, y, scale, rot=0, *variant):
        x, y = int(round(x)), int(round(y))
        if flags[int(round(y / CELL)), int(round(x / CELL))] & (
                WATER | 0x40 | (0 if name == "lamppost" else ROAD)):
            return
        new.append([kind[name], x, y, int(scale), int(rot) % 360, *variant])
        props[x // n, y // n].append(new[-1])

    # Les façades : crème et balcons à moins de 420 px de la piste
    faces = {HOMES[k] for k in ("loft", "cat", "walkup", "midrise", "office")}
    changed = 0
    for p in before:
        if p[0] == kind["homeprop"] and p[5] in faces and room(p[1], p[2]) < 420 and \
                rng.random() < .72:
            p[5] = HOMES["hauss"] if rng.random() < .6 else HOMES["balcony"]
            changed += 1

    gardens, homes, parks = set(), 0, 0
    old = json.load(open(os.path.join(base_dir(), "streets.json")))
    lots = set()
    for c in old["courts"]:
        ring = np.reshape(c["r"][0], (-1, 2)) / old["unit"]
        x, y = ring.mean(0)
        if 2900 < x < 4160 and 10050 < y < 12000:
            lots.add((int(x // LOT), int(y // LOT)))
    for a, b in sorted(lots):
        cx, cy = (a + .5) * LOT, (b + .5) * LOT
        if room(cx, cy) > 230 or signed(quay, cx, cy) > -30 or signed(cape, cx, cy) > -30:
            continue
        here = [p for p in solid if p[1] // LOT == a and p[2] // LOT == b]
        if len(here) >= 2:
            continue
        placed = len(here)
        palace = 3560 < cx < 3880 and 10360 < cy < 10540
        for sx, sy, front in SLOTS:
            x, y = cx + sx * UNIT, cy + sy * UNIT
            wide = [(u * MODULE[0] * UNIT, v * MODULE[1] * UNIT) if front[0] == 0 else
                    (v * MODULE[1] * UNIT, u * MODULE[0] * UNIT)
                    for u in (-1, 0, 1) for v in (-1, 0, 1)]
            spots = [(x + dx, y + dy) for dx, dy in wide]
            grounds = [height_at(h, CELL, *q) for q in spots]
            if palace or min(room(*q) for q in spots) < 62 or np.ptp(grounds) > 4 or \
                    any(math.hypot(p[1] - x, p[2] - y) < 46 for p in here) or \
                    small.query([x, y])[0] < 24 or \
                    avenues.query([x, y])[0] < ROAD_CLEAR + 4 or \
                    max(signed(quay, *q) for q in spots) > -10:
                continue
            add("homeprop", x, y, 100, facing(*front),
                HOMES["hauss"] if rng.random() < .55 else HOMES["balcony"])
            placed += 1
            homes += 1
        if placed or palace:
            continue
        # (un jardin : quatre palmiers, des massifs, deux bancs)
        gardens.add((a, b))
        parks += 1
        for u, v in ((-36, -36), (36, -36), (36, 36), (-36, 36), (0, 0)):
            x, y = cx + u + rng.uniform(-5, 5), cy + v + rng.uniform(-5, 5)
            if room(x, y) > 66:
                add("palm", x, y, rng.uniform(88, 118), rng.uniform(0, 360))
        for _ in range(9):
            x, y = cx + rng.uniform(-44, 44), cy + rng.uniform(-44, 44)
            if room(x, y) > 56:
                add("flowers" if rng.random() < .65 else "bush", x, y,
                    rng.uniform(80, 120), rng.uniform(0, 360))
        for side in (-1, 1):
            if room(cx + side * 20, cy) > 58:
                add("streetprop", cx + side * 20, cy, 100, 90 * side, 1)

    # La promenade : palmiers et réverbères au bord du quai, dehors et le long du bassin
    s = along(np.vstack([quay, quay[:1]]))
    ring = np.vstack([quay, quay[:1]])
    for k, at in enumerate(np.arange(20, s[-1], 62)):
        x, y = (float(np.interp(at, s, ring[:, c])) for c in (0, 1))
        q = min(((x + 20 * math.cos(t), y + 20 * math.sin(t)) for t in np.arange(0, 6.3, .2)),
                key=lambda o: -float(signed(quay, *o)))
        x, y = q
        west_gate = x < 2760 and y < 11060
        if room(x, y) < 60 or west_gate or (3215 < x < 3305 and 11020 < y < 11460) or \
                y < 10700 or small.query([x, y])[0] < 16:
            continue
        if k % 3 == 1:
            add("lamppost", x, y, 100, 0)
        else:
            add("palm", x, y, rng.uniform(92, 116), rng.uniform(0, 360))
    print("ville : %d façades rhabillées, %d immeubles, %d jardins, %d décors posés" % (
        changed, homes, parks, len(new)))
    return gardens


def glow(info, base, out, props, line, low):
    """La nuit : la lumière des lanternes sur la chaussée, sur le quai et sous les
    réverbères posés, ajoutée à la carte des lueurs (glow.png, en tuiles)"""
    from PIL import Image
    from neon_rooftop import splash_light
    tiles = info["glow"]["tiles"]
    k, g, ac = tiles["size"] // CELL, tiles["gutter"], tiles["across"]
    side = k + 2 * g
    atlas = np.asarray(Image.open(os.path.join(base, "glow.png")).convert("RGB"))
    H, W = tiles["rows"] * k, tiles["columns"] * k
    full = np.zeros((H, W, 3), np.uint8)
    for i, t in enumerate(tiles["index"]):
        if t:
            y, x = i // tiles["columns"] * k, i % tiles["columns"] * k
            v, u = t // ac * side + g, t % ac * side + g
            full[y:y + k, x:x + k] = atlas[v:v + k, u:u + k]
    warm = (255, 214, 150)
    d = along(line[:, :2])
    # (une nappe continue le long de la piste, au viaduc aussi : la nuit reste lisible)
    spots = [(float(np.interp(at, d, line[:, 0])), float(np.interp(at, d, line[:, 1])),
              warm, .5 if low[int(np.searchsorted(d, at))] else .42, 2.3)
             for at in np.arange(16, d[-1], 32)]
    post = info["propTypes"].index("lamppost")
    spots += [(p[1], p[2], warm, .7, 1.8) for listed in props.values() for p in listed
              if p[0] == post and signed(QUAY, p[1], p[2]) > 0]
    light, (i, j, w, h) = splash_light(spots, CELL, 1.6, .55, 5)
    now = (full[j:j + h, i:i + w] / 255.) ** 2.2
    lit = 1 - (1 - now) * (1 - light)
    full[j:j + h, i:i + w] = np.where(light > 1e-4, np.round(lit ** (1 / 2.2) * 255),
                                      full[j:j + h, i:i + w])
    pad = np.pad(full, ((g, g), (g, g), (0, 0)))
    cells = [(y, x) for y in range(tiles["rows"]) for x in range(tiles["columns"])
             if pad[y * k:y * k + side, x * k:x * k + side].any()]
    ac = math.ceil(math.sqrt(len(cells) + 1))
    atlas = np.zeros((math.ceil((len(cells) + 1) / ac) * side, ac * side, 3), np.uint8)
    index = [0] * len(tiles["index"])
    for t, (y, x) in enumerate(cells, 1):
        v, u = t // ac * side, t % ac * side
        atlas[v:v + side, u:u + side] = pad[y * k:y * k + side, x * k:x * k + side]
        index[y * tiles["columns"] + x] = t
    Image.fromarray(atlas).save(os.path.join(out, "glow.png"), optimize=True)
    tiles["across"], tiles["index"] = ac, index


def asphalt(info, base, out, layers):
    """La rue peinte jusqu'au quai et à l'éperon : là où la mer était, le sol peint de la
    ville (decals-N.png) n'avait rien"""
    from PIL import Image
    pages = {}
    count = 0
    near_sea = ndimage.binary_dilation((layers[1] & WATER) != 0, iterations=4)
    for d in info["decals"]:
        x0, y0, size = d["x"], d["y"], d["size"]
        if x0 > 3700 or x0 + size < 2950 or y0 > 11950 or y0 + size < 10250:
            continue
        n = d["page"]
        name = info["decalPages"][n]["image"]
        if n not in pages:
            pages[n] = np.array(Image.open(os.path.join(base, name)))
        u, v, w, h = d["rect"]
        part = pages[n][v:v + h, u:u + w]
        X, Y = np.meshgrid(x0 + (np.arange(w) + .5) * size / w,
                           y0 + (np.arange(h) + .5) * size / h)
        box = (X > 2950) & (X < 3700) & (Y > 10250) & (Y < 11950)
        if not box.any():
            continue
        solid = part[box & (part[..., 3] > 250)][:, :3]
        colours, many = np.unique(solid // 4, axis=0, return_counts=True)
        tone = colours[many.argmax()] * 4 + 2
        side = np.maximum(signed(QUAY, X, Y), signed(smooth(CAPE), X, Y))
        # (jamais au ras de l'eau : une rue s'arrête avant)
        wet = near_sea[np.round(Y / CELL).astype(int), np.round(X / CELL).astype(int)]
        bare = box & (side > -130) & (side < 30) & (part[..., 3] < 250) & (wet == 0)
        # (l'enrobé brun de l'ancien ponceau : refait comme la rue)
        rgb = part[..., :3].astype(int)
        brown = (np.abs(X - 3405) < 60) & (np.abs(Y - 11320) < 340) & (wet == 0) & \
            (rgb[..., 0] >= rgb[..., 2] - 4) & (rgb[..., 0] < 150) & \
            (rgb[..., 1] - rgb[..., 0] < 12)
        part[..., :3][brown] = [72, 75, 82]
        a = part[..., 3:4][bare] / 255.
        part[..., :3][bare] = np.round(part[..., :3][bare] * a + tone * (1 - a))
        part[..., 3][bare] = 255
        count += int(bare.sum())
        print("sol peint : page %d, ton %s, %d texels" % (n, tone.tolist(), int(bare.sum())))
        Image.fromarray(pages[n]).save(os.path.join(out, name), optimize=True)


def corridor(line, reach, low=None):
    """Un champ (px, négatif dedans) : à moins de `reach` de l'axe, là où la piste est à
    moins de `low` px du sol (None : partout)"""
    pts = line if low is None else line[low]
    tree = cKDTree(pts[:, :2])
    return lambda x, y: tree.query(np.stack([np.ravel(x), np.ravel(y)], 1))[0] - reach


def spliced(ring, olds, near):
    """Un contour retaillé, remis sur l'ancien partout où la piste ne le coupe pas (`near` :
    ce qui est près de la coupe) : le retracé, au pas de sa grille, l'abîmerait ailleurs"""
    far = ~near(ring[:, 0], ring[:, 1])
    # (chaque ancien contour au pas de 2 px, le rang de l'arête de chaque point : une
    # reprise au milieu d'une arête ne revient pas à son coin)
    trees = []
    for o in olds:
        loop = np.vstack([o, o[:1]])
        at = along(loop)
        t = np.arange(0, at[-1], 2.0)
        dense = np.column_stack([np.interp(t, at, loop[:, c]) for c in (0, 1)])
        trees.append((o, cKDTree(dense), t, at[:-1]))
    if far.all():
        return min(trees, key=lambda t: t[1].query(ring)[0].mean())[0]
    out, n = [], len(ring)
    first = int(np.argmin(far))
    ring, far = np.roll(ring, -first, axis=0), np.roll(far, -first)
    k = 0
    while k < n:
        if not far[k]:
            out.append(ring[k:k + 1])
            k += 1
            continue
        e = k
        while e + 1 < n and far[e + 1]:
            e += 1
        o, tree, t, at = min(trees, key=lambda t: t[1].query(ring[k:e + 1])[0].mean())
        a, b = (t[int(tree.query(ring[m])[1])] for m in (k, e))
        corners = o[(at > a) & (at < b)] if a <= b else np.vstack([o[at > a], o[at < b]])
        chain = np.vstack([ring[k:k + 1], corners, ring[e:e + 1]])
        # (une pointe d'un ou deux points : l'aller, jamais le tour entier)
        size = np.hypot(*np.diff(ring[k:e + 1], axis=0).T).sum() if e > k else 0
        out.append(chain if along(chain)[-1] < 1.3 * size + 40 else ring[k:e + 1])
        k = e + 1
    return np.vstack(out)


#: Le trottoir au bout des rues que le circuit ferme (px) ; la place laissée aux voitures
WALK, LANE, AVENUE = 16.0, 21.0, 36.0


def closing(info, layers, line, low, roads):
    """Le trottoir qui ferme les rues le long du circuit et du quai : une fonction de
    (X, Y), vraie là où paver"""
    rim = corridor(line, HALF + RIM + 3, low)
    lanes = [np.column_stack([np.interp(t, s, p[:, k]) for k in (0, 1)])
             for r in roads for p in [np.reshape(r["p"], (-1, 2))] for s in [along(p)]
             for t in [np.arange(0, s[-1] + 4, 4)]]
    cars = cKDTree(np.vstack(lanes))
    from city_life import road_points
    avenues = cKDTree(road_points(info["roads"]))
    names = [b["id"] for b in info["biomes"]]
    city = layers[2] == names.index("city")
    shut = ~city | ((layers[1] & (WATER | ROAD | 0x40)) != 0)

    def walk(X, Y):
        side = rim(X, Y).reshape(X.shape)
        quay = -signed(QUAY, X, Y)
        band = ((side > 0) & (side < WALK) & (quay > 0)) | ((quay > 0) & (quay < WALK))
        out = np.zeros(X.shape, bool)
        if not band.any():
            return out
        x, y = X[band], Y[band]
        free = cars.query(np.stack([x, y], 1))[0] > LANE
        free &= avenues.query(np.stack([x, y], 1))[0] > AVENUE
        free &= ~shut[np.round(y / CELL).astype(int), np.round(x / CELL).astype(int)]
        out[band] = free
        return out
    walk.shut = shut
    return walk


def streets(base, out, line, low, gardens, walk):
    """Les trottoirs, les lignes, les bateaux coupés au bord de la piste et du quai"""
    from city_sidewalks import LEAST, STEP, TOLERANCE, polygons, raster
    data = json.load(open(os.path.join(base, "streets.json")))
    unit = data["unit"]
    cut = corridor(line, HALF + RIM + 3, low)
    x0, y0, x1, y1 = 2300, 10000, 4160, 12080

    def removed(x, y):
        X, Y = np.asarray(x, float), np.asarray(y, float)
        quay = np.maximum(signed(QUAY, X, Y), signed(smooth(CAPE), X, Y))
        palace = np.minimum(np.minimum(X - 3585, 3855 - X), np.minimum(Y - 10378, 10518 - Y))
        return np.maximum(np.maximum(-cut(X, Y).reshape(X.shape), quay + 2), palace)

    def merge(entries, kept):
        """Les blocs que la piste touche et les trottoirs qui ferment les rues, réunis"""
        rings = [[np.reshape(r, (-1, 2)) / unit for r in e["r"]] for e in entries]
        lo = np.floor(np.minimum(np.min([r[0].min(0) for r in rings], 0), [x0, y0])) - 8
        hi = np.ceil(np.maximum(np.max([r[0].max(0) for r in rings], 0), [x1, y1])) + 8
        nx, ny = (np.ceil((hi - lo) / STEP)).astype(int) + 1
        X, Y = np.meshgrid(lo[0] + np.arange(nx) * STEP, lo[1] + np.arange(ny) * STEP)
        mask = raster(rings, lo[0], lo[1], STEP, nx, ny)
        added = np.zeros(mask.shape, bool)
        a, b = ((np.array([[x0, y0], [x1, y1]]) - lo) / STEP).astype(int)
        part = np.s_[a[1]:b[1], a[0]:b[0]]
        added[part] = walk(X[part], Y[part])
        # (un bout de rue trop étroit pour un kart : pavé aussi)
        near = ndimage.distance_transform_edt(~added) * STEP < 60
        street = ~(mask | added)
        core = ndimage.distance_transform_edt(street) * STEP > 9
        wide = ndimage.distance_transform_edt(~core) * STEP <= 10
        zone = np.zeros(mask.shape, bool)
        zone[part] = True
        gone = removed(X, Y)
        added |= street & near & ~wide & zone & (gone <= 0) & open_land(X, Y)
        added &= ~mask
        whole = mask | added
        # (pas de fente entre un trottoir posé et le bloc d'à côté)
        whole |= ndimage.binary_closing(whole, iterations=3) & \
            (ndimage.distance_transform_edt(~added) * STEP < 9)
        field = (ndimage.distance_transform_edt(~whole) -
                 ndimage.distance_transform_edt(whole)) * STEP
        # (les raccords arrondis)
        close = ndimage.distance_transform_edt(~added) * STEP < 9
        field = np.where(close, ndimage.gaussian_filter(field, 2.5), field)
        field = np.maximum(field, gone)
        reach = ndimage.distance_transform_edt((gone <= 0) & ~added) * STEP
        olds = [r for e in rings for r in e]
        for poly in polygons(field, lo[0], lo[1], STEP, TOLERANCE, LEAST):
            new = {"s": 0, "r": [], "c": []}
            for ring in poly:
                ring = spliced(np.asarray(ring, float), olds, lambda x, y: ndimage.
                               map_coordinates(reach, [(y - lo[1]) / STEP,
                                                       (x - lo[0]) / STEP], order=0,
                                               mode="nearest") < 10)
                p = np.round(ring * unit).astype(int)
                p = p[np.any(p != np.roll(p, 1, axis=0), axis=1)]
                if len(p) >= 3:
                    new["r"].append(p.ravel().tolist())
                    new["c"].append("1" * len(p))
            if new["r"]:
                kept.append(new)
        print("rues fermées par un trottoir : %d px²" % (added.sum() * STEP * STEP))

    def open_land(X, Y):
        """Hors du quai, ni dans l'eau ni sur une route de l'île"""
        j, i = np.round(Y / CELL).astype(int), np.round(X / CELL).astype(int)
        return (signed(QUAY, X, Y) < 0) & ~walk.shut[j, i]

    def redo(entries, edges):
        kept, touched = [], []
        for e in entries:
            ring = np.reshape(e["r"][0], (-1, 2)) / unit
            lo, hi = ring.min(0), ring.max(0)
            if hi[0] < x0 or lo[0] > x1 or hi[1] < y0 or lo[1] > y1:
                kept.append(e)
                continue
            gx = np.arange(lo[0], hi[0] + 4, 4)
            gy = np.arange(lo[1], hi[1] + 4, 4)
            X, Y = np.meshgrid(gx, gy)
            near = edges and e["s"] == 0 and walk(X, Y).any()
            (touched if near or (removed(X, Y) > 0).any() else kept).append(e)
        if edges:
            merge([e for e in touched if e["s"] == 0], kept)
            touched = [e for e in touched if e["s"] != 0]
        for e in touched:
            rings = [np.reshape(r, (-1, 2)) / unit for r in e["r"]]
            lo, hi = rings[0].min(0) - 8, rings[0].max(0) + 8
            nx, ny = (np.ceil((hi - lo) / STEP)).astype(int) + 1
            mask = raster([rings], lo[0], lo[1], STEP, nx, ny)
            X, Y = np.meshgrid(lo[0] + np.arange(nx) * STEP, lo[1] + np.arange(ny) * STEP)
            field = (ndimage.distance_transform_edt(~mask) -
                     ndimage.distance_transform_edt(mask)) * STEP
            gone = removed(X, Y)
            field = np.maximum(field, gone)
            reach = ndimage.distance_transform_edt(gone <= 0) * STEP
            for poly in polygons(field, lo[0], lo[1], STEP, TOLERANCE, LEAST):
                new = {"s": e["s"], "r": []}
                flags = []
                for ring in poly:
                    ring = spliced(np.asarray(ring, float), rings, lambda x, y: ndimage.
                                   map_coordinates(reach, [(y - lo[1]) / STEP,
                                                           (x - lo[0]) / STEP], order=0,
                                                   mode="nearest") < 10)
                    p = np.round(ring * unit).astype(int)
                    p = p[np.any(p != np.roll(p, 1, axis=0), axis=1)]
                    if len(p) < 3:
                        continue
                    new["r"].append(p.ravel().tolist())
                    flags.append("1" * len(p))
                if not new["r"]:
                    continue
                if edges:
                    new["c"] = flags
                elif e.get("g"):
                    new["g"] = 1
                kept.append(new)
        print("trottoirs : %d repris sur %d" % (len(touched), len(entries)))
        return kept

    def free(items, col=0, margin=4.0):
        xy = np.array([i[col:col + 2] for i in items], float)
        bad = removed(xy[:, 0], xy[:, 1]) > -margin
        return [i for i, b in zip(items, bad) if not b]

    old = {id(e) for e in data["blocks"]}
    data["blocks"] = redo(data["blocks"], True)
    data["courts"] = redo(data["courts"], False)
    for c in data["courts"]:
        x, y = (np.reshape(c["r"][0], (-1, 2)) / unit).mean(0)
        if (int(x // LOT), int(y // LOT)) in gardens:
            c["g"] = 1
    # (une ligne sous un trottoir posé, un bout compris)
    def under(m):
        a = math.radians(m[2])
        t = np.linspace(-.5, .5, 5) * m[3]
        return walk(m[0] + np.cos(a) * t, m[1] + np.sin(a) * t).any() or \
            walk(m[0] + np.sin(a) * t, m[1] + np.cos(a) * t).any()
    data["marks"] = [m for m in data["marks"] if not (
        x0 < m[0] < x1 and y0 < m[1] < y1 and under(m))]
    # (une ligne au ras d'un bord repris)
    from contours import contains
    fresh = [[np.reshape(r, (-1, 2)) / unit for r in e["r"]] for e in data["blocks"]
             if id(e) not in old]
    data["marks"] = [m for m in data["marks"] if not any(
        contains(e[0], m[0], m[1]) and not any(contains(o, m[0], m[1]) for o in e[1:])
        for e in fresh)]
    data["marks"], data["drops"] = free(data["marks"]), free(data["drops"])
    # (plus de bateau là où la rue est fermée)
    xy = np.array([d[:2] for d in data["drops"]], float)
    data["drops"] = [d for d, w in zip(data["drops"], walk(xy[:, 0], xy[:, 1])) if not w]
    dump(os.path.join(out, "streets.json"), data)


def traffic(base, out, line, height):
    """Les voies que la piste coupe sans la place de passer dessous s'en vont, puis celles
    qui ne mènent plus nulle part"""
    from boost_pads import height_at
    data = json.load(open(os.path.join(base, "traffic.json")))
    h = height * .1
    tree = cKDTree(line[:, :2])
    quay = np.array(QUAY, float)

    def closed(road):
        p = np.reshape(road["p"], (-1, 2))
        s = along(p)
        t = np.arange(0, s[-1] + 6, 6)
        x, y = np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])
        d, k = tree.query(np.stack([x, y], 1))
        gap = line[k, 2] - np.array([height_at(h, CELL, a, b) for a, b in zip(x, y)])
        palace = (x > 3580) & (x < 3860) & (y > 10375) & (y < 10520)
        return bool(((d < 70) & (gap < 26)).any() or palace.any() or
                    (signed(quay, x, y) > -10).any())

    before = data["roads"]
    roads = [r for r in before if not closed(r)]
    gone = {n for r in before if r not in roads for n in (r["a"], r["b"])}
    while True:
        degree = {}
        for r in roads:
            for n in (r["a"], r["b"]):
                degree[n] = degree.get(n, 0) + 1
        ends = [r for r in roads if any(n in gone and degree[n] < 2 for n in (r["a"], r["b"]))]
        if not ends:
            break
        gone |= {n for r in ends for n in (r["a"], r["b"])}
        roads = [r for r in roads if r not in ends]
    data["roads"] = roads
    print("circulation : %d tronçons sur %d fermés" % (len(before) - len(roads), len(before)))
    dump(os.path.join(out, "traffic.json"), data)
    return roads


def columns(info, layers, line, out):
    """Les piles de la ville sur deux colonnes, jamais sur une chaussée : la rue passe
    entre elles (IslandDeck.columns)"""
    from boost_pads import height_at
    from city_sidewalks import raster
    from decks import PIER_MIN, _frame, ground_under
    deck = next(d for d in info["decks"] if d["id"] == DECK)
    pts = np.asarray(deck["line"], float)
    s = along(pts)
    h = layers[0] * .1
    _, normal = _frame(pts[:, :2])
    x0, y0, step_ = 2900.0, 10150.0, 2.0
    data = json.load(open(os.path.join(out, "streets.json")))
    rings = [[np.reshape(r, (-1, 2)) / data["unit"] for r in e["r"]] for e in data["blocks"]]
    rings = [r for r in rings if r[0][:, 0].max() > x0 and r[0][:, 0].min() < 4100 and
             r[0][:, 1].max() > y0 and r[0][:, 1].min() < 10900]
    paved = raster(rings, x0, y0, step_, 600, 375)
    inside_ = ndimage.distance_transform_edt(paved) * step_

    def clear_by(p):
        j, i = int(round((p[1] - y0) / step_)), int(round((p[0] - x0) / step_))
        return inside_[j, i] if 0 <= j < 375 and 0 <= i < 600 else 99.0

    high, _, _ = ground_under(pts[:, :2], HALF, h, CELL)
    town = (pts[:, 0] > 3040) & (pts[:, 2] - high >= PIER_MIN)
    kept = [p for p in deck["piers"] if p[0] <= 3040]
    first = len(kept)
    k = 0
    while k < len(s):
        if not town[k]:
            k += 1
            continue
        end = k
        while end + 1 < len(s) and town[end + 1]:
            end += 1
        # (chaque pile possible, son défaut ; puis la meilleure suite, 60 à 140 px)
        spots = [(s[k], 0.0, None)]
        for at in np.arange(s[k] + 20, s[end] - 16, 4.0):
            p = np.array([np.interp(at, s, pts[:, c]) for c in range(3)])
            w = normal[int(np.argmin(np.abs(s - at)))]
            feet, cost = [], 0.0
            for side in (1, -1):
                options = []
                for off in np.arange(18, 47, 2.0):
                    f = p[:2] + w * side * off
                    short = max(0.0, 8 - clear_by(f))
                    options.append((short * 40 + abs(off - 32) / 8, tuple(f)))
                best = min(options)
                cost += best[0]
                feet.append(best[1])
            spots.append((at, cost, (p, feet)))
        spots.append((s[end], 0.0, None))
        best = [(0.0, -1)] + [(math.inf, -1)] * (len(spots) - 1)
        for b in range(1, len(spots)):
            for a in range(b):
                gap = spots[b][0] - spots[a][0]
                # (le bout du côté de l'éperon : une pile tout près)
                if gap > (146 if spots[b][2] or pts[end, 0] > 3100 else 70) or \
                        gap < 56 and spots[b][2] and spots[a][2]:
                    continue
                total = best[a][0] + spots[b][1] + ((gap - 100) / 30) ** 2
                if total < best[b][0]:
                    best[b] = (total, a)
        b = best[-1][1]
        while b > 0:
            p, feet = spots[b][2]
            kept.append([round(float(v), 1) for v in (*p, *(v for f in feet for v in (
                *f, height_at(h, CELL, *f))))])
            if min(clear_by(f) for f in feet) < 5:
                print("pile sur une chaussée en (%d, %d)" % tuple(p[:2]))
            b = best[b][1]
        k = end + 1
    deck["piers"] = kept
    deck["columns"] = list(range(first, len(kept)))
    print("piles : %d sur deux colonnes" % (len(kept) - first))


# ---- La course ----

MUSIC, MUSIC_VOLUME = "assets/m4a/pixel-speedster.m4a", 0.5
LINE_STEP = 6.0
EDGE, DECK_INSIDE, BEND, BEND_NEAR = 22.0, 10.0, 500.0, 60.0
MARGIN, PAST, EASE_LINE = 6.0, 10.0, 1.5
#: Les points de passage (px depuis le départ) ; les rangées de boîtes
MARKS = (520, 1000, 1470, 1950, 2480, 2950, 3560, 4060, 4480)
ROWS, BOXES, SPACING = (360, 1180, 2060, 3010, 4150), 4, 12.0
#: starting-grid.ts : GRID_ROW_SPACING, GRID_COLUMN_OFFSET, GRID_HALF_WIDTH
GRID_FIRST, GRID_ROW, GRID_COLUMN, GRID_HALF = 14.0, 20.0, 10.0, 22.0
DOME = [(3440, 10725), (3700, 10700), (3860, 10640), (3995, 10540), (3995, 10360),
        (3900, 10230), (3500, 10200), (3080, 10140), (2780, 10150), (2540, 10260),
        (2400, 10500), (2380, 11640), (2560, 11890), (2780, 11960), (3320, 11910),
        (3420, 11620), (3420, 11280), (3330, 10820), (3340, 10740)]


def race(info, start):
    """L'entrée de races.json (la ligne : gorge_race.py racing_offsets, K1999)"""
    from gorge_race import SPACINGS, _cross, _curvature, racing_offsets
    deck = next(d for d in info["decks"] if d["id"] == DECK)
    pts = np.asarray(deck["line"], float)
    s = along(pts)
    gap = float(np.hypot(*(pts[0, :2] - pts[-1, :2])))
    total = s[-1] + gap
    begin = float(np.interp(0, [0], [0])) + s[int(np.argmin(np.hypot(
        pts[:, 0] - START[0], pts[:, 1] - START[1])))]
    ring = np.vstack([pts, pts[:1]])
    ring_s = np.r_[s, total]
    n = int(round(total / LINE_STEP / SPACINGS[0])) * SPACINGS[0]
    at = (np.arange(n) + .5) * total / n
    where = (begin + at) % total
    centre = np.stack([np.interp(where, ring_s, ring[:, k]) for k in (0, 1)], 1)
    way = np.roll(centre, -1, axis=0) - np.roll(centre, 1, axis=0)
    way /= np.hypot(*way.T)[:, None]
    normal = np.stack([-way[:, 1], way[:, 0]], 1)
    limit = np.full(n, HALF - EDGE + 4)
    bend = _curvature(np.roll(centre, 4, axis=0), centre, np.roll(centre, -4, axis=0))
    turn = np.where(np.abs(bend) > 1 / BEND, np.sign(bend), 0)
    for j in range(1, int(round(BEND_NEAR / (total / n))) + 1):
        for moved in (np.roll(turn, j), np.roll(turn, -j)):
            turn = np.where((turn == 0) & (np.abs(bend) <= 1 / BEND), moved, turn)
    low, high = -limit, limit.copy()
    high = np.where(turn < 0, np.minimum(high, -0.0), high)
    low = np.where(turn > 0, np.maximum(low, 0.0), low)
    # (le saut : l'élan, le vol et la réception bien au milieu)
    lip = (s[-1] - begin) % total
    fly = (at > lip - 150) & (at < lip + gap + 190)
    low, high = np.where(fly, -3.0, low), np.where(fly, 3.0, high)
    high = np.maximum(high, low)
    for _ in range(2):
        for order in (range(1, 2 * n), range(2 * n - 1, 0, -1)):
            back = -1 if order.step == 1 else 1
            for j in order:
                i, o = j % n, (j + back) % n
                high[i] = max(low[i], min(high[i], high[o] + EASE_LINE))
                low[i] = min(high[i], max(low[i], low[o] - EASE_LINE))
    off = racing_offsets(centre, normal, low, high, np.zeros(2))
    line = centre + off[:, None] * normal
    loop = np.vstack([line, line[:1]])
    arc = along(loop)
    m = int(round(arc[-1] / LINE_STEP))
    t = np.arange(m) * arc[-1] / m
    line = np.stack([np.interp(t, arc, loop[:, k]) for k in (0, 1)], 1)
    at = np.interp(t, arc, np.r_[at, at[0] + total]) % total
    off = np.interp(t, arc, np.r_[off, off[:1]])
    # (le premier point juste après la ligne)
    first = int(np.argmin(at))
    line, at, off = (np.roll(v, -first, axis=0) for v in (line, at, off))
    where = (begin + at) % total
    z = np.interp(where, ring_s, ring[:, 2])
    middle = np.stack([np.interp(where, ring_s, ring[:, k]) for k in (0, 1)], 1)
    room = HALF - np.abs(off) - MARGIN

    def way_at(i):
        w = middle[(i + 1) % m] - middle[i - 1]
        return w / np.hypot(*w)

    def gate(p, w):
        side = np.array([-w[1], w[0]]) * (HALF + PAST)
        return [round(float(v), 1) for v in (*(p - side), *(p + side))]

    gates, marks, levels = [], [], []
    for share in MARKS:
        i = int(np.argmin(np.abs(at - share)))
        w = way_at(i)
        g = gate(middle[i] + w * LINE_STEP / 2, w)
        i = next(j for j in range(max(1, i - 6), m) if _cross(line[j - 1], line[j], g[:2], g[2:]))
        gates.append(g)
        marks.append(i)
        levels.append(round(float(z[i]), 1))
    w0 = way_at(0)
    gates.append(gate(np.array(START), w0))
    marks.append(0)
    levels.append(round(float(z[0]), 1))
    boxes, box_levels = [], []
    for share in ROWS:
        i = int(np.argmin(np.abs(at - share)))
        w = way_at(i)
        side = np.array([-w[1], w[0]])
        for b in range(BOXES):
            p = middle[i] + side * (b - (BOXES - 1) / 2) * SPACING * 1.3
            boxes.append([round(float(p[0]), 1), round(float(p[1]), 1)])
            box_levels.append(round(float(z[i]), 1))
    # (la grille du jeu, starting-grid.ts gridPlaces : droite, depuis la pole)
    pole = np.round(np.array(START) - w0 * GRID_FIRST, 1)
    turn = round(math.degrees(math.atan2(w0[0], w0[1])) % 360, 1)
    ahead = np.array([math.sin(math.radians(turn)), math.cos(math.radians(turn))])
    across = np.array([-ahead[1], ahead[0]])
    grid = []
    for k in range(8):
        back = k // 2 * GRID_ROW + k % 2 * GRID_COLUMN
        g = pole - ahead * back + across * GRID_HALF * (1 if k % 2 else -1)
        grid.append([round(float(g[0]), 1), round(float(g[1]), 1)])
    outline = [list(p) for p in DOME]
    xs, ys = [p[0] for p in outline], [p[1] for p in outline]
    print("course : %.0f px, écart à l'axe %.0f px au plus" % (arc[-1], np.abs(off).max()))
    return {
        "id": ID, "name": NAME,
        "start": {"x": round(float(pole[0]), 1), "y": round(float(pole[1]), 1),
                  "direction": turn},
        "grid": grid, "checkpoints": gates, "gates": gates, "levels": levels,
        "line": [round(float(v), 1) for v in line.ravel()],
        "clearance": [round(float(v), 1) for v in room],
        "heights": [round(float(v), 1) for v in z],
        "checkpointIndexes": marks, "boxes": boxes, "boxLevels": box_levels,
        "music": MUSIC, "musicVolume": MUSIC_VOLUME, "falls": "checkpoint",
        "dome": [v for p in outline for v in p],
        "box": [min(xs), min(ys), max(xs), max(ys)]}


# ---- Tout poser ----

def build(base, out):
    from decks import lay_decks
    info, layers, props = read(base)
    spec, start = deck_spec()
    from decks import sample
    xy, z, _, _ = sample(spec, layers[0] * .1, CELL)
    line = np.column_stack([xy, z])
    relief(info, layers, line)
    clear(info, props, line)
    flat = [p for listed in props.values() for p in listed]
    flat, laid = lay_decks(flat, info["propTypes"], layers[0] * .1, layers[1], CELL, SEED,
                           decks=[spec])
    left = {id(p) for p in flat}
    for key in props:
        props[key] = [p for p in props[key] if id(p) in left]
    laid[0]["finish"] = int(np.argmin(np.hypot(
        *(np.asarray(laid[0]["line"])[:, :2] - START).T)))
    info["decks"] = [d for d in info["decks"] if d["id"] != DECK] + laid
    site = {"id": ID, "name": NAME, "kind": "race", "x": SITE[0], "y": SITE[1], "h": QUAY_Z,
            "unsigned": True, "ownArch": True,
            # (son enseigne sur l'arche de départ, au-dessus de son soleil)
            "signAt": [3185, 11300, 96, -.14, -.99]}
    info["sites"] = [s for s in info["sites"] if s["id"] != ID] + [site]
    info["halls"] = info.get("halls", [])
    h = layers[0] * .1
    from boost_pads import height_at
    gap = line[:, 2] - np.array([height_at(h, CELL, x, y) for x, y in line[:, :2]])
    gardens = dress(info, props, layers, line)
    roads = traffic(base, out, line, layers[0])
    streets(base, out, line, gap < 26, gardens,
            closing(info, layers, line, gap < 26, roads))
    columns(info, layers, line, out)
    asphalt(info, base, out, layers)
    glow(info, base, out, props, line, gap < 26)
    write(info, layers, props, out)
    shore_image(base, out, layers)
    races = json.load(open(os.path.join(base, "races.json")))
    races["circuits"] = [c for c in races["circuits"] if c["id"] != ID] + [race(info, start)]
    dump(os.path.join(out, "races.json"), races, ensure_ascii=False)
    marks = json.load(open(os.path.join(base, "landmarks.json")))
    there = {(p[0], p[1], p[2]) for listed in props.values() for p in listed}
    dump(os.path.join(out, "landmarks.json"), [
        m for m in marks if not (2300 < m[1] < 4160 and 10000 < m[2] < 12080) or
        tuple(m[:3]) in there])


def check(out=OUT):
    """Le contrôle : le tablier (decks.py), rien sur la piste, la course à jour"""
    from decks import deck_faults
    info, layers, props = read(out)
    flat = [p for listed in props.values() for p in listed]
    deck = [d for d in info["decks"] if d["id"] == DECK]
    faults = deck_faults(deck, layers[0] * .1, layers[1], flat, info["propTypes"], CELL)
    races = json.load(open(os.path.join(out, "races.json")))["circuits"]
    if not any(c["id"] == ID for c in races):
        faults.append("riviera : pas de course dans races.json")
    for c in races:
        for x, y in c["grid"] if c["id"] == ID else ():
            line = np.asarray(deck[0]["line"], float)
            d = float(np.hypot(line[:, 0] - x, line[:, 1] - y).min())
            if d > HALF - 8:
                faults.append("riviera : une place de la grille à %d px de l'axe" % d)
    # (la piste tout entière, ses parapets compris, dans le dôme)
    for c in races:
        if c["id"] == ID:
            line = np.asarray(deck[0]["line"], float)
            near = signed(np.reshape(c["dome"], (-1, 2)), line[:, 0], line[:, 1])
            if near.min() < HALF + RIM:
                k = int(near.argmin())
                faults.append("riviera : la piste à %d px du dôme en (%d, %d)" % (
                    near[k], line[k, 0], line[k, 1]))
    return faults


def check_race(base=OUT):
    """Le même contrôle, comme ceux des autres courses (circuit_races.py check)"""
    return check(base), ""


if __name__ == "__main__":
    if "--check" not in sys.argv:
        build(base_dir(), OUT)
    problems = check()
    print("\n".join(problems) or "OK")
    sys.exit(bool(problems))
