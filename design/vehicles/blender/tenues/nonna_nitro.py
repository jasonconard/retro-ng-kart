"""
Nonna Nitro, « Nonna Rock » : blouson de cuir clouté au col relevé, tee-shirt violet à
l'éclair, jean, mitaines ; un bandana rouge à pois d'où sort son chignon, des lunettes
rondes noires. Dans le dos, l'écusson du gang : une pelote et deux aiguilles croisées. Son
visage âgé, ses rides et son sourire restent.
"""
ID, NAME = "nonna-nitro", "NonnaNitro"
col = fresh(NAME)
M = colours(ID, {
    "skin": "#fcd5c0", "hair": "#d8d8e0", "pearl": "#f6f0e4", "needle": "#f07ab0", "eye": "#3a2420",
    "white": "#ffffff", "cheek": "#f2a0a8", "line": "#c99078", "mouth": "#a8505a", "goldRim": "#d8b040",
    "leather": "#2b2734", "leatherLight": "#4a4358", "steel": "#ccd6e4", "shirt": "#8a3fd0", "bolt": "#ffd23a",
    "jeans": "#3f6db3", "jeansLight": "#6f9ad8", "boot": "#241f2a", "bandana": "#e0263c", "dot": "#fff6ec",
    "lens": "#16131c", "patch": "#fff1d6", "wool": "#f05a9c", "flame": "#ff8a2a",
})
M["gold"] = M["goldRim"]
V, E, J = humanoid(w=0.95, h=0.94, belly=1.12, chest=1.0)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.34)
half = lambda y: 0.028 + 0.3 * max(0, y - 0.2)


def zone(x, y, z):
    if is_arm(x, y, z):
        t = arm_at(x, y, z)[0]
        return "skin" if t > 2.45 else "leatherLight" if t > 1.9 else "leather"
    if y > 0.52:
        return "skin"
    if y < 0.075 and z > 0.32:
        return "boot"
    if y < 0.2:
        return "jeansLight" if 0.2 < z < 0.27 and y > 0.1 else "jeans"
    if z > 0 and abs(x) < half(y):
        return "shirt"
    return "leather"


cuts(body, ys=(0.2, 0.52))
cuts(body, ys=(0.075,), where=lambda x, y, z: z > 0.28)
cuts(body, planes=[((s * 0.028, 0, 0.2), (s, 0, -0.3)) for s in (-1, 1)], where=lambda x, y, z: z > 0 and y > 0.19 and not is_arm(x, y, z))
arm_cuts(body, (1.9, 2.45))
paint(body, {k: M[k] for k in ("leather", "leatherLight", "shirt", "jeans", "jeansLight", "boot", "skin")}, zone)
on = tree(body)
decal(on, [(a * 0.85, b * 0.85) for a, b in ((-0.02, 0.06), (0.03, 0.06), (0.008, 0.012), (0.035, 0.012), (-0.025, -0.07), (-0.004, -0.012), (-0.034, -0.012))][::-1], g(0, 0.375, 0.2), (0, -1, 0.1), M["bolt"], lift=0.006)
# le blouson : l'ourlet, le col relevé, les revers, la fermeture, les clous
cp("hem", torus(0.163, 0.022, 20, 5), M["leatherLight"], g(0, 0.2, 0.014), "spine", scale=(1.02, 0.93, 1.1))
thick(cp("collar", rev([(0.092, -0.02), (0.105, 0.035), (0.142, 0.085)], 14, 48, 312), M["leather"], g(0, 0.515, 0.0)), 0.014)
for s in (-1, 1):
    cp("lapel", plate([(0, 0), (s * 0.075, 0.075), (s * 0.05, 0.1), (s * 0.085, 0.15), (s * 0.015, 0.17), (s * -0.012, 0.08)], 0.016), M["leatherLight"], g(s * 0.062, 0.335, 0.158), rot=(-0.25, 0, s * 0.45), smooth=False)
    cp("lapelStud", cyl(0.012, 0.002, 0.018, 6), M["steel"], g(s * 0.112, 0.455, 0.135), rot=(math.pi / 2, 0, 0))
    cp("zip", tube([g(s * 0.05, 0.225, 0.172), g(s * 0.06, 0.29, 0.176), g(s * 0.07, 0.35, 0.168)], 0.0065, 4), M["steel"], bone="spine")
    sh = joint("shoulder", s)
    cp("strap", box, M["leatherLight"], sh + Vector((s * -0.012, 0.0, 0.062)), rot=(0, s * 0.42, 0), scale=(0.12, 0.055, 0.02), smooth=False)
    for i in range(3):  # des pointes sur les épaules
        for j in (-1, 1):
            a = Vector((s * 0.5, 0, 0.85)).normalized()
            aim(cp("spike", cyl(0.016, 0.0, 0.05, 5), M["steel"], sh + Vector((s * (-0.052 + i * 0.044), j * 0.03, 0.095 - i * 0.021))), a)
    for t in (1.68,):
        aim(on_arm("wristband", cyl(0.052, 0.05, 0.05, 12), M["leatherLight"], t, s), joint("elbow", s) - joint("wrist", s))
        w, e = joint("wrist", s), joint("elbow", s)
        d = (e - w).normalized()
        for k in range(6):
            u = d.orthogonal().normalized()
            u.rotate(Matrix.Rotation(k * math.pi / 3, 3, d))
            aim(cp("cuffStud", cyl(0.011, 0.002, 0.018, 5), M["steel"], w.lerp(e, 0.32) + u * 0.056, "forearm." + side(s)), u)
