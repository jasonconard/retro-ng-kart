"""
Signposts at the island's crossroads: where the roads meet (as the engine's
hub-junctions.ts finds them: two centrelines within a road's half of each other, at
more than MIN_ANGLE, or a road's end beside another) and where a trail leaves a road,
a wooden signpost stands on the roadside, its arrows pointing along the roads to the
sites they lead to, each arrow carrying its site's name, a small lantern on its top
lit at night.

- The roads as a graph: its nodes the crossroads (the meetings closer than MERGE
  merged into one), the sites on the roads (the race entrances, the village: a
  site within MERGE of a crossroads is that node) and the trails' starts (a trail's
  end within TRAIL_MEET of a road: a branch more for a crossroads within MERGE, else
  a node of its own on the road), its edges the stretches of road between two nodes
  (their length along the road). A road's end on neither leads to the site within
  END_SITE of it (the spur roads to the gates of the arenas laid into the island),
  else nowhere (no arrow that way). A road's place (`road_places`: Gorge rouage's
  back way's top, gorge_back.py) is a site's node of its own; its dead end up to the
  first crossroads makes no fork, and it is named only at that crossroads (the posts
  further keep their arrows). The roads: the island's and the tunnel's (its two
  approaches and its tube, one road), not the circuits'; the trails all end on
  their landmark (no site: no arrow up a trail), but those ending by a named place
  (SIGN_PLACES: Skjaldvik's gate) get an arrow up them to it (its name after the
  sites' in the names' atlas: island.json's signNames).
- Each crossroads of 3 branches or more (roads and trails; a site's too: the
  village's, Circuit Tina's, Forêt Potage's...), away from the other sites (SITE_KEEP:
  their arch and their dressing are there) and out of the city (signed apart: below),
  off the bridges, APART px from another signpost (the roads' crossroads
  first): each branch's destination is the nearest site reached by following it (the
  shortest way along the roads, never back through the crossroads) within REACH, or
  further if no choice is left on the way (no fork, a node of 3 roads or more, before
  its last PAST px: else the branch gets no arrow, the next signpost on the way
  tells), a site shown once (two branches to the same site: the shorter one keeps it,
  the other its next). 2 to 4 arrows (the nearest destinations; TRAIL_ARROWS where
  only a trail leaves the road), else no signpost.
- The post (`signpost` 1, solid: island.ts) on the roadside in the widest corner
  between two branches (on its bisector, POST_FROM px from the crossroads' centre,
  further out if needed): never on a road (ROAD_KEEP px from every road's
  centreline), a trail, the water, the lava, a bridge, a circuit nor the sea, by a
  site's arch (SITE_POST_KEEP); clear of the props standing there (the plants under
  it removed). A lantern on its top glows (hub-props.ts), its arrows' names softly lit
  at night (signpostMaterial): no light of its own on the ground (the glow map).
- Its arrows: one instance each at the post's place (`signpost` 2, 4, 8 or 16: from
  the top down, the nearest destination on top), turned toward its branch (the model's
  arrow points along +y); its site's index in the island's sites (island.json, SITES'
  order) times SITE_SHIFT added to its variant: the engine writes the site's name on
  the arrow (hub-props.ts signpostMaterial: one atlas of every name, no model per
  name). An arrow to a site further than KM_FROM (a long road with no other crossroads)
  carries its distance in km too (rounded, KM_SHIFT: written after the name).
- In the city (after every post out of it: those unchanged): its crossroads and
  trail starts get an urban sign (`signpost` CITY_POST, its plates CITY_LEVELS),
  pointing to the sites out of the city only (its own passed through), its post at
  the nearest free spot round the crossroads, off the streets and sidewalks
  (fin["street_cells"]) and every prop; and where a road leaves the city, a sign back
  in it by the road, its plates all pointing out along it to the nearest sites that
  way (none by another post, nor where a site's arch is in sight).

island1_map.py's export calls place_signposts after every site is dressed, the last
trail laid (the sakura temple's) and the tunnel bored (after lay_half_tunnels),
before the steps are softened and the footings laid: every other site, road, trail
and prop stays where it was; its own random numbers (SEED + 2049: the posts' slight
lean of scale and turn, drawn at each post's place: local_random.py).
"""

