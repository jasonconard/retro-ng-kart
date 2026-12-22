"""
An anti-gravity wall: a lap's climb up a flat, sheer face of the relief, on a lane
winding across it (Gorge rouage's west wall, gorge_wall.py; Lava Works' furnace tower,
lava_tower.py). The engine's physics is flat, so the wall is a sheet of the map folded
up the face where it is drawn (a `fold`, world/antigravity.ts: `before` px flat on the
low ground, a quarter pipe of `radius` px, the wall straight up, a bend over the rim,
`after` px flat on the top). The sheet lies unfolded where it stands, UNDER the top
(`under`: only a kart at the low ground's height is on it, the karts of the top are far
higher; hub-climb.ts tells them apart by their height): no seam at the foot, one at
the top (past the sheet's end the kart is moved onto the top where it is drawn).

A wall is a `WallFold`: its fold's edge (the quarter pipe's start, `radius` px out from
the face's foot) from one map point to another, the face beyond its right (map y down:
the sheet's way, `d` px past the edge; `t` px along the edge from its start), and its
lane (a function of the wall's rise: its centre line in the sheet's frame, (t, d) every
`step` px, the distance along it, its bends' smallest radius). The sheet's points off
the lane are walls (hub-climb.ts: its borders follow it).

Its image (`texture`; TEXELS a px): the face plated with riveted iron, the lane's steel
deck across it, neon borders, bright chevrons along the lane's way (up), hazard stripes
at its two ends; clear (alpha) off the lane on the two flat ends, the ground seen there.

What it gives the island's export: `clear` (the props under the sheet's foot and on the
lane's two flat ends removed), `fold` (features.json: its group's `antiGravity`);
check_island.py: `check` (the face flat and sheer behind the sheet, the lane inside its
sheet, nothing in its way).
"""

import math

import numpy as np

#: The fold's quarter pipes' radius, its flat start on the low ground and its flat end
#: on the top (px)
RADIUS = 16.0
BEFORE = 40.0
AFTER = 32.0
#: The lane's half width (px), a point every STEP px in features.json
HALF = 52.0
STEP = 6.0
#: Only a kart within this of the low ground's height is on the sheet (px:
#: hub-climb.ts UNDER_LEVEL)
UNDER_LEVEL = 24.0
#: The props removed this far round the sheet's foot and the lane's flat ends (px)
CLEAR = 8.0
#: The image: its texels a px, its colours (a palette's), its neon
TEXELS = 2
COLOURS = 48
NEON = "#3aa8ff"
#: Its look: the plates' shades, seams, rivets and size (px), the deck's shades, joints
#: and strips (px), the borders (their neon, core, width px), the chevrons (their
#: colour, pitch, width and half length across, px), the ends' stripes (px)
LOOK = {
    "plate_shades": [(86, 66, 52), (78, 60, 48), (94, 72, 56), (72, 56, 46)],
    "plate_seam": (40, 31, 27),
    "rivet": (176, 136, 78),
    "plate": (56.0, 40.0),
    "deck_shades": [(44, 50, 66), (48, 55, 72), (40, 46, 60), (52, 58, 76)],
    "deck_joint": (28, 32, 44),
    "deck_step": 14.0,
    "edge": (58, 168, 255),
    "edge_core": (214, 240, 255),
    "edge_wide": 5.0,
    "chevron": (130, 214, 255),
    "chevron_step": 30.0,
    "chevron_wide": 5.0,
    "chevron_half": 30.0,
    "stripes": ((240, 188, 40), (30, 28, 30)),
    "stripe_end": 6.0,
}


