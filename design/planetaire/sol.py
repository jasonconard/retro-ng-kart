"""Le relief et les décors proches, pour design/cote-est/render.py : S=<dossier> python design/planetaire/sol.py (depuis la racine)"""
import json, os, sys
sys.path.insert(0, "tools/hub")
from check_island import load
S = os.environ["S"]
info, h, a, b, props = load("src/assets/hub/island1")
c, T = info["cell"], info["propTypes"]
from north_orrery import trails, _off
import numpy as np
lines = trails()
for name, (x0, y0, x1, y1) in {"planetaire": (19300, 1000, 21400, 2500), "planetaireloin": (18900, 1000, 22600, 4200)}.items():
    x0, y0 = x0 // c * c, y0 // c * c
    s = (slice(y0 // c, y1 // c), slice(x0 // c, x1 // c))
    jj, ii = np.mgrid[s]
    off = np.minimum.reduce([_off(l, ii * c, jj * c) for l in lines])
    hh, col = h[s], []
    for j in range(hh.shape[0]):
        row = []
        for i in range(hh.shape[1]):
            f = int(a[s][j, i]); q = info["biomes"][b[s][j, i]]["color"] if b[s][j, i] < 255 else [90, 90, 90]
            row.append([70, 140, 200] if f & 16 else [150, 145, 135] if f & 32 else [176, 146, 104] if off[j, i] < 13 else list(q))
        col.append(row)
    near = [[T[p[0]], p[1], p[2], p[3], float(h[int(round(p[2] / c)), int(round(p[1] / c))]), p[4], p[5] if len(p) > 5 else 0]
            for p in props if x0 < p[1] < x1 and y0 < p[2] < y1]
    json.dump({"x0": x0, "y0": y0, "cell": c, "h": np.round(hh, 2).tolist(), "c": col, "props": near}, open(f"{S}/{name}-sol.json", "w"))
