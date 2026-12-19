"""
Lava Works in the volcano, step 2, sub-task 4 (docs/nuit/lava-works/plan-etape2.md):
the rock arch over the track's tunnel 3, on the east side of the crater's floor
(lava_track.py TUNNEL: level at TUNNEL_Z, from the lacets' top, south, to the
foundry's high deck, north). The reference (reference.png): the track bored through a
dark rock veined with lava.

- the spur (`shape`, laid by `lay`): a massive block of rock standing on the floor
  (volcano_crater.py FLOOR_H), isolated (the floor's ring along the east wall, its
  fall's pool and its scree untouched), its plan a rounded block round the tunnel's
  axis (a superellipse, BODY: half its length along the axis, half its width, its
  middle a little east of the axis), its outline wandering (WANDER); sheer flanks
  (CLIFF: the share of its inside they rise over) up to its crown (TOP, a dome, rough);
- the tunnel bored level through it, as Gorge rouage's (gorge_track.py lay_tunnel,
  tunnels.py's flags: the tube's points, the portals' strips; `open`: nothing drives on
  the spur); its two portals against the rock (the ground over each capped at its
  headwall, HEAD, rising behind it and beside it FACE px per px), the south one a gear
  round its mouth (`tunnel`, GORGE | GEAR), the north one plain (GORGE); its sections
  dark rock (`tunnelsection`, ROCK: the underworld's tube, no line on its floor), a lamp
  every other one. No roof: not a mine's gallery (hub-lamps.ts mineGalleries keeps
  only the roofed tunnels: the mine's box under the rock stays the mine's);
- its two ledges: out of each portal the ground exactly at TUNNEL_Z over LEDGE px along
  the deck that meets it (lava_track.py DECK_SPECS: the lacets' end, the high deck's
  start) and LEDGE_HALF px either side of it, and along the axis (check_island.py
  MOUTH_ALONG, MOUTH_ACROSS): the decks' ends rest on them; beyond, a sheer drop to
  the floor (the decks' piers stand there);
- its rock veined with lava (`decal`: dark basalt, glowing cracks, transparent off the
  spur and on its ledges; one decal of DECAL_SIZE texels, a texel a px, read nearest:
  pixel art; on its sheer flanks the cracks drawn from above run down them as
  streaks) and their light at night (`light_spots`, added to volcano_crater.py's).

island1_map.py's export: `lay` after the crater's walls are dressed (its spur raised,
its flags, its keep: the steps' rounding leaves it as laid; its props), its tunnel
the last of the tunnels (the others keep their indexes), `decal` with the circuits'.
check_island.py runs `check`.

Its random numbers: the island's SEED + 8200 (the outline's wander, the crown's
roughness, the cracks, the first lamp).

`python tools/hub/lava_arch.py [island dir] [--views DIR]` checks an exported island's
arch and draws etape2-arche-dessus.png (the spur from above) and etape2-arche-coupe.png
(its sections along and across the tunnel).
"""

import math
import os
import sys

import numpy as np
from scipy import ndimage

from lava_track import DECK_SPECS, TUNNEL, TUNNEL_Z, _deck_line
from tunnels import A_PORTAL, A_TUNNEL, AIRBORNE, DRIVE_HALF, SECTION, STRIP, TUBE_HALF
from volcano_crater import CENTRE, FLOOR_H, FLOOR_R

#: Its random numbers' seed: the island's (island1_map.py SEED, 1987) + 8200
SEED = 1987 + 8200

#: The tunnel's axis (map px: its south portal a, its north one b), its floor (px)
A = np.array(TUNNEL[0], float)
B = np.array(TUNNEL[1], float)
LENGTH = float(np.hypot(*(B - A)))
U = (B - A) / LENGTH
#: ...across it, to the east (toward the crater's wall)
N = np.array([-U[1], U[0]])
Z = float(TUNNEL_Z)