for i in range(7):  # un rang de clous en haut du dos
    a = math.radians(-54 + 18 * i)
    d = Vector((math.sin(a), math.cos(a), 0.0))
    hit = on.ray_cast(g(0, 0.475, 0.0) + d * 0.4, -d)
    if hit[0]:
        aim(cp("backStud", cyl(0.013, 0.002, 0.02, 6), M["steel"], hit[0] + hit[1] * 0.006), hit[1])
# l'écusson du gang : une pelote, deux aiguilles croisées, des flammes
B, OUT = g(0, 0.335, -0.17), (0, 1, 0.02)
decal(on, disc(0.098, 16), B, OUT, M["patch"], lift=0.006)
for s in (-1, 1):
    t = s * 0.85
    pts = [(-0.005, -0.088), (0.005, -0.088), (0.007, 0.078), (-0.007, 0.078)][::-1]
    decal(on, pts, B, OUT, M["leather"], lift=0.0105, turn=t)
    decal(on, disc(0.013, 6), B + Vector((-math.sin(t) * -0.08, 0, math.cos(t) * 0.08)), OUT, M["leather"], lift=0.0125)
decal(on, disc(0.052, 12), B, OUT, M["wool"], lift=0.016)
for k in (-1, 0, 1):
    decal(on, [(-0.048 + 0.012 * abs(k), -0.0028), (0, -0.0045), (0.048 - 0.012 * abs(k), -0.0028), (0.048 - 0.012 * abs(k), 0.0028), (0, 0.0045), (-0.048 + 0.012 * abs(k), 0.0028)][::-1], B + Vector((k * 0.011, 0, k * 0.021)), OUT, M["patch"], lift=0.0205, turn=0.55)

# ---- la tête d'origine, sans ses lunettes d'or ; ses vagues de cheveux et son chignon
original("nonna_nitro.py", "# ---- the head", "# round gold glasses")
for s in (-1, 1):  # les lunettes rondes, noires
    aim(hp("lens", cyl(0.041, 0.041, 0.012, 16), M["lens"], (s * 0.058, -r * 0.985, 0.006)), (s * 0.12, -1, 0.05))
    aim(hp("rim", torus(0.042, 0.0065, 16, 4), M["steel"], (s * 0.058, -r * 0.99, 0.006)), (s * 0.12, -1, 0.05))
    hp("glint", cyl(0.008, 0.008, 0.003, 6), M["white"], (s * 0.058 - 0.012, -r * 0.985 - 0.0085, 0.02), rot=(math.pi / 2, 0, 0))
    hp("arm", cyl(0.0055, 0.0055, 0.15, 5), M["steel"], (s * 0.108, -r * 0.55, 0.012), rot=(math.pi / 2, 0, 0))
hp("bridge", cyl(0.0055, 0.0055, 0.034, 5), M["steel"], (0, -r * 1.02, 0.012), rot=(0, math.pi / 2, 0))
# le bandana : une calotte rouge à pois, nouée sur la nuque, le chignon au travers
R = r * 1.2


def scarf(bm):
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=R)
    axis = Vector((0, 0.36, 1)).normalized()
    for v in bm.verts:
        v.co.z *= 0.98
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=axis * R * 0.34, plane_no=axis, clear_inner=True)


wrap = hp("bandana", scarf, M["bandana"], (0, 0.018, 0.012))
thick(wrap, 0.012, 0)
over_ = tree(wrap)
for k, (a, b) in enumerate(((0.0, 1.25), (0.75, 1.2), (-0.75, 1.2), (0.38, 0.72), (-0.38, 0.72), (1.5, 1.05), (-1.5, 1.05), (2.2, 1.3), (-2.2, 1.3), (1.75, 0.55), (-1.75, 0.55), (3.14, 1.15))):
    d = Vector((math.sin(b) * math.sin(a), -math.sin(b) * math.cos(a), math.cos(b)))
    d.rotate(Matrix.Rotation(-0.34, 3, "X"))
    decal(over_, disc(0.017, 7), HC + Vector((0, 0.018, 0.012)) + d * R, d, M["dot"], up=(0, 1, 0.3), lift=0.004, bone="head")
hp("knot", sphere(0.03, 8, 6), M["bandana"], (0, R + 0.02, -0.015))
for s in (-1, 1):
    o = ribbon("knotTail", [HC + Vector(p) for p in ((s * 0.01, R + 0.02, -0.015), (s * 0.05, R + 0.06, -0.05), (s * 0.075, R + 0.075, -0.115))], [0.016, 0.034, 0.012], [M["bandana"]], nu=2, along=2, t=0.012)
    o["bone"] = "head"

finish_tenue()