import heapq
import math

import numpy as np

from local_random import local_rng

#: The roads sampled every so many px
STEP = 8.0
#: px: two centrelines this close meet (the roads' half: hub-junctions.ts MEET)
MEET = 26.0
#: Samples of a meeting this far apart (samples) are two separate meetings
RUN_GAP = 6
#: Roads meeting at a smaller angle run side by side (degrees, hub-junctions.ts)
MIN_ANGLE = 20
#: px: a road's end this close to another's centreline meets it (two halves)
END_MEET = 52.0
#: px: meetings this close are one crossroads; a site this close to one is that node
MERGE = 90.0
#: px: a site this close to a road's sample is on it; a meeting's point, its road
#: (the roads meander up to ~115 px off the points they are drawn through)
SITE_ON = 140.0
MEET_ON = 40.0
#: px: a road ending this close to a site, on no other node, leads to it (the spur
#: roads to the gates of the arenas laid into the island: Patinoire Glacier's, Dojo
#: Sakura's)
END_SITE = 650.0
#: px: no signpost this close to a site (its arch, its dressing)
SITE_KEEP = 220.0
#: px: no post this close to a site (its arch's pillars, its column of light)
SITE_POST_KEEP = 80.0
#: px: a branch's direction from the crossroads toward its road's point this far along
AIM = 110.0
#: px from the crossroads' centre to the post: first try, last try, step
POST_FROM = (64.0, 120.0, 6.0)
#: px kept from every road's centreline (a half and a margin), from a trail's
ROAD_KEEP = 44.0
TRAIL_KEEP = 13 + 12
#: Cells round the post free of water, lava, bridges, circuits, sea, roads
HARD_KEEP = 1
#: px kept round the props standing there (not plants): a building's footprint's
#: reach and this, another prop's spot
PROP_KEEP = (6.0, 10.0)
#: px: the plants this close to the post removed
CLEAR = 9.0
#: The plants (and small things) removed under a post
PLANTS = {"oak", "birch", "pine", "snowpine", "palm", "jungletree", "sakura",
          "cactus", "deadtree", "bush", "grass", "flowers", "rock", "pebbles",
          "deadwood", "log", "mushroom", "butterflies", "fern", "reed", "reeds",
          "woodland", "bones", "croprow", "glowshroom", "glowcluster"}
#: At most this many arrows (4 levels on the post), at least this many (where only a
#: trail leaves the road: TRAIL_ARROWS)
ARROWS = (2, 4)
TRAIL_ARROWS = 1
#: px: a site this far along the roads at most is shown whichever way it is reached;
#: further, only if no choice is left on the way (no fork, a node of 3 roads or more,
#: before its last PAST px: its own crossroads), else that branch gets no arrow (3 400:
#: set for the trail start west of the desert's southern crossroads, 16 507, 17 141,
#: ~3 170 px from the track that stood east of it; kept: the other posts' arrows)
REACH = 3400.0
PAST = 700.0
#: px: a trail's end this close to a road's centreline starts there (a crossroads)
TRAIL_MEET = 40.0
#: The places named on the signposts that are not sites: (id, name, px), an arrow up
#: a trail whose other end is within PLACE_REACH px of one (Skjaldvik: its trail ends
#: before its gate, trails.py; island.json's signNames, after the sites)
SIGN_PLACES = (("skjaldvik", "Skjaldvik", (13080, 5305)),)
PLACE_REACH = 150.0
#: px: two signposts at least this far apart
APART = 400.0
#: The post's variant, the arrows' (from the top down); the city's (a metal post, its
#: white plates); the site's index times SITE_SHIFT added to an arrow's variant
#: (hub-props.ts SIGNPOST_SITE), its distance in km (rounded, a site further than
#: KM_FROM px, KM_MAX at most) times KM_SHIFT (hub-props.ts SIGNPOST_KM); px a km
POST = 1
LEVELS = (2, 4, 8, 16)
CITY_POST = 32
CITY_LEVELS = (64, 128, 256, 512)
SITE_SHIFT = 1024
KM_SHIFT = SITE_SHIFT * 64
KM_MAX = 12
KM = 1000.0
KM_FROM = 3000.0
#: In the city: px kept from the roads' centreline (past their sidewalk,
#: city_streets.ROAD_SIDEWALK); px from a crossroads' centre to its post: first try,
#: last, step
CITY_ROAD_KEEP = 58.0
CITY_POST_FROM = (40.0, 220.0, 6.0)
#: The city's exits: a road out of the city this far at least past its edge (px);
#: the sign back in the city this far along the road (px: first try, last, step), this
#: far from its centreline (px: first, last, step); at most this many plates
EXIT_OUT = 160.0
EXIT_BACK = (40.0, 480.0, 16.0)
EXIT_SIDE = (58.0, 150.0, 6.0)
EXIT_ARROWS = 3
#: px: no sign at an exit this close to another signpost, nor where the nearest site that way is this close (its arch in sight)
EXIT_APART = 800.0
EXIT_NEAR = 600.0
#: Scale % (drawn HUB_PROP_SCALE bigger), a slight spread
SCALE = (100, 108)
#: degrees: the post's own turn (its square section), a slight spread
TURN = 12


