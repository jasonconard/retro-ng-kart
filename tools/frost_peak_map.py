"""Frost Peak: a mountain circuit in relief (a pro skier's run, for karts), Nintendo 64
style like Jungle Volcanique (low-poly ground, low-poly props).

The start is on a pass, up high. The run goes down fast along the ridge, then down a
face in tight banked hairpins (lacets), through a dense fir forest on a wide piste
dotted with lone firs to dodge, over moguls and a kicker, into a dark rock tunnel (its
lamps) and out on a hairpin at the edge of a cliff (a gorge and its torrent below: a
kart may fall in). From the bottom of the valley, a long straight gallery climbs back
to the pass inside the mountain, a moving walkway in its floor (the climb is short:
~70 % of the lap goes down).

Everything is drawn here (numpy, no service): the map (snow, groomed piste, rock, ice,
the gallery's belt; each low-poly face lit by the sun), the grounds (red: speed, 0 a
wall; green: the grip, `gripMap`: ice patches slippery, the snow off the piste a little),
a precise heightmap (red: grey level, green: 1/256), the sky, the tunnels' lamp sprite
and the JSON (props, shelters: the tunnels, their darkness and lamps, snowfall, the
gallery's belt, the snowballs rolling down the ridge and the forest).

usage: <python with numpy, scipy, pillow> tools/frost_peak_map.py [--preview out.png]
"""
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent / "src/assets"
CID = "frost-peak"

SIZE = 1408
#: The layout below is drawn on a 1600 px sketch, squeezed into the map (a shorter lap)
SQUEEZE = (260, 180, 0.78, 0.86)


def sq(x, y):
    """A sketch point on the map"""
    ox, oy, kx, ky = SQUEEZE
    return (round(ox + (x - ox) * kx, 1), round(oy + (y - oy) * ky, 1))

HALF = 40
CURB = 5
SHOULDER = 30
#: Low-poly ground: the faces' size (map pixels)
FACET = 16
#: World units for 127 grey levels
HEIGHT_SCALE = 360.0
#: The tunnels: their ceiling above the road, the rock walls' height beside it
CEILING = 26.0
TRENCH = 40.0
#: The hairpins' banking (height per pixel across, the outer side higher)
BANK = 0.12
#: The sun (as the props': from the south-west, high), world axes (y up = map north)
SUN = np.array([-0.45, -0.55, 0.7])
SUN = SUN / np.linalg.norm(SUN)
#: The torrent at the foot of the cliff (the engine's water: the karts fall in)
WATER = [(40, 104, 140), (58, 128, 162), (84, 156, 186)]
#: The gorge's floor (the torrent's height), the mist over it
GORGE_FLOOR = -34.0
MIST = (204, 216, 230)
#: The tunnels' cuttings fenced on top: an orange net along each side of a tunnel,
#: TUNNEL_NET px beyond the road's edge (on the rock over its wall: a kart up on the
#: mountain is stopped by a net it sees, never by the cutting's invisible brink); the
#: ground behind it (down to the vault) the only wall there
TUNNEL_NET = 30
#: ...none within this many px of a bank between two legs (its own nets there)
TUNNEL_NET_RIDGE = 8
#: ...its points this far apart at least (px: the centreline's samples every 18)
TUNNEL_NET_STEP = 6
#: A hollow behind the nets filled by a boulder (hollow_boulders): looked for this
#: many times (a boulder may leave a smaller one beside it)
HOLLOW_ROUNDS = 4
#: The turns at the tunnels' foot (the cliff's hairpin out of the rock tunnel, the bend
#: into the gallery at the valley's bottom): the snow beside them kept no higher than the
#: road within TURN_FLAT px of its edge (no bump hiding the turn nor driven over), then
#: rising TURN_BANK per px (a bank too steep to drive: a wall); the bend's arc before the
#: gallery (px)
TURN_FLAT = 40
TURN_BANK = 1.3
TURN_ARC = 420
#: Degrees the road turns over 6 samples at least for a chevron board
TURN_ANGLE = 8
#: Two stretches of the track this far apart along it (px) but at most LEGS_GAP px of
#: snow between their curbs: a wall along that strip's middle (ridge_band: LEGS_RIDGE
#: px each side of it, its outline smoothed), a low bank of packed snow RIDGE_BERM high,
#: its edge drawn, fenced all round by orange nets (ridge_nets: the kart stops at a net)
LEGS_ARC = 300
LEGS_GAP = 160
LEGS_RIDGE = 4
RIDGE_BERM = 4.0
#: px: the ground blended across the bank's seam (its two legs' slopes meeting there)
#: within RIDGE_SEAM px of it, blurred that much (RIDGE_SEAM_BLUR)
RIDGE_SEAM = 16
RIDGE_SEAM_BLUR = 12.0
#: px: its outline's corners rounded (a blur's radius)
RIDGE_ROUND = 2.5
#: px: its thin tips blunted to a disc this round
RIDGE_TIP = 3
#: Those nets: a loop round each bank RIDGE_NET_IN px inside its edge, its outline
#: simplified to RIDGE_NET_SIMPLE px, a post every RIDGE_NET_STEP px at most (closer
#: round its corners: no segment more than RIDGE_NET_SAG px off the rounded outline,
#: none shorter than RIDGE_NET_STUB px: one post on a thin bank's tip),
#: none round a bank's outline shorter than RIDGE_NET_MIN px
RIDGE_NET_IN = 1.0
RIDGE_NET_SIMPLE = 0.8
RIDGE_NET_STEP = 14
RIDGE_NET_SAG = 0.4
RIDGE_NET_STUB = 3.0
RIDGE_NET_MIN = 16
#: The engine's terrain: the heightmap read every TERRAIN_CELL px (its `terrainCell`),
#: bilinear between (src/app/engine/world/terrain.ts)
TERRAIN_CELL = 8
#: A net's feet (its `feet`: the height its posts and netting stand at, frost.ts
#: net): the ground along it every NET_FOOT_STEP px, smoothed over NET_FOOT_SMOOTH px
#: (its panels level with the ground, not up and down at every post); along the
#: cliff's brink the road's side's ground NET_FOOT_REACH px in (the ground past the
#: brink, in the engine's cells, already falling)
NET_FOOT_STEP = 2.0
NET_FOOT_SMOOTH = 12.0
NET_FOOT_REACH = 8.0
#: The cliff hairpin's apex checkpoint: its reach past the centreline (px), back over
#: the tongue between its legs
APEX_REACH = 80
#: The lacets' west hairpin (round the middle tongue): its checkpoint along its axis,
#: from in the tongue's tip (its rock, x 882 on) out over the snow past the outer edge
#: (map px). The step's line across the road there, slanted, stopped short of the tip:
#: a kart cutting round it in the snow went by its end, and drawn on past it (the
#: engine's sealed line) it reached over the leg before, validated there.
LACET_GATE = ((892, 502), (650, 500))
#: The lacets' east hairpin (round the lower tongue): the same, from in the tongue's tip
#: (x 1094 on) out past the outer edge (x 1196). Its step's line, slanted, ended on
#: the road of the leg before: drawn on past its end, it ran along that leg, an AI
#: hugging the tongue went by it (a checkpoint missed in 200cc)
LACET_EAST_GATE = ((1092, 645), (1218, 645))
#: That tongue's bank (its ridge, its nets) stops 60 px short of the tip: a boulder
#: there (x, y, scale; its foot a wall 16 px across) stops the line drawn on into the
#: tongue's snow, as the west tip's rock does (else a lap cut across the tip through it)
TIP_BOULDER = (1070, 645, 1.0)
#: A piste pole on the inner edge of a turn is left out when this many of the track's
#: samples run round it at its own distance (+ 6 px): at a hairpin's tip, cut by the
#: AIs' line (the east hairpin's: hit, wedged there in 150cc); 22 at most elsewhere
POLE_TIP_SAMPLES = 30
#: Snowballs rolling down (the engine's `snowball` traps, traps/trap.ts): from the
#: track's samples (its kind, how many samples into it), one every `period` ms give or
#: take `jitter`, shifted by `phase`; along the road at first, then down the relief
#: (down the ridge to the first hairpin, down the forest's wide piste to the moguls)
SNOWBALLS = [("fast", 14, 5200, 900, 2600), ("forest", 0, 4600, 800, 900)]
#: Grounds: speed (red) and grip (green) of the snow off the piste, of the ice
SNOW_SPEED, SNOW_GRIP = 190, 215
ICE_GRIP = 72
#: The gallery's moving walkway: it pushes the karts up the map by this share of their
#: top speed (a kart going its way much faster, one going down held back), its arrows
#: drawn running over it (world/belts.ts)
BELT_BOOST = 0.55

rng = random.Random(77)
nrng = np.random.default_rng(77)


# ---- Noise ----


def value_noise(cells, amplitude=1.0, seed=0):
    """Smooth noise over the map: `cells` random values per side, cubic in between"""
    g = np.random.default_rng(seed).random((cells + 3, cells + 3))
    big = ndimage.zoom(g, (SIZE + 3 * SIZE / cells) / (cells + 3), order=3)
    return (big[:SIZE, :SIZE] - 0.5) * 2 * amplitude


