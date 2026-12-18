"""
Boost pads on the island's long empty roads: the races' boost belt (its chevrons
running its way, world/belts.ts) laid flat in the road's axis on its long straight
stretches; driving over one gives a short boost (hub-boost.ts, whatever the engine
class).

- Only the island's own roads (not the circuits' tracks, the trails nor the tunnel's
  approaches), each densified every STEP px.
- A pad's centre: its road straight over STRAIGHT px each way (every point of that
  stretch within BEND px of the chord between its ends: far from the bends), at least
  END_KEEP px from the road's ends, JUNCTION_KEEP px from every other road's centreline
  (no crossroads, no road running beside), out of the city (its biome, the road's
  stretches through the town: roadTown), off the bridges, the water and the lava
  under its footprint and BRIDGE_KEEP px along the road each way, out of the circuits'
  squares (BOX_KEEP px round them), SITE_KEEP px from the sites (their arches) and
  TUNNEL_KEEP px from the tunnels' axes.
- The candidates scored by their straightness (a little random: SEED + 2700,
  local_random.py, by position), taken greedily APART px from each other, at most
  MAX_PADS.
- Each pad: [x, y, its way in degrees (atan2(dy, dx), map px), the ground's height at
  its back end and at its front end (px)]: island.json's boostPads, drawn instanced
  (one mesh for all, its height from here: seen from afar, before the ground is
  loaded), raised over every point of the ground under it. Its way along the road,
  one way or the other at random; no arrow on it, it boosts both ways.

island1_map.py's export calls place_boost_pads last, once every road's ground is
evened; check_island.py checks each pad with pad_faults (on its road's centreline, in
its axis, off the bridges, out of the city).
"""

import math

import numpy as np
from scipy.spatial import cKDTree

from local_random import local_uniform

#: The pad's size (map px): along the road, across it (hub-boost.ts PAD_LENGTH, PAD_WIDTH)
#: (small and square-ish: pads to compose courses with, driven over either way)
PAD_LENGTH = 40
PAD_WIDTH = 28
#: The roads densified every STEP px
STEP = 8
#: Straight this far each way of the pad (px), within BEND px of the chord
STRAIGHT = 360
BEND = 6.0
#: Keep-outs (px)
END_KEEP = 500
JUNCTION_KEEP = 420
BRIDGE_KEEP = 240
BOX_KEEP = 300
SITE_KEEP = 700
TUNNEL_KEEP = 500
#: Two pads at least this far apart (px), at most this many
APART = 1200
MAX_PADS = 48
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
#: check: a pad's centre at most this far from its road's centreline (px), its way at
#: most this far from the road's (degrees)
CENTRE_TOL = 4.0
AXIS_TOL = 6.0


