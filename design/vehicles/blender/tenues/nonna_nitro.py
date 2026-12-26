"""
Nonna Nitro, « Nonna Rock » : blouson de cuir clouté au col relevé, tee-shirt violet à
l'éclair, jean, mitaines ; un bandana rouge à pois d'où sort son chignon, des lunettes
rondes noires. Dans le dos, l'écusson du gang : une pelote et deux aiguilles croisées. Son
visage âgé, ses rides et son sourire restent.
"""
ID, NAME = "nonna-nitro", "NonnaNitro"
col = fresh(NAME)
M = colours(ID, {
    "skin": "#fcd0b4", "hair": "#cdcdda", "pearl": "#f6f0e4", "needle": "#f07ab0", "eye": "#3a2420",
    "white": "#ffffff", "cheek": "#f2989c", "line": "#cf9478", "mouth": "#a8505a", "goldRim": "#d8b040",
    "leather": "#2b2734", "leatherLight": "#4a4358", "steel": "#ccd6e4", "shirt": "#8a3fd0", "bolt": "#ffd23a",
    "jeans": "#3f6db3", "jeansLight": "#6f9ad8", "boot": "#241f2a", "bandana": "#e0263c", "dot": "#fff6ec",
    "lens": "#16131c", "patch": "#fff1d6", "wool": "#f05a9c", "flame": "#ff8a2a",
})
M["gold"] = M["goldRim"]
V, E, J = humanoid(w=0.95, h=0.94, belly=1.12, chest=1.0)
short_neck(V, J, 0.565, 0.062)
M["cardigan"], M["blouse"], M["skirt"] = M["leather"], M["shirt"], M["jeans"]
original("nonna_nitro.py", "# ---- the body", 'torso_panel(T, "waist"')
on = tree(body)
torso_patch(T, "bolt", M["bolt"], col, BOLT, 0, 0.36, lift=0.005, size=0.85)
# le blouson : l'ourlet, le col relevé, les revers, la fermeture, les clous
torso_panel(T, "hem", M["leatherLight"], col, 9, 351, 0.142, 0.19, 0.012, na=24, ny=4, edge=0.1)
thick(cp("collar", rev([(0.092, -0.02), (0.105, 0.035), (0.142, 0.085)], 14, 48, 312), M["leather"], g(0, 0.515, 0.0)), 0.014)
for s in (-1, 1):
    torso_strip(T, "zip", M["steel"], col, [(s * (half(y) + 0.002), y) for y in (0.15, 0.21, 0.27, 0.32)], 0.0055, 0.006)
    torso_strip(T, "lapel", M["leatherLight"], col, [(s * 0.056, 0.3), (s * 0.075, 0.345), (s * 0.09, 0.395), (s * 0.084, 0.44), (s * 0.066, 0.475)], 0.023, 0.013)
    aim(cp("lapelStud", cyl(0.011, 0.002, 0.018, 6), M["steel"], T.at(0.43, s * 44, 0.018)), (s * 0.6, -1, 0.3))
    sh = joint("shoulder", s) - Vector((0, 0, 0.004))
    cp("strap", box, M["leatherLight"], sh + Vector((s * -0.012, 0.0, 0.062)), rot=(0, s * 0.42, 0), scale=(0.12, 0.055, 0.02), smooth=False)
    for i in range(3):  # des pointes sur les épaules
        for j in (-1, 1):
            a = Vector((s * 0.5, 0, 0.85)).normalized()
            aim(cp("spike", cyl(0.016, 0.0, 0.05, 5), M["steel"], sh + Vector((s * (-0.052 + i * 0.044), j * 0.03, 0.095 - i * 0.021))), a)
    arm(s, J, col, {k: M[k] for k in ("leather", "leatherLight")},
        [(-0.6, 0.046), (-0.2, 0.062), (0.1, 0.068), (0.5, 0.064), (1.0, 0.057), (1.5, 0.05), (1.86, 0.046), (1.9, 0.03), (2.1, 0.026)],
        ring_steps(1.88, extra=(-0.6, -0.3, -0.1, 0.1, 0.5, 0.85, 1.0, 1.15, 1.5, 2.1)), lambda t, a: "leather" if t < 1.88 else "leatherLight")
    hand(s, J, col, M["leatherLight"], k=0.92, tips=M["skin"])
    leg(s, J, col, {k: M[k] for k in ("jeans", "jeansLight", "boot", "leatherLight")},
        [(-0.5, 0.06), (0.0, 0.084), (0.5, 0.08), (1.0, 0.067), (1.296, 0.057), (1.304, 0.067), (1.4, 0.066), (1.8, 0.05), (2.05, 0.047)],
        ring_steps(1.3, 1.4, extra=(-0.5, -0.2, 0.1, 0.5, 0.75, 1.0, 1.15, 1.8, 2.05)),
        lambda t, a: "boot" if t > 1.4 else "leatherLight" if t > 1.3 else "jeansLight" if 0.5 < t < 1.15 and (a < 72 or a > 288) else "jeans")
    shoe(s, J, col, M["boot"], M["leatherLight"], k=1.0)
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
FACE = on_skin(0.058, 0.0, 0).y - 0.016
for s in (-1, 1):  # les lunettes rondes, noires
    aim(hp("lens", cyl(0.041, 0.041, 0.012, 16), M["lens"], (s * 0.058, FACE, 0.002)), (s * 0.22, -1, 0.0))
    aim(hp("rim", torus(0.042, 0.0065, 16, 4), M["steel"], (s * 0.058, FACE - 0.001, 0.002)), (s * 0.22, -1, 0.0))
    hp("glint", cyl(0.008, 0.008, 0.003, 6), M["white"], (s * 0.058 - 0.012, FACE - 0.0095 + s * 0.003, 0.016), rot=(math.pi / 2, 0, 0))
    a, b = Vector((s * 0.098, FACE + 0.01, 0.01)), Vector((s * 0.15, -0.01, 0.012))
    aim(hp("arm", cyl(0.0055, 0.0055, (b - a).length, 5), M["steel"], (a + b) / 2), b - a)
hp("bridge", cyl(0.0055, 0.0055, 0.034, 5), M["steel"], (0, FACE - 0.006, 0.01), rot=(0, math.pi / 2, 0))
# le bandana : une calotte rouge à pois, nouée sur la nuque, le chignon au travers
R = r * 1.31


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

finish_tenue(ready=True)
