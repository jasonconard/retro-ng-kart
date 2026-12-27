"""
Le palais de la Soirée de Gala dessiné par le jeu (src/app/engine/hub/gala/) : ses deux
ailes, sa cour, son jardin. Les anciennes pièces du domaine (murs, lustres, haies,
parterres, tribunes...) sont retirées de l'île déjà exportée, et l'arche de départ devient
la sienne. La nuit, une nappe de lumière suit la piste du jardin (glow.png, reprise de BASE).
Rien d'autre n'est touché (ni le relief, ni le tracé, ni les alentours). Le
relancer ne change rien.

usage : .venv/bin/python tools/hub/gala_hall.py [dossier de l'île]
"""

import glob
import json
import io
import os
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, "../../src/assets/hub/island1"))
#: Le domaine (gala_palace.py BOX, px de carte), l'épaisseur de ses murs autour
BOX = (8900, 13960, 10100, 15280)
AROUND = 12
#: Les pièces du palais et de son jardin (le reste, écureuil ou galets, est à l'île)
KINDS = ("palaisprop", "galaprop", "tourplace", "tinaprop", "tinastand", "hedge")
#: L'enseigne sur l'arche : sa place, sa hauteur au-dessus du sol, le sens de la piste
#: La carte des lueurs d'avant ce chantier : la lumière s'y ajoute une seule fois
BASE = "7aea8140"
SIGN = [9550, 15160, 66, 1, 0]


def strip(out=OUT):
    path = os.path.join(out, "island.json")
    text = open(path).read()
    info = json.loads(text)
    kinds = {info["propTypes"].index(kind) for kind in KINDS}
    x0, y0, x1, y1 = BOX
    gone = 0
    for region in sorted(glob.glob(os.path.join(out, "r*.props.json"))):
        props = json.load(open(region))
        kept = [p for p in props if not (
            p[0] in kinds and x0 - AROUND <= p[1] <= x1 + AROUND and
            y0 - AROUND <= p[2] <= y1 + AROUND)]
        if len(kept) != len(props):
            gone += len(props) - len(kept)
            with open(region, "w") as f:
                json.dump(kept, f, separators=(",", ":"))
    site = next(s for s in info["sites"] if s["id"] == "gala")
    if site.get("signAt") != SIGN:
        site.update(ownArch=True, signAt=SIGN)
        with open(path, "w") as f:
            json.dump(info, f, separators=(",", ":"),
                      ensure_ascii="\\u00" in text)
    return gone


def before(name):
    return subprocess.run(["git", "show", "%s:src/assets/hub/island1/%s" % (BASE, name)],
                          cwd=os.path.join(HERE, "../.."), check=True,
                          capture_output=True).stdout


def glow(out=OUT):
    """La nuit : la lumière des lampes des haies sur la piste, dehors seulement"""
    from PIL import Image
    from neon_rooftop import splash_light
    path = os.path.join(out, "island.json")
    text = open(path).read()
    info = json.loads(text)
    tiles = json.loads(before("island.json"))["glow"]["tiles"]
    k, g, ac = tiles["size"] // 16, tiles["gutter"], tiles["across"]
    side = k + 2 * g
    old = np.asarray(Image.open(io.BytesIO(before("glow.png"))).convert("RGB"))
    full = np.zeros((tiles["rows"] * k, tiles["columns"] * k, 3), np.uint8)
    for i, t in enumerate(tiles["index"]):
        if t:
            y, x = i // tiles["columns"] * k, i % tiles["columns"] * k
            v, u = t // ac * side + g, t % ac * side + g
            full[y:y + k, x:x + k] = old[v:v + k, u:u + k]
    x0, y0 = BOX[:2]
    # (la piste du jardin, tous les 32 px)
    spots = [(x0 + u, y0 + v, (255, 214, 150), .5, 2.3) for u, v in garden_line(32)]
    light, (i, j, w, h) = splash_light(spots, 16, 1.6, .55, 5)
    now = (full[j:j + h, i:i + w] / 255.) ** 2.2
    lit = 1 - (1 - now) * (1 - light)
    full[j:j + h, i:i + w] = np.where(light > 1e-4, np.round(lit ** (1 / 2.2) * 255),
                                      full[j:j + h, i:i + w])
    pad = np.pad(full, ((g, g), (g, g), (0, 0)))
    cells = [(y, x) for y in range(tiles["rows"]) for x in range(tiles["columns"])
             if pad[y * k:y * k + side, x * k:x * k + side].any()]
    ac = -int(-(len(cells) + 1) ** .5 // 1)
    atlas = np.zeros((-(-(len(cells) + 1) // ac) * side, ac * side, 3), np.uint8)
    index = [0] * len(tiles["index"])
    for t, (y, x) in enumerate(cells, 1):
        v, u = t // ac * side, t % ac * side
        atlas[v:v + side, u:u + side] = pad[y * k:y * k + side, x * k:x * k + side]
        index[y * tiles["columns"] + x] = t
    Image.fromarray(atlas).save(os.path.join(out, "glow.png"), optimize=True)
    tiles["across"], tiles["index"] = ac, index
    info["glow"]["tiles"] = tiles
    with open(path, "w") as f:
        json.dump(info, f, separators=(",", ":"), ensure_ascii="\\u00" in text)
    return len(spots)


def garden_line(step):
    """La trajectoire dehors, d'une porte du palais à l'autre (races.json), en pas égaux"""
    races = json.loads(before("races.json"))["circuits"]
    flat = next(r for r in races if r["id"] == "gala")["line"]
    line = np.array(flat).reshape(-1, 2) - BOX[:2]
    along = np.concatenate([[0], np.hypot(*np.diff(line, axis=0).T).cumsum()])
    points = [[np.interp(at, along, line[:, n]) for n in (0, 1)]
              for at in np.arange(0, along[-1], step)]
    return [(float(u), float(v)) for u, v in points if v < 860]


if __name__ == "__main__":
    print("palais : %d anciennes pièces retirées" % strip(*sys.argv[1:2]))
    print("piste : %d nappes de lumière" % glow(*sys.argv[1:2]))