def _densify(points):
    """A px polyline sampled every STEP px: points (n, 2), their arc length (n)"""
    pts = np.asarray(points, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(math.ceil(s[-1] / STEP)) + 1)
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])], 1), t


def _directions(pts):
    d = np.gradient(pts, axis=0)
    return d / np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-9)[:, None]


def _meetings(roads):
    """Where the roads meet (as hub-junctions.ts): [(x, y)] px"""
    found = []
    dirs = [_directions(p) for p, _ in roads]
    for a, (pa, _) in enumerate(roads):
        for b in range(a + 1, len(roads)):
            pb = roads[b][0]
            # (the nearest sample of b to each of a's)
            d = np.hypot(pa[:, None, 0] - pb[None, :, 0], pa[:, None, 1] - pb[None, :, 1])
            j = d.argmin(1)
            dk = d[np.arange(len(pa)), j]
            near = np.flatnonzero(dk < MEET)
            runs = []
            for k in near:
                if runs and k - runs[-1][-1] <= RUN_GAP:
                    runs[-1].append(k)
                else:
                    runs.append([k])
            for run in runs:
                k = min(run, key=lambda q: dk[q])
                cos = abs(float(dirs[a][k] @ dirs[b][j[k]]))
                if math.sqrt(max(0.0, 1 - cos * cos)) < math.sin(math.radians(MIN_ANGLE)):
                    continue
                found.append((pa[k] + pb[j[k]]) / 2)
        # (its ends beside another road)
        for k in (0, len(pa) - 1):
            best = None
            for b, (pb, _) in enumerate(roads):
                if b == a:
                    continue
                d = np.hypot(pb[:, 0] - pa[k, 0], pb[:, 1] - pa[k, 1])
                j = int(d.argmin())
                if d[j] < END_MEET and (best is None or d[j] < best[0]):
                    best = (d[j], (pa[k] + pb[j]) / 2)
            if best is not None:
                found.append(best[1])
    return found


def _nodes(meetings, sites):
    """The graph's nodes: [{"p": px, "site": index or None}], the meetings merged, the
    sites on them or on their own"""
    nodes = []
    for m in meetings:
        for n in nodes:
            if np.hypot(*(n["p"] - m)) < MERGE:
                n["all"].append(m)
                n["p"] = np.mean(n["all"], axis=0)
                break
        else:
            nodes.append({"p": np.asarray(m, float), "all": [m], "site": None})
    for k, (_, p) in enumerate(sites):
        near = [n for n in nodes if n["site"] is None and np.hypot(*(n["p"] - p)) < MERGE]
        if near:
            min(near, key=lambda n: np.hypot(*(n["p"] - p)))["site"] = k
        else:
            nodes.append({"p": np.asarray(p, float), "all": [p], "site": k})
    return nodes