def s_lane(entry, exit_, bend, bend_from, bend_under):
    """Gorge rouage's lane (a function of the rise, `WallFold.lane`): straight up from
    the flat start at t = `entry`, a bend toward the edge's start (`bend` degrees from
    straight up, from `bend_from` px past the edge), a straight across the face, the
    same bend back (ending `bend_under` px short of the flat end), straight up over
    the rim to the flat end at t = `exit_`"""
    def lane(wall, rise, step):
        depth = wall.depth_of(rise)
        t_in, t_out = entry, exit_
        d1, d2 = bend_from, depth - wall.after - bend_under
        theta = math.radians(bend)
        sin, cos = math.sin(theta), math.cos(theta)
        across, up = t_in - t_out, d2 - d1
        # (2 r sin + L cos = up, 2 r (1 - cos) + L sin = across)
        r = (across * cos - up * sin) / (2 * (1 - cos) * cos - 2 * sin * sin)
        run = (up - 2 * r * sin) / cos
        assert r > wall.half and run > 0, (r, run)
        pts = [(t_in, -wall.before), (t_in, d1)]
        n = max(2, int(r * theta / step))
        for k in range(1, n + 1):
            phi = theta * k / n
            pts.append((t_in - r * (1 - math.cos(phi)), d1 + r * math.sin(phi)))
        a = pts[-1]
        b = (a[0] - run * sin, a[1] + run * cos)
        for k in range(1, n + 1):
            phi = theta * (1 - k / n)
            pts.append((t_out + r * (1 - math.cos(phi)), d2 - r * math.sin(phi)))
        assert abs(pts[len(pts) - n][0] - (b[0] - 0)) < r, "the lane's bends do not meet"
        pts.append((t_out, depth))
        return _resampled(pts, step), r
    return lane


def turtle(start, heading, moves):
    """A line drawn as a turtle in a frame (t, d): from `start` at `heading` (degrees
    from the d axis, toward +t positive), `moves` in turn (("line", px), ("arc",
    radius px, its turn in degrees: toward +t positive)). Its points (an arc's a px
    apart), its arcs' smallest radius, its heading at its end (degrees)"""
    t, d = start
    psi = math.radians(heading)
    pts = [(t, d)]
    smallest = math.inf
    for move in moves:
        if move[0] == "line":
            t, d = t + move[1] * math.sin(psi), d + move[1] * math.cos(psi)
            pts.append((t, d))
            continue
        radius, turn = move[1], math.radians(move[2])
        smallest = min(smallest, radius)
        n = max(2, int(abs(turn) * radius))
        side = 1.0 if turn > 0 else -1.0
        # (the arc's centre on the turn's side of the way)
        ct, cd = t + side * radius * math.cos(psi), d - side * radius * math.sin(psi)
        for k in range(1, n + 1):
            a = psi + turn * k / n
            pts.append((ct - side * radius * math.cos(a), cd + side * radius * math.sin(a)))
        psi += turn
        t, d = pts[-1]
    return pts, smallest, math.degrees(psi)


def turtle_lane(start, heading, moves):
    """A lane (a function of the rise, `WallFold.lane`) drawn as a turtle in the sheet's
    frame (`turtle`: t along the edge, d past it), then straight on up to the sheet's
    end (heading straight up the wall by then)"""
    def lane(wall, rise, step):
        depth = wall.depth_of(rise)
        pts, smallest, psi = turtle(start, heading, moves)
        t, d = pts[-1]
        assert abs(psi) < 1e-6 and d < depth, (psi, d, depth)
        pts.append((t, depth))
        return _resampled(pts, step), smallest
    return lane


def _resampled(pts, step):
    """A polyline's points every `step` px (its end kept) and the distance along it"""
    line = np.array(pts, float)
    seg = np.hypot(*np.diff(line, axis=0).T)
    at = np.concatenate([[0], np.cumsum(seg)])
    s = np.arange(0, at[-1] + step / 2, step)
    s[-1] = at[-1]
    return np.stack([np.interp(s, at, line[:, 0]), np.interp(s, at, line[:, 1])], 1), s


