"""Cherche les pistes du Grand Planétaire sur le relief déjà aplani (depuis la racine, une fois) :
python design/planetaire/chemins.py ; écrit "craters" et "trails" dans orrery-ground.json"""
import heapq, json, os, sys
sys.path.insert(0, "tools/hub")
from check_island import load
import numpy as np
from scipy import ndimage
import north_orrery as N
info, h, a, b, props = load(os.environ.get("ILE", "src/assets/hub/island1"))  # (l’île d’AVANT le planétaire)
LIM = float(os.environ.get("LIM", ".25"))
c, K = 16, 2; st = c * K
x0, y0, x1, y1 = N.WINDOW
x0, y0 = x0 // c * c, y0 // c * c
s = (slice(y0 // c, y1 // c + 1), slice(x0 // c, x1 // c + 1))
jj, ii = np.mgrid[s]; X, Y = ii * c + 0.0, jj * c + 0.0
g = h[s].astype(float); wet = (a[s] & 0x90) > 0
keep = wet | (g < N.SHORE)
at = lambda grid, x, y: float(grid[int(round((y - y0) / c)), int(round((x - x0) / c))])
N.G["craters"] = []
soft = ndimage.gaussian_filter(N.shape(X, Y, g, keep), 1.5)
N.G["craters"] = [[x, y, r, round(at(soft, x, y) - 0.2 * r, 1)] for x, y, r in
                  ((19790, 1560, 58), (19520, 1720, 44), (21010, 1560, 50), (21180, 1420, 62), (19890, 2130, 48))]
S = ndimage.gaussian_filter(N.shape(X, Y, g, keep), 1.2)
H = S[::K, ::K]
XX, YY = X[::K, ::K], Y[::K, ::K]
bad = ndimage.binary_dilation(keep, iterations=3)[::K, ::K] | (np.hypot(XX - 21360, YY - 3440) < 420) | (np.hypot(XX - 21360, YY - 2640) < 110)
for x, y, r, _ in N.G["craters"]: bad |= np.hypot(XX - x, YY - y) < 1.5 * r + 20
off = [(i, j) for i in range(-3, 4) for j in range(-3, 4) if (i or j) and np.gcd(i, j) == 1]
n = lambda p: (int(round((p[1] - y0) / st)), int(round((p[0] - x0) / st)))
def route(a, ends, lim):
    a = n(a); T = {n(t) for t in ends if x0 < t[0] < x1 and y0 < t[1] < y1}
    D, P, Q = {a: 0}, {}, [(0, a)]
    while Q:
        d, u = heapq.heappop(Q)
        if d > D[u]: continue
        if u in T:
            o = [u]
            while u in P: u = P[u]; o.append(u)
            return [(x0 + i * st, y0 + j * st) for j, i in o[::-1]]
        for dj, di in off:
            v = (u[0] + dj, u[1] + di)
            if not (0 <= v[0] < H.shape[0] and 0 <= v[1] < H.shape[1]) or bad[v]: continue
            L = np.hypot(dj, di) * st; k = abs(H[v] - H[u]) / L
            if k > lim: continue
            e = d + L * (1 + (k / .13) ** 2)
            if e < D.get(v, 1e18): D[v] = e; P[v] = u; heapq.heappush(Q, (e, v))
def find(a, ends, lims=(.17, .2, .23, .27, .32, .4)):
    for lim in lims:
        r = route(a, ends, lim)
        if r: return lim, r
def smooth(way, first, last, soft=6.5):
    p = np.array([first, *way[1:-1], last], float)
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    t = np.linspace(0, d[-1], int(d[-1] / 8) + 1)
    q = np.stack([np.interp(t, d, p[:, k]) for k in (0, 1)], 1)
    q = ndimage.gaussian_filter1d(q, soft, axis=0, mode="nearest")
    q[0], q[-1] = first, last
    return [[int(round(v)) for v in r] for r in q[::6]] + [[int(v) for v in last]]
R = info["roads"]
styles = info["roadStyles"]
def nearest(ids, p):
    return min((tuple(q) for r in ids for q in R[r]), key=lambda q: np.hypot(q[0] - p[0], q[1] - p[1]))
out = []
start = (20480, 1720)
lim, r = find(start, [q for k in (73, 84, 232) for q in map(tuple, R[k])])
east = smooth(r, start, nearest((73, 84, 232), r[-1])); out.append(east); print("est", lim, r[-1], east[-1])
# (celle du sud part de l'autre bout de la terrasse et monte en balcon au-dessus d'elle)
begin, via = (20052, 1836), (20752, 2064)
bad |= N.past_terrace(XX, YY) < -30
lim, r = find(begin, [via], (LIM, .3, .4))
low, r2 = find(via, [q for k in (72,) for q in map(tuple, R[k])], (.2, .23, .26, .3, .4))
south = smooth(r + r2[1:], begin, nearest((72,), r2[-1]), 9); out.append(south); print("sud", lim, low, south[-1])
bad &= N.past_terrace(XX, YY) > 0
# (de la réception de la piste d'envol, une courte montée jusqu'à celle de l'est)
end = min(map(tuple, east), key=lambda q: abs(q[0] - 20620))
back = smooth([(20790, 1520), (20752, 1536), (20706, 1580), (20660, 1640), end], (20790, 1520), end); out.append(back); print("retour", back[-1])
N.G["trails"] = out
Z = N.bench(X, Y, N.shape(X, Y, g, keep), keep, N.trails())
for line in N.trails():
    f = N.dense(line, 8.0); z = ndimage.map_coordinates(Z, [(f[:, 1] - y0) / c, (f[:, 0] - x0) / c], order=1)
    q = np.abs(z[4:] - z[:-4]) / 32; print("long %d pente max %.2f moyenne %.2f" % (len(f) * 8, q.max(), q.mean()), "à", f[q.argmax()].astype(int), "h", [int(v) for v in z[::40]])
# Le muret : 22 px en dedans du bord de la falaise
xs = np.arange(19888, 20632, 24); cliff = []
for x in xs:
    i = int(round((x - x0) / c)); j = np.nonzero(~keep[:, i])[0][0]
    cliff.append(max(np.nonzero(~keep[:, k])[0][0] for k in (i - 1, i, i + 1)) * c + y0 + 20)
cliff = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(np.array(cliff, float), 3), 1.0)
N.G["parapet"] = [[int(x), int(round(y)), round(at(Z, x, y), 1)] for x, y in zip(xs, cliff)]
print(N.G["parapet"])
path = "src/app/engine/hub/orrery/orrery-ground.json"
G = N.G
body = ["  %s: %s" % (json.dumps(k), json.dumps(v)) for k, v in G.items() if k != "trails"]
body.append('  "trails": [\n    ' + ",\n    ".join(json.dumps(t) for t in out) + "\n  ]")
open(path, "w").write("{\n" + ",\n".join(body) + "\n}\n")
from PIL import Image, ImageDraw
sh = np.clip(.8 + np.gradient(Z, c)[1] * .9 + np.gradient(Z, c)[0] * .6, .2, 1.3)
im = np.stack([sh * 150] * 3, -1); im[wet] = [60, 120, 200]
con = np.floor(Z / 20) != np.floor(np.roll(Z, 1, 0) / 20); im[con & ~wet] *= .7
I = Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).resize((im.shape[1] * 6, im.shape[0] * 6)); d = ImageDraw.Draw(I)
for t in out: d.line([((x - x0) / c * 6, (y - y0) / c * 6) for x, y in t], fill=(255, 230, 0), width=3)
for x, y, r in G["pads"]: d.ellipse([(x - r - x0) / c * 6, (y - r - y0) / c * 6, (x + r - x0) / c * 6, (y + r - y0) / c * 6], outline=(255, 0, 0))
I.save(sys.argv[1])