# --- The spur
#: Its plan: half its length along the axis beyond the portals (px: its body ends
#: this far out of each), half its width (px), its middle east of the axis (px), the
#: superellipse's power (a rounded block)
BODY = (34.0, 132.0, 16.0, 2.6)
#: Its outline's wander (px, the half length and width moved in and out by angle) and
#: its lobes round
WANDER = 14.0
LOBES = (3, 5, 9)
#: Its flanks rise over this share of its inside (0 the outline, 1 its middle):
#: sheer cliffs a few cells wide
CLIFF = 0.22
#: Its crown: px over the tunnel's floor at its outline's top, at its middle more; its
#: roughness (px up and down)
TOP = (130.0, 190.0)
ROUGH = 14.0

# --- The portals and the ledges
#: The ground over a portal at most this over the floor (px: tunnels.py HEAD, its
#: headwall's top) within FACE_HALF px of the axis and STRIP[1] px into the rock, rising
#: FACE px per px beyond (behind it, beside it)
HEAD = 64.0
FACE_HALF = 75.0
FACE = 3.0
#: The ledges: px along the deck out of each portal, half across (px) the ground exactly
#: at the floor (the decks' ends on them; check_island.py reads 28..44 px out, 16
#: across, its cells within 16 px more)
LEDGE = 64.0
LEDGE_HALF = 60.0
#: ...and this far into the portal (px: a cell, in its strip, under its model): the
#: ground at the floor right up to the portal's face
INTO = 18.0
#: The ledges' core (px out of the portal, half across) kept at the floor whatever its
#: neighbours; a point this far (px) off the median of its 3 x 3 neighbours brought to
#: it (check_island.py SPIKE 60), so many passes at most
CORE = (60.0, 44.0)
SPIKE = 56.0
SPIKE_PASSES = 30
#: The decks meeting the portals (lava_track.py DECK_SPECS: the lacets' end at a, the
#: high deck's start at b)
DECK_AT_A, DECK_AT_B = "lw-lacets", "lw-pont"

# --- The props
#: The variants (hub-props.ts tunnelParts, tunnelSectionParts): a lamp, the dark rock
#: tube (the underworld's), Gorge rouage's setts on a portal's apron, the gear round it
LAMP, ROCK, GORGE, GEAR = 1, 2, 8, 16
#: The props removed this far beyond the spur's outline (px)
CLEAR_EDGE = 12.0

# --- The veins
#: The decal: its side (texels, a texel a px: a multiple of 64), its middle (the
#: spur's)
DECAL_SIZE = 448
#: The rock (basalt: its shades), its foot's fade (px over the floor: none, full)
ROCK_SHADES = [(48, 40, 40), (42, 35, 36), (55, 46, 44), (38, 32, 33)]
FADE = (6.0, 30.0)
#: The cracks: the noise's scales (px) and weights, a crack's half width (noise units:
#: its core, its rim), their colours
CRACK_SCALES = ((22.0, 1.0), (9.0, 0.45))
CRACK = (0.035, 0.09)
CRACK_CORE = (255, 186, 70)
CRACK_RIM = (196, 62, 24)
#: The glow at night: a spot every (px) along the spur's flanks, its colour, strength,
#: spread (cells)
GLOW_STEP = 90.0
GLOW = ((255, 120, 40), 0.35, 3.0)

#: The island's flags (island1_map.py A_*)
A_ROAD, A_LAVA = 0x20, 0x80


def _local(x, y):
    """Map px -> (along the axis from a, across it: east positive)"""
    rx, ry = np.asarray(x, float) - A[0], np.asarray(y, float) - A[1]
    return rx * U[0] + ry * U[1], rx * N[0] + ry * N[1]


def _deck_ends():
    """The decks' lines out of each portal (map px, every 16 px or less: their first
    LEDGE px + a cell out of the portal), [a's, b's]"""
    out = []
    for name, mouth in ((DECK_AT_A, A), (DECK_AT_B, B)):
        spec = next(d for d in DECK_SPECS if d["id"] == name)
        xy, _, s = _deck_line(spec)
        if np.hypot(*(xy[0] - mouth)) > np.hypot(*(xy[-1] - mouth)):
            xy, s = xy[::-1], s[-1] - s[::-1]
        at = np.arange(0.0, LEDGE + 16.0 + 0.5, 4.0)
        out.append(np.stack([np.interp(at, s, xy[:, 0]), np.interp(at, s, xy[:, 1])], 1))
    return out