def _trail_nodes(nodes, roads, trails, places=()):
    """The trails' starts on the roads: a branch more (its direction, unit) for the
    node within MERGE, else a node of their own (no site) on the road; a trail whose
    other end is by one of `places` ([(index, px)]): an arrow up it (node["places"]:
    [(index, px along the trail, direction)])"""
    all_road = np.concatenate([p for p, _ in roads])
    for pts, s in trails:
        for end in (0, len(pts) - 1):
            d = np.hypot(all_road[:, 0] - pts[end, 0], all_road[:, 1] - pts[end, 1])
            k = int(d.argmin())
            if d[k] >= TRAIL_MEET:
                continue
            q = all_road[k]
            t = min(AIM, s[-1] / 2)
            t = t if end == 0 else s[-1] - t
            a = np.array([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])])
            near = [n for n in nodes if np.hypot(*(n["p"] - q)) < MERGE]
            node = min(near, key=lambda n: np.hypot(*(n["p"] - q))) if near else None
            if node is None:
                node = {"p": np.asarray(q, float), "all": [q], "site": None}
                nodes.append(node)
            v = a - node["p"]
            v = v / max(np.hypot(*v), 1e-9)
            node.setdefault("trails", []).append(v)
            other = pts[-1 - end]
            for k, q in places:
                if np.hypot(*(other - q)) < PLACE_REACH:
                    node.setdefault("places", []).append(
                        (k, s[-1] + np.hypot(*(other - q)), v))


def _graph(roads, nodes):
    """The edges along each road between its nodes: adjacency {node: [(other, length,
    direction leaving the node (unit, px))]}, and each road's nodes along it [(px
    along the road, node)]"""
    adj = {n: [] for n in range(len(nodes))}
    along = []
    for pts, s in roads:
        events = []
        for n, node in enumerate(nodes):
            # (a meeting's road passes by one of its points; a site's, by the site)
            d = np.min([np.hypot(pts[:, 0] - q[0], pts[:, 1] - q[1]) for q in node["all"]],
                       axis=0)
            k = int(d.argmin())
            if d[k] < (SITE_ON if node["site"] is not None else MEET_ON):
                events.append((s[k], n))
        # (a spur road's end at a site's gate, short of the site: that site)
        for end in (0, len(pts) - 1):
            if any(abs(e - s[end]) < MEET_ON for e, _ in events):
                continue
            near = [(np.hypot(*(node["p"] - pts[end])), n) for n, node in enumerate(nodes)
                    if node["site"] is not None]
            d, n = min(near)
            if d < END_SITE:
                events.append((s[end], n))
        events.sort()
        along.append(events)
        for (s0, n0), (s1, n1) in zip(events, events[1:]):
            if n0 == n1 or s1 - s0 < 1:
                continue

            def aim(n, s_from, s_to):
                t = s_from + math.copysign(min(AIM, abs(s_to - s_from) / 2), s_to - s_from)
                q = np.array([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])])
                v = q - nodes[n]["p"]
                return v / max(np.hypot(*v), 1e-9)

            adj[n0].append((n1, s1 - s0, aim(n0, s0, s1)))
            adj[n1].append((n0, s1 - s0, aim(n1, s1, s0)))
    return adj, along


def _forks(adj, spurs=frozenset()):
    """The nodes where the way divides: 3 roads or more (the trails not counted, nor
    the `spurs`' nodes: a dead end to a road's place, Gorge rouage's back way)"""
    return {n for n, edges in adj.items()
            if len({m for m, _, _ in edges if m not in spurs}) >= 3}


def _spurs(adj, starts):
    """The nodes of the dead ends from `starts` (the road places' nodes) back to the
    first node of 3 roads or more (not included)"""
    out = set()
    for n in starts:
        todo = [n]
        while todo:
            k = todo.pop()
            if k in out or len({m for m, _, _ in adj[k]}) >= 3:
                continue
            out.add(k)
            todo += [m for m, _, _ in adj[k]]
    return frozenset(out)


