"""The drivers' circuits (and the Neon Cup's last two), built by build_circuits.py.

A spec with `built_by` is now built by its own script (build_circuits.py skips it): its
centerline stays here for the hub's tools (tools/hub/circuits.py lays it on the island).

Centerlines in 32px tiles (a 40×40 grid), driven in their order (the start on the first
segment). Regions: rectangles in map pixels.
"""

T = 32


def night(ambient, color, light_color, sky=0.5, flicker=False, radius=64, head=22):
    lighting = {
        "ambient": ambient,
        "ambientColor": color,
        "minKartLight": 0.55,
        "lights": [
            {"sprite": "lamp", "color": light_color, "radius": radius, "intensity": 1.5,
             "headX": 0, "headZ": head, "glow": 10}
        ],
        "skyLight": sky,
    }
    if flicker:
        lighting["flicker"] = True
        lighting["lights"][0]["flicker"] = 0.5
    return lighting


def lamp(image, width=6, height=26, spacing=150, source=None):
    item = {"image": image, "width": width, "height": height, "spacing": spacing}
    if source:
        item["source"] = source
    return item


SPECS = [
    {
        "id": "frost-peak", "name": "Frost Peak", "theme": "frost", "kind": "open",
        "built_by": "tools/frost_peak_map.py",
        "half": 44, "sky": "#9fc6ea",
        "centerline": [(6, 34), (6, 8), (12, 4), (20, 8), (26, 4), (34, 7), (35, 17),
                       (27, 20), (34, 27), (30, 35), (18, 33), (12, 28)],
        "track_crop": (0.3, 0, 0.7, 1), "off_texture": "off",
        "edge": [(70, 90, 120)],
        "decor": [
            {"name": "tree", "image": "tree", "width": 16, "height": 22, "count": 70},
            {"name": "rock", "image": "rock", "width": 12, "height": 10, "count": 25},
        ],
        "boxes": [{"count": 6, "sizes": [64, 96], "heights": [40, 56], "facade": "wall"}],
        "weather": {"type": "rain", "density": 0, "grip": 0.45},
    },
    {
        "id": "lava-works", "name": "Lava Works", "theme": "lava", "kind": "open",
        "off": "void", "half": 48, "sky": "#2a0a06",
        "centerline": [(5, 5), (35, 5), (35, 15), (15, 15), (15, 25), (35, 25), (35, 35),
                       (5, 35)],
        "void": {"colors": [(120, 20, 8), (200, 60, 12), (255, 140, 30)]},
        "edge": [(40, 40, 46), (230, 180, 40)],
        "lamp": lamp("lamp", spacing=170),
        "boxes": [{"count": 10, "sizes": [64, 96, 128], "heights": [50, 80, 110],
                   "facade": "wall", "clearance": 60, "floating": True}],
        "lighting": night(0.55, "#a06050", "#ff8a3a", sky=0.6),
    },
    {
        "id": "tina", "name": "Circuit Tina", "theme": "tina", "kind": "open",
        "half": 56, "sky": "#86c3f0",
        "centerline": [(8, 8), (32, 8), (36, 12), (36, 24), (30, 28), (22, 24), (14, 30),
                       (8, 34), (4, 28), (4, 12)],
        "off_texture": "off", "edge": [(220, 30, 40), (245, 245, 245)],
        "decor": [
            {"name": "flag", "image": "flag", "width": 7, "height": 20, "count": 30},
            {"name": "tires", "image": "tires", "width": 12, "height": 12, "count": 30, "spread": 50},
        ],
        "boxes": [{"count": 5, "sizes": [96, 160], "heights": [40, 56], "facade": "wall",
                   "clearance": 50}],
    },
    {
        "id": "urban-tour", "name": "Visite Urbaine", "theme": "urban", "kind": "walls",
        "half": 50, "sky": "#e08a4a",
        "centerline": [(5, 5), (25, 5), (25, 13), (35, 13), (35, 35), (20, 35), (20, 22),
                       (5, 22)],
        "track_crop": (0.3, 0.75, 0.7, 1),
        "regions": [{"rect": (17 * T, 18 * T, 40 * T, 40 * T), "track": "track2",
                     "facade": "wall2"}],
        "lamp": lamp("lamp"),
        "lighting": night(0.7, "#d0a080", "#ffd08a", sky=0.8),
    },
    {
        "id": "illusions", "name": "Route des illusions", "theme": "illusions", "kind": "open",
        "off": "void", "half": 48, "sky": "#1a0a2a",
        "centerline": [(6, 6), (34, 6), (34, 20), (20, 20), (20, 34), (6, 34)],
        "void": {"colors": [(14, 6, 28), (26, 10, 48), (60, 30, 100)], "stars": True},
        "edge": [(200, 160, 40)],
        "fake_roads": [[(34, 20), (34, 34), (20, 34)], [(6, 34), (6, 22)]],
        "fake_walls": [(15, 4, 2, 4), (18, 28, 4, 2)],
        "lamp": lamp("mirror", width=9, height=18, spacing=180),
        "boxes": [{"count": 8, "sizes": [64, 96], "heights": [40, 80], "facade": "wall",
                   "floating": True, "clearance": 70}],
        "lighting": night(0.75, "#b090d0", "#ff7ad8", sky=0.8, head=14),
    },
    {
        "id": "gala", "name": "Soirée de Gala", "theme": "gala", "kind": "walls",
        "half": 46, "sky": "#0a0a24",
        "centerline": [(5, 5), (16, 5), (16, 14), (28, 14), (28, 5), (35, 5), (35, 35),
                       (24, 35), (24, 24), (14, 24), (14, 35), (5, 35)],
        "track_crop": (0.35, 0, 0.65, 1),
        "regions": [{"rect": (21 * T, 0, 40 * T, 40 * T), "track": "track2", "facade": "wall2"}],
        "heights": [56, 64],
        "lamp": lamp("lantern"),
        "lighting": night(0.5, "#6a6aa8", "#ffd47a", sky=0.6),
    },
    {
        "id": "soup-forest", "name": "Forêt Potage", "theme": "forest", "kind": "open",
        "half": 46, "sky": "#7fc6a4",
        "centerline": [(6, 20), (8, 8), (16, 4), (24, 8), (32, 5), (36, 14), (30, 20),
                       (35, 28), (28, 36), (18, 32), (12, 36), (5, 30)],
        "track_crop": (0.3, 0.1, 0.7, 0.9), "off_texture": "off", "off_crop": (0.0, 0.0, 0.25, 0.25),
        "edge": [(110, 80, 40)],
        "decor": [
            {"name": "carrot", "image": "carrot", "width": 18, "height": 24, "count": 25},
            {"name": "mushroom", "image": "mushroom", "width": 18, "height": 24, "count": 25},
            {"name": "broccoli", "image": "broccoli", "width": 22, "height": 28, "count": 25},
        ],
    },
    {
        "id": "ninja-maze", "name": "Dédale Ninja", "theme": "ninja", "kind": "walls",
        "half": 40, "gap": 12, "sky": "#0c1430",
        "centerline": [(4, 4), (14, 4), (14, 10), (10, 10), (10, 16), (20, 16), (20, 4),
                       (36, 4), (36, 14), (28, 14), (28, 22), (36, 22), (36, 36), (24, 36),
                       (24, 28), (14, 28), (14, 36), (4, 36)],
        "regions": [{"rect": (0, 20 * T, 40 * T, 40 * T), "facade": "wall2"}],
        "heights": [64, 80],
        "lamp": lamp("lantern", width=8, height=14, spacing=130),
        "lighting": night(0.5, "#7080b0", "#ffcc80", sky=0.6, head=12),
    },
    {
        "id": "volcano-jungle", "name": "Jungle Volcanique", "theme": "jungle", "kind": "open",
        "built_by": "tools/volcano_jungle_map.py",
        "half": 46, "sky": "#8fc0a0",
        "centerline": [(5, 6), (18, 5), (22, 12), (30, 6), (36, 12), (32, 20), (36, 28),
                       (28, 34), (20, 30), (12, 35), (5, 28)],
        "track_crop": (0.3, 0.1, 0.7, 0.9), "off_texture": "off",
        "void": {"colors": [(120, 20, 8), (200, 60, 12), (255, 140, 30)]},
        "regions": [{"rect": (20 * T, 0, 40 * T, 40 * T), "track": "track2", "off": "void"}],
        "edge": [(60, 50, 40)],
        "decor": [
            {"name": "palm", "image": "palm", "width": 18, "height": 24, "count": 45},
        ],
    },
    {
        "id": "valhalla", "name": "Valhalla", "theme": "valhalla", "kind": "open",
        "half": 46, "sky": "#08122a",
        "centerline": [(6, 6), (20, 4), (34, 8), (30, 18), (36, 28), (26, 36), (18, 28),
                       (8, 34), (4, 20)],
        "off_texture": "off", "off_crop": (0.0, 0.0, 0.3, 0.3),
        "void": {"colors": [(6, 10, 24), (12, 20, 44), (150, 200, 255)], "stars": True},
        "regions": [{"rect": (0, 20 * T, 40 * T, 40 * T), "off": "void"}],
        "edge": [(90, 140, 190)],
        "decor": [
            {"name": "tree", "image": "tree", "width": 18, "height": 24, "count": 40},
            {"name": "lamp", "image": "runestone", "width": 9, "height": 14, "count": 18},
        ],
        "lighting": night(0.5, "#5a7ab0", "#8ad0ff", sky=0.7, head=10),
    },
    {
        "id": "robot-factory", "name": "Usine de robots", "theme": "factory", "kind": "walls",
        "half": 52, "sky": "#202024",
        "centerline": [(5, 5), (35, 5), (35, 20), (20, 20), (20, 35), (5, 35)],
        "conveyors": [
            # Down the east corridor: one lane forward, one backward
            (33 * T, 8 * T, 35 * T, 18 * T, 0, 0.7),
            (35 * T, 8 * T, 37 * T, 18 * T, 0, -0.7),
            # Along the south corridor (going west)
            (7 * T, 33 * T, 18 * T, 35 * T, -0.7, 0),
            (7 * T, 35 * T, 18 * T, 37 * T, 0.7, 0),
        ],
        "lamp": lamp("light"),
        "lighting": night(0.6, "#9090a0", "#ffa040", sky=0.6),
    },
    {
        "id": "toxic-lab", "name": "Labo Toxique", "theme": "lab", "kind": "walls",
        "half": 48, "sky": "#0a1a10",
        "centerline": [(5, 5), (22, 5), (22, 15), (35, 15), (35, 35), (15, 35), (15, 25),
                       (5, 25)],
        "poison": [(14 * T, 5 * T, 20), (35 * T, 24 * T, 22), (25 * T, 35 * T, 20),
                   (5 * T, 15 * T, 22)],
        "lamp": lamp("pylon", source="../../alien-ship/textures/pylon"),
        "lighting": night(0.55, "#70a080", "#6dff9a", sky=0.6, flicker=True),
    },
    {
        "id": "orbital-station", "name": "Station orbitale", "theme": "orbital", "kind": "open",
        "off": "void", "half": 50, "sky": "#02030a",
        "centerline": [(5, 8), (15, 4), (30, 6), (36, 16), (28, 22), (34, 32), (22, 36),
                       (14, 28), (6, 32), (4, 20)],
        "void": {"colors": [(2, 3, 10), (6, 8, 22), (230, 230, 255)], "stars": True},
        "edge": [(60, 160, 255)],
        "lamp": lamp("light", spacing=160),
        "boxes": [{"count": 14, "sizes": [64, 96, 128], "heights": [60, 100, 140],
                   "facade": "wall", "floating": True, "clearance": 60}],
        "lighting": night(0.7, "#8090c0", "#7ad0ff", sky=0.9),
    },
]
