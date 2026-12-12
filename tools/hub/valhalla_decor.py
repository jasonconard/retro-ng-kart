"""
Valhalla's crater dressed (after its relief, valhalla_crater.py, and its gate,
valhalla_gate.py), from the player's picture: a Viking hall on the rock peak in the
middle, low walls of stone blocks carved with glowing runes along the track,
runestones, braziers burning green, posts carved in dragon heads, banners on masts,
dead trees white with frost, the spirits of fallen warriors over the lake.

One new prop type, drawn in variants (hub-props.ts valhallaPropParts, the prop's 6th
number, a bit each): `valhallaprop` 1 a low wall's section (three stone blocks, 16
model units along its x, runes glowing blue on both faces: solid), 2 the same, bare
(one in WALL_BARE), 4 a brazier burning green, 8 a post carved in a dragon's head, 16
a banner on its mast, 32 a dead tree white with frost, its roots out, 64 a fallen
warrior's spirit (glowing, floating: not solid). The hall is the hall of the fallen's
(`longhall` 1, bigger), the runestones its own (`nordprop` 1).

- the hall on the peak's level top (the spec's `crater.peak`), its doors toward the
  start; two braziers and two dragon posts at its doors, banners at its corners,
  a ring of runestones and two dead trees round its
  top's rim;
- the low walls (WALL_OUT px from the centerline, solid) where the track's edge falls
  to the lake: round the outer side of the corners that have the pit outside (the two
  notches' causeways) and WALL_LEAD px of their straights, and in runs of WALL_RUN
  sections every WALL_EVERY px along the other edges over the pit; the inner side of
  the other corners left open (a real drop: cut the corner and fall);
- the braziers every BRAZIER_EVERY px along the lap, one side then the other,
  BRAZIER_OUT px from the centerline; their green light on the ground at night one
  box of the glow map (`light_layer`, as Forêt Potage's lamps: potage_lights.py);
- dragon posts in pairs at the start, at the gate's inner forecourt and outside its
  outer portal, and on the ledge's side of each corner; banners in pairs between the
  braziers on the ledge's side; runestones along the ledge at the wall's foot;
- dead trees on the ledges and the terraces behind the notches, where the ground is
  level;
- the spirits over the lake, SPIRIT_OUT px off the track's edge (check_island.py
  WET_OK: floating over the water).

Nothing within SITE_KEEP px of the start (its arch), on the spur road or its
forecourts (but the gate's own pieces beside them), on an anti-gravity section (its
wall and ZONE_KEEP px), on another piece or on the circuit's own props.

Along the island's own lap (circuits.py `detour`, valhalla_detour.py: a figure of
eight on two levels): nothing laid from its points over its two passages (their
bridges, their tunnels: the lake beside them, the peak's top over them) nor within
DETOUR_KEEP px of them (the mist MIST_KEEP px further: off the tunnels' mouths); a
pair of dragon posts at each bridge's end on the ground's side, a green glow before
each of its four portals; a low wall of rune blocks (`divider`) between the last
ramp and the grid's straight, side by side there: no way across.

Random numbers: `np.random.default_rng(SEED + 2810)`. island1_map.py's export calls
`dress_crater` right after `lay_gate`.
"""

import math

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from circuit_features import zone_distance, zone_reach
from circuits import map_size, start_px, to_island
from valhalla_detour import frames as detour_frames
from neon_rooftop import splash_light
from soup_forest import facing
from tina_ring import zone_spots
from tunnels import _height
from valhalla_hall import GREAT_HALL, RUNESTONE

