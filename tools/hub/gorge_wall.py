"""
Gorge rouage, step 5: the climb up the west wall of « Cité rouage », the lap's missing
piece between the track's end at the wall's foot (gorge_track.py WALL_FOOT) and its
start again on the plateau (WALL_TOP). The wall is flat and vertical (gorge.py: its
face between the columns x = 19 264, the plateau's rim, and 19 280, its foot; 220 px
high): the karts drive up it on a lane that winds in an S across its face, bordered
either side, as on the illustration.

The engine's physics is flat, so the wall is anti-gravity, as Toit Néon's tower's
climbing lanes (facade_climb.py, hub-climb.ts): a sheet of the map folded up the face
where it is drawn (a `fold`: BEFORE px flat on the low terrace, a quarter pipe of
RADIUS px, the wall straight up, a bend over the rim, AFTER px flat on the plateau).
The tower's sheets lie unfolded in a corridor kept for them in a meadow; there is no
such room here (the plateau behind the wall is driven, the track's cornice on it), so
this sheet lies unfolded where it stands, UNDER the plateau: from the fold's edge at
the wall's foot (x = EDGE_X) straight west at the terrace's height (`under`: only a
kart at that height is on it, 220 px under the karts of the plateau; the engine tells
them apart by their height, as two tunnels crossing). So:

- no seam at the foot: the terrace's ground goes on into the sheet, a kart driving
  west on the track climbs the wall (the whole track's width: no way round it);
- one seam at the top: past the sheet's end the kart is moved east onto the plateau
  where it is drawn (TOP_SHIFT px), and a kart driving east onto the lane's flat end on
  the plateau is moved into the sheet (down the wall, in a stroll);
- north to south nothing moves: a kart on the wall is on the map at most 206 px west
  of where it is seen, never elsewhere (the chunks, the weather, the maps as they are).

The lane (`lane`: its centre line in the sheet's frame, t px along the edge from its
north end, d px past the edge; its half width) is the lap's line: in at the south
(the track's axis, y = 18 327), a bend north of RADIUS_LANE px, a straight climbing
across the face, a bend back up, out at the north (y = 17 987); the sheet's points off
the lane are walls (hub-climb.ts: its borders follow the S).

Its image (TEXTURE, `python gorge_wall.py` writes it; TEXELS a px): the cliff plated
with riveted iron, the lane's steel deck across it, blue neon borders, bright chevrons
along the lane's way (up), hazard stripes at its two ends; clear (alpha) off the lane
on the two flat ends, the terrace and the plateau seen there.

The fold, its lane, its image, its props' clearing and its check are wall_fold.py's
(`WallFold`, any straight edge: Lava Works' furnace tower, lava_tower.py, is one more);
this module gives the gorge's wall's numbers (WALL) and its lap across it.

island1_map.py's export: `clear` (the props under the sheet's foot and on the lane's
two flat ends removed), `fold` (features.json: the gorge's group's `antiGravity`).
check_island.py runs `check` (through gorge_track.check: the lap unbroken across the
wall, its seam counted). Its random numbers: SEED + 3300 (the image's grain).

usage: .venv/bin/python tools/hub/gorge_wall.py            (the image)
       .venv/bin/python tools/hub/gorge_wall.py --write [island dir]
           (the fold written into an exported island's features.json: no export)
       .venv/bin/python tools/hub/gorge_wall.py --views DIR [island dir]
"""

import json
import math
import os
import sys

import numpy as np

from wall_fold import AFTER, BEFORE, COLOURS, RADIUS, WallFold, s_lane

SEED = 1987 + 3300
#: The wall's face (gorge.py): its foot's column, its rim's (px)
FOOT_X = 19280.0
RIM_X = 19264.0
#: The fold: its pipes' radius, its flat start on the terrace and its flat end on the
#: plateau (px; the track's first 24 px at the top are straight, gorge_track.py):
#: wall_fold.py RADIUS, BEFORE, AFTER
#: Its edge (the quarter pipe's start, RADIUS px out from the foot), the sheet's ends
#: along the wall (px: north, south; the wall is flat from y 17 904 to 18 416)
EDGE_X = FOOT_X + RADIUS
SHEET_Y = (17915.0, 18399.0)
#: The lane: half its width (the track's, gorge_track.py HALF: no narrowing at the
#: foot), where it comes in and goes out (y px: the track's axis at the wall's foot and
#: at its top), its bends' angle from straight up (degrees), where they start and end
#: (px past the edge)
HALF = 52.0
ENTRY_Y = 18327.0
EXIT_Y = 17987.0
BEND = 80.0
BEND_FROM = 4.0
BEND_UNDER = 2.0
#: (the lane's points in features.json every STEP px, the sheet's karts within
#: UNDER_LEVEL px of the terrace's height, the props cleared CLEAR px round its foot
#: and its lane's ends, the image's TEXELS, COLOURS and LOOK: wall_fold.py's)
#: The image: its served path, its file
TEXTURE = "assets/img/maps/gorge-wall.png"
TEXTURE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src",
                            "assets", "img", "maps", "gorge-wall.png")