def _noise(shape, scale, rng):
    """A smooth noise (-1..1) over a grid, its features `scale` texels"""
    white = rng.standard_normal(shape)
    smooth = ndimage.gaussian_filter(white, scale / 2.0, mode="wrap")
    return smooth / (smooth.std() * 2.5 + 1e-9)


def shape(x, y, seed=SEED):
    """The spur at map px points: (its height px, NaN off it; the ledges' points). The
    ledges exactly at the floor; the portals' faces capped (HEAD, FACE)"""
    rng = np.random.default_rng(seed)
    phases = rng.uniform(0, 2 * math.pi, (2, len(LOBES)))
    rough = rng.uniform(0, 2 * math.pi, 4)
    t, s = _local(x, y)
    half_len, half_wide, east, power = BODY
    mid_t, mid_s = LENGTH / 2.0, east
    dt, ds = t - mid_t, s - mid_s
    angle = np.arctan2(ds, dt)
    wander = sum(np.sin(k * angle + phases[0, i]) / (i + 1)
                 for i, k in enumerate(LOBES)) * WANDER / 1.8
    a = LENGTH / 2.0 + half_len + wander * 0.6
    b = half_wide + wander
    q = (np.abs(dt) / a) ** power + (np.abs(ds) / b) ** power
    inside = 1.0 - q ** (1.0 / power)
    rise = np.clip(inside / CLIFF, 0, 1)
    rise = rise * rise * (3 - 2 * rise)
    crown = Z + TOP[0] + (TOP[1] - TOP[0]) * np.clip(inside, 0, 1) + ROUGH * (
        np.sin(x / 37.0 + rough[0]) * np.sin(y / 29.0 + rough[1]) +
        0.5 * np.sin(x / 13.0 + rough[2]) * np.sin(y / 17.0 + rough[3]))
    h = np.where(inside > 0, FLOOR_H + (crown - FLOOR_H) * rise, np.nan)
    # (the portals' faces: the ground over the mouth at the headwall's top, rising
    # behind it into the rock and beside it)
    for inward in (t, LENGTH - t):
        cap = Z + HEAD + (np.maximum(0, inward - STRIP[1]) +
                          np.maximum(0, np.abs(s) - FACE_HALF)) * FACE
        near = (inward < STRIP[1] + 80) & np.isfinite(h)
        h = np.where(near, np.minimum(h, np.maximum(cap, FLOOR_H)), h)
    # (the ledges: along each deck out of its portal, and along the axis)
    xy = np.stack([np.asarray(x, float).ravel(), np.asarray(y, float).ravel()], 1)
    ledge = np.zeros(len(xy), bool)
    for line, mouth, sign in zip(_deck_ends(), (A, B), (-1.0, 1.0)):
        d = np.min(np.hypot(xy[:, None, 0] - line[None, :, 0],
                            xy[:, None, 1] - line[None, :, 1]), axis=1)
        out = ((xy[:, 0] - mouth[0]) * U[0] + (xy[:, 1] - mouth[1]) * U[1]) * sign
        ledge |= (d <= LEDGE_HALF) & (out >= -INTO) & (out <= LEDGE + 16.0)
    tt, ss = t.ravel(), s.ravel()
    ledge |= (np.abs(ss) <= LEDGE_HALF) & (
        ((tt >= -LEDGE - 16) & (tt <= INTO)) |
        ((tt >= LENGTH - INTO) & (tt <= LENGTH + LEDGE + 16)))
    ledge = ledge.reshape(np.shape(t))
    h = np.where(ledge, Z, h)
    return h, ledge