#: The variants' bits (hub-props.ts valhallaPropParts)
WALL, WALL_PLAIN, BRAZIER, POST, BANNER, TREE, SPIRIT = 1, 2, 4, 8, 16, 32, 64
#: The hall on the peak: its scale %, its half footprint (model units: island.ts
#: SOLID_VARIANTS longhall 1)
HALL_SCALE = 165
HALL_HALF = (17, 37)
#: The low walls: px from the centerline, a section's length (model units), their
#: scale %, one bare every this many; px of a corner's straights walled too; on the
#: other edges over the pit: runs of this many sections every this far (px)
WALL_OUT = 60
WALL_SECTION = 16
WALL_SCALE = 100
WALL_BARE = 3
WALL_LEAD = 96
WALL_RUN = 4
WALL_EVERY = 300
#: An edge over the pit: the ground this far from the centerline (px) this much lower
#: than the track (px) at least
DROP_AT = 104
DROP = 24
#: The braziers: one every this far along the lap (px), this far from the centerline,
#: their scale %; slid along the lap by these (px) to find room; their flame's light
#: on the ground: color (sRGB), strength, spread (cells); the hall's own glow (at its
#: doors); the box's margin (cells), the light's strongest (linear, as Forêt Potage's)
BRAZIER_EVERY = 290
BRAZIER_OUT = 66
BRAZIER_SCALE = (125, 145)
SLIDES = (0, 36, -36, 72, -72)
BRAZIER_LIGHT = ((70, 255, 160), 1.0, 2.6)
HALL_LIGHT = ((90, 255, 170), 1.2, 4.5)
GATE_LIGHT = ((70, 255, 160), 0.9, 3.2)
LIGHT_PAD = 11
LIGHT_MAX = 1.0
#: The dragon posts, the banners, the runestones: px from the centerline, scale %
POST_OUT = 68
POST_SCALE = (120, 140)
BANNER_OUT = 70
BANNER_SCALE = (120, 150)
RUNE_OUT = (82, 96)
RUNE_SCALE = (150, 200)
RUNE_EVERY = 240
#: The dead trees: how many, scale range %, px from the centerline (range)
TREES = (46, (110, 190), (84, 210))
#: The spirits: how many, scale range %, px from the track's edge (range)
SPIRITS = (9, (150, 200), (64, 120))
SPIRIT_APART = 260
#: The mist (`helmist`, 44 model units across): how many patches, scale range %, px
#: from the centerline (range: the ledges, the lake under the cliffs), px between two
MIST = (54, (180, 300), (190, 360))
MIST_APART = 120
#: The ground level enough for a piece: its height within this of the track's there
#: (px: on the ledge, not up the wall nor down the cliff), its slope under its foot
#: (px per px)
LEVEL = 6.0
SLOPE = 0.4
#: px kept from the start, the spur road's centre, an anti-gravity section's wall
SITE_KEEP = 150
SPUR_KEEP = 44
ZONE_KEEP = 26
#: px kept from the island lap's detour's axis (valhalla_detour.py: its road at its
#: ends, its bridges; the walls along the ring's edge open there); a dragon post each
#: side of each bridge's end on the ring's side: px before the deck, px from the axis
DETOUR_KEEP = 78
#: (its mist this much further from them: a sheet of it before a tunnel's mouth is a
#: pale wall seen from inside)
MIST_KEEP = 120
BRIDGE_POST = (18, 62)
#: The pieces' radius (model units): their foot, by variant
FOOT = {BRAZIER: 2.6, POST: 1.8, BANNER: 1.2, TREE: 3.4, SPIRIT: 0.0}
RUNE_FOOT = 3.0
TRIES = 80


def _unit(v):
    return v / max(float(np.hypot(*v)), 1e-9)