NEON = "#3aa8ff"
#: The track's px past the edge where the lap's line starts on the wall (its end at
#: the wall's foot, gorge_track.py WALL_FOOT: x 19 292)
LINE_FROM = EDGE_X - 19292.0

#: The wall: its edge from north to south (the cliff, west, on its right), its S lane
WALL = WallFold(
    "the gorge's wall", (EDGE_X, SHEET_Y[0]), (EDGE_X, SHEET_Y[1]),
    s_lane(ENTRY_Y - SHEET_Y[0], EXIT_Y - SHEET_Y[0], BEND, BEND_FROM, BEND_UNDER),
    (TEXTURE, TEXTURE_FILE), SEED, top="the plateau", half=HALF, line_from=LINE_FROM,
    neon=NEON)


def rise_of(base=50.0, top=270.0):
    return top - base


def depth_of(rise):
    """The sheet's length past its edge: its pipe, the wall, its bend, its flat end"""
    return WALL.depth_of(rise)


def top_shift(rise):
    """How far a point of the sheet's flat end is drawn from its place on the map (px
    east): the wall's height unfolded, less the two pipes' reach"""
    return WALL.top_shift(rise)


def lane(rise=220.0, step=2.0):
    """The lane's centre line in the sheet's frame: (t, d) every `step` px, and the
    distance along it. Straight up from the flat start, a bend north (toward the
    sheet's `from`), a straight across the face, the same bend back, straight up over
    the rim to the flat end"""
    return WALL.lane(rise, step)


def to_map(td):
    """Sheet points (t, d) on the map (px): where the physics has them"""
    return WALL.to_map(td)


def profile(d, rise):
    """The fold's profile at d px past its edge (world/antigravity.ts foldSection, an
    upward wall with a rise): how far in from the edge it is drawn, how high"""
    return WALL.profile(d, rise)


def drawn(td, rise, base=0.0):
    """Sheet points (t, d) where they are seen: x, y (map px), height"""
    return WALL.drawn(td, rise, base)


def levels(heights, cell):
    """The terrace's level under the sheet's flat start, the plateau's over its flat
    end (px), from the island's heights"""
    return WALL.levels(heights, cell)


def fold(heights, cell):
    """The wall as an anti-gravity fold for features.json (island px), from the
    island's heights as laid"""
    return WALL.fold(heights, cell)


def line(fold_):
    """The lap's line up the wall where the physics has it (map px, a point every
    2 px, from the track's end at the wall's foot to the sheet's end under the
    plateau), and the seam's move there (px: onto the plateau, where it is drawn)"""
    return WALL.line(fold_)


def clear(props, prop_types):
    """The export's: the props under the sheet's foot and on the lane's two flat ends
    removed. Returns the props, how many went"""
    return WALL.clear(props, prop_types)


def group_fold(groups):
    """The wall's fold in features.json's groups, None without"""
    for group in groups or ():
        if group.get("id") == "gorge":
            for section in group.get("antiGravity", []):
                if section.get("kind") == "fold" and "lane" in section:
                    return section
    return None