def _nearest_sites(adj, nodes, start, length, banned, forks, skip=frozenset(),
                   through=False, hidden=frozenset()):
    """The sites reached from `start` (already `length` px away), never through
    `banned`, by the shortest way: {site: px}, those within REACH or with no fork on
    the way before their last PAST px; the sites in `skip` passed through as
    crossroads (the city's own, for its signposts); `through`: the way goes on past
    every site (else it stops at the first one); `hidden`: nodes named by no arrow
    (a road's place seen from beyond its own crossroads)"""
    best = {start: (length, length if start in forks else None)}
    heap = [(length, start)]
    sites = {}
    while heap:
        d, n = heapq.heappop(heap)
        if d > best[n][0]:
            continue
        # (the first fork on the way, px)
        fork = best[n][1]
        if nodes[n]["site"] is not None and nodes[n]["site"] not in skip and \
                n not in hidden:
            if d <= REACH or fork is None or d - fork <= PAST:
                sites.setdefault(nodes[n]["site"], d)
            # (the way goes on past a site: the arrow names the first one)
            if not through:
                continue
        for m, length, _ in adj[n]:
            if m == banned or d + length >= best.get(m, (math.inf,))[0]:
                continue
            best[m] = (d + length, d + length if fork is None and m in forks else fork)
            heapq.heappush(heap, (d + length, m))
    return sites


def _destinations(adj, nodes, n, forks, skip=frozenset(), hidden=frozenset()):
    """A crossroads' arrows: [(site, px, direction)], the nearest first, a site once
    (none of `skip`'s)"""
    options = []
    for m, length, direction in adj[n]:
        reach = _nearest_sites(adj, nodes, m, length, n, forks, skip, hidden=hidden)
        options.append((direction, sorted(reach.items(), key=lambda kv: kv[1])))
    # (the shortest ways first: a site taken by a branch is not shown by another)
    taken = {}
    order = sorted(range(len(options)), key=lambda b: options[b][1][0][1]
                   if options[b][1] else math.inf)
    for b in order:
        for site, d in options[b][1]:
            if site not in taken:
                taken[site] = (d, options[b][0])
                break
    arrows = sorted(((site, d, direction) for site, (d, direction) in taken.items()),
                    key=lambda a: a[1])
    # (two arrows the same way: the nearer only)
    out = []
    for a in arrows:
        if all(float(a[2] @ o[2]) < math.cos(math.radians(25)) for o in out):
            out.append(a)
    return out[:ARROWS[1]]


def _city_exits(dense, along, in_city):
    """Where the roads leave the city: [(road, sample, +1 or -1: the way out along
    the road, the node out that way, px to it, the node back in the city or None)],
    each road out of it for EXIT_OUT px at least past its edge"""
    out = []
    run = max(1, int(EXIT_OUT / STEP))
    for r, (pts, s) in enumerate(dense):
        inside = np.array([in_city(p) for p in pts])
        for k in range(len(pts)):
            for way in (1, -1):
                # (in at k, out for `run` samples past it the way out)
                ahead = [k + way * q for q in range(1, run + 1)]
                if not inside[k] or not all(0 <= q < len(pts) for q in ahead) or \
                        inside[ahead].any():
                    continue
                if way == 1:
                    after = [(e - s[k], n) for e, n in along[r] if e > s[k]]
                    before = [(s[k] - e, n) for e, n in along[r] if e <= s[k]]
                else:
                    after = [(s[k] - e, n) for e, n in along[r] if e < s[k]]
                    before = [(e - s[k], n) for e, n in along[r] if e >= s[k]]
                if not after:
                    continue
                length, m = min(after)
                back = min(before)[1] if before else None
                out.append((r, k, way, m, length, back))
    return out


def signed_sites(props, prop_types, site_ids):
    """The exported signposts' destinations: {(x, y) the post: [site id]}, its arrows'
    and plates' sites from the top down (check_island.py)"""
    if "signpost" not in prop_types:
        return {}
    kind = prop_types.index("signpost")
    posts = {}
    for p in props:
        variant = p[5] if len(p) > 5 else 0
        if p[0] != kind or variant % SITE_SHIFT in (POST, CITY_POST):
            continue
        site = variant % KM_SHIFT // SITE_SHIFT
        posts.setdefault((p[1], p[2]), []).append(
            (variant % SITE_SHIFT, site_ids[site] if site < len(site_ids) else site))
    return {xy: [site for _, site in sorted(arrows)] for xy, arrows in posts.items()}