def dress_crater(fin, props, prop_types, cell, spec, track, zones, scale_k, seed):
    """The crater's pieces (see above). `track`: its centerline (island px, a loop);
    `zones`: its anti-gravity sections (island px). Returns (the props, the lights'
    spots as splash_light's)"""
    rng = np.random.default_rng(seed)
    size = map_size(spec)
    kind = prop_types.index("valhallaprop")
    nord = prop_types.index("nordprop")
    hall_type = prop_types.index("longhall")
    half = spec["road_half"]
    n = len(track)
    step = float(np.hypot(*np.diff(np.r_[track, track[:1]], axis=0).T).mean())
    tree = cKDTree(track)
    site = np.array(start_px(spec), float)
    x0, y0 = spec["x0"], spec["y0"]
    peak = np.array(to_island(spec, *spec["crater"]["peak"][:2], size), float)
    gate = fin.get("hel_gate")
    gy, gx = np.gradient(fin["h"][y0 // cell - 40:(y0 + size) // cell + 41,
                                  x0 // cell - 40:(x0 + size) // cell + 41], cell)
    slope = np.hypot(gx, gy)
    track_h = _height(fin, cell, track[:, 0], track[:, 1])

    def way(k, span=4):
        return _unit(track[(k + span) % n] - track[(k - span) % n])

    def right(k):
        # (the driving direction's right, the map's y down)
        t = way(k)
        return np.array([-t[1], t[0]])

    def height(p):
        return float(_height(fin, cell, p[0], p[1]))

    def wet(p):
        return bool(fin["water"][int(round(p[1] / cell)), int(round(p[0] / cell))])

    def steep(p):
        j = int(round(p[1] / cell)) - (y0 // cell - 40)
        i = int(round(p[0] / cell)) - (x0 // cell - 40)
        return float(slope[j, i]) if 0 <= j < slope.shape[0] and \
            0 <= i < slope.shape[1] else 9.0

    def over_pit(k, side):
        """The track's edge on this side falling to the pit"""
        p = track[k % n] + side * right(k) * DROP_AT
        return track_h[k % n] - height(p) >= DROP

    def spur_distance(p):
        if gate is None:
            return np.inf
        r = np.asarray(p, float) - gate["start"]
        t = float(np.clip(r @ gate["u"], 0, gate["length"]))
        return float(np.hypot(*(r - t * gate["u"])))

    detours = detour_frames(spec) if "detour" in spec else []

    def detour_distance(p):
        best = np.inf
        for detour in detours:
            r = np.asarray(p, float) - detour["start"]
            t = float(np.clip(r @ detour["u"], 0, detour["length"]))
            best = min(best, float(np.hypot(*(r - t * detour["u"]))))
        return best

    # (the lap's points over its passages, between their abutments: their bridges and
    # tunnels, no piece laid from them: the ground beside them the lake's, over them
    # the peak's top)
    on_way = np.zeros(n, bool)
    for detour in detours:
        r = track - detour["start"]
        t = r[:, 0] * detour["u"][0] + r[:, 1] * detour["u"][1]
        s = r[:, 0] * detour["n"][0] + r[:, 1] * detour["n"][1]
        on_way |= (np.abs(s) < 3.0) & (t > detour["ends"][0]) & (t < detour["ends"][1])

    def allowed(p, clear=0.0, spur_keep=SPUR_KEEP):
        """Off the anti-gravity sections, the start, the spur road and the island
        lap's detour"""
        if any(zone_distance(z, p[0], p[1]) < zone_reach(z) + ZONE_KEEP + clear
               for z in zones):
            return False
        if detour_distance(p) < DETOUR_KEEP + clear:
            return False
        if np.hypot(*(p - site)) < SITE_KEEP + clear:
            return False
        return spur_distance(p) >= spur_keep + clear

    def level(p, k=None):
        """Dry ground, level enough, at the track's height (the ledge)"""
        if wet(p) or steep(p) > SLOPE:
            return False
        k = int(tree.query(p)[1]) if k is None else k % n
        return abs(height(p) - track_h[k]) <= LEVEL

    # The props there already (the circuit's own trees and runestones): kept clear
    kept = np.array([(p[1], p[2], max(8 * scale_k * p[3] / 100, 24.0)) for p in props
                     if x0 - 520 <= p[1] <= x0 + size + 520 and
                     y0 - 520 <= p[2] <= y0 + size + 520], float).reshape(-1, 3)
    discs = []             # (x, y, radius) of the pieces laid
    out = []
    spots = []
    counts = {}

    def on_kept(p, r):
        return len(kept) and bool((np.hypot(kept[:, 0] - p[0], kept[:, 1] - p[1]) <
                                   kept[:, 2] + r).any())

    def on_piece(p, r, gap=4.0):
        return any(math.hypot(p[0] - x, p[1] - y) < r + q + gap for x, y, q in discs)

    def lay(type_, bit, p, scale, rot, r, name):
        if on_kept(p, r) or on_piece(p, r):
            return False
        discs.append((p[0], p[1], r))
        out.append([type_, int(round(p[0])), int(round(p[1])), int(round(scale)),
                    int(round(rot)) % 360, bit])
        counts[name] = counts.get(name, 0) + 1
        return True

    def piece(bit, p, scale, rot, name):
        return lay(kind, bit, p, scale, rot, FOOT[bit] * scale_k * scale / 100, name)

    def light(p, glow):
        tint, power, spread = glow
        spots.append((float(p[0]), float(p[1]), tint, power, spread))

    # --- The hall on the peak, its doors toward the start; its doors' braziers and
    # dragon posts, its corners' banners, its rim's runestones
    to_start = _unit(site - peak)
    across = np.array([-to_start[1], to_start[0]])
    k_hall = scale_k * HALL_SCALE / 100
    hx, hy = HALL_HALF[0] * k_hall, HALL_HALF[1] * k_hall
    top = spec["crater"]["peak"][3]
    assert math.hypot(hx, hy) <= top - 4, "the hall wider than the peak's top"
    discs.append((peak[0], peak[1], hx - 6))
    out.append([hall_type, int(round(peak[0])), int(round(peak[1])), HALL_SCALE,
                int(round(facing(*to_start))) % 360, GREAT_HALL])
    counts["hall"] = 1
    door = peak + to_start * (hy + 10)
    for s in (-1, 1):
        p = door + s * across * 22
        if piece(BRAZIER, p, 150, 0, "brazier"):
            light(p, BRAZIER_LIGHT)
        piece(POST, door + s * across * 34 - to_start * 4, 140,
              facing(*to_start), "post")
        for e in (-1, 1):
            piece(BANNER, peak + s * across * (hx + 9) + e * to_start * (hy - 14), 150,
                  facing(*(s * across)), "banner")
    light(door + to_start * 8, HALL_LIGHT)
    ring = top - 12
    a0 = math.atan2(to_start[1], to_start[0])
    for m, a in enumerate(a0 + np.radians([70, 110, 150, 210, 250, 290])):
        p = peak + ring * np.array([math.cos(a), math.sin(a)])
        if m in (2, 3):
            piece(TREE, p, 150, rng.uniform(0, 360), "tree")
        else:
            lay(nord, RUNESTONE, p, 180, facing(*(peak - p)),
                RUNE_FOOT * scale_k * 1.8, "runestone")

    # --- The gate: dragon posts, runestones and banners beside its forecourts, a
    # green glow before each portal
    if gate is not None:
        u, nn = gate["u"], gate["n"]
        for t, bit, name, scale, off in (
                (gate["ta"] - 56, POST, "post", 150, 50),
                (gate["ta"] - 104, None, "runestone", 190, 54),
                (gate["ta"] - 150, BANNER, "banner", 150, 50),
                (gate["tb"] + 52, POST, "post", 140, 46)):
            for s in (-1, 1):
                p = gate["start"] + t * u + s * off * nn
                if wet(p):
                    continue
                rot = facing(*(-s * nn))
                if bit is None:
                    lay(nord, RUNESTONE, p, scale, rot, RUNE_FOOT * scale_k * scale / 100,
                        name)
                else:
                    piece(bit, p, scale, rot, name)
        for t in (gate["ta"] - 30, gate["tb"] + 30):
            light(gate["start"] + t * u, GATE_LIGHT)

    # --- The island lap's bridges: a pair of dragon posts at each one's end on the
    # lap's side, where the ground carries them; a green glow before each portal
    for detour in detours:
        before, aside = BRIDGE_POST
        for t in (detour["decks"][0][0] - before, detour["decks"][1][1] + before):
            at = detour["start"] + t * detour["u"]
            for s in (-1, 1):
                p = at + s * aside * detour["n"]
                if not wet(p) and steep(p) <= SLOPE and \
                        abs(height(p) - height(at)) <= LEVEL:
                    piece(POST, p, 150, facing(*(-s * detour["n"])), "post")
        for t in (detour["ta"] - 30, detour["tb"] + 30):
            light(detour["start"] + t * detour["u"], GATE_LIGHT)

    # --- The start: a pair of dragon posts just past its arch's reach
    first = int(tree.query(site)[1])
    k = int(first + (SITE_KEEP + 14) / step) % n
    for s in (-1, 1):
        p = track[k] + s * right(k) * POST_OUT
        if level(p, k) or not wet(p):
            piece(POST, p, 140, facing(*(track[k] - p)), "post")

    # --- The low walls: where the track's edge falls to the pit
    length = WALL_SECTION * scale_k * WALL_SCALE / 100

    def wall_line(line):
        """Sections along a polyline (px), end to end"""
        line = np.array(line, float)
        seg = np.hypot(*np.diff(line, axis=0).T)
        arc = np.r_[0, np.cumsum(seg)]
        count = int(arc[-1] // length)
        start = (arc[-1] - count * length) / 2
        for m in range(count):
            a, b = (np.array([np.interp(start + (m + e) * length, arc, line[:, 0]),
                              np.interp(start + (m + e) * length, arc, line[:, 1])])
                    for e in (0, 1))
            mid = (a + b) / 2
            if not allowed(mid, 0, SPUR_KEEP + 30) or on_kept(mid, length / 2) or \
                    on_piece(mid, length / 2 - 4, 0.0) or wet(mid):
                continue
            d, at = tree.query(mid)
            if d < half + 4 or abs(height(mid) - track_h[at]) > LEVEL:
                continue
            bare = counts.get("wall", 0) % WALL_BARE == WALL_BARE - 1
            # (the section along the model's x: turned about z, the map's y down)
            rot = math.degrees(math.atan2(-(b[1] - a[1]), b[0] - a[0]))
            discs.append((mid[0], mid[1], length / 2 - 4))
            out.append([kind, int(round(mid[0])), int(round(mid[1])), WALL_SCALE,
                        int(round(rot)) % 360, WALL_PLAIN if bare else WALL])
            counts["wall"] = counts.get("wall", 0) + 1

    # (between the last ramp and the grid's straight, side by side: no way across)
    if "divider" in spec.get("detour", {}):
        line = np.array([to_island(spec, x, y, size)
                         for x, y in spec["detour"]["divider"]], float)
        seg = np.hypot(*np.diff(line, axis=0).T)
        arc = np.r_[0, np.cumsum(seg)]
        count = int(arc[-1] // length)
        for m in range(count):
            a, b = (np.array([np.interp((arc[-1] - count * length) / 2 + (m + e) * length,
                                        arc, line[:, 0]),
                              np.interp((arc[-1] - count * length) / 2 + (m + e) * length,
                                        arc, line[:, 1])]) for e in (0, 1))
            mid = (a + b) / 2
            if wet(mid) or tree.query(mid)[0] < half + 6 or on_kept(mid, length / 2):
                continue
            rot = math.degrees(math.atan2(-(b[1] - a[1]), b[0] - a[0]))
            discs.append((mid[0], mid[1], length / 2 - 4))
            out.append([kind, int(round(mid[0])), int(round(mid[1])), WALL_SCALE,
                        int(round(rot)) % 360, WALL if m % WALL_BARE else WALL_PLAIN])
            counts["divider"] = counts.get("divider", 0) + 1

    # (the corners: the sharpest point of each run of turning points)
    span = max(1, int(round(9.0 / step)))
    ahead = np.roll(track, -span, 0) - track
    back = track - np.roll(track, span, 0)
    cross = ahead[:, 0] * back[:, 1] - ahead[:, 1] * back[:, 0]
    turn = np.degrees(np.arctan2(cross, (ahead * back).sum(1)))
    lab, count = ndimage.label(np.abs(np.r_[turn, turn]) >= 20.0)
    corners = sorted({int(np.argmax(np.where(lab == c, np.abs(np.r_[turn, turn]), 0))) % n
                      for c in range(1, count + 1)})
    lead = int(round(WALL_LEAD / step))
    walled = np.zeros(n, bool)
    for k in corners:
        t1, t2 = way(k - 12), way(k + 12)
        turning = float(t1[0] * t2[1] - t1[1] * t2[0])
        # (its outer side: the left of a turn to the right)
        out_side = -1.0 if turning > 0 else 1.0
        if not over_pit(k - lead // 2, out_side) and not over_pit(k + lead // 2, out_side):
            # (the ledge outside: a dragon post there, on the corner's bisector)
            p = track[k] + _unit(out_side * (right(k - 12) + right(k + 12))) * POST_OUT
            if allowed(p) and level(p, k):
                piece(POST, p, int(rng.uniform(*POST_SCALE)), facing(*(track[k] - p)),
                      "post")
            continue
        n1 = out_side * np.array([-t1[1], t1[0]])
        n2 = out_side * np.array([-t2[1], t2[0]])
        v = track[k]
        line = [track[(k - j) % n] + n1 * WALL_OUT for j in range(lead, 0, -4)]
        a1, a2 = math.atan2(n1[1], n1[0]), math.atan2(n2[1], n2[0])
        sweep = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        line += [v + WALL_OUT * np.array([math.cos(a1 + sweep * t),
                                          math.sin(a1 + sweep * t)])
                 for t in np.linspace(0, 1, 9)]
        line += [track[(k + j) % n] + n2 * WALL_OUT for j in range(4, lead + 1, 4)]
        wall_line(line)
        walled[np.arange(k - lead, k + lead + 1) % n] = True
    # (the other edges over the pit: short runs, gaps between them)
    reach = int(round(WALL_RUN * length / 2 / step))
    every = int(round(WALL_EVERY / step))
    for side in (-1, 1):
        for k in range(first + every // 2 + (every // 2 if side > 0 else 0), first + n,
                       every):
            ks = np.arange(k - reach, k + reach + 1) % n
            if walled[ks].any() or not all(over_pit(j, side) for j in ks[::6]):
                continue
            if any(np.abs((ks[len(ks) // 2] - c + n // 2) % n - n // 2) < lead
                   for c in corners):
                continue
            wall_line([track[j] + side * right(j) * WALL_OUT for j in ks[::4]])

    # --- The braziers along the lap, one side then the other
    braziers = max(1, int(round(n * step / BRAZIER_EVERY)))
    for m in range(braziers):
        side = 1 if m % 2 else -1
        scale = int(rng.uniform(*BRAZIER_SCALE))
        for slide in SLIDES:
            k = int(first + (m + 0.5) * n / braziers + slide / step) % n
            p = track[k] + side * right(k) * BRAZIER_OUT
            if on_way[k] or not allowed(p, 10) or \
                    tree.query(p)[0] < BRAZIER_OUT - 4 or not level(p, k):
                continue
            if piece(BRAZIER, p, scale, rng.uniform(0, 360), "brazier"):
                light(p, BRAZIER_LIGHT)
                break

    # --- Banners in pairs between the braziers, runestones along the ledge: on the
    # ledge's side only (the wall behind them)
    for m in range(braziers):
        k = int(first + m * n / braziers) % n
        for side in (-1, 1):
            if on_way[k] or over_pit(k, side):
                continue
            p = track[k] + side * right(k) * BANNER_OUT
            if allowed(p, 10) and tree.query(p)[0] >= BANNER_OUT - 4 and level(p, k):
                piece(BANNER, p, int(rng.uniform(*BANNER_SCALE)),
                      facing(*(track[k] - p)), "banner")
    for m in range(int(n * step / RUNE_EVERY)):
        k = int(first + (m + 0.3 + 0.4 * rng.uniform()) * RUNE_EVERY / step) % n
        side = 1 if rng.uniform() < 0.5 else -1
        for s in (side, -side):
            if on_way[k] or over_pit(k, s):
                continue
            d = rng.uniform(*RUNE_OUT)
            p = track[k] + s * right(k) * d
            scale = int(rng.uniform(*RUNE_SCALE))
            if allowed(p, 10) and tree.query(p)[0] >= d - 4 and not wet(p) and \
                    steep(p) <= SLOPE * 1.5 and \
                    lay(nord, RUNESTONE, p, scale, facing(*(track[k] - p)),
                        RUNE_FOOT * scale_k * scale / 100, "runestone"):
                break

    # --- The dead trees, where the ground is level (the ledges, the terraces)
    wanted, scales, out_range = TREES
    placed = 0
    for _ in range(wanted * TRIES):
        if placed >= wanted:
            break
        k = int(rng.integers(n))
        side = 1 if rng.uniform() < 0.5 else -1
        d = rng.uniform(*out_range)
        scale = int(rng.uniform(*scales))
        p = track[k] + side * right(k) * d
        if on_way[k] or not allowed(p, 12) or wet(p) or steep(p) > SLOPE or \
                tree.query(p)[0] < min(d, out_range[0]) - 2 or \
                abs(height(p) - track_h[k]) > 3 * LEVEL:
            continue
        if piece(TREE, p, scale, rng.uniform(0, 360), "tree"):
            placed += 1

    # --- The spirits over the lake, beside the track
    wanted, scales, out_range = SPIRITS
    placed = 0
    spirits = []
    for _ in range(wanted * TRIES):
        if placed >= wanted:
            break
        k = int(rng.integers(n))
        side = 1 if rng.uniform() < 0.5 else -1
        d = half + rng.uniform(*out_range)
        p = track[k] + side * right(k) * d
        if not wet(p) or tree.query(p)[0] < d - 2 or detour_distance(p) < DETOUR_KEEP \
                or any(math.hypot(p[0] - x, p[1] - y) < SPIRIT_APART for x, y in spirits):
            continue
        spirits.append((p[0], p[1]))
        out.append([kind, int(round(p[0])), int(round(p[1])), int(rng.uniform(*scales)),
                    int(round(facing(*(track[k] - p)))) % 360, SPIRIT])
        counts["spirit"] = counts.get("spirit", 0) + 1
        placed += 1

    # --- The mist lying on the ground and the lake (not up the wall, not on the peak)
    wanted, scales, out_range = MIST
    mist_type = prop_types.index("helmist")
    mists = []
    for _ in range(wanted * TRIES):
        if len(mists) >= wanted:
            break
        k = int(rng.integers(n))
        side = 1 if rng.uniform() < 0.5 else -1
        d = rng.uniform(*out_range)
        p = track[k] + side * right(k) * d
        if on_way[k] or not (x0 <= p[0] <= x0 + size and y0 <= p[1] <= y0 + size) or \
                tree.query(p)[0] < min(d, out_range[0]) - 2 or \
                height(p) > track_h[k] + LEVEL or \
                detour_distance(p) < DETOUR_KEEP + MIST_KEEP or \
                any(zone_distance(z, p[0], p[1]) < zone_reach(z) + 60 for z in zones) or \
                any(math.hypot(p[0] - x, p[1] - y) < MIST_APART for x, y in mists):
            continue
        mists.append((p[0], p[1]))
        out.append([mist_type, int(round(p[0])), int(round(p[1])),
                    int(rng.uniform(*scales)), int(rng.uniform(0, 360))])
    counts["mist"] = len(mists)

    # (its anti-gravity section's neon washing the ground beside it, as Circuit Tina's)
    spots += zone_spots(zones)
    print("Valhalla's crater: %s; %d lights" % (
        ", ".join("%s %d" % kv for kv in sorted(counts.items())), len(spots)))
    return props + out, spots


def light_layer(spots, cell, exposure, strongest):
    """The braziers' green light on the ground at night (linear RGB, a pixel per cell,
    as island1_map.py's glow maps) and its box (cells): one light of the map, as
    bright as Forêt Potage's lamps (LIGHT_MAX)"""
    return splash_light(spots, cell, exposure, max(strongest, LIGHT_MAX), LIGHT_PAD)