def check(fold_, heights, cell, props=None, prop_types=None, attrs=None):
    """An exported island's wall: (problems, report). The cliff flat and sheer behind
    the sheet, the terrace level under its foot, the plateau level under its flat end;
    the lane inside the sheet with its borders, its bends wider than its half; nothing
    standing under the sheet's foot nor on the lane's ends; the lap's line from the
    track's end to the track's start, the seam counted (wall_fold.py WallFold.check)"""
    from gorge_track import WALL_FOOT, WALL_TOP
    joints = {}

    def lap(f):
        # The lap across it: the track's end, the lane, the seam, the track's start
        xy, (sx, sy) = line(f)
        gaps = (float(np.hypot(*(xy[0] - np.array(WALL_FOOT)))),
                float(np.hypot(xy[-1][0] + sx - (WALL_TOP[0] - 24.0),
                               xy[-1][1] + sy - WALL_TOP[1])))
        td, _, _ = lane(f["rise"])
        seen = drawn(td[-1], f["rise"], f["base"])
        more = []
        if max(gaps) > 2.0 or abs(seen[0] - (xy[-1][0] + sx)) > 0.5:
            more.append("the gorge's wall: its line %.1f px from the track's end, "
                        "%.1f px from its start past the seam" % gaps)
        joints["xy"] = xy
        joints["gap"] = max(gaps)
        return more, max(gaps), (sx, sy)

    problems, report = WALL.check(fold_, heights, cell, props, prop_types, lap)
    if "xy" in joints:
        report["length"] = float(_along(joints["xy"])[-1])
        report["gap"] = joints["gap"]
    return problems, report


def _along(xy):
    return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(xy, axis=0).T))])


def texture(rise=220.0):
    """The sheet's image (RGBA): its columns along the edge from the north, its rows
    from the flat start (the top row) up to the flat end"""
    return WALL.texture(rise)