def lay(fin, cell, prop_types, props, seed=SEED):
    """The spur raised on the floor, the tunnel bored through it (see the module): fin's
    heights, flags (fin["attrs"]: A_TUNNEL, A_PORTAL), fin["tunnel"], fin["keep"]
    changed. Returns (props: those on the spur removed, the portals and sections added;
    its tunnel for island.json)"""
    h = fin["h"]
    rows, cols = h.shape
    reach = LENGTH / 2 + BODY[0] + LEDGE + 2 * WANDER + 4 * cell + BODY[1]
    mid = (A + B) / 2
    win = (slice(max(0, int((mid[1] - reach) // cell)),
                 min(rows, int((mid[1] + reach) // cell) + 2)),
           slice(max(0, int((mid[0] - reach) // cell)),
                 min(cols, int((mid[0] + reach) // cell) + 2)))
    jj, ii = np.mgrid[win]
    x, y = ii * cell, jj * cell
    spur, ledge = shape(x, y, seed)
    on = np.isfinite(spur)
    lava = fin["lava"][win]
    assert not (on & lava).any(), "lava arch: the spur in the lava"
    assert not (on & fin["road"][win]).any(), "lava arch: the spur on a road"
    before = h[win].copy()
    h[win] = np.where(on, np.maximum(spur, np.where(ledge, -np.inf, before)), before)
    h[win] = np.where(ledge, Z, h[win])
    # (no lone point: one SPIKE px off the median of its 3 x 3 neighbours, a cliff's
    # notch or a ledge's outer corner over the void, check_island.py's spikes, brought
    # to that median; never the ledges' core before the portals)
    t, s = _local(x, y)
    core = (np.abs(s) <= CORE[1]) & (((t >= -CORE[0]) & (t <= INTO)) |
                                     ((t >= LENGTH - INTO) & (t <= LENGTH + CORE[0])))
    fixed = 0
    for _ in range(SPIKE_PASSES):
        grid = h[win]
        med = ndimage.median_filter(grid, size=3, mode="nearest")
        spike = (np.abs(grid - med) > SPIKE) & ~core & ndimage.binary_dilation(
            on, iterations=1)
        if not spike.any():
            break
        fixed += int(spike.sum())
        h[win] = np.where(spike, med, grid)
        ledge &= ~spike
    on |= np.abs(h[win] - before) > 0.05
    # The tube's points, the portals' strips (tunnels.py's flags)
    tube = (t >= 0) & (t <= LENGTH) & (np.abs(s) <= TUBE_HALF)
    before_, after, half = STRIP
    strip = (np.abs(s) <= half) & (((t >= -before_) & (t <= after)) |
                                   ((t >= LENGTH - after) & (t <= LENGTH + before_)))
    fin["attrs"][win] |= (np.where(tube, A_TUNNEL, 0) |
                          np.where(strip, A_PORTAL, 0)).astype(np.uint8)
    mine = np.zeros((rows, cols), bool)
    mine[win] = tube | strip
    fin["tunnel"] = fin["tunnel"] | mine if "tunnel" in fin else mine
    keep = np.zeros((rows, cols), bool)
    keep[win] = ndimage.binary_dilation(on, iterations=1)
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep
    # The props on the spur and its ledges removed
    grown = ndimage.binary_dilation(on, iterations=max(1, int(math.ceil(CLEAR_EDGE /
                                                                         cell))))

    def cleared(px, py):
        j, i = int(round(py / cell)) - win[0].start, int(round(px / cell)) - win[1].start
        return 0 <= j < grown.shape[0] and 0 <= i < grown.shape[1] and grown[j, i]

    kept = [p for p in props if prop_types[p[0]] in AIRBORNE or not cleared(p[1], p[2])]
    rot_in = math.degrees(math.atan2(-U[0], -U[1])) % 360
    rot_out = (rot_in + 180) % 360
    portal, section = prop_types.index("tunnel"), prop_types.index("tunnelsection")
    new = [[portal, int(round(A[0])), int(round(A[1])), 100, int(round(rot_out)) % 360,
            GORGE | GEAR],
           [portal, int(round(B[0])), int(round(B[1])), 100, int(round(rot_in)) % 360,
            GORGE]]
    # (the sections at their own size, the first and the last flush with the portals'
    # faces, a little into one another: no slit of daylight; a lamp every other)
    count = max(2, int(math.ceil(LENGTH / SECTION)))
    first = int(np.random.default_rng(seed + 1).integers(0, 2))
    for k in range(count):
        c = A + (SECTION / 2 + k * (LENGTH - SECTION) / (count - 1)) * U
        new.append([section, int(round(c[0])), int(round(c[1])), 100,
                    int(round(rot_in)) % 360, ROCK | (LAMP if k % 2 == first else 0)])
    cover = h[win][tube] - Z
    print("lava arch: the spur %d points, up to %.0f px (%.0f over the floor), the "
          "tunnel (%d, %d) to (%d, %d), %d px at %.0f px (the rock %.0f..%.0f px over "
          "it), %d sections, %d ledge points at %.0f px, %d lone points smoothed, %d props "
          "removed" % (
              on.sum(), np.nanmax(spur), np.nanmax(spur) - FLOOR_H, *A, *B, LENGTH, Z,
              cover.min(), cover.max(), count, ledge.sum(), Z, fixed,
              len(props) - len(kept)))
    tunnel = {"a": [int(round(A[0])), int(round(A[1])), Z],
              "b": [int(round(B[0])), int(round(B[1])), Z],
              "half": DRIVE_HALF, "width": TUBE_HALF, "open": True}
    return kept + new, tunnel


def _decal_grid():
    """The decal's square (map px: x, y, side) and its texels' middles"""
    mid = A + U * LENGTH / 2 + N * BODY[2]
    x0 = float(math.floor(mid[0] - DECAL_SIZE / 2))
    y0 = float(math.floor(mid[1] - DECAL_SIZE / 2))
    yy, xx = np.mgrid[0:DECAL_SIZE, 0:DECAL_SIZE]
    return (x0, y0, DECAL_SIZE), x0 + xx + 0.5, y0 + yy + 0.5


def _cracks(seed):
    """The cracks' strength (0..1) over the decal's texels: the noise's zero lines"""
    rng = np.random.default_rng(seed + 2)
    n = sum(w * _noise((DECAL_SIZE, DECAL_SIZE), sc, rng) for sc, w in CRACK_SCALES)
    core, rim = CRACK
    a = np.abs(n)
    return np.clip((rim - a) / (rim - core), 0, 1), a < core


def decal(seed=SEED):
    """The spur's rock veined with lava (see the module): (its image, RGBA, a texel a px;
    its decal entry)"""
    from PIL import Image
    (x0, y0, size), x, y = _decal_grid()
    spur, ledge = shape(x, y, seed)
    rng = np.random.default_rng(seed + 3)
    shade = np.array(ROCK_SHADES, float)[rng.integers(0, len(ROCK_SHADES), (size // 3 + 1,
                                                                           size // 3 + 1))]
    rgb = np.repeat(np.repeat(shade, 3, 0), 3, 1)[:size, :size]
    # (darker at the foot, lighter on the crown)
    over = np.nan_to_num(spur - FLOOR_H, nan=0.0)
    rgb = rgb * (0.85 + 0.25 * np.clip(over / (Z + TOP[1] - FLOOR_H), 0, 1))[..., None]
    rim, core = _cracks(seed)
    rgb = rgb + (np.array(CRACK_RIM, float) - rgb) * rim[..., None]
    rgb = np.where(core[..., None], np.array(CRACK_CORE, float), rgb)
    fade = np.clip((over - FADE[0]) / (FADE[1] - FADE[0]), 0, 1)
    alpha = np.where(np.isfinite(spur) & ~ledge, fade, 0.0) * 255
    out = np.concatenate([rgb, alpha[..., None]], 2)
    image = Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8))
    return image, {"x": x0, "y": y0, "size": size, "fade": 0, "bare": True}


def light_spots(seed=SEED):
    """The cracks' light at night (volcano_crater.py light's spots: x, y px, colour,
    strength, spread cells): a spot every GLOW_STEP px round the spur's flanks"""
    (x0, y0, size), x, y = _decal_grid()
    spur, ledge = shape(x[::4, ::4], y[::4, ::4], seed)
    flank = np.isfinite(spur) & ~ledge & (spur - FLOOR_H > 40) & (spur < Z + 60)
    jj, ii = np.nonzero(flank)
    spots, taken = [], []
    for j, i in zip(jj, ii):
        px, py = float(x[j * 4, i * 4]), float(y[j * 4, i * 4])
        if all(math.hypot(px - a, py - b) >= GLOW_STEP for a, b in taken):
            taken.append((px, py))
            spots.append((px, py, *GLOW))
    return spots


def check(info, h, attrs, props):
    """An exported island's arch: (problems, report). Its ledges exactly at the floor,
    its crown well over the tunnel, its tunnel among the island's with its portals, no
    road nor lava on the spur, off the crater's wall's foot"""
    from boost_pads import height_at
    cell = info["cell"]
    problems, report = [], {}
    tunnels = [t for t in info.get("tunnels", []) if
               math.hypot(t["a"][0] - A[0], t["a"][1] - A[1]) < 2 and
               math.hypot(t["b"][0] - B[0], t["b"][1] - B[1]) < 2]
    if len(tunnels) != 1:
        return ["lava arch: its tunnel not among the island's"], report
    if tunnels[0].get("roof") is not None:
        problems.append("lava arch: its tunnel roofed (the mine's box would grow)")
    off = 0.0
    for mouth, sign in ((A, -1.0), (B, 1.0)):
        for along in np.arange(0.0, 32.1, 4.0):
            for across in np.linspace(-DRIVE_HALF, DRIVE_HALF, 5):
                p = mouth + U * along * sign + N * across
                off = max(off, abs(height_at(h, cell, *p) - Z))
    if off > 0.05:
        problems.append("lava arch: a ledge %.2f px off the floor (%.0f px)" % (off, Z))
    _, x, y = _decal_grid()
    spur, _ = shape(x[::8, ::8], y[::8, ::8])
    on = np.isfinite(spur)
    xs, ys = x[::8, ::8][on], y[::8, ::8][on]
    top = max(height_at(h, cell, px, py) for px, py in zip(xs, ys))
    if top < Z + TOP[0]:
        problems.append("lava arch: its crown %.0f px, under %.0f" % (top, Z + TOP[0]))
    r = np.hypot(xs - CENTRE[0], ys - CENTRE[1]).max()
    if r > FLOOR_R - 60:
        problems.append("lava arch: the spur %.0f px from the crater's middle, on its "
                        "wall's foot" % r)
    flags = np.array([attrs[int(round(py / cell)), int(round(px / cell))]
                      for px, py in zip(xs, ys)])
    if (flags & (A_ROAD | A_LAVA)).any():
        problems.append("lava arch: road or lava on the spur")
    report["lava arch"] = "the tunnel (%d, %d) to (%d, %d) at %.0f px, its ledges %.2f px " \
        "off it at most, the crown at %.0f px (%.0f over the floor), %.0f px from the " \
        "crater's middle at most" % (*A, *B, Z, off, top, top - FLOOR_H, r)
    return problems, report


def views(out_dir, info=None, heights=None):
    """etape2-arche-dessus.png (the spur from above: its relief shaded, its veins, the
    tunnel, its ledges, the decks' ends) and etape2-arche-coupe.png (along the tunnel's
    axis and across it at its middle)"""
    from PIL import Image, ImageDraw
    image, entry = decal()
    (x0, y0, size), x, y = _decal_grid()
    pad = 160
    k = 1
    gx, gy = np.meshgrid(np.arange(x0 - pad, x0 + size + pad, k),
                         np.arange(y0 - pad, y0 + size + pad, k))
    if heights is not None:
        cell = info["cell"]
        hh = ndimage.map_coordinates(np.asarray(heights, float), [gy / cell, gx / cell],
                                     order=1)
    else:
        spur, _ = shape(gx, gy)
        hh = np.where(np.isfinite(spur), spur, FLOOR_H)
    dy, dx = np.gradient(hh, k)
    light = np.clip(0.75 - (dx * 0.6 + dy * 0.8) / 4.0, 0.25, 1.3)
    base = np.stack([60 + 0.25 * (hh - FLOOR_H), 52 + 0.2 * (hh - FLOOR_H),
                     50 + 0.18 * (hh - FLOOR_H)], -1) * light[..., None]
    rgba = np.asarray(image, float)
    ox, oy = int(pad / k), int(pad / k)
    small = rgba[::k, ::k]
    a = small[..., 3:] / 255.0
    area = base[oy:oy + small.shape[0], ox:ox + small.shape[1]]
    base[oy:oy + small.shape[0], ox:ox + small.shape[1]] = \
        area * (1 - a) + small[..., :3] * light[oy:oy + small.shape[0],
                                                   ox:ox + small.shape[1], None] * a
    top = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(top)

    def px(p):
        return ((p[0] - (x0 - pad)) / k, (p[1] - (y0 - pad)) / k)

    for line in _deck_ends():
        for p in line:
            cx, cy = px(p)
            r = 52 / k
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(225, 170, 90))
    for side in (-1, 1):
        draw.line([px(A + N * side * TUBE_HALF), px(B + N * side * TUBE_HALF)],
                  fill=(20, 20, 24), width=2)
    draw.line([px(A), px(B)], fill=(240, 236, 226), width=1)
    for p, label in ((A, "a (%d, %d) %.0f" % (*A, Z)), (B, "b (%d, %d) %.0f" % (*B, Z))):
        draw.text((px(p)[0] + 40, px(p)[1] - 6), label, fill=(255, 255, 255))
    draw.text((8, 8), "Lava Works, arche + tunnel 3 : dessus (ocre : bouts des tabliers)",
              fill=(255, 255, 255))
    os.makedirs(out_dir, exist_ok=True)
    top.save(os.path.join(out_dir, "etape2-arche-dessus.png"))
    # The sections: along the axis, across it at its middle
    w, hgt, scale = 900, 300, 0.62
    cut = Image.new("RGB", (w, 2 * hgt + 20), (24, 22, 26))
    draw = ImageDraw.Draw(cut)
    for row, (origin, way, span, name) in enumerate((
            (A - U * 250, U, LENGTH + 500, "le long du tunnel (a -> b)"),
            (A + U * LENGTH / 2 - N * 350, N, 700, "en travers, au milieu (ouest -> est)"))):
        s = np.arange(0, span, 1.0)
        p = origin[None, :] + s[:, None] * way[None, :]
        if heights is not None:
            z = ndimage.map_coordinates(np.asarray(heights, float),
                                        [p[:, 1] / info["cell"], p[:, 0] / info["cell"]],
                                        order=1)
        else:
            spur, _ = shape(p[:, 0], p[:, 1])
            z = np.where(np.isfinite(spur), spur, FLOOR_H)
        oy = row * (hgt + 20)

        def at(sv, zv):
            return (20 + sv * (w - 40) / span, oy + hgt - 20 - (zv - 120) * scale)

        draw.polygon([at(0, 120)] + [at(sv, zv) for sv, zv in zip(s[::2], z[::2])] +
                     [at(s[-1], 120)], fill=(70, 58, 54))
        for level, colour in ((FLOOR_H, (120, 110, 100)), (Z, (240, 200, 80))):
            draw.line([at(0, level), at(span, level)], fill=colour, width=1)
        if row == 0:
            t0, t1 = 250, 250 + LENGTH
        else:
            t0, t1 = 350 - TUBE_HALF, 350 + TUBE_HALF
        draw.rectangle([at(t0, Z + 47), at(t1, Z)], outline=(20, 20, 24), fill=(30, 28, 30))
        draw.text((24, oy + 6), "%s ; jaune : sol du tunnel %.0f, gris : fond %.0f" % (
            name, Z, FLOOR_H), fill=(255, 255, 255))
    cut.save(os.path.join(out_dir, "etape2-arche-coupe.png"))


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, here)
    argv = sys.argv[1:]
    out_dir = None
    if "--views" in argv:
        k = argv.index("--views")
        out_dir = argv[k + 1]
        del argv[k:k + 2]
    island = "--plan" not in argv
    argv = [a for a in argv if a != "--plan"]
    base = argv[0] if argv else os.path.join(here, "..", "..", "src", "assets", "hub",
                                             "island1")
    problems = []
    info = heights = None
    if island:
        from check_island import load
        info, heights, attrs, _, props = load(base)
        problems, report = check(info, np.asarray(heights, float), attrs, props)
        for key, value in report.items():
            print("%s: %s" % (key, value))
    if out_dir:
        views(out_dir, info, heights)
        print("views: %s" % out_dir)
    for problem in problems:
        print("PROBLEM: %s" % problem)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
