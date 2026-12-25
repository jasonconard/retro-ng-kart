"""
The big map's zones (painted_map.py): the island's regions, the notebook's
(carnet-catalog.ts CARNET_REGIONS) read from its biomes, where to write their names, and
the borders between them; thinner, those between the biomes of a same region.
"""

import numpy as np
from scipy import ndimage as nd

CELL = 16
#: Each biome's region
REGIONS = {
    "city": "ville", "meadow": "campagne", "sakura": "sakura", "bamboo": "bambou",
    "forest": "nord", "taiga": "nord", "mushroom": "nord", "helcrater": "nord",
    "tundra": "toundra", "rock": "montagne", "snow": "montagne", "jungle": "volcan",
    "volcano": "volcan", "forgevalley": "volcan", "basalt": "basalte", "blacksand": "volcan",
    "sandstone": "gres", "desert": "desert", "redcanyon": "desert", "gorge": "desert",
    "crystalwaste": "desert", "swamp": "sud", "wasteland": "sud",
}
#: The red ground west of there (cells) is the Mars base's: the south's, not the desert's
MARS_WEST = 600
#: Smaller patches (cells) taken by what is round them
SPECK_REGION, SPECK_BIOME = 5000, 2500
#: ... and a bigger one too when a single region is all round it (an arena's square)
ENCLAVE = 16000
SHORTEST = 24  # cells: the borders' pieces left out under it
SMOOTH = 3.0  # points: the borders' rounding
LOOSE = 0.6  # cells: how far a simplified border may stray


def without_specks(labels, land, least):
    """The small patches of a label given to the nearest big one"""
    keep = np.zeros(labels.shape, bool)
    for value in np.unique(labels[land]):
        parts, n = nd.label((labels == value) & land)
        sizes = np.bincount(parts.ravel(), minlength=n + 1)
        sizes[0] = 0
        keep |= sizes[parts] >= least
    near = nd.distance_transform_edt(~keep, return_distances=False, return_indices=True)
    return labels[near[0], near[1]]


def without_enclaves(labels, land):
    """The patches (ENCLAVE at most) with one other label all round them given to it"""
    out = labels.copy()
    for value in np.unique(labels[land]):
        parts, n = nd.label((labels == value) & land)
        sizes = np.bincount(parts.ravel(), minlength=n + 1)
        for k, box in enumerate(nd.find_objects(parts), 1):
            if sizes[k] > ENCLAVE:
                continue
            at = tuple(slice(max(0, b.start - 2), b.stop + 2) for b in box)
            mine = parts[at] == k
            ring = nd.binary_dilation(mine, iterations=2) & ~mine
            round_ = np.unique(np.where(land[at], labels[at], -1)[ring])
            if len(round_) == 1 and round_[0] >= 0:
                out[at] = np.where(mine, round_[0], out[at])
    return out


def simplify(points):
    """Douglas-Peucker: the points a line may do without left out"""
    if len(points) < 3:
        return points
    a, b = points[0], points[-1]
    d, rel = b - a, points - a
    length = np.hypot(*d)
    off = (np.abs(d[0] * rel[:, 1] - d[1] * rel[:, 0]) / length if length > 1e-6
           else np.hypot(rel[:, 0], rel[:, 1]))
    k = int(off.argmax())
    if off[k] <= LOOSE:
        return np.array([a, b])
    return np.concatenate([simplify(points[:k + 1])[:-1], simplify(points[k:])])


def borders(labels, land, skip=None):
    """The lines between two labels, both on land (map px, flat: x, y, x, y...); `skip`:
    another labels' grid, its borders left out"""
    links = {}

    def join(p, q):
        links.setdefault(p, []).append(q)
        links.setdefault(q, []).append(p)

    for axis in (0, 1):
        a = np.s_[:-1, :] if axis == 0 else np.s_[:, :-1]
        b = np.s_[1:, :] if axis == 0 else np.s_[:, 1:]
        cut = (labels[a] != labels[b]) & land[a] & land[b]
        if skip is not None:
            cut &= skip[a] == skip[b]
        for j, i in np.argwhere(cut).tolist():
            if axis == 0:
                join((i, j + 1), (i + 1, j + 1))
            else:
                join((i + 1, j), (i + 1, j + 1))
    done, out = set(), []

    def follow(p, q):
        line = [p]
        while (p, q) not in done:
            done.update(((p, q), (q, p)))
            line.append(q)
            ahead = [r for r in links[q] if r != p]
            if len(links[q]) != 2:
                break
            p, q = q, ahead[0]
        return line

    ends = [p for p, near in links.items() if len(near) != 2]
    for p in ends + list(links):
        for q in links[p]:
            if (p, q) in done:
                continue
            line = follow(p, q)
            if len(line) < SHORTEST:
                continue
            pts = np.array(line, float)
            closed = line[0] == line[-1]
            soft = nd.gaussian_filter1d(pts, SMOOTH, axis=0, mode="wrap" if closed else "nearest")
            if closed:
                soft[-1] = soft[0]
            else:
                soft[0], soft[-1] = pts[0], pts[-1]
            half = len(soft) // 2
            soft = np.concatenate([simplify(soft[:half + 1])[:-1], simplify(soft[half:])])
            out.append([int(v) for v in np.round(soft * CELL).ravel()])
    return out


def zones(info, biome):
    """`zones` (their id, where their name goes, the room it has there: map px),
    `borders`, `edges` (the biomes')"""
    ids = [b["id"] for b in info["biomes"]]
    names = sorted(set(REGIONS.values()))
    sea = biome == ids.index("sea")
    odd = (biome == ids.index("beach")) | (biome == 255) | sea
    near = nd.distance_transform_edt(odd, return_distances=False, return_indices=True)
    ground = biome[near[0], near[1]]
    table = np.array([names.index(REGIONS[i]) if i in REGIONS else 0 for i in ids])
    region = table[ground]
    west = np.arange(biome.shape[1])[None] < MARS_WEST
    region = np.where((ground == ids.index("redcanyon")) & west, names.index("sud"), region)
    land = ~sea
    # (the rivers are no one's edge: the land on both sides)
    region = without_enclaves(without_specks(region, land, SPECK_REGION), land)
    ground = without_specks(ground.astype(int), land, SPECK_BIOME)
    out = []
    for k, name in enumerate(names):
        parts, n = nd.label((region == k) & land)
        if not n:
            continue
        biggest = 1 + int(np.bincount(parts.ravel())[1:].argmax())
        # (a name is wide: the room measured flattened)
        room = nd.distance_transform_edt(parts == biggest, sampling=(1.8, 1))
        j, i = np.unravel_index(room.argmax(), room.shape)
        out.append({"id": name, "x": int(i) * CELL, "y": int(j) * CELL,
                    "room": round(float(room.max()) * CELL)})
    return {"zones": out, "borders": borders(region, land),
            "edges": borders(ground, land, region)}