def views(info, heights, fold_, out_dir):
    """etape5-face.png: the wall as laid seen from the east (the image on the sheet's
    face, the pipes' rows, the lane's line and its measures); etape5-dessus.png: the
    relief from above with the sheet where it is seen and where the physics has it"""
    from PIL import Image, ImageDraw, ImageFont
    from scipy import ndimage
    from gorge import _shade
    from gorge_track import WALL_FOOT, WALL_TOP, pieces
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 15)
        small = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 12)
    except OSError:
        font = small = ImageFont.load_default()
    cell = info["cell"]
    base, rise = fold_["base"], fold_["rise"]
    depth = fold_["depth"]
    length = SHEET_Y[1] - SHEET_Y[0]
    os.makedirs(out_dir, exist_ok=True)

    # The face: south on the left (as trace.png's inset), the height up
    k, pad = 2, 70
    tex = Image.fromarray(texture(rise)).convert("RGBA")
    arc = RADIUS * math.pi / 2
    img = Image.new("RGB", (int(length * k) + 2 * pad, int((rise + 40) * k) + 2 * pad),
                    (248, 246, 238))
    draw = ImageDraw.Draw(img)

    def face(t, z):
        return (pad + (length - t) * k, img.height - pad - (z + 10) * k)

    rock = [face(-60, 0), face(-60, rise), face(length + 60, rise), face(length + 60, 0)]
    draw.polygon(rock, fill=(176, 122, 92))
    # (the sheet's vertical part: its image's rows from the pipe's top to the bend)
    rows = tex.height
    r0 = int((BEFORE + arc) / (depth + BEFORE) * rows)
    r1 = int((BEFORE + depth - AFTER - arc) / (depth + BEFORE) * rows)
    part = tex.crop((0, r0, tex.width, r1)).transpose(Image.FLIP_LEFT_RIGHT) \
        .transpose(Image.FLIP_TOP_BOTTOM).resize((int(length * k), int((rise - 2 * RADIUS) * k)),
                                                 Image.NEAREST)
    img.paste(part, (pad, int(face(0, rise - RADIUS)[1])))
    for z0, z1, r_a, r_b, label in (
            (0, RADIUS, int(BEFORE / (depth + BEFORE) * rows), r0, "quart de tube r 16"),
            (rise - RADIUS, rise, r1, int((depth - AFTER + BEFORE) / (depth + BEFORE) * rows),
             "coude r 16")):
        band = tex.crop((0, r_a, tex.width, r_b)).transpose(Image.FLIP_LEFT_RIGHT) \
            .transpose(Image.FLIP_TOP_BOTTOM).resize((int(length * k), int(RADIUS * k)),
                                                     Image.NEAREST)
        img.paste(band, (pad, int(face(0, z1)[1])))
        draw.text((pad + 6, face(0, z1)[1] + 2), label, fill="white", font=small)
    td, s, radius = lane(rise)
    seen = drawn(td, rise)
    draw.line([face(t, z) for t, z in zip(td[:, 0], seen[:, 2])], fill=(255, 255, 255),
              width=1)
    for level in (0, 50, 100, 150, 200, rise):
        draw.text((8, face(0, level)[1] - 7), "%d" % (base + level), fill="black",
                  font=small)
    for t in range(0, int(length) + 1, 100):
        draw.text((face(t, 0)[0] - 14, img.height - pad + 4),
                  "y %d" % (SHEET_Y[0] + t), fill="black", font=small)
    draw.text((pad, 8), "Gorge rouage — étape 5 : le mur ouest vu de l'est (sud à gauche). "
              "Voie de %d px de large, %d px de long, virages de rayon %d (bord intérieur "
              "%d), %d px de dénivelé." % (2 * HALF, s[-1], radius, radius - HALF, rise),
              fill="black", font=font)
    draw.text((pad, 28), "Entrée E au pied (y %d, toute la largeur de la piste), sortie S "
              "sur le plateau (y %d). Feuille %d × %d px, tôle rivetée, voie d'acier, "
              "néons bleus, chevrons." % (ENTRY_Y, EXIT_Y, length, depth + BEFORE),
              fill="black", font=small)
    img.save(os.path.join(out_dir, "etape5-face.png"))

    # From above: the relief, the sheet as seen (a thin band) and as the physics has it
    h = np.asarray(heights, float)
    x0, y0, x1, y1 = 18900, 17800, 19500, 18500
    k = 0.5
    gx, gy = np.meshgrid(np.arange(x0, x1, k) / cell, np.arange(y0, y1, k) / cell)
    z = ndimage.map_coordinates(h, [gy, gx], order=1, mode="nearest")
    rgb = np.empty(z.shape + (3,))
    rgb[:] = (124, 152, 84)
    rgb[np.hypot(*np.gradient(z, k)) > 0.9] = (176, 104, 70)
    rgb *= (0.5 + 0.7 * _shade(z, k))[..., None]
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).convert("RGBA")
    over = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(over)

    def at(x, y):
        return ((x - x0) / k, (y - y0) / k)

    for piece in pieces(spur=False):
        if piece["id"] in ("low-west", "high-west"):
            xy = piece["xy"]
            w = np.gradient(xy, axis=0)
            w /= np.hypot(w[:, 0], w[:, 1])[:, None]
            side = np.stack([-w[:, 1], w[:, 0]], 1) * piece["half"]
            draw.polygon([at(*p) for p in xy + side] + [at(*p) for p in (xy - side)[::-1]],
                         fill=(150, 140, 124, 170))
    # (where the physics has the sheet: under the plateau, west of the edge)
    draw.rectangle([at(EDGE_X - depth, SHEET_Y[0]), at(EDGE_X, SHEET_Y[1])],
                   outline=(255, 255, 255, 220), width=2)
    phys = to_map(td)
    way = np.gradient(phys, axis=0)
    way /= np.hypot(way[:, 0], way[:, 1])[:, None]
    normal = np.stack([-way[:, 1], way[:, 0]], 1)
    draw.polygon([at(*p) for p in phys + normal * HALF] +
                 [at(*p) for p in (phys - normal * HALF)[::-1]], fill=(58, 168, 255, 110),
                 outline=(58, 168, 255, 255))
    draw.line([at(*p) for p in phys], fill=(255, 255, 255, 255), width=2)
    # (where it is seen: folded up the face)
    draw.rectangle([at(RIM_X - AFTER, SHEET_Y[0]), at(EDGE_X + BEFORE, SHEET_Y[1])],
                   outline=(255, 220, 60, 255), width=2)
    shown = drawn(td, rise)
    draw.line([at(p[0], p[1]) for p in shown], fill=(255, 220, 60, 255), width=3)
    sx = top_shift(rise)
    a, b = phys[-1], (phys[-1][0] + sx, phys[-1][1])
    draw.line([at(*a), at(*b)], fill=(255, 90, 90, 255), width=3)
    img = Image.alpha_composite(img, over).convert("RGB")
    draw = ImageDraw.Draw(img)
    for text, (x, y) in (("E pied du mur", WALL_FOOT), ("S haut du mur", WALL_TOP)):
        draw.text(at(x + 14, y - 24), text, fill="white", font=small, stroke_width=2,
                  stroke_fill="black")
    draw.text(at(EDGE_X - depth + 6, SHEET_Y[0] + 6), "feuille dépliée SOUS le plateau "
              "(physique, à %d px ; les karts du plateau roulent %d px au-dessus)" % (
                  base, rise), fill="white", font=small, stroke_width=2,
              stroke_fill="black")
    draw.text(at(a[0] + 8, a[1] + 8), "couture du haut : + %.1f px vers l'est" % sx,
              fill=(255, 150, 150), font=small, stroke_width=2, stroke_fill="black")
    draw.text((10, img.height - 44), "Gorge rouage — étape 5, vue de dessus. Jaune : le "
              "mur tel qu'on le voit (plié sur la falaise). Blanc / bleu : la même feuille "
              "où la physique la roule,", fill="white", font=font, stroke_width=2,
              stroke_fill="black")
    draw.text((10, img.height - 24), "dépliée sur place sous le plateau (aucun couloir "
              "ailleurs sur l'île). Rouge : la seule couture, en haut.", fill="white",
              font=font, stroke_width=2, stroke_fill="black")
    img.save(os.path.join(out_dir, "etape5-dessus.png"))