def chunky(seed, block=2):
    """Pixel noise in blocks (pixel art), 0..1"""
    cells = -(-SIZE // block)
    small = np.random.default_rng(seed).random((cells, cells))
    return np.kron(small, np.ones((block, block)))[:SIZE, :SIZE]


def smoothstep(v):
    v = np.clip(v, 0, 1)
    return v * v * (3 - 2 * v)


# ---- The track ----

#: (x, y, height, kind, half width), in lap order (clockwise: the pass in the north,
#: the hairpins in the east, the forest, the tunnel and the cliff in the south, the
#: gallery up the west side)
CONTROL = [
    # The pass (the start on it, going east)
    (330, 236, 190, "col", 42), (520, 196, 192, "col", 42), (760, 196, 192, "col", 42),
    (980, 214, 188, "col", 42),
    # Down the ridge, fast
    (1130, 240, 176, "fast", 40), (1270, 290, 162, "fast", 40),
    # The hairpins (lacets), banked
    (1350, 318, 155, "lacet", 40), (1410, 368, 150, "hairpin", 42),
    (1372, 436, 145, "hairpin", 42), (1270, 462, 140, "lacet", 40),
    (1120, 476, 130, "lacet", 40), (990, 488, 122, "lacet", 40),
    (906, 534, 116, "hairpin", 42), (936, 602, 111, "hairpin", 42),
    (1040, 628, 105, "lacet", 40), (1180, 636, 96, "lacet", 40),
    (1310, 652, 90, "lacet", 40), (1392, 708, 85, "hairpin", 42),
    (1356, 776, 80, "hairpin", 42), (1250, 806, 75, "lacet", 40),
    # The fir forest: a wide piste, lone firs on it
    (1110, 840, 70, "forest", 60), (980, 884, 66, "forest", 64),
    (820, 930, 61, "forest", 64), (660, 966, 57, "forest", 62),
    # Moguls, the kicker
    (540, 1000, 53, "bumps", 48), (476, 1056, 50, "bumps", 46),
    (466, 1120, 46, "kick", 44),
    # The rock tunnel (going down)
    (500, 1200, 40, "tunnel", 38), (580, 1262, 36, "tunnel", 38),
    (680, 1296, 32, "tunnel", 38),
    # The cliff hairpin (the gorge on its outer side)
    (800, 1318, 28, "cliff", 42), (900, 1352, 25, "cliff", 44),
    (948, 1414, 22, "cliff", 46), (900, 1468, 20, "cliff", 44),
    (790, 1476, 18, "cliff", 42),
    # The bottom of the valley
    (640, 1460, 14, "bottom", 42), (470, 1446, 10, "bottom", 42),
    (320, 1440, 7, "bottom", 42), (214, 1400, 7, "bottom", 40),
    # The gallery: straight up the west side, its moving walkway
    (172, 1300, 12, "gallery", 36), (170, 1000, 64, "gallery", 36),
    (170, 700, 122, "gallery", 36), (172, 420, 176, "gallery", 36),
    # Out on the pass
    (206, 316, 186, "col", 42),
]

CONTROL = [(*sq(x, y), h, kind, w) for x, y, h, kind, w in CONTROL]

TUNNELS = ("tunnel", "gallery")
#: The gallery's walkway (map rect: x, y, width, height)
BELT = (round(sq(170, 0)[0]) - 20, round(sq(0, 450)[1]), 40, round(820 * SQUEEZE[3]))
#: The cliff's gorge, its torrent (the karts fall in)
TORRENT = [(1900, 1180), (1600, 1250), (1420, 1290), (1250, 1330), (1110, 1380), (1056, 1440),
           (1030, 1510), (940, 1556), (800, 1570), (660, 1584), (560, 1600)]
TORRENT = [sq(x, y) for x, y in TORRENT]


def catmull(points, step=3.0):
    """Closed Catmull-Rom spline: samples (x, y), their control segment"""
    n = len(points)
    xy = []
    seg = []
    for i in range(n):
        p0, p1, p2, p3 = (np.array(points[(i + k) % n][:2], float) for k in (-1, 0, 1, 2))
        length = np.linalg.norm(p2 - p1)
        count = max(2, int(length / step))
        for k in range(count):
            t = k / count
            t2, t3 = t * t, t * t * t
            q = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                       + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
            xy.append(q)
            seg.append(i + t)
    return np.array(xy), np.array(seg)


def smooth(values, window):
    if window <= 1:
        return values
    kernel = np.ones(window) / window
    padded = np.concatenate([values[-window:], values, values[:window]])
    return np.convolve(padded, kernel, mode="same")[window:-window]


def polyline_distance(lines, xs, ys):
    """Distance of each point to the nearest of these polylines (dense samples)"""
    samples = []
    for line in lines:
        for (x0, y0), (x1, y1) in zip(line, line[1:]):
            n = max(1, int(math.hypot(x1 - x0, y1 - y0) / 3))
            for k in range(n + 1):
                samples.append((x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n))
    tree = cKDTree(samples)
    d, _ = tree.query(np.stack([xs.ravel(), ys.ravel()], axis=1))
    return d.reshape(xs.shape)


def track():
    """The samples along the track: positions, arc, heights, kinds, half widths, curvature"""
    xy, seg = catmull(CONTROL)
    n = len(xy)
    nc = len(CONTROL)
    kinds = np.array([CONTROL[int(s) % nc][3] for s in seg])
    arc = np.zeros(n)
    arc[1:] = np.cumsum(np.hypot(*(xy[1:] - xy[:-1]).T))
    total = arc[-1] + math.hypot(*(xy[0] - xy[-1]))
    # Heights and widths: linear along the arc between the control points, smoothed
    starts = [int(np.argmax(seg >= i)) for i in range(nc)]
    ctrl_arc = np.array([arc[i] for i in starts] + [total])
    ctrl_h = np.array([c[2] for c in CONTROL] + [CONTROL[0][2]], float)
    ctrl_w = np.array([c[4] for c in CONTROL] + [CONTROL[0][4]], float)
    hs = np.interp(arc, ctrl_arc, ctrl_h)
    half = np.interp(arc, ctrl_arc, ctrl_w)
    hs = smooth(smooth(hs, 41), 25)
    half = smooth(half, 31)
    # Moguls, then the kicker: a ramp up and a sharp drop (one big jump)
    kick = int(np.argmax(kinds == "kick"))
    s_kick = arc[kick] + 30
    bumps = (kinds == "bumps")
    s0 = arc[np.argmax(bumps)] + 20
    for i in range(n):
        s = arc[i]
        if s0 <= s < s_kick - 70:
            hs[i] += 2.4 * math.sin(math.pi * (s - s0) / 46) ** 2
        elif s_kick - 56 <= s < s_kick:
            hs[i] += 8 * ((s - s_kick + 56) / 56) ** 2
    # Curvature (its sign: which way the road turns) for the banking
    t = np.roll(xy, -4, axis=0) - np.roll(xy, 4, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
    t2 = np.roll(t, -6, axis=0)
    turn = t[:, 0] * t2[:, 1] - t[:, 1] * t2[:, 0]
    bank_w = smooth((kinds == "hairpin").astype(float), 31)
    bank = np.sign(turn) * bank_w
    tunnel_w = np.isin(kinds, TUNNELS).astype(float)
    return {"xy": xy, "arc": arc, "total": total, "hs": hs, "kinds": kinds,
            "half": half, "bank": bank, "tunnel": tunnel_w, "kick": kick, "s_kick": s_kick}


# ---- Terrain ----


def build():
    tr = track()
    ys, xs = np.mgrid[0:SIZE, 0:SIZE].astype(float)
    xy, arc, total, hs = tr["xy"], tr["arc"], tr["total"], tr["hs"]
    tree = cKDTree(xy)
    d, idx = tree.query(np.stack([xs.ravel(), ys.ravel()], axis=1))
    d = d.reshape(SIZE, SIZE)
    idx = idx.reshape(SIZE, SIZE)
    nxt = (idx + 1) % len(xy)
    tx = xy[nxt, 0] - xy[idx, 0]
    ty = xy[nxt, 1] - xy[idx, 1]
    tl = np.hypot(tx, ty) + 1e-9
    along = ((xs - xy[idx, 0]) * tx + (ys - xy[idx, 1]) * ty) / tl
    side = ((xs - xy[idx, 0]) * ty - (ys - xy[idx, 1]) * tx) / tl
    position = (arc[idx] + along) % total
    arc_ext = np.concatenate([arc - total, arc, arc + total])
    road_h = np.interp(position, arc_ext, np.concatenate([hs, hs, hs]))
    half = tr["half"][idx]
    kinds = tr["kinds"]
    kind = kinds[idx]
    # The hairpins banked: the outer side higher
    across = np.clip(side, -(half + CURB + 8), half + CURB + 8)
    road_h = road_h + BANK * across * tr["bank"][idx]

    # The mountain: the road's heights spread out (a smooth valley along it), rising
    # away from it, peaks inside the loop and all round
    spread = ndimage.gaussian_filter(road_h, 36)
    rise = smoothstep((d - half - 26) / 300)
    rugged = 1 + value_noise(7, 0.45, 1) + value_noise(18, 0.15, 2)
    peaks = np.zeros_like(xs)
    for (px, py), (rx, ry), amp in [((560, 620), (150, 180), 70), ((1200, 1120), (160, 140), 70),
                                    ((900, 40), (300, 80), 60)]:
        px, py = sq(px, py)
        peaks += amp * np.exp(-(((xs - px) / rx) ** 2 + ((ys - py) / ry) ** 2))
    terrain = spread + rise * (115 * rugged) + peaks * smoothstep((d - half - 20) / 120)
    terrain += value_noise(40, 2.5, 3) * smoothstep((d - half - 10) / 40)

    # The gorge: the torrent at its foot (the cliff's outer side drops into it)
    gorge_d = polyline_distance([TORRENT], xs, ys)
    water = gorge_d < 20
    floor = GORGE_FLOOR
    terrain = np.minimum(terrain, floor + np.clip(gorge_d - 20, 0, None) * 0.9)
    terrain = np.where(water, floor, terrain)

    # The road, its shoulders blending into the ground
    edge = half + CURB
    blend = smoothstep((d - edge) / SHOULDER)
    ground = road_h * (1 - blend) + terrain * blend
    # The turns at the tunnels' foot: clear and walled (TURN_FLAT)
    turn = turn_zone(tr, kind, position, side)
    bank = road_h + np.clip(d - edge - TURN_FLAT, 0, None) * TURN_BANK
    ground = np.where(turn & (d > edge), np.minimum(ground, bank), ground)
    # The cliff: a sheer drop right past the road's outer side
    cliff = (kind == "cliff")
    # (the hairpin turns right: its outer side is on the left, side > 0)
    outer = side > 0
    drop = cliff & outer & (d > edge + 3) & (d < edge + 50)
    ground = np.where(drop, np.minimum(ground, np.maximum(floor + 6, road_h - 30 - (d - edge - 3) * 1.5)),
                      ground)
    ground = np.where(d < edge + 2, ground, np.minimum(ground, floor + np.clip(gorge_d - 20, 0, None) * 0.9))
    ground = np.where(water, floor, ground)

    # The tunnels: the rock walls beside the road, up to the mountain over them
    # (rising before the portals: a cutting into the rock)
    weight = np.clip(smooth(tr["tunnel"], 21) * 2, 0, 1)[idx] * (d < edge + 140)
    in_tunnel = np.isin(kind, TUNNELS) & (d < edge + 140)
    walls = road_h + TRENCH * weight * smoothstep((d - edge - 12) / 8) - np.clip(d - edge - 70, 0, None) * 0.5
    ground = np.where(weight > 0, np.maximum(ground, walls), ground)

    # ---- Low-poly: heights on a grid of FACET pixels, flat triangles in between ----
    gy, gx = np.mgrid[0:SIZE // FACET + 1, 0:SIZE // FACET + 1] * FACET
    gx = np.minimum(gx, SIZE - 1)
    gy = np.minimum(gy, SIZE - 1)
    gh = ground[gy, gx].copy()
    gd = d[gy, gx]
    gedge = half[gy, gx] + CURB
    jitter = nrng.uniform(-2.2, 2.2, gh.shape) * np.clip((gd - gedge - 10) / 30, 0, 1)
    gh += jitter * (~water[gy, gx])
    heights = facet_interpolate(gh)
    # The road itself smooth (driven on), the tunnels' walls and the cliff crisp
    exact = np.clip((d - edge) / 14, 0, 1)
    exact = np.where(in_tunnel | drop, np.clip((d - edge - 12) / 10, 0, 1), exact)
    heights = ground * (1 - exact) + heights * exact
    # The walls between two legs of the track: a low bank of packed snow (seen, as
    # the kart stops against it: its nets, ridge_nets)
    ridge = ridge_band(tr, d, edge) & ~in_tunnel & ~water
    # (each bank on the seam between its two legs' slopes, each rising from its own
    # road: a step there, its facets' teeth along it; blended across, its nets on
    # ground that runs smooth along them, not up and down every post)
    near = np.clip(1 - ndimage.distance_transform_edt(~ridge) / RIDGE_SEAM, 0, 1)
    near = smoothstep(near) * np.clip((d - edge - 3) / 6, 0, 1)
    heights = heights * (1 - near) + ndimage.gaussian_filter(heights, RIDGE_SEAM_BLUR) * near
    heights = heights + RIDGE_BERM * smoothstep(ndimage.gaussian_filter(ridge * 1.0, 1.2) * 2)

    return {
        "xs": xs, "ys": ys, "d": d, "idx": idx, "side": side, "half": half, "kind": kind,
        "track": tr, "heights": heights, "grid": gh, "water": water, "gorge_d": gorge_d,
        "terrain": terrain, "ground": ground, "road_h": road_h, "in_tunnel": in_tunnel,
        "drop": drop, "edge": edge, "position": position, "ridge": ridge,
    }


def turn_zone(tr, kind, position, side):
    """The pixels beside the turns at the tunnels' foot: the cliff's hairpin (its inner
    side: its outer one drops into the gorge) and the valley's bottom bending into the
    gallery (TURN_ARC px before it, both sides)"""
    gallery = tr["arc"][int(np.argmax(tr["kinds"] == "gallery"))]
    bend = (kind == "bottom") & (position > gallery - TURN_ARC)
    return bend | ((kind == "cliff") & (side < 0))


def turn_samples(tr):
    """The track's samples along those turns: the hairpin's way in (out of the rock
    tunnel, before its open apex), the bend into the gallery"""
    kinds, arc = tr["kinds"], tr["arc"]
    cliff = [i for i in range(len(kinds)) if kinds[i] == "cliff"]
    gallery = arc[int(np.argmax(kinds == "gallery"))]
    bend = [i for i in range(len(kinds))
            if kinds[i] == "bottom" and arc[i] > gallery - TURN_ARC]
    return cliff[: int(len(cliff) * 0.36)], bend


def facet_interpolate(gh):
    """Heights of each pixel from the grid: two flat triangles per cell (split along
    its anti-diagonal, as the ground's mesh)"""
    ys, xs = np.mgrid[0:SIZE, 0:SIZE]
    i = xs // FACET
    j = ys // FACET
    fx = (xs % FACET) / FACET
    fy = (ys % FACET) / FACET
    h00 = gh[j, i]
    h10 = gh[j, i + 1]
    h01 = gh[j + 1, i]
    h11 = gh[j + 1, i + 1]
    low = fx + fy <= 1
    return np.where(
        low,
        h00 + (h10 - h00) * fx + (h01 - h00) * fy,
        h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fy),
    )


def shade_of(heights):
    """Light of each pixel: its slope lit by the sun (the facets show, being flat)"""
    gy, gx = np.gradient(heights)
    # (x right, y down on the map: world y up = - map y)
    nx = -gx
    ny = gy
    nz = np.ones_like(nx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz)
    light = (nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / norm
    return 0.55 + 0.55 * np.clip(light, 0, 1)


# ---- Painting ----


def palette_pick(noise, colors):
    """Each pixel one of the colors, by its noise level"""
    colors = np.array(colors, float)
    k = np.clip((noise * len(colors)).astype(int), 0, len(colors) - 1)
    return colors[k]


def ice_patches(t):
    """A few icy patches on the road (slippery): the hairpins' legs, the bottom"""
    tr = t["track"]
    xy, kinds, arc = tr["xy"], tr["kinds"], tr["arc"]
    spots = []
    chosen = []
    last = -1e9
    g = random.Random(5)
    for i in range(len(xy)):
        if kinds[i] not in ("lacet", "bottom", "fast") or arc[i] - last < 330:
            continue
        if g.random() < 0.02:
            last = arc[i]
            chosen.append(i)
    for i in chosen:
        x, y = xy[i]
        dx, dy = xy[(i + 1) % len(xy)] - xy[i]
        dl = math.hypot(dx, dy) or 1
        off = g.uniform(-18, 18)
        spots.append((x - dy / dl * off, y + dx / dl * off, g.uniform(16, 26), g.uniform(26, 44),
                      math.atan2(dy, dx)))
    return spots


def ice_mask(t, spots):
    xs, ys = t["xs"], t["ys"]
    mask = np.zeros((SIZE, SIZE), bool)
    for x, y, rw, rl, a in spots:
        x0, x1 = int(max(0, x - 50)), int(min(SIZE, x + 50))
        y0, y1 = int(max(0, y - 50)), int(min(SIZE, y + 50))
        sx = xs[y0:y1, x0:x1] - x
        sy = ys[y0:y1, x0:x1] - y
        u = (sx * math.cos(a) + sy * math.sin(a)) / rl
        v = (-sx * math.sin(a) + sy * math.cos(a)) / rw
        wobble = 1 + 0.18 * np.sin(np.arctan2(v, u) * 5 + x)
        mask[y0:y1, x0:x1] |= u * u + v * v < wobble * wobble
    return mask & (t["d"] < t["half"])


def paint(t, models, ice):
    xs, ys, d = t["xs"], t["ys"], t["d"]
    half, kind, side = t["half"], t["kind"], t["side"]
    edge = t["edge"]
    n1 = chunky(1, 2)
    n3 = value_noise(60, 0.5, 4) + 0.5
    gy, gx = np.gradient(t["heights"])
    steep = np.hypot(gx, gy)

    # Snow: white to pale blue, a few sparkles
    snow = palette_pick(np.clip(n1 * 0.35 + n3 * 0.65, 0, 0.999),
                        [(206, 220, 236), (220, 232, 244), (232, 240, 250), (242, 247, 253)])
    sparkle = chunky(9, 1) > 0.996
    snow[sparkle] = (255, 255, 255)
    # Rock where it is too steep for the snow (and the gorge's walls): broad patches of
    # grey (no pixel noise), its strata, clean edges against the snow
    grain = value_noise(110, 0.3, 11) + value_noise(36, 0.22, 12) + 0.5
    rock = palette_pick(np.clip(grain, 0, 0.999),
                        [(98, 102, 114), (106, 110, 122), (114, 118, 128), (122, 126, 136)])
    strata = (np.floor(t["heights"] / 5).astype(int) % 3 == 0)
    rock[strata] *= 0.92
    rocky = (ndimage.gaussian_filter(steep, 2.5) + value_noise(50, 0.08, 13)) > 0.72
    rocky = ndimage.binary_closing(ndimage.binary_opening(rocky, iterations=2), iterations=2)
    image = np.where(rocky[..., None], rock, snow)
    # Snow lying on the ledges of the rock, in patches
    # (not on the sheer faces: a patch of snow on a wall looked like a board)
    ledges = ndimage.binary_opening(rocky & (value_noise(70, 0.5, 14) > 0.32)
                                    & (ndimage.gaussian_filter(steep, 2) < 1.4), iterations=2)
    image = np.where(ledges[..., None], snow, image)

    # The piste: groomed snow (corduroy along the way), its edge a little darker
    corduroy = (np.floor(side / 3).astype(int) % 2 == 0)
    piste = palette_pick(np.clip(n1 * 0.3 + n3 * 0.7, 0, 0.999),
                         [(226, 234, 244), (234, 240, 248), (240, 245, 251)])
    piste[corduroy] *= 0.955
    on_road = d < half
    image = np.where(on_road[..., None], piste, image)
    # Wheel ruts in the snow
    ruts = (np.abs(np.abs(side) - 14) < 2.5) & (n1 > 0.3) & on_road
    image[ruts] *= 0.93
    # The edge: blue-grey packed snow; curbs (red, white) on the hairpins and the cliff
    border = (d >= half) & (d < edge)
    image[border] = np.array((170, 188, 212)) * (0.95 + 0.1 * n1[border, None])
    pos = t["position"]
    stripe = (pos // 10).astype(int) % 2 == 0
    # (and the cliff's outer edge, the brink: one sees where the road ends)
    curbed = border & (np.isin(kind, ("hairpin", "kick"))
                       | turn_zone(t["track"], kind, pos, side)
                       | ((kind == "cliff") & (side > 0)))
    image[curbed & stripe] = (206, 54, 48)
    image[curbed & ~stripe] = (240, 238, 232)

    # The banks between two legs (the walls there, ridge_band): packed snow, their
    # edge drawn darker (one sees where the kart stops)
    ridge = t["ridge"]
    image[ridge] = np.array((196, 210, 228)) * (0.97 + 0.06 * n1[ridge, None])
    rim = ridge & ~ndimage.binary_erosion(ridge, iterations=1)
    image[rim] = (122, 140, 168)

    # Inside the tunnels: dark stone and packed snow, the gallery's walkway
    tunnel_floor = palette_pick(np.clip(n1 * 0.5 + n3 * 0.5, 0, 0.999),
                                [(112, 112, 120), (124, 124, 132), (136, 136, 142)])
    in_road = np.isin(kind, TUNNELS) & (d < edge)
    image = np.where(in_road[..., None], tunnel_floor, image)
    bx, by, bw, bh = BELT
    belt = (xs >= bx) & (xs < bx + bw) & (ys >= by) & (ys < by + bh)
    rubber = np.full((SIZE, SIZE, 3), (44, 46, 52), float)
    slats = (ys.astype(int) % 6 == 0)
    rubber[slats] = (58, 60, 68)
    # (its chevrons drawn over it by the engine, running: world/belts.ts)
    image = np.where(belt[..., None], rubber, image)
    rails = belt & ((xs - bx < 2) | (bx + bw - 1 - xs < 2))
    image[rails] = (190, 190, 196)

    # Ice: pale cyan, white streaks
    streak = (np.abs(((xs * 0.7 + ys * 0.3) % 9) - 4.5) < 0.6) | (n1 > 0.9)
    icy = palette_pick(np.clip(n3, 0, 0.999), [(160, 214, 236), (176, 224, 242), (192, 232, 246)])
    icy[streak] = (236, 248, 252)
    image = np.where(ice[..., None], icy, image)

    # The start line
    tr = t["track"]
    start = tr["start_index"]
    xy = tr["xy"]
    sx, sy = xy[start]
    dx, dy = xy[(start + 1) % len(xy)] - xy[start]
    dl = math.hypot(dx, dy)
    ux, uy = dx / dl, dy / dl
    a_ = (xs - sx) * ux + (ys - sy) * uy
    c_ = (xs - sx) * -uy + (ys - sy) * ux
    line = (np.abs(a_ - 14) < 7) & (np.abs(c_) < half)
    checker = ((np.floor(c_ / 5) + np.floor((a_ - 14) / 5)) % 2) == 0
    image[line & checker] = (240, 240, 244)
    image[line & ~checker] = (24, 26, 34)

    # Blob shadows under the props
    shadow = np.ones((SIZE, SIZE))
    for m in models:
        radius = {"ice-pine": 8, "ice-cabin": 16, "ice-boulder": 9, "spire": 10,
                  "rock": 5, "ice-snowman": 4}.get(m["type"])
        if not radius:
            continue
        radius *= m.get("scale", 1)
        x0, x1 = int(max(0, m["x"] - radius - 4)), int(min(SIZE, m["x"] + radius + 5))
        y0, y1 = int(max(0, m["y"] - radius - 4)), int(min(SIZE, m["y"] + radius + 5))
        sub = np.hypot(xs[y0:y1, x0:x1] - m["x"] - 3, (ys[y0:y1, x0:x1] - m["y"] + 2) * 1.3)
        shadow[y0:y1, x0:x1] = np.minimum(shadow[y0:y1, x0:x1], np.where(sub < radius, 0.84, 1))

    # The faces lit by the sun (the relief shows), the shadows
    shade = shade_of(t["heights"]) * shadow
    image = image * shade[..., None]

    # The cliff and the gorge: the brink's lip of dark rock, the walls darker the
    # deeper they go, a mist over the torrent (one sees the void below)
    lip = t["drop"] & (d < edge + 6)
    image[lip] = np.array((64, 66, 78)) * (0.95 + 0.1 * n1[lip, None])
    deep = ((t["gorge_d"] < 140) | t["drop"]) & (d > edge) & ~t["water"]
    depth = np.clip((t["heights"] - GORGE_FLOOR) / 70, 0, 1)
    image[deep] *= (0.55 + 0.45 * smoothstep(depth[deep]))[:, None]
    mist = deep & (t["heights"] < GORGE_FLOOR + 14)
    weight = 0.6 * (1 - np.clip((t["heights"][mist] - GORGE_FLOOR) / 14, 0, 1))
    image[mist] = image[mist] * (1 - weight[:, None]) + np.array(MIST) * weight[:, None]

    # The torrent: its exact colors (the engine finds them), not shaded
    image = np.clip(np.round(image), 0, 255)
    flat = image.reshape(-1, 3)
    for color in WATER:
        same = np.all(flat == color, axis=1)
        flat[same, 2] = color[2] - 1
    image = flat.reshape(SIZE, SIZE, 3)
    foam = np.clip(chunky(7, 3) * 0.6 + n3 * 0.4, 0, 0.999)
    image = np.where(t["water"][..., None], palette_pick(foam, WATER), image)
    return image.astype(np.uint8)


# ---- Decor ----


def place(count, ok, apart, tries=40000, seed=0, box=(20, 20, SIZE - 20, SIZE - 20)):
    g = random.Random(seed)
    spots = []
    grid = {}
    for _ in range(tries):
        if len(spots) >= count:
            break
        x, y = g.uniform(box[0], box[2]), g.uniform(box[1], box[3])
        if not ok(x, y):
            continue
        cx, cy = int(x // apart), int(y // apart)
        near = [s for i in range(cx - 1, cx + 2) for j in range(cy - 1, cy + 2) for s in grid.get((i, j), [])]
        if any(math.hypot(x - s[0], y - s[1]) < apart for s in near):
            continue
        grid.setdefault((cx, cy), []).append((x, y))
        spots.append((round(x), round(y)))
    return spots


def offset(xy, i, dist):
    """The point `dist` left of the track's sample i (map pixels; < 0: right)"""
    x, y = xy[i]
    dx, dy = xy[(i + 1) % len(xy)] - xy[i]
    dl = math.hypot(dx, dy) or 1
    return x + dy / dl * dist, y - dx / dl * dist


def decor(t):
    d, kind, half = t["d"], t["kind"], t["half"]
    tr = t["track"]
    xy, kinds, arc, hs = tr["xy"], tr["kinds"], tr["arc"], tr["hs"]
    gy, gx = np.gradient(t["heights"])
    steep = np.hypot(gx, gy)

    def at(a, x, y):
        return a[int(min(SIZE - 1, max(0, y))), int(min(SIZE - 1, max(0, x)))]

    def off_road(x, y, margin):
        return at(d, x, y) > at(half, x, y) + CURB + margin

    def dry(x, y):
        return at(t["gorge_d"], x, y) > 40 and not at(t["in_tunnel"], x, y)

    models = []
    taken = []

    def free(x, y, apart):
        return all(math.hypot(x - a, y - b) > apart for a, b in taken)

    # The start: a banner across the road at the finish line, flags along the pass
    start = tr["start_index"]
    finish = tr["finish_index"]
    a = offset(xy, finish, half[int(xy[finish][1]), int(xy[finish][0])] + 10)
    b = offset(xy, finish, -(half[int(xy[finish][1]), int(xy[finish][0])] + 10))
    models.append({"type": "frost-arch", "x": round(a[0], 1), "y": round(a[1], 1),
                   "points": [[round(b[0], 1), round(b[1], 1)]]})
    taken += [a, b]
    colors = ["#d8342f", "#2f6fd6", "#f2c230", "#2fa84f"]
    for k, i in enumerate(range(start - 170, start + 260, 26)):
        i %= len(xy)
        if kinds[i] != "col":
            continue
        for s in (-1, 1):
            p = offset(xy, i, s * 54)
            models.append({"type": "banner", "x": round(p[0]), "y": round(p[1]), "scale": 0.8,
                           "color": colors[(k + (s > 0)) % len(colors)]})
            taken.append(p)

    # Chalets on the pass and at the bottom (flat spots off the road), snowmen
    def chalet_ok(x, y):
        return (70 < at(d, x, y) < 120 and at(steep, x, y) < 0.35 and dry(x, y)
                and free(x, y, 60))

    for box, count in [((300, 80, 1100, 330), 3), ((240, 1340, 760, 1560), 2),
                       ((1200, 820, 1560, 1000), 1)]:
        box = (*sq(box[0], box[1]), *sq(box[2], box[3]))
        for x, y in place(count, chalet_ok, 70, seed=len(models), box=box):
            i = t["idx"][y, x]
            near = xy[i]
            facing = math.degrees(math.atan2(near[1] - y, near[0] - x))
            models.append({"type": "ice-cabin", "x": x, "y": y, "scale": 1.3,
                           "rotation": round(facing)})
            taken.append((x, y))
            p = (x + math.cos(math.radians(facing)) * 22 + 10, y + math.sin(math.radians(facing)) * 22)
            if off_road(p[0], p[1], 6):
                models.append({"type": "ice-snowman", "x": round(p[0]), "y": round(p[1]),
                               "rotation": round(facing)})
                taken.append(p)

    # The chairlift: from the bottom to the pass, over the mountain (west of the loop)
    lift = [sq(330, 1372), sq(318, 330)]
    models.append({"type": "frost-lift", "x": lift[0][0], "y": lift[0][1], "points": [list(lift[1])]})
    for k in range(0, 11):
        u = k / 10
        taken.append((lift[0][0] + (lift[1][0] - lift[0][0]) * u, lift[0][1] + (lift[1][1] - lift[0][1]) * u))

    # The forest: dense firs both sides of the wide piste, lone ones on it
    forest_zone = (*sq(380, 760), *sq(1320, 1130))

    def forest_ok(x, y):
        return (off_road(x, y, 4) and dry(x, y) and at(steep, x, y) < 0.9
                and free(x, y, 12))

    firs = place(260, forest_ok, 19, seed=1, box=forest_zone)
    # Lone firs on the piste (to dodge), staggered
    lone = []
    g = random.Random(3)
    k = 0
    for i in range(len(xy)):
        if kinds[i] != "forest" or i % 26:
            continue
        x, y = xy[i]
        w = at(half, x, y)
        lat = (1 if k % 2 else -1) * g.uniform(0.25, 0.6) * w
        k += 1
        if k % 3 == 0:
            continue
        p = offset(xy, i, lat)
        lone.append((round(p[0]), round(p[1])))
    for x, y in firs:
        models.append({"type": "ice-pine", "x": x, "y": y, "scale": round(rng.uniform(1.0, 1.7), 2)})
    for x, y in lone:
        models.append({"type": "ice-pine", "x": x, "y": y, "scale": 1.25, "solid": True})
    taken += firs + lone

    # Firs elsewhere: along the hairpins and the bottom, sparse on the slopes
    def slope_ok(x, y):
        return (off_road(x, y, 8) and dry(x, y) and at(steep, x, y) < 0.7
                and at(t["heights"], x, y) < 205 and free(x, y, 14))

    more = place(220, slope_ok, 30, seed=2)
    for x, y in more:
        models.append({"type": "ice-pine", "x": x, "y": y, "scale": round(rng.uniform(0.9, 1.6), 2)})
    taken += more
    # Rocks and boulders, rock spires up on the peaks
    boulders = place(40, lambda x, y: off_road(x, y, 14) and dry(x, y) and free(x, y, 20), 50, seed=4)
    for x, y in boulders:
        models.append({"type": "ice-boulder", "x": x, "y": y, "scale": round(rng.uniform(0.7, 1.4), 2)})
    taken += boulders
    spires = place(16, lambda x, y: (at(d, x, y) > 170 and at(t["heights"], x, y) > 150
                                     and free(x, y, 40)), 110, seed=5)
    for x, y in spires:
        models.append({"type": "spire", "x": x, "y": y, "scale": round(rng.uniform(0.9, 1.5), 2),
                       "color": "#5d6272"})
    taken += spires

    # The tunnels: their vaults (the lamps' sprites inside), the walkway's side
    lamps = []
    for name in ("tunnel", "gallery"):
        ids = [i for i in range(len(xy)) if kinds[i] == name]
        # (the samples in lap order, the run split where it wraps)
        base = arc[ids[0]]
        ids.sort(key=lambda i: (arc[i] - base) % tr["total"])
        pts = [xy[i] for i in ids[::8]] + [xy[ids[-1]]]
        w = float(np.mean([at(half, x, y) for x, y in pts]))
        models.append({"type": "frost-tunnel", "x": round(pts[0][0], 1), "y": round(pts[0][1], 1),
                       "points": [[round(x, 1), round(y, 1)] for x, y in pts],
                       "scale": round((w + CURB + 2) / 44, 3), "tops": [CEILING]})
        for k, i in enumerate(ids[10:-10:22]):
            p = offset(xy, i, (1 if k % 2 else -1) * (at(half, *xy[i]) + 1.5))
            lamps.append((round(p[0]), round(p[1])))

    # Orange safety nets along the cliff (its apex open: one may fall), poles on the
    # hairpins' outer side
    nets = []
    net = []
    cliff_ids = [i for i in range(len(xy)) if kinds[i] == "cliff"]
    c0, c1 = cliff_ids[0], cliff_ids[-1]
    for i in range(c0 - 30, c1 + 30, 6):
        apex = 0.38 < (i - c0) / (c1 - c0) < 0.62
        if apex:
            if len(net) > 1:
                nets.append(net)
            net = []
            continue
        p = offset(xy, i, at(half, *xy[i]) + CURB + 3)
        net.append([round(p[0], 1), round(p[1], 1)])
    if len(net) > 1:
        nets.append(net)
    # Its open apex: hazard posts on the brink (one sees where the road ends; the
    # gorge's walls shaded darker below it, its mist: paint)
    posts = []
    for i in range(c0, c1, 6):
        if 0.36 < (i - c0) / (c1 - c0) < 0.64:
            p = offset(xy, i, at(half, *xy[i]) + CURB + 1)
            posts.append([round(p[0], 1), round(p[1], 1)])
    if posts:
        models.append({"type": "frost-brink", "x": posts[0][0], "y": posts[0][1], "points": posts})
    # The turns at the tunnels' foot marked: chevron boards on their outer side
    # (behind the nets on the cliff), pointing the way; piste poles on their inner edge
    for ids, behind in zip(turn_samples(tr), (CURB + 9, CURB + 7)):
        for k, i in enumerate(ids[4::12]):
            j = min(i + 6, len(xy) - 1)
            t1 = xy[i] - xy[i - 6]
            t2 = xy[j] - xy[i]
            cross = t1[0] * t2[1] - t1[1] * t2[0]
            # (only where it turns: TURN_ANGLE over 6 samples at least)
            if abs(cross) < math.sin(math.radians(TURN_ANGLE)) * np.hypot(*t1) * np.hypot(*t2):
                continue
            outer = 1 if cross > 0 else -1
            w = at(half, *xy[i]) + behind
            a = offset(xy, i, outer * w)
            b = offset(xy, j, outer * w)
            if dry(*a) and dry(*b) and off_road(*a, 3) and off_road(*b, 3):
                models.append({"type": "frost-chevron", "x": round(a[0], 1), "y": round(a[1], 1),
                               "points": [[round(b[0], 1), round(b[1], 1)]]})
        for i in ids[::8]:
            j = min(i + 6, len(xy) - 1)
            t1 = xy[i] - xy[i - 6]
            t2 = xy[j] - xy[i]
            inner = -1 if t1[0] * t2[1] - t1[1] * t2[0] > 0 else 1
            p = offset(xy, i, inner * (at(half, *xy[i]) + CURB + 3))
            # (none on the tongue between a hairpin's legs, another stretch of the
            # track close by: the karts cutting it wedged among them)
            far = np.abs((np.arange(len(xy)) - i + len(xy) // 2) % len(xy) - len(xy) // 2) > 40
            near = np.hypot(*(xy[far] - p).T).min() < at(half, *p) + CURB + 40
            if dry(*p) and not near:
                models.append({"type": "frost-pole", "x": round(p[0]), "y": round(p[1]),
                               "color": "#d8342f"})
    ground = engine_ground(t["heights"])
    for pts in nets:
        feet = net_feet(pts, ground, xy, brink=True)
        models.append({"type": "frost-net", "x": pts[0][0], "y": pts[0][1], "points": pts,
                       "feet": [round(float(z), 1) for z in feet], "brink": True})
    # Orange nets on top of the tunnels' cuttings, along both sides (TUNNEL_NET: the
    # mountain over a tunnel is driven on, its cutting's brink fenced)
    fenced = ndimage.binary_dilation(t["ridge"], iterations=TUNNEL_NET_RIDGE)
    for name in TUNNELS:
        ids = [i for i in range(len(xy)) if kinds[i] == name]
        base = arc[ids[0]]
        ids.sort(key=lambda i: (arc[i] - base) % tr["total"])
        for sgn in (-1, 1):
            runs = [[]]
            for i in ids[::6] + [ids[-1]]:
                x, y = offset(xy, i, sgn * (at(half, *xy[i]) + CURB + TUNNEL_NET))
                # (none where another leg of the track runs closer than the tunnel
                # itself, nor by a bank between two legs: its own nets fence it; on a
                # bend's inner side, its points bunching: the next one far enough on)
                ok = 8 < x < SIZE - 8 and 8 < y < SIZE - 8 and not at(fenced, x, y) \
                    and at(t["in_tunnel"], x, y) \
                    and at(d, x, y) > at(half, x, y) + CURB + TUNNEL_NET - 4
                if ok and runs[-1] and math.dist(runs[-1][-1], (x, y)) < TUNNEL_NET_STEP:
                    continue
                if ok:
                    runs[-1].append([round(float(x), 1), round(float(y), 1)])
                elif runs[-1]:
                    runs.append([])
            for pts in runs:
                if len(pts) < 2:
                    continue
                feet = net_feet(pts, ground, xy)
                models.append({"type": "frost-net", "x": pts[0][0], "y": pts[0][1],
                               "points": pts, "feet": [round(float(z), 1) for z in feet],
                               "tunnel": True})
    for i in range(0, len(xy), 18):
        if kinds[i] not in ("hairpin", "lacet", "fast", "bottom"):
            continue
        bank = tr["bank"][i]
        s = -1 if bank >= 0 else 1
        for sgn in ((s,) if kinds[i] == "hairpin" else (-1, 1)):
            if kinds[i] != "hairpin" and i % 54:
                continue
            w = at(half, *xy[i]) + CURB + 4
            p = offset(xy, i, sgn * w)
            tip = (np.hypot(*(xy - p).T) < w + 6).sum() > POLE_TIP_SAMPLES
            if dry(*p) and not tip:
                models.append({"type": "frost-pole", "x": round(p[0]), "y": round(p[1])})
    # Slalom flags in the forest's edges
    for k, i in enumerate(range(0, len(xy), 40)):
        if kinds[i] != "forest":
            continue
        p = offset(xy, i, (1 if k % 2 else -1) * (at(half, *xy[i]) + CURB + 6))
        models.append({"type": "banner", "x": round(p[0]), "y": round(p[1]), "scale": 0.45,
                       "color": "#d8342f" if k % 2 else "#2f6fd6"})

    # Orange safety nets along the ridges between two legs of the track (their walls
    # in grounds_image: a kart is stopped by a net it sees, never by an invisible
    # wall); the firs and rocks in their way moved off
    ridge = ridge_nets(t)
    for pts in ridge:
        feet = net_feet(pts, ground, xy)
        models.append({"type": "frost-net", "x": pts[0][0], "y": pts[0][1], "points": pts,
                       "feet": [round(float(z), 1) for z in feet], "ridge": True})
    if ridge:
        posts = np.concatenate([_resample_line(pts, 3) for pts in ridge])
        tree = cKDTree(posts)
        reach = {"ice-pine": 7, "ice-boulder": 12, "spire": 14, "rock": 8,
                 "ice-snowman": 6, "banner": 4, "frost-pole": 4}
        models = [m for m in models if m["type"] not in reach
                  or tree.query((m["x"], m["y"]))[0] > reach[m["type"]] * m.get("scale", 1)]

    # A boulder in the east hairpin's tongue tip (TIP_BOULDER)
    bx_, by_, scale = TIP_BOULDER
    models.append({"type": "ice-boulder", "x": bx_, "y": by_, "scale": scale})

    # Nothing solid on the road (but the lone firs)
    sizes ={"ice-pine": 4, "ice-cabin": 20, "ice-boulder": 10, "spire": 12, "rock": 6,
             "ice-snowman": 4, "banner": 1, "frost-pole": 1}
    models = [m for m in models
              if m["type"] not in sizes or m.get("solid")
              or at(d, m["x"], m["y"]) > at(half, m["x"], m["y"]) + CURB + sizes[m["type"]] * m.get("scale", 1)]
    return models, {"lamp": lamps}


def ridge_middles(tr):
    """The middle of the strip of snow between two legs of the track (the lacets' legs,
    the cliff's hairpin: two stretches LEGS_ARC px apart along it at least, at most
    LEGS_GAP px of snow between their curbs), seen from each sample of the first:
    [(i, j, the middle (x, y))], as grounds_image walls them"""
    xy, arc, total = tr["xy"], tr["arc"], tr["total"]
    out = []
    for i, j in cKDTree(xy).query_pairs(2 * (HALF + CURB) + LEGS_GAP):
        apart = abs(arc[i] - arc[j])
        if min(apart, total - apart) < LEGS_ARC:
            continue
        span = math.dist(xy[i], xy[j])
        gap = span - tr["half"][i] - tr["half"][j] - 2 * CURB
        if gap > LEGS_GAP:
            continue
        u = (xy[j] - xy[i]) / span
        out.append((i, j, u, xy[i] + u * (tr["half"][i] + CURB + gap / 2)))
    return out


def ridge_band(tr, d, edge):
    """The walls along the strips between two legs of the track (ridge_middles): a
    band LEGS_RIDGE px each side of their middles, none within 8 px of a curb, its
    outline smoothed (no crooks: its fence round it, ridge_nets)"""
    band = np.zeros((SIZE, SIZE), bool)
    for _i, _j, u, mid in ridge_middles(tr):
        for k in np.arange(-LEGS_RIDGE, LEGS_RIDGE + 1):
            x, y = mid + u * k
            x0, y0 = int(x) - 1, int(y) - 1
            if 0 <= x0 and 0 <= y0:
                band[y0:y0 + 3, x0:x0 + 3] = True
    band = ndimage.binary_opening(ndimage.binary_closing(band, iterations=3), iterations=2)
    band = ndimage.binary_fill_holes(band) & (d > edge + 8)
    # (its corners rounded, where it is cut short of the curbs too: the bank drawn and
    # its nets round it along one smooth edge, none cutting a corner askew)
    band = (ndimage.gaussian_filter(band * 1.0, RIDGE_ROUND) > 0.5) & (d > edge + 8)
    # (its thin tips blunted: none narrower than a disc RIDGE_TIP px round, a net
    # turning round it on a curve, not doubling back on a point)
    yy, xx = np.mgrid[-RIDGE_TIP:RIDGE_TIP + 1, -RIDGE_TIP:RIDGE_TIP + 1]
    return ndimage.binary_opening(band, structure=xx * xx + yy * yy <= RIDGE_TIP ** 2)


def engine_ground(heights, cell=TERRAIN_CELL):
    """The ground as the engine reads it (terrain.ts heightAt): `heights` every `cell`
    px, bilinear between; a function of (xs, ys) arrays (px)"""
    rows, cols = heights.shape
    gy = np.minimum(np.arange(rows // cell + 1) * cell, rows - 1)
    gx = np.minimum(np.arange(cols // cell + 1) * cell, cols - 1)
    grid = heights[np.ix_(gy, gx)]

    def ground(xs, ys):
        return ndimage.map_coordinates(grid, [np.asarray(ys, float) / cell,
                                              np.asarray(xs, float) / cell],
                                       order=1, mode="nearest")
    return ground


def net_feet(points, ground, track_xy, brink=False, smooth=NET_FOOT_SMOOTH):
    """A net's feet: the height each of its points' post stands at, the ground along
    it (`ground(xs, ys)`) smoothed over `smooth` px (a closed loop's round);
    `brink`: along the cliff's brink, the ground NET_FOOT_REACH px in on the road's
    side where higher (its panels level with the road, not down the drop)"""
    pts = np.asarray(points, np.float64)
    closed = len(pts) > 2 and np.hypot(*(pts[0] - pts[-1])) < 1e-6
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    u = np.linspace(0, s[-1], max(2, int(round(s[-1] / NET_FOOT_STEP)) + 1))
    q = np.c_[np.interp(u, s, pts[:, 0]), np.interp(u, s, pts[:, 1])]
    floor = ground(q[:, 0], q[:, 1])
    if brink:
        tng = np.gradient(q, axis=0)
        tng /= np.maximum(np.hypot(*tng.T), 1e-9)[:, None]
        nrm = np.c_[-tng[:, 1], tng[:, 0]]
        tree = cKDTree(track_xy)
        # (the road's side: the side nearer the centreline, most of the way)
        sgn = np.sign(np.sum(tree.query(q - nrm * 4)[0] - tree.query(q + nrm * 4)[0])) or 1
        inner = q + sgn * nrm * NET_FOOT_REACH
        floor = np.maximum(floor, ground(inner[:, 0], inner[:, 1]))
    if closed:
        floor = ndimage.gaussian_filter1d(floor[:-1], smooth / NET_FOOT_STEP,
                                          mode="wrap")
        floor = np.append(floor, floor[0])
    else:
        floor = ndimage.gaussian_filter1d(floor, smooth / NET_FOOT_STEP,
                                          mode="nearest")
    return np.interp(s, u, floor)


def _resample_line(points, step):
    """A polyline's points every `step` px along it"""
    pts = np.asarray(points, np.float64)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    u = np.linspace(0, s[-1], max(2, int(round(s[-1] / step)) + 1))
    return np.c_[np.interp(u, s, pts[:, 0]), np.interp(u, s, pts[:, 1])]


def ridge_nets(t):
    """The nets round the walls between two legs of the track (ridge_band): one loop
    round each bank, RIDGE_NET_IN px inside its edge (the kart stops at the net it
    sees, not short of it nor past it), along that edge: its outline traced on the
    pixels' sides, its steps smoothed out, simplified to straight runs, its corners
    rounded (_chaikin), its posts every RIDGE_NET_STEP px at most, closer round the
    corners (no segment more than RIDGE_NET_SAG px off the curve)"""
    labels, n = ndimage.label(t["ridge"])
    nets = []
    for k in range(1, n + 1):
        blob = ndimage.binary_fill_holes(labels == k)
        loop = _outline(blob)
        if loop is None or _length(loop, True) < RIDGE_NET_MIN:
            continue
        # (the pixels' steps smoothed out, the loop pulled RIDGE_NET_IN px inside)
        loop = ndimage.gaussian_filter1d(loop, 1.0, axis=0, mode="wrap")
        loop = loop - _normals(loop) * RIDGE_NET_IN
        loop = _simplify(loop, RIDGE_NET_SIMPLE)
        loop = _chaikin(loop, 2)
        pts = _posts(loop, RIDGE_NET_STEP, RIDGE_NET_SAG)
        nets.append([[round(float(x), 1), round(float(y), 1)] for x, y in pts])
    return nets


def _length(loop, closed=False):
    d = np.diff(np.vstack([loop, loop[:1]]) if closed else loop, axis=0)
    return float(np.hypot(*d.T).sum())


def _outline(blob):
    """A blob's outline (no hole) as a loop of points (px), clockwise as drawn (x
    right, y down: the blob on its right), the middles of its pixels' sides facing
    out; None if it has none"""
    ys, xs = np.nonzero(blob)
    if not len(xs):
        return None
    on = set(zip(xs.tolist(), ys.tolist()))
    # (each side facing out, a step from corner to corner, the blob on its right
    # going clockwise as drawn: x right, y down)
    nxt = {}
    for x, y in on:
        if (x, y - 1) not in on:
            nxt.setdefault((x, y), []).append((x + 1, y))
        if (x + 1, y) not in on:
            nxt.setdefault((x + 1, y), []).append((x + 1, y + 1))
        if (x, y + 1) not in on:
            nxt.setdefault((x + 1, y + 1), []).append((x, y + 1))
        if (x - 1, y) not in on:
            nxt.setdefault((x, y + 1), []).append((x, y))
    start = min(nxt)
    prev, cur = None, start
    corners = [start]
    used = set()
    while True:
        outs = [q for q in nxt[cur] if (cur, q) not in used]
        if not outs:
            break
        if len(outs) > 1 and prev is not None:
            # (two blobs' corners touching: keep turning the same way round)
            dx, dy = cur[0] - prev[0], cur[1] - prev[1]
            outs.sort(key=lambda q: (q[0] - cur[0]) * dy - (q[1] - cur[1]) * dx)
        q = outs[0]
        used.add((cur, q))
        prev, cur = cur, q
        if cur == start:
            break
        corners.append(cur)
    c = np.array(corners, np.float64)
    return (c + np.roll(c, -1, axis=0)) / 2


def _normals(loop):
    """A closed loop's outward normals (unit), the blob on the right of its way"""
    tng = np.roll(loop, -1, axis=0) - np.roll(loop, 1, axis=0)
    tng /= np.maximum(np.hypot(*tng.T), 1e-9)[:, None]
    # (going clockwise as drawn, y down: the outside on the left, (ty, -tx))
    return np.c_[tng[:, 1], -tng[:, 0]]


def _simplify(loop, eps):
    """A closed loop simplified (Douglas-Peucker, `eps` px), its corners kept"""
    far = int(np.argmax(np.hypot(*(loop - loop[0]).T)))

    def dp(pts):
        if len(pts) < 3:
            return pts
        a, b = pts[0], pts[-1]
        ab = b - a
        n = np.hypot(*ab)
        rel = pts - a
        dist = np.abs(ab[0] * rel[:, 1] - ab[1] * rel[:, 0]) / n if n > 1e-9 \
            else np.hypot(*rel.T)
        i = int(np.argmax(dist))
        if dist[i] <= eps:
            return np.array([a, b])
        return np.vstack([dp(pts[:i + 1])[:-1], dp(pts[i:])])

    first = dp(loop[:far + 1])
    second = dp(np.vstack([loop[far:], loop[:1]]))
    return np.vstack([first[:-1], second[:-1]])


def _chaikin(loop, rounds):
    """A closed loop's corners rounded (Chaikin's corner cutting, `rounds` times)"""
    for _ in range(rounds):
        b = np.roll(loop, -1, axis=0)
        loop = np.stack([0.75 * loop + 0.25 * b, 0.25 * loop + 0.75 * b], axis=1).reshape(-1, 2)
    return loop


def _posts(loop, step, sag):
    """A closed loop's posts: segments `step` px long at most, none straying more
    than `sag` px off the loop (short round its corners), back to its first"""
    # (from its straightest place: the loop closed on a straight run, no stub there)
    turn = np.hypot(*(np.roll(loop, -1, axis=0) + np.roll(loop, 1, axis=0) - 2 * loop).T)
    turn = ndimage.uniform_filter1d(turn, 5, mode="wrap")
    loop = np.roll(loop, -int(np.argmin(turn)), axis=0)
    dense = _resample_line(np.vstack([loop, loop[:1]]), 0.5)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(dense, axis=0).T))])
    out = [0]
    i = 0
    last = len(dense) - 1
    while i < last:
        j = i + 1
        while j < last and s[j + 1] - s[i] <= step:
            a, b = dense[i], dense[j + 1]
            ab = b - a
            rel = dense[i + 1:j + 1] - a
            off = np.abs(ab[0] * rel[:, 1] - ab[1] * rel[:, 0]) / max(np.hypot(*ab), 1e-9)
            if off.max() > sag:
                break
            j += 1
        out.append(j)
        i = j
    # (the last stretch a stub: its post dropped, the one before reaching the end;
    # no post right by the one before it: a thin bank's tip turned on one post)
    if len(out) > 3 and s[out[-1]] - s[out[-2]] < step / 2:
        del out[-2]
    keep = [out[0]]
    for i in out[1:-1]:
        if np.hypot(*(dense[i] - dense[keep[-1]])) >= RIDGE_NET_STUB:
            keep.append(i)
    return dense[keep + [out[-1]]]



# ---- Grounds ----


def grounds_image(t, models, sprites, ice):
    d, half = t["d"], t["half"]
    edge = t["edge"]
    red = np.full((SIZE, SIZE), SNOW_SPEED, np.uint8)
    green = np.full((SIZE, SIZE), SNOW_GRIP, np.uint8)
    road = d < edge
    red[road] = 255
    green[road] = 255
    green[ice] = ICE_GRIP
    # No wall on the steep banks: its JSON's `banks` (the engine stops a kart climbing
    # a bank steeper than 1, one it sees rising before it, as a ledge, and lets it
    # drive or fall down it; a wall there stopped it on a brink too,
    # with nothing to see). The tunnels' cuttings: walls from the road's edge out to
    # the nets on top of them (TUNNEL_NET, decor)
    red[t["in_tunnel"] & ~road & (d < edge + TUNNEL_NET + 2)] = 0
    red[t["water"]] = 0
    # The strips of snow between two stretches of the track (the lacets' legs, the
    # cliff's hairpin): a wall along their middle, none cut across (a kart crossing one
    # skipped a turn and its checkpoints: an AI knocked off its line there lost a lap);
    # both sides still driven onto. Seen: a bank of packed snow, its edge drawn
    # (ridge_band, paint), fenced by orange nets (ridge_nets)
    red[t["ridge"]] = 0
    # Props: their feet are walls
    feet = {"ice-pine": 4, "ice-cabin": 16, "ice-boulder": 8, "spire": 10, "rock": 4,
            "ice-snowman": 3, "banner": 1.5, "frost-pole": 1.5}
    for m in models:
        if m["type"] in ("frost-net",):
            pts = m["points"]
            for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
                n = max(1, int(math.hypot(x1 - x0, y1 - y0)))
                for k in range(n + 1):
                    x = int(x0 + (x1 - x0) * k / n)
                    y = int(y0 + (y1 - y0) * k / n)
                    red[max(0, y - 1):y + 2, max(0, x - 1):x + 2] = 0
            continue
        if m["type"] in ("frost-arch", "frost-chevron"):
            for x, y in [(m["x"], m["y"])] + [tuple(p) for p in m["points"]]:
                stamp(red, x, y, 3 if m["type"] == "frost-arch" else 1.5)
            continue
        if m["type"] == "frost-lift":
            continue
        radius = feet.get(m["type"])
        if radius:
            stamp(red, m["x"], m["y"], radius * m.get("scale", 1) if m["type"] != "ice-pine"
                  else 4 + (m.get("scale", 1) - 1) * 2)
    for spots in sprites.values():
        for x, y in spots:
            stamp(red, x, y, 1.5)
    # The map's edges
    red[:6, :] = 0
    red[-6:, :] = 0
    red[:, :6] = 0
    red[:, -6:] = 0
    # The road always open, but where the lone firs stand
    solid = np.zeros((SIZE, SIZE), np.uint8) + 255
    for m in models:
        if m.get("solid"):
            stamp(solid, m["x"], m["y"], 4 + (m.get("scale", 1) - 1) * 2)
    keep = road & ~t["water"] & (solid > 0)
    red[keep] = 255
    return np.stack([red, green, np.zeros_like(red)], axis=-1)


def hollow_boulders(t, models, sprites, ice, start):
    """A boulder in each hollow the karts could drive down into and never out of (the
    ground closed in by a net and a bank too steep to climb back, its JSON's `banks`:
    tools/check_frost_walls.py pockets): the hollow filled by something seen"""
    from check_frost_walls import pockets
    ys, xs = np.mgrid[0:SIZE, 0:SIZE].astype(np.float64)
    ground = engine_ground(t["heights"])(xs, ys)
    gy, gx = np.gradient(ground)
    out = []
    for _ in range(HOLLOW_ROUNDS):
        red = grounds_image(t, models + out, sprites, ice)[..., 0]
        steep = (np.hypot(gx, gy) > 1.0) & (red < 255) & (red > 0)
        closed = pockets(red == 0, steep, t["water"], ground,
                         {"x": start[0], "y": start[1]})
        if not closed:
            break
        for x, y, area in closed:
            out.append({"type": "ice-boulder", "x": x, "y": y,
                        "scale": round(max(1.0, (math.sqrt(area / math.pi) + 3) / 8), 2)})
    return out


def stamp(g, x, y, radius):
    x0, x1 = int(max(0, x - radius)), int(min(SIZE, x + radius + 1))
    y0, y1 = int(max(0, y - radius)), int(min(SIZE, y + radius + 1))
    yy, xx = np.mgrid[y0:y1, x0:x1]
    g[y0:y1, x0:x1][np.hypot(xx - x, yy - y) <= radius] = 0


def shelters(t):
    """The tunnels' roofs (no snow under them, dark): rectangles on a 16 px grid"""
    mask = t["in_tunnel"] & (t["d"] < t["edge"] + 4)
    cell = 16
    n = SIZE // cell
    cells = mask[: n * cell, : n * cell].reshape(n, cell, n, cell).any(axis=(1, 3))
    runs = {}
    for j in range(n):
        i = 0
        while i < n:
            if not cells[j, i]:
                i += 1
                continue
            k = i
            while k < n and cells[j, k]:
                k += 1
            runs.setdefault((i, k), []).append(j)
            i = k
    rects = []
    for (i, k), rows in runs.items():
        rows.sort()
        top = rows[0]
        prev = top
        for j in rows[1:] + [None]:
            if j is not None and j == prev + 1:
                prev = j
                continue
            rects.append([i * cell, top * cell, (k - i) * cell, (prev - top + 1) * cell])
            if j is not None:
                top = prev = j
    return rects


def snowball_traps(tr):
    """The snowballs' traps (SNOWBALLS): their start on the road, their way along it"""
    xy, kinds = tr["xy"], tr["kinds"]
    traps = []
    for kind, into, period, jitter, phase in SNOWBALLS:
        i = [k for k in range(len(xy)) if kinds[k] == kind][into]
        dx, dy = xy[(i + 4) % len(xy)] - xy[i]
        dl = math.hypot(dx, dy)
        traps.append({"type": "snowball", "x": round(float(xy[i][0]), 1),
                      "y": round(float(xy[i][1]), 1), "dx": round(dx / dl, 3),
                      "dy": round(dy / dl, 3), "period": period, "jitter": jitter,
                      "phase": phase})
    return traps


# ---- Checkpoints, start ----


def heading(dx, dy):
    """Engine direction: the karts head to (sin r, cos r)"""
    return (math.degrees(math.atan2(dx, dy)) + 360) % 360


def across(xy, i, length):
    x, y = xy[i]
    dx, dy = xy[(i + 1) % len(xy)] - xy[i]
    dl = math.hypot(dx, dy) or 1
    nx, ny = -dy / dl, dx / dl
    return {"a": {"x": round(x - nx * length), "y": round(y - ny * length)},
            "b": {"x": round(x + nx * length), "y": round(y + ny * length)}}


def checkpoints(t):
    tr = t["track"]
    xy, arc, total = tr["xy"], tr["arc"], tr["total"]
    s0 = arc[tr["start_index"]]
    bx, by, bw, bh = BELT
    # (one on the cliff hairpin's apex, along its axis, reaching back over the tongue
    # between its legs: a kart cutting its tip crosses it too; none near it)
    kinds = tr["kinds"]
    cliff = [i for i in range(len(xy)) if kinds[i] == "cliff"]
    course = np.unwrap(np.arctan2(*(np.roll(xy, -1, axis=0) - xy)[:, ::-1].T))
    apex = cliff[int(np.argmin(np.abs(course[cliff] - (course[cliff[0]] + course[cliff[-1]]) / 2)))]
    out = [((arc[apex] - s0) % total, across(xy, apex, HALF + APEX_REACH))]
    gates = [(int(np.argmin(np.hypot(xy[:, 0] - (x0 + x1) / 2, xy[:, 1] - (y0 + y1) / 2))),
              {"a": {"x": x0, "y": y0}, "b": {"x": x1, "y": y1}})
             for (x0, y0), (x1, y1) in (LACET_GATE, LACET_EAST_GATE)]
    step = 230
    k = 1
    while k * step < total - 120:
        i = int(np.searchsorted(arc, (s0 + k * step) % total)) % len(xy)
        k += 1
        x, y = xy[i]
        # (none on the walkway: it moves the karts across them)
        if bx - 20 <= x < bx + bw + 20 and by - 20 <= y < by + bh + 20:
            continue
        if abs(arc[i] - arc[apex]) < 120:
            continue
        gate = next((g for g in gates if abs(arc[i] - arc[g[0]]) < step / 2), None)
        if gate:
            out.append(((arc[gate[0]] - s0) % total, gate[1]))
            continue
        w = t["half"][int(y), int(x)]
        # (longer out of the walkway's top: the karts it sped up running wide on the
        # col's turn went round the line's end)
        # (not in the gallery itself, between its walls: over the mountain beside it,
        # open since its cutting alone is walled, the AIs' line took the line's
        # widest place for its gate, out in the snow, TUNNEL_NET)
        top = math.hypot(x - (bx + bw / 2), y - by) < 250 and kinds[i] not in TUNNELS
        out.append(((arc[i] - s0) % total, across(xy, i, w + (90 if top else 34))))
    out = [c for _, c in sorted(out, key=lambda c: c[0])]
    out.append(across(xy, tr["finish_index"], HALF + 22))
    return out


# ---- Images: the sky, the lamp ----


def sky_image():
    """A pale winter sky, far snowy peaks on the horizon (2/3 down, as the engine shows
    it), pixel art"""
    w, h = 400, 224
    img = np.zeros((h, w, 3), float)
    top = np.array((104, 156, 214))
    low = np.array((196, 222, 244))
    for y in range(h):
        k = min(1, y / 150)
        img[y] = top * (1 - k) + low * k
    g = np.random.default_rng(9)
    xs = np.arange(w)

    def ridge(base, amp, cells, seed):
        r = np.random.default_rng(seed).random(cells + 3)
        line = np.interp(xs, np.linspace(0, w, cells + 3), r)
        jag = np.abs(((xs * 0.9 + seed * 13) % 23) - 11.5) / 11.5
        return base - amp * line - amp * 0.35 * jag

    for base, amp, cells, seed, color, cap in [
        (150, 60, 9, 1, (150, 172, 204), (232, 240, 250)),
        (152, 40, 14, 2, (118, 140, 176), (222, 232, 246)),
        (154, 22, 22, 3, (88, 108, 144), (206, 220, 238)),
    ]:
        line = ridge(base, amp, cells, seed)
        for x in range(w):
            y0 = int(line[x])
            img[y0:, x] = color
            img[y0:y0 + 3 + int(amp * 0.08), x] = cap
    img[150:] = (196, 214, 236)
    # (a few flakes)
    flakes = g.random((h, w)) > 0.997
    img[flakes] = (255, 255, 255)
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


def lamp_image():
    """A tunnel lamp on a short post: 8 x 16, its head lit"""
    img = np.zeros((16, 8, 4), np.uint8)
    img[6:16, 3:5] = (54, 50, 46, 255)
    img[1:7, 1:7] = (40, 36, 34, 255)
    img[2:6, 2:6] = (255, 214, 120, 255)
    img[3:5, 3:5] = (255, 246, 206, 255)
    img[0, 2:6] = (40, 36, 34, 255)
    return Image.fromarray(img)


def main():
    preview = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--preview" else None
    t = build()
    tr = t["track"]
    xy, arc = tr["xy"], tr["arc"]
    # The start: on the pass, going east; the finish line just ahead
    sx0, sy0 = sq(600, 196)
    start = int(np.argmin(np.hypot(xy[:, 0] - sx0, xy[:, 1] - sy0)))
    tr["start_index"] = start
    tr["finish_index"] = int(np.searchsorted(arc, (arc[start] + 70) % tr["total"])) % len(xy)
    models, sprites = decor(t)
    ice = ice_mask(t, ice_patches(t))
    models += hollow_boulders(t, models, sprites, ice, xy[start])
    image = paint(t, models, ice)
    grounds = grounds_image(t, models, sprites, ice)

    # Heights: grey level (red) + 1/256 (green)
    level = 128 + t["heights"] / HEIGHT_SCALE * 127
    level = np.clip(level, 0, 255.99)
    red = np.floor(level)
    green = np.clip(np.round((level - red) * 256), 0, 255)
    hm = np.stack([red, green, np.zeros_like(red)], axis=-1).astype(np.uint8)

    maps = ROOT / "img/maps"
    Image.fromarray(image).save(maps / f"{CID}.png", optimize=True)
    Image.fromarray(grounds).save(maps / f"{CID}-grounds.png", optimize=True)
    Image.fromarray(hm).save(maps / f"{CID}-heights.png", optimize=True)
    sky_image().save(maps / f"{CID}-background.png", optimize=True)
    lamp_image().save(ROOT / f"img/sprites/{CID}-lamp.png", optimize=True)
    if preview:
        Image.fromarray(image).resize((800, 800), Image.LANCZOS).save(preview)

    for m in models:
        m.pop("solid", None)
        m.pop("ridge", None)
        m.pop("tunnel", None)
    sx, sy = xy[start]
    dx, dy = xy[(start + 3) % len(xy)] - xy[start]
    bx, by, bw, bh = BELT
    data = {
        "id": CID,
        "name": "Frost Peak",
        "map": f"assets/img/maps/{CID}.png",
        "normales": f"assets/img/maps/{CID}-grounds.png",
        "background": f"assets/img/maps/{CID}-background.png",
        "backgroundTop": "#689cd6",
        "backgroundBottom": "#c4d6ec",
        "bgColor": "#9fc6ea",
        "music": "assets/m4a/pixel-speedster.m4a",
        "musicVolume": 0.5,
        "startPosition": {"x": round(sx), "y": round(sy)},
        "direction": round(heading(dx, dy)),
        "mapGrounds": [],
        "three": {},
        "checkpoints": checkpoints(t),
        "items": [],
        "sprites": {
            "lamp": {
                "texfile": f"assets/img/sprites/{CID}-lamp.png", "width": 5, "height": 10,
                "autorotate": True, "positions": [{"x": x, "y": y} for x, y in sprites["lamp"]],
            },
        },
        "buildings": [],
        "weather": {"type": "snow", "density": 0.55, "grip": 1},
        "gripMap": True,
        "water": {
            "colors": ["#%02x%02x%02x" % c for c in WATER],
            "tolerance": 0,
            "respawnDelay": 2200,
        },
        "lighting": {
            "ambient": 1,
            "ambientColor": "#ffffff",
            "shelterAmbient": 0.3,
            "minKartLight": 0.4,
            "skyLight": 1,
            "lights": [{"sprite": "lamp", "color": "#ffd890", "radius": 46, "intensity": 0.9,
                        "headX": 0, "headZ": 7, "glow": 5, "glowColor": "#806030"}],
        },
        "shelters": shelters(t),
        "conveyors": [{"x": bx, "y": by, "width": bw, "height": bh, "dx": 0, "dy": -1,
                       "boost": BELT_BOOST, "arrows": True}],
        "traps": snowball_traps(tr),
        "heightmap": f"assets/img/maps/{CID}-heights.png",
        "heightScale": HEIGHT_SCALE,
        "heightPrecise": True,
        "terrainCell": 8,
        "banks": True,
        "models": models,
    }
    (ROOT / f"json/maps/{CID}.json").write_text(json.dumps(data, separators=(",", ":")))
    kinds = tr["kinds"]
    hs = tr["hs"]
    down = sum(max(0.0, hs[i - 1] - hs[i]) and math.hypot(*(xy[i] - xy[i - 1])) for i in range(len(xy)))
    climb = sum(math.hypot(*(xy[i] - xy[i - 1])) for i in range(len(xy)) if kinds[i] == "gallery")
    print(f"{CID}: lap {tr['total']:.0f} px, heights {hs.min():.0f}..{hs.max():.0f}, "
          f"going down {down:.0f} px, gallery {climb:.0f} px, {len(models)} props, "
          f"{len(sprites['lamp'])} lamps, {len(data['checkpoints'])} checkpoints, "
          f"{len(data['shelters'])} shelters")


if __name__ == "__main__":
    main()