class WallFold:
    """A wall (see the module): `name` its name in the problems ("the gorge's wall"),
    `edge_from`, `edge_to` its fold's edge (map px), `lane` its lane (s_lane,
    turtle_lane), `top` what its sheet lies under (the report's words), `line_from`
    the lap's line on it from this far past the edge (px; None: its whole lane),
    `texture`: (its served path, its file), `seed` the image's grain's"""

    def __init__(self, name, edge_from, edge_to, lane, texture, seed, top="the top",
                 radius=RADIUS, before=BEFORE, after=AFTER, half=HALF, step=STEP,
                 line_from=None, neon=NEON, look=None):
        self.name = name
        self.edge_from = (float(edge_from[0]), float(edge_from[1]))
        self.edge_to = (float(edge_to[0]), float(edge_to[1]))
        dx, dy = self.edge_to[0] - self.edge_from[0], self.edge_to[1] - self.edge_from[1]
        self.length = math.hypot(dx, dy)
        #: Its way along the edge, its way past it (the edge's right, map y down)
        self.e = (dx / self.length, dy / self.length)
        self.n = (-self.e[1], self.e[0])
        self._lane = lane
        self.texture_path, self.texture_file = texture
        self.seed = seed
        self.top = top
        self.radius, self.before, self.after = radius, before, after
        self.half, self.step = half, step
        self.line_from = line_from
        self.neon = neon
        self.look = dict(LOOK, **(look or {}))

    # --- The fold's measures
    def depth_of(self, rise):
        """The sheet's length past its edge: its pipe, the wall, its bend, its flat end"""
        return math.pi * self.radius + max(0.0, rise - 2 * self.radius) + self.after

    def top_shift(self, rise):
        """How far a point of the sheet's flat end is drawn from its place on the map
        (px back along the sheet's way): the wall's height unfolded, less the two
        pipes' reach"""
        return self.depth_of(rise) - self.after - 2 * self.radius

    def lane(self, rise, step=2.0):
        """The lane's centre line in the sheet's frame: (t, d) every `step` px, the
        distance along it, its bends' smallest radius"""
        (td, s), r = self._lane(self, rise, step)
        return td, s, r

    def frame(self, x, y):
        """Map points (px) in the sheet's frame: t along the edge, d past it"""
        x, y = np.asarray(x, float), np.asarray(y, float)
        px, py = x - self.edge_from[0], y - self.edge_from[1]
        return px * self.e[0] + py * self.e[1], px * self.n[0] + py * self.n[1]

    def to_map(self, td):
        """Sheet points (t, d) on the map (px): where the physics has them"""
        td = np.asarray(td, float)
        t, d = td[..., 0], td[..., 1]
        return np.stack([self.edge_from[0] + self.e[0] * t + self.n[0] * d,
                         self.edge_from[1] + self.e[1] * t + self.n[1] * d], -1)

    def profile(self, d, rise):
        """The fold's profile at d px past its edge (world/antigravity.ts foldSection,
        an upward wall with a rise): how far in from the edge it is drawn, how high"""
        d = np.asarray(d, float)
        radius = self.radius
        arc = radius * math.pi / 2
        straight = max(0.0, rise - 2 * radius)
        phi = np.clip(d, 0, arc) / radius
        along = np.where(d <= 0, d, radius * np.sin(phi))
        z = radius * (1 - np.cos(phi))
        z = z + np.clip(d - arc, 0, straight)
        back = np.clip(d - arc - straight, 0, arc) / radius
        along = along + radius * (1 - np.cos(back))
        z = z + radius * np.sin(back)
        along = along + np.maximum(0, d - 2 * arc - straight)
        return along, z

    def drawn(self, td, rise, base=0.0):
        """Sheet points (t, d) where they are seen: x, y (map px), height"""
        td = np.asarray(td, float)
        along, z = self.profile(td[..., 1], rise)
        t = td[..., 0]
        return np.stack([self.edge_from[0] + self.e[0] * t + self.n[0] * along,
                         self.edge_from[1] + self.e[1] * t + self.n[1] * along,
                         base + z], -1)

    def ends(self, rise):
        """The lane's t where it comes in (on its flat start, a little before the edge)
        and where it goes out (on its flat end)"""
        td, _, _ = self.lane(rise)
        start = td[td[:, 1] <= 0]
        return float(start[-1][0]), float(td[-1][0])

    def levels(self, heights, cell, rise=None):
        """The low ground's level under the sheet's flat start, the top's over its flat
        end (px), from the island's heights (`rise`: the lane's, if its ends depend on
        it; any else)"""
        from boost_pads import height_at
        t_in, t_out = self.ends(220.0 if rise is None else rise)
        across = np.arange(-self.half, self.half + 1, 8)
        foot = self.to_map(np.stack([t_in + across, np.full(len(across), -8.0)], 1))
        top = self.to_map(np.stack([t_out + across, np.full(
            len(across), 2 * self.radius + 8.0)], 1))
        return (round(float(np.median([height_at(heights, cell, x, y) for x, y in foot])),
                      1),
                round(float(np.median([height_at(heights, cell, x, y) for x, y in top])),
                      1))

    def fold(self, heights, cell, rise=None):
        """The wall as an anti-gravity fold for features.json (island px), from the
        island's heights as laid"""
        base, top = self.levels(heights, cell, rise)
        rise = round(top - base, 1)
        line, s, _ = self.lane(rise)
        at = np.arange(0, s[-1] + self.step / 2, self.step)
        at[-1] = s[-1]
        points = np.stack([np.interp(at, s, line[:, 0]), np.interp(at, s, line[:, 1])], 1)
        return {
            "kind": "fold",
            # (its edge from its start to its end: the wall on its right)
            "from": list(self.edge_from), "to": list(self.edge_to),
            "radius": self.radius, "depth": round(self.depth_of(rise), 2),
            "angle": -90, "rise": rise, "before": self.before, "shift": [0, 0],
            "base": base, "under": True,
            "lane": {"half": self.half,
                     "points": [[round(float(t), 1), round(float(d), 1)]
                                for t, d in points]},
            "texture": self.texture_path, "neon": self.neon,
        }

    def line(self, fold_):
        """The lap's line up the wall where the physics has it (map px, a point every
        2 px, from `line_from` px past the edge to the sheet's end under the top), and
        the seam's move there (px: onto the top, where it is drawn)"""
        td, _, _ = self.lane(fold_["rise"])
        if self.line_from is not None:
            td = td[td[:, 1] >= self.line_from - 1e-6]
        shift = self.top_shift(fold_["rise"])
        return self.to_map(td), (-self.n[0] * shift + 0.0, -self.n[1] * shift + 0.0)

    # --- The props in its way
    def _start_mask(self, t, d, margin, rise=220.0):
        """Points (sheet frame) on the lane's flat start: straight up from its entry
        (a band across it), or along it where it comes in curving"""
        td, _, _ = self.lane(rise)
        flat = td[td[:, 1] <= 0]
        span = (d >= -self.before - margin) & (d <= self.radius)
        if np.allclose(flat[:, 0], flat[0][0]):
            return (np.abs(t - flat[0][0]) <= self.half + margin) & span
        from scipy.spatial import cKDTree
        near = td[td[:, 1] <= self.radius]
        dist, _ = cKDTree(near).query(np.stack([np.ravel(t), np.ravel(d)], 1))
        return (dist.reshape(np.shape(t)) <= self.half + margin) & span

    def _foot(self, x, y, margin):
        """Map points under the sheet's foot (its pipe, out from the face) or on the
        lane's flat start"""
        t, d = self.frame(x, y)
        along = (t >= -margin) & (t <= self.length + margin)
        pipe = along & (d <= self.radius + 4) & (d >= -margin)
        return pipe | self._start_mask(t, d, margin)

    def _top(self, x, y, margin, rise=220.0):
        """Map points on the lane's flat end on the top"""
        t, d = self.frame(x, y)
        t_out = self.lane(rise)[0][-1][0]
        return (np.abs(t - t_out) <= self.half + margin) & (d >= 2 * self.radius - 4) & \
            (d <= 2 * self.radius + self.after + margin)

    def clear(self, props, prop_types, margin=CLEAR):
        """The export's: the props under the sheet's foot and on the lane's two flat
        ends removed. Returns the props, how many went"""
        if not props:
            return props, 0
        xy = np.array([[p[1], p[2]] for p in props], float)
        gone = self._foot(xy[:, 0], xy[:, 1], margin) | \
            self._top(xy[:, 0], xy[:, 1], margin)
        return [p for p, g in zip(props, gone) if not g], int(gone.sum())

    # --- Its check
    def check(self, fold_, heights, cell, props=None, prop_types=None, lap=None):
        """An exported island's wall: (problems, report). The face flat and sheer
        behind the sheet, the low ground level under its foot, the top level under its
        flat end; the lane inside the sheet with its borders, its bends wider than its
        half; nothing standing under the sheet's foot nor on the lane's ends. `lap`:
        a function of the fold giving the lap's joints across the wall ((problems,
        their gaps px, the seam's move), checked before the props)"""
        from boost_pads import height_at
        problems, report = [], {}
        name = self.name
        if fold_ is None:
            return ["%s is not in features.json" % name], report
        base, rise = fold_["base"], fold_["rise"]
        radius = self.radius

        def heights_at(td):
            return np.array([height_at(heights, cell, x, y) for x, y in self.to_map(td)])

        ts = np.arange(0, self.length + 1, 8.0)
        foot = np.array([heights_at(np.stack([ts, np.full(len(ts), d)], 1))
                         for d in (radius, 0.0, -16.0)])
        rim = np.array([heights_at(np.stack([ts, np.full(len(ts), d)], 1))
                        for d in (2 * radius, 2 * radius + 16)])
        if np.abs(foot - base).max() > 0.5:
            problems.append("%s: its foot not level at %.1f px (%.1f..%.1f)" % (
                name, base, foot.min(), foot.max()))
        if np.abs(rim - base - rise).max() > 0.5:
            problems.append("%s: its rim not level at %.1f px (%.1f..%.1f)" % (
                name, base + rise, rim.min(), rim.max()))
        td, s, bends = self.lane(rise)
        flat = td[td[:, 1] <= 0]
        across = np.arange(-self.half, self.half + 1, 8)
        if np.allclose(flat[:, 0], flat[0][0]):
            start = heights_at(np.array([(flat[0][0] + a, -d) for d in
                                         np.arange(0, self.before + 1, 8)
                                         for a in across]))
        else:
            way = np.gradient(flat, axis=0)
            way /= np.hypot(way[:, 0], way[:, 1])[:, None]
            side = np.stack([way[:, 1], -way[:, 0]], 1)
            start = heights_at(np.concatenate([flat[::4] + side[::4] * a
                                               for a in across]))
        if np.abs(start - base).max() > 0.5:
            problems.append("%s: its flat start not level (%.1f..%.1f)" % (
                name, start.min(), start.max()))
        t_out = td[-1][0]
        end = heights_at(np.array([(t_out + a, d) for d in np.arange(
            2 * radius + self.after + 16, 2 * radius - 1, -8) for a in across]))
        if np.abs(end - base - rise).max() > 0.5:
            problems.append("%s: its flat end not level (%.1f..%.1f)" % (
                name, end.min(), end.max()))
        if td[:, 0].min() - self.half < 8 or td[:, 0].max() + self.half > self.length - 8:
            problems.append("%s: its lane out of its sheet" % name)
        if bends - self.half < 40:
            problems.append("%s: its bends' inner edge %.0f px" % (name, bends - self.half))
        if abs(fold_["depth"] - self.depth_of(rise)) > 0.1 or \
                fold_["lane"]["half"] != self.half:
            problems.append("%s: features.json's fold is not this module's" % name)
        shift, gap = self.top_shift(rise), 0.0
        if lap is not None:
            more, gap, (shift, _) = lap(fold_)
            problems += more
        if props:
            pxy = np.array([[p[1], p[2]] for p in props], float)
            near = self._foot(pxy[:, 0], pxy[:, 1], 0) | self._top(pxy[:, 0], pxy[:, 1], 0)
            for k in np.flatnonzero(near):
                problems.append("%s: a prop (%s) at (%.0f, %.0f) in its way" % (
                    name, prop_types[props[k][0]] if prop_types else props[k][0],
                    *pxy[k]))
        # (a straight lane, the toxic lab's: no bend, its radius counted as 99 999 px)
        bends = min(bends, 99999.0)
        report["wall"] = "a lane of %d px (%d wide, bends of %d px, %d at their inner " \
            "edge) up %d px from %.1f, its sheet %d x %d px unfolded under %s, " \
            "the seam %.1f px; joints %.1f px at most" % (
                s[-1], 2 * self.half, bends, bends - self.half, rise, base, self.length,
                fold_["depth"] + self.before, self.top, shift, gap)
        return problems, report

    # --- Its image
    def texture(self, rise=220.0):
        """The sheet's image (RGBA): its columns along the edge from its start, its rows
        from the flat start (the top row) up to the flat end"""
        from scipy.spatial import cKDTree
        look = self.look
        depth = self.depth_of(rise)
        length = self.length
        before = self.before
        half = self.half
        w = int(round(length * TEXELS))
        h = int(round((depth + before) * TEXELS))
        J, I = np.mgrid[0:h, 0:w]
        t = (I + 0.5) / w * length
        d = (J + 0.5) / h * (depth + before) - before
        g = np.random.default_rng(self.seed)
        td, s, _ = self.lane(rise, 1.0)
        dist, k = cKDTree(td).query(np.stack([t.ravel(), d.ravel()], 1))
        dist, k = dist.reshape(t.shape), k.reshape(t.shape)
        along = s[k]
        # (its side of the line: the line's way turned)
        way = np.gradient(td, axis=0)
        way /= np.hypot(way[:, 0], way[:, 1])[:, None]
        side = (t - td[k, 0]) * -way[k, 1] + (d - td[k, 1]) * way[k, 0]
        grain = np.kron(g.random((h // 2 + 1, w // 2 + 1)), np.ones((2, 2)))[:h, :w]

        # The face's plates: rows of riveted iron, every other row half a plate along
        plate = look["plate"]
        row = np.floor((d + before) / plate[1])
        col_at = t + (row % 2) * plate[0] / 2
        col = np.floor(col_at / plate[0])
        shades = look["plate_shades"]
        shade = g.integers(0, len(shades), (int(row.max()) + 2, int(col.max()) + 2))
        img = np.array(shades, float)[shade[row.astype(int), col.astype(int)]]
        img *= (0.9 + 0.2 * grain)[..., None]
        u, v = col_at % plate[0], (d + before) % plate[1]
        seam = (u < 1.0) | (v < 1.0)
        img[seam] = look["plate_seam"]
        rivet = ((np.abs(u - 5) < 1.0) | (np.abs(u - plate[0] + 4) < 1.0)) & \
            ((np.abs(v - 5) < 1.0) | (np.abs(v - plate[1] + 4) < 1.0))
        img[rivet] = look["rivet"]
        # (its foot, optional: the plates fade into the low ground's colour up the
        # quarter pipe, `foot` (colour, px past the edge), the floor and the sheet one
        # surface: the toxic lab's dark pit)
        if look.get("foot"):
            colour, reach = look["foot"]
            k = np.clip(d / reach, 0, 1)
            k = k * k * (3 - 2 * k)
            img = np.array(colour, float) * (1 - k[..., None]) + img * k[..., None]

        # The lane: a steel deck in strips across its way, its neon borders, its chevrons
        on = dist <= half
        step = look["deck_step"]
        strip = np.floor(along / step).astype(int)
        tones = look["deck_shades"]
        tone = g.integers(0, len(tones), strip.max() + 2)
        deck = np.array(tones, float)[tone[strip]] * (0.92 + 0.16 * grain)[..., None]
        deck[(along % step) < 1.0] = look["deck_joint"]
        chevron = (np.abs(side) <= look["chevron_half"]) & \
            ((along + np.abs(side) * 0.8) % look["chevron_step"] < look["chevron_wide"])
        deck[chevron] = look["chevron"]
        stripe_end = look["stripe_end"]
        ends = (along < stripe_end) | (along > s[-1] - stripe_end)
        stripe = np.floor((side + along) / 6) % 2 == 0
        deck[ends & stripe] = look["stripes"][0]
        deck[ends & ~stripe] = look["stripes"][1]
        edge_wide = look["edge_wide"]
        border = dist >= half - edge_wide
        deck[border] = look["edge"]
        deck[np.abs(dist - (half - edge_wide / 2)) < 1.0] = look["edge_core"]
        img[on] = deck[on]
        # (a dark shadow line just outside the border: the lane stands out of the plates)
        img[(dist > half) & (dist <= half + 2)] = look["plate_seam"]

        # Clear off the lane on the two flat ends (the low ground's and the top's)
        alpha = np.full(t.shape, 255.0)
        alpha[((d < 0) | (d > depth - self.after)) & ~on] = 0
        return np.dstack([np.clip(np.round(img), 0, 255), alpha]).astype(np.uint8)

    def write_texture(self, rise=220.0):
        """Its image written (a palette: a seventh of the weight, the same image at a
        glance)"""
        from PIL import Image
        Image.fromarray(self.texture(rise)).quantize(
            colors=COLOURS, method=Image.Quantize.FASTOCTREE,
            dither=Image.Dither.NONE).save(self.texture_file, optimize=True)
        return self.texture_file
