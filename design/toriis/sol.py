"""Le relief et les décors autour de l'allée, pour render.py : $S/sol.json

    S=<dossier> .venv/bin/python design/toriis/sol.py   (depuis la racine du dépôt)
"""
import json, os, sys
sys.path.insert(0, "tools/hub")
from check_island import load
from torii_coast import ALLEY, COURT, _off
info, h, attrs, biomes, props = load("src/assets/hub/island1")[:5]
x0, y0, x1, y1, c = 6400, 900, 10400, 2800, info["cell"]
types, names = info["propTypes"], [b["id"] for b in info["biomes"]]
TINT = {"sakura": (140, 178, 98), "taiga": (104, 146, 96), "beach": (232, 210, 156), "sea": (70, 140, 200)}
out = {"x0": x0, "y0": y0, "cell": c, "h": [], "c": [], "props": []}
for j in range(y0 // c, y1 // c + 1):
    out["h"].append([round(float(v), 1) for v in h[j, x0 // c:x1 // c + 1]])
    row = []
    for i in range(x0 // c, x1 // c + 1):
        t = TINT.get(names[biomes[j, i]], (120, 160, 84)) if biomes[j, i] < len(names) else TINT["sea"]
        if attrs[j, i] & 0x10:
            t = (120, 200, 215) if attrs[j, i] & 0x0c else (62, 128, 192)
        elif min(float(_off(ALLEY, i * c, j * c)[0]) - 14, float(_off(COURT, i * c, j * c)[0]) - 11) < 3:
            t = (206, 172, 124)
        row.append(t)
    out["c"].append(row)
for p in props:
    if x0 < p[1] < x1 and y0 < p[2] < y1:
        out["props"].append([types[p[0]], p[1], p[2], p[3], round(float(h[round(p[2] / c), round(p[1] / c)]), 1), p[4]])
json.dump(out, open(os.environ["S"] + "/sol.json", "w"))
