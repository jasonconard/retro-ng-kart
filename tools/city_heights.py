"""Builds the heightmap of Retro City (assets/img/maps/city-heights.png) from its map.

Grey levels: 128 = ground level (roads, sand, bridges), higher = up, lower = down,
heightScale (circuit JSON) world units for 127 levels. The park's grass is a bit higher
than its sand paths (soft slopes between them), the water lower than the ground.

usage: python3 tools/city_heights.py
"""
import json
import math
from PIL import Image, ImageFilter

MAP = "src/assets/img/maps/city.png"
GROUNDS = "src/assets/img/maps/city-grounds.png"
CIRCUIT = "src/assets/json/maps/city.json"
OUT = "src/assets/img/maps/city-heights.png"

GRASS = 2.0  # world units above the sand
WATER = -4.0  # world units below the ground
SLOPE_BLUR = 3  # px: soft slopes between grass and sand
# The park (map pixels): its grass, fences and banks are at the grass' level
PARK = (416, 0, 1214, 1148)
# Natural bumps on the park's sand, mostly on the racing line at the end of the park:
# middle (map pixels), radius (px), height (world units). Rounded (a cosine), they
# fade into the grass. Fast karts take off a little over the steepest ones.
BUMPS = [
    ((770, 405), 16, 2.0),
    ((752, 370), 20, 2.6),
    ((724, 338), 14, 1.6),
    ((690, 312), 22, 3.0),
    ((646, 284), 16, 2.0),
    ((600, 265), 18, 2.4),
    ((540, 222), 20, 2.8),
    ((500, 180), 16, 2.0),
    ((820, 300), 24, 2.2),
    ((520, 330), 22, 2.0),
    ((480, 260), 18, 1.8),
]


def bump_height(x: float, y: float) -> float:
    """Height added by the bumps at a map pixel (world units)."""
    total = 0.0
    for (cx, cy), radius, height in BUMPS:
        r = math.hypot(x - cx, y - cy)
        if r < radius:
            total = max(total, height * (0.5 + 0.5 * math.cos(math.pi * r / radius)))
    return total


def level(height: float, scale: float) -> int:
    return max(0, min(255, round(128 + height / scale * 127)))


def main():
    circuit = json.load(open(CIRCUIT))
    scale = circuit["heightScale"]
    a = Image.open(MAP).convert("RGB")
    A = a.load()
    W, H = a.size

    def water(p):
        return p[2] > p[0] + 25 and p[2] > p[1] + 20

    def sand(p):
        return p[0] > 180 and p[1] > 180 and p[2] < 160

    def green(p):
        return p[1] > p[0] + 30 and p[1] > p[2] + 30

    def plank(p):
        return p in {(128, 88, 48), (96, 66, 36), (150, 103, 56), (119, 82, 45),
                     (125, 86, 47)}

    # Grass mask (255 = grass, 0 = the rest: sand, roads, bridges...), blurred into
    # soft slopes
    ground = Image.new("L", (W, H), 0)
    G = ground.load()
    for y in range(H):
        for x in range(W):
            p = A[x, y]
            in_park = PARK[0] <= x < PARK[2] and PARK[1] <= y < PARK[3]
            if green(p) or (
                in_park and not sand(p) and not water(p) and not plank(p)
            ):
                G[x, y] = 255
    # The flower beds (raised boxes, walls) don't count in the slopes: the sand and the
    # grass stay flat up to them (blur of the grass ignoring them, normalized)
    valid = Image.new("L", (W, H), 255)
    V = valid.load()
    for rect in circuit.get("reliefs", {}).get("rects", []):
        x0, y0, w, h = rect
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                G[x, y] = 0
                V[x, y] = 0

    def blur(image):
        blurred = image.filter(ImageFilter.BoxBlur(SLOPE_BLUR))
        return blurred.filter(ImageFilter.BoxBlur(SLOPE_BLUR))

    grass = blur(ground).load()
    weight = blur(valid).load()
    ground = Image.new("L", (W, H), 0)
    G = ground.load()
    for y in range(H):
        for x in range(W):
            if weight[x, y]:
                G[x, y] = min(255, round(grass[x, y] * 255 / weight[x, y]))

    out = Image.new("L", (W, H), 128)
    O = out.load()
    for y in range(H):
        for x in range(W):
            p = A[x, y]
            if water(p):
                O[x, y] = level(WATER, scale)
            elif plank(p):
                # Bridges at the sand's level, over the water
                O[x, y] = 128
            else:
                # (fading out where the grass begins)
                bump = bump_height(x, y) * (1 - G[x, y] / 255)
                O[x, y] = level(GRASS * G[x, y] / 255 + bump, scale)
    out.save(OUT, optimize=True)
    print("saved", OUT)


if __name__ == "__main__":
    main()
