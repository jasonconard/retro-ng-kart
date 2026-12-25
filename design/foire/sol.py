"""Le relief et les décors autour de la foire, pour render.py : $S/sol.json

    S=<dossier> .venv/bin/python design/foire/sol.py   (depuis la racine du dépôt)
"""
import json, os, sys
sys.path.insert(0, "tools/hub")
from check_island import load
from prairie_fair import LINES, _off_line
info, h, attrs, biomes, props = load("src/assets/hub/island1")[:5]
x0, y0, x1, y1, c = 10900, 11900, 14300, 15000, info["cell"]
types, names = info["propTypes"], [b["id"] for b in info["biomes"]]
TINT = {"meadow": (128, 178, 82), "swamp": (92, 112, 70), "desert": (222, 184, 112)}
out = {"x0": x0, "y0": y0, "cell": c, "h": [], "c": [], "props": []}
for j in range(y0 // c, y1 // c + 1):
    out["h"].append([round(float(v), 1) for v in h[j, x0 // c:x1 // c + 1]])
    row = []
    for i in range(x0 // c, x1 // c + 1):
        t = TINT.get(names[biomes[j, i]], (120, 160, 84)) if biomes[j, i] < len(names) else (90, 150, 200)
        if attrs[j, i] & 0x10:
            t = (84, 150, 205)
        elif min(float(_off_line(l, i * c, j * c)[0]) - w for l, w, _ in LINES) < 4:
            t = (196, 158, 108)
        row.append(t)
    out["c"].append(row)
for p in props:
    if x0 < p[1] < x1 and y0 < p[2] < y1:
        out["props"].append([types[p[0]], p[1], p[2], p[3], round(float(h[round(p[2] / c), round(p[1] / c)]), 1), p[4]])
json.dump(out, open(os.environ["S"] + "/sol.json", "w"))