def densify(road, step=STEP):
    """A polyline (px) every ~step px: (points, their distance along it)"""
    pts = np.asarray(road, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    t = np.linspace(0, s[-1], max(2, int(s[-1] // step) + 1))
    return np.stack([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])], 1), t


def _seg_distance(p, a, b):
    a, b, p = np.asarray(a, float), np.asarray(b, float), np.asarray(p, float)
    d = b - a
    t = np.clip(np.dot(p - a, d) / max(np.dot(d, d), 1e-9), 0, 1)
    return float(np.hypot(*(p - a - t * d)))


def _footprint(x, y, ux, uy, margin=8):
    """The pad's points (px) every ~8 px, `margin` px round it"""
    out = []
    for a in np.arange(-PAD_LENGTH / 2 - margin, PAD_LENGTH / 2 + margin + 1, 8):
        for c in np.arange(-PAD_WIDTH / 2 - margin, PAD_WIDTH / 2 + margin + 1, 8):
            out.append((x + a * ux - c * uy, y + a * uy + c * ux))
    return out


def _flag(attrs, cell, x, y):
    j = min(attrs.shape[0] - 1, max(0, int(round(y / cell))))
    i = min(attrs.shape[1] - 1, max(0, int(round(x / cell))))
    return int(attrs[j, i])


def height_at(h, cell, x, y):
    """The ground's height (px) on the mesh's facets (island.ts heightAt)"""
    gx = min(max(x / cell, 0.0), h.shape[1] - 1.001)
    gy = min(max(y / cell, 0.0), h.shape[0] - 1.001)
    i, j = int(gx), int(gy)
    fx, fy = gx - i, gy - j
    if fx >= fy:
        return (1 - fx) * h[j, i] + (fx - fy) * h[j, i + 1] + fy * h[j + 1, i + 1]
    return (1 - fy) * h[j, i] + fx * h[j + 1, i + 1] + (fy - fx) * h[j + 1, i]


def place_boost_pads(roads, n_island, town, h, attrs, biome, city, boxes, sites,
                     tunnels, cell, seed):
    """The pads (see the module): `roads` every road the engine knows (px), the first
    n_island the island's own; `town` each road's stretches through the town; `boxes`
    the circuits' squares (x0, y0, x1, y1 px); `sites` (x, y) px; `tunnels` island.json's"""
    dense = [densify(r) for r in roads]
    owner = np.concatenate([np.full(len(p), k) for k, (p, _) in enumerate(dense)])
    tree = cKDTree(np.concatenate([p for p, _ in dense]))
    sites = np.asarray(sites, float)
    reach = int(STRAIGHT // STEP)
    candidates = []
    for k in range(n_island):
        pts, s = dense[k]
        if s[-1] < 2 * (END_KEEP + STRAIGHT):
            continue
        for i in range(reach, len(pts) - reach, 4):
            if s[i] < END_KEEP or s[-1] - s[i] < END_KEEP:
                continue
            if any(a - BRIDGE_KEEP <= s[i] <= b + BRIDGE_KEEP for a, b in town[k]):
                continue
            a, b = pts[i - reach], pts[i + reach]
            chord = b - a
            length = math.hypot(*chord)
            ux, uy = chord / length
            window = pts[i - reach:i + reach + 1]
            off = np.abs((window[:, 0] - a[0]) * uy - (window[:, 1] - a[1]) * ux)
            if off.max() > BEND:
                continue
            x, y = pts[i]
            if any(owner[n] != k for n in tree.query_ball_point((x, y), JUNCTION_KEEP)):
                continue
            if len(sites) and np.hypot(*(sites - (x, y)).T).min() < SITE_KEEP:
                continue
            if any(x0 - BOX_KEEP <= x <= x1 + BOX_KEEP and y0 - BOX_KEEP <= y <= y1 + BOX_KEEP
                   for x0, y0, x1, y1 in boxes):
                continue
            if any(_seg_distance((x, y), t["a"][:2], t["b"][:2]) < TUNNEL_KEEP
                   for t in tunnels):
                continue
            j0 = max(0, i - BRIDGE_KEEP // STEP)
            j1 = min(len(pts), i + BRIDGE_KEEP // STEP + 1)
            if any(_flag(attrs, cell, px, py) & A_BRIDGE for px, py in pts[j0:j1]):
                continue
            if any(_flag(attrs, cell, px, py) & (A_WATER | A_LAVA | A_BRIDGE) or
                   biome[min(biome.shape[0] - 1, int(round(py / cell))),
                         min(biome.shape[1] - 1, int(round(px / cell)))] == city
                   for px, py in _footprint(x, y, ux, uy)):
                continue
            # (its way: the road's here, one way or the other)
            way = local_uniform(seed, x, y, n=2).ravel()
            if way[0] < 0.5:
                ux, uy = -ux, -uy
            candidates.append((off.max() + way[1] * 2.0, k, x, y, ux, uy))
    candidates.sort(key=lambda c: c[0])
    pads = []
    for _, k, x, y, ux, uy in candidates:
        if len(pads) >= MAX_PADS:
            break
        if any(math.hypot(x - p[0], y - p[1]) < APART for p in pads):
            continue
        back = height_at(h, cell, x - ux * PAD_LENGTH / 2, y - uy * PAD_LENGTH / 2)
        front = height_at(h, cell, x + ux * PAD_LENGTH / 2, y + uy * PAD_LENGTH / 2)
        # (the flat pad raised over every point of the ground under it: never buried
        # in the road where the ground bulges between its ends or across it)
        rise = 0.0
        for a in np.linspace(-0.5, 0.5, 9):
            for c in np.linspace(-0.5, 0.5, 5):
                gx = x + ux * a * PAD_LENGTH - uy * c * PAD_WIDTH
                gy = y + uy * a * PAD_LENGTH + ux * c * PAD_WIDTH
                plane = back + (front - back) * (a + 0.5)
                rise = max(rise, height_at(h, cell, gx, gy) - plane)
        back, front = back + rise, front + rise
        pads.append([int(round(x)), int(round(y)),
                     round(math.degrees(math.atan2(uy, ux)), 1),
                     round(float(back), 1), round(float(front), 1)])
    return pads


def pad_faults(pads, roads, n_island, attrs, biome, city, cell):
    """The pads off their road's centreline or its axis, on a bridge (its footprint),
    in the city: [(pad, why)]"""
    faults = []
    dense = [densify(r)[0] for r in roads[:n_island]]
    for pad in pads:
        x, y, deg = pad[:3]
        best = None
        for pts in dense:
            d = np.hypot(pts[:, 0] - x, pts[:, 1] - y)
            n = int(np.argmin(d))
            if best is None or d[n] < best[0]:
                best = (float(d[n]), pts, n)
        dist, pts, n = best
        if dist > CENTRE_TOL:
            faults.append((pad, "off its road by %.0f px" % dist))
            continue
        a, b = pts[max(0, n - 4)], pts[min(len(pts) - 1, n + 4)]
        road_deg = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
        turn = abs((deg - road_deg + 90) % 180 - 90)
        if turn > AXIS_TOL:
            faults.append((pad, "%.0f degrees off its road's axis" % turn))
        ux, uy = math.cos(math.radians(deg)), math.sin(math.radians(deg))
        foot = _footprint(x, y, ux, uy, 0)
        if any(_flag(attrs, cell, px, py) & A_BRIDGE for px, py in foot):
            faults.append((pad, "on a bridge"))
        if any(biome[min(biome.shape[0] - 1, int(round(py / cell))),
                     min(biome.shape[1] - 1, int(round(px / cell)))] == city
               for px, py in foot):
            faults.append((pad, "in the city"))
    return faults