def selftest():
    """The lane's line: from the track's end to the sheet's end, smooth, its bends'
    radius; the profile reaching the plateau; the seam onto the track's start"""
    rise = 220.0
    td, s, radius = lane(rise)
    assert abs(td[0][0] - (ENTRY_Y - SHEET_Y[0])) < 1e-6 and td[0][1] == -BEFORE
    assert abs(td[-1][0] - (EXIT_Y - SHEET_Y[0])) < 1e-6
    assert abs(td[-1][1] - depth_of(rise)) < 1e-6
    way = np.diff(td, axis=0)
    turn = np.abs(np.diff(np.unwrap(np.arctan2(way[:, 1], way[:, 0]))))
    assert turn.max() < 3.2 / radius, (turn.max(), radius)
    along, z = profile(np.array([0.0, depth_of(rise) - AFTER, depth_of(rise)]), rise)
    assert abs(z[1] - rise) < 1e-6 and abs(z[2] - rise) < 1e-6
    assert abs(along[1] - 2 * RADIUS) < 1e-6 and abs(along[2] - 2 * RADIUS - AFTER) < 1e-6
    assert abs(EDGE_X - along[1] - RIM_X) < 1e-6
    f = {"rise": rise}
    xy, (sx, _) = line(f)
    assert abs(xy[0][0] - 19292.0) < 1e-6 and abs(xy[-1][0] + sx - 19232.0) < 1e-6
    tex = texture(rise)
    assert tex.shape[2] == 4 and tex[0, 0, 3] == 0 and tex[tex.shape[0] // 2, 5, 3] == 255
    print("gorge_wall: OK (lane %.0f px, bends %.1f px)" % (s[-1], radius))


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, here)
    argv = sys.argv[1:]
    if "--test" in argv:
        selftest()
        return
    out_dir = None
    if "--views" in argv:
        k = argv.index("--views")
        out_dir = argv[k + 1]
        del argv[k:k + 2]
    write = "--write" in argv
    argv = [a for a in argv if a != "--write"]
    base = argv[0] if argv else os.path.join(here, "..", "..", "src", "assets", "hub",
                                             "island1")
    if not write and not out_dir:
        from PIL import Image
        # (a palette: a seventh of the weight, the same image at a glance)
        Image.fromarray(texture()).quantize(
            colors=COLOURS, method=Image.Quantize.FASTOCTREE,
            dither=Image.Dither.NONE).save(TEXTURE_FILE, optimize=True)
        print("wrote %s" % TEXTURE_FILE)
        return
    from check_island import load
    info, heights, _, _, props = load(base)
    path = os.path.join(base, "features.json")
    data = json.load(open(path))
    if write:
        group = next(g for g in data["circuits"] if g["id"] == "gorge")
        group["antiGravity"] = [fold(heights, info["cell"])]
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        print("wrote the wall's fold into %s" % path)
    fold_ = group_fold(data["circuits"])
    problems, report = check(fold_, heights, info["cell"], props, info.get("propTypes"))
    print("wall: %s" % report.get("wall", ""))
    if out_dir and fold_:
        views(info, heights, fold_, out_dir)
        print("views: %s" % out_dir)
    for problem in problems:
        print("PROBLEM: %s" % problem)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