def place_signposts(fin, names, props, prop_types, cell, roads, sites, trails,
                    footprints, scale_k, seed, road_places=()):
    """Signposts at the island's crossroads (see above). `roads`: the island's roads
    and the tunnel's (px polylines, not the circuits' nor the trails); `sites`: [(id,
    px)] in the island's sites' order; `trails`: px polylines; `footprints`: the
    buildings' half extents (model units); `scale_k`: the props drawn this much bigger;
    fin["street_cells"]: the city's streets and sidewalks (city_streets.py), kept
    clear; `road_places`: [(a site's index, px)], a road's point leading to that site
    though far from it (Gorge rouage's back way's head on its plateau: a node of the
    roads naming it). Returns the props (the plants under the posts removed, the
    signposts added)"""
    rows, cols = fin["h"].shape
    city = names.index("city")
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"] | \
        fin["sea"]
    streets = fin.get("street_cells", np.zeros((rows, cols), bool))
    dense = [_densify(r) for r in roads]
    site_px = [(sid, np.asarray(p, float)) for sid, p in sites]
    trail_dense = [_densify(t) for t in trails if len(t) > 1]
    nodes = _nodes(_meetings(dense), site_px)
    first_place = len(nodes)
    nodes += [{"p": np.asarray(p, float), "all": [np.asarray(p, float)], "site": k}
              for k, p in road_places]
    _trail_nodes(nodes, dense, trail_dense,
                 [(len(sites) + k, np.asarray(p, float))
                  for k, (_, _, p) in enumerate(SIGN_PLACES)])
    adj, along = _graph(dense, nodes)
    # (the dead ends up to the road places make no fork: the far arrows of the posts
    # beyond their crossroads stay)
    places = frozenset(range(first_place, first_place + len(road_places)))
    spurs = _spurs(adj, places)
    forks = _forks(adj, spurs)
    # (a road's place named only at the crossroads its dead end leaves: the posts
    # further keep their arrows)
    roots = {m for k in spurs for m, _, _ in adj[k] if m not in spurs}
    all_road = np.concatenate([p for p, _ in dense])
    trail_pts = [p for p, _ in trail_dense]
    trail_all = np.concatenate(trail_pts) if trail_pts else np.zeros((0, 2))
    plants = {prop_types.index(t) for t in PLANTS if t in prop_types}
    xy = np.array([[p[1], p[2]] for p in props], float)

    def in_city(c):
        j = min(rows - 1, max(0, int(round(c[1] / cell))))
        i = min(cols - 1, max(0, int(round(c[0] / cell))))
        return fin["biome"][j, i] == city

    # (the sites in the city: its signposts point out of it, through them)
    city_sites = frozenset(k for k, (_, p) in enumerate(site_px) if in_city(p))

    def spot_free(c, urban=False):
        j = int(round(c[1] / cell))
        i = int(round(c[0] / cell))
        if not (HARD_KEEP <= j < rows - HARD_KEEP and HARD_KEEP <= i < cols - HARD_KEEP):
            return False
        if hard[j - HARD_KEEP:j + HARD_KEEP + 1, i - HARD_KEEP:i + HARD_KEEP + 1].any():
            return False
        # (in the city: off its streets and sidewalks, at their edge; out of it: never
        # in it)
        if urban and streets[j, i]:
            return False
        if not urban and fin["biome"][j, i] == city:
            return False
        if min(np.hypot(*(p - c)) for _, p in site_px) < SITE_POST_KEEP:
            return False
        if np.min(np.hypot(all_road[:, 0] - c[0], all_road[:, 1] - c[1])) < \
                (CITY_ROAD_KEEP if urban else ROAD_KEEP):
            return False
        if len(trail_all) and \
                np.min(np.hypot(trail_all[:, 0] - c[0], trail_all[:, 1] - c[1])) < TRAIL_KEEP:
            return False
        near = np.flatnonzero((np.abs(xy[:, 0] - c[0]) < 200) & (np.abs(xy[:, 1] - c[1]) < 200))
        for q in near:
            p = props[q]
            # (the plants under a post removed; in the city, its planters' and parks'
            # trees kept clear)
            if p[0] in plants and not urban:
                continue
            kind = prop_types[p[0]]
            if kind in footprints:
                r = math.hypot(*footprints[kind]) * scale_k * p[3] / 100 + PROP_KEEP[0]
            else:
                r = PROP_KEEP[1]
            if math.hypot(p[1] - c[0], p[2] - c[1]) < r:
                return False
        return True

    out = []
    removed = set()
    counts = {}
    posts = []

    def stand(spot, arrows, urban, what):
        """A post at `spot`, its arrows [(site, px, direction)] from the top down"""
        x, y = int(round(spot[0])), int(round(spot[1]))
        # (its size and turn drawn at its place: a post set up or moved elsewhere
        # changes no other, local_random.py)
        rng = local_rng(seed, x, y)
        scale = int(rng.integers(SCALE[0], SCALE[1] + 1))
        # (the post turned a little, its arrows toward their branch)
        out.append([prop_types.index("signpost"), x, y, scale,
                    int(rng.integers(-TURN, TURN + 1)) % 360, CITY_POST if urban else POST])
        for level, (site, d, v) in zip(CITY_LEVELS if urban else LEVELS, arrows):
            # (as island1_map.facing: the model's +y toward the branch)
            rot = math.degrees(math.atan2(-v[0], -v[1])) % 360
            # (a site further than KM_FROM: its distance in km on the arrow)
            km = int(round(d / KM)) if d > KM_FROM else 0
            out.append([prop_types.index("signpost"), x, y, scale, int(round(rot)) % 360,
                        level + SITE_SHIFT * site + KM_SHIFT * (km if km <= KM_MAX else 0)])
        key = ("city " if urban else "") + str(len(arrows))
        counts[key] = counts.get(key, 0) + 1
        if not urban:
            for q in np.flatnonzero(np.hypot(xy[:, 0] - x, xy[:, 1] - y) < CLEAR):
                if props[q][0] in plants:
                    removed.add(int(q))
        print("signposts: %d, %d%s: %s" % (x, y, what, ", ".join(
            "%s %.0f px" % (site_px[s][0] if s < len(site_px) else
                            SIGN_PLACES[s - len(site_px)][0], d)
            for s, d, _ in arrows)))

    # (the roads' crossroads first, then where a trail leaves a road: APART from the
    # posts already standing; out of the city, then in it)
    order = sorted(range(len(nodes)), key=lambda n: (n not in forks, n))
    order = [n for n in order if not in_city(nodes[n]["p"])] + \
        [n for n in order if in_city(nodes[n]["p"])]
    for n in order:
        node = nodes[n]
        branches = adj[n]
        trail_dirs = node.get("trails", [])
        if len(branches) + len(trail_dirs) < 3 or not branches:
            continue
        c0 = node["p"]
        if any(np.hypot(*(c0 - q)) < APART for q in posts):
            continue
        urban = in_city(c0)
        # (a site's own crossroads signed, not one by another site; in the city, its
        # sites' arches kept clear of the post only)
        if min([np.hypot(*(p - c0)) for k, (_, p) in enumerate(site_px)
                if k != node["site"] and not (urban and k in city_sites)] +
               [math.inf]) < SITE_KEEP:
            continue
        j0, i0 = int(round(c0[1] / cell)), int(round(c0[0] / cell))
        if fin["bridge"][max(0, j0 - 4):j0 + 5, max(0, i0 - 4):i0 + 5].any():
            continue
        arrows = _destinations(adj, nodes, n, forks, city_sites if urban else frozenset(),
                               frozenset() if n in roots else places)
        # (a trail to a named place: its arrow first, the others the nearest after it)
        ups = node.get("places", [])
        if ups:
            arrows = ups + [a for a in arrows if all(
                float(a[2] @ o[2]) < math.cos(math.radians(25)) for o in ups)]
            arrows = sorted(arrows, key=lambda a: a[1])[:ARROWS[1]]
        if len(arrows) < (ARROWS[0] if n in forks else TRAIL_ARROWS):
            continue
        # (the post in the widest corners first, on their bisector)
        angles = sorted([math.atan2(d[1], d[0]) for _, _, d in branches] +
                        [math.atan2(d[1], d[0]) for d in trail_dirs])
        gaps = []
        for k, a in enumerate(angles):
            b = angles[(k + 1) % len(angles)] + (2 * math.pi if k == len(angles) - 1 else 0)
            gaps.append((b - a, (a + b) / 2))
        gaps.sort(reverse=True)
        spot = None
        if urban:
            # (in the city, the nearest free spot round the crossroads: its streets
            # and their buildings leave a few, at a block's corner; the widest corners
            # first)
            turns = [mid for _, mid in gaps] + [math.radians(a) for a in range(0, 360, 10)]
            for r in np.arange(CITY_POST_FROM[0], CITY_POST_FROM[1] + 0.1, CITY_POST_FROM[2]):
                for mid in turns:
                    c = c0 + r * np.array([math.cos(mid), math.sin(mid)])
                    if spot_free(c, True):
                        spot = c
                        break
                if spot is not None:
                    break
        for _, mid in gaps if not urban else ():
            for r in np.arange(POST_FROM[0], POST_FROM[1] + 0.1, POST_FROM[2]):
                c = c0 + r * np.array([math.cos(mid), math.sin(mid)])
                if spot_free(c):
                    spot = c
                    break
            if spot is not None:
                break
        if spot is None:
            print("signposts: no room at the crossroads %d, %d" % tuple(c0))
            continue
        posts.append(c0)
        stand(spot, arrows, urban, ("" if n in forks else " (trail)") +
              (" (city)" if urban else ""))

    # (the city's exits: where a road leaves it, an urban sign back in it by the road,
    # its plates all pointing out along the road to the nearest sites that way)
    for r, k, way, m, length, back in _city_exits(dense, along, in_city):
        pts, s = dense[r]
        if any(np.hypot(*(pts[k] - q)) < EXIT_APART for q in posts):
            continue
        reach = _nearest_sites(adj, nodes, m, length, back, forks, city_sites, True,
                               hidden=places)
        arrows = sorted(reach.items(), key=lambda kv: kv[1])[:EXIT_ARROWS]
        # (none where a site's arch is in sight: it shows the way)
        if not arrows or arrows[0][1] < EXIT_NEAR:
            continue
        spot = None
        for t in np.arange(EXIT_BACK[0], EXIT_BACK[1] + 0.1, EXIT_BACK[2]):
            q = s[k] - way * t
            if not s[0] <= q <= s[-1]:
                break
            p = np.array([np.interp(q, s, pts[:, 0]), np.interp(q, s, pts[:, 1])])
            # (the way out along the road there)
            a = np.array([np.interp(q + way * AIM, s, pts[:, 0]),
                          np.interp(q + way * AIM, s, pts[:, 1])]) - p
            a /= max(np.hypot(*a), 1e-9)
            for side in np.arange(EXIT_SIDE[0], EXIT_SIDE[1] + 0.1, EXIT_SIDE[2]):
                for hand in (1, -1):
                    c = p + hand * side * np.array([-a[1], a[0]])
                    if in_city(c) and spot_free(c, True):
                        spot = (c, a, t)
                        break
                if spot is not None:
                    break
            if spot is not None:
                break
        if spot is None:
            print("signposts: no room at the city's exit %d, %d" % tuple(pts[k]))
            continue
        c, a, t = spot
        posts.append(pts[k])
        stand(c, [(site, d + t, a) for site, d in arrows], True, " (city's exit)")

    print("signposts: %d (%s arrows), %d plants removed" % (
        sum(counts.values()), ", ".join("%d × %s" % (v, k) for k, v in sorted(counts.items())),
        len(removed)))
    return [p for q, p in enumerate(props) if q not in removed] + out
