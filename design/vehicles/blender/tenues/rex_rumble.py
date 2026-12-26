"""
Rex Rumble, « Rex au dodo » : un pyjama rayé à passepoil, un long bonnet de nuit à étoiles
et à pompon, les paupières lourdes, les pieds nus, et son doudou volcan sanglé dans le dos.
Son museau, ses dents, ses griffes et sa queue restent.
"""
ID, NAME = "rex-rumble", "RexRumble"
col = fresh(NAME)
M = colours(ID, {
    "white": "#ffffff", "scales": "#5a9a34", "belly": "#d8d890", "tooth": "#fbfaf2", "eye": "#1c1420",
    "nostril": "#1e2a14", "ridge": "#2e5a1a", "lid": "#79bd4a", "stripe": "#6fb7ee", "cloth": "#f6fbff", "pipe": "#2f58b8",
    "cap": "#3a5fc8", "fluff": "#ffffff", "star": "#ffd84a", "rock": "#8a5a48", "rockDark": "#6b4238",
    "lava": "#ff7a2a", "lavaLight": "#ffc83a", "strap": "#f05a7a",
})
M["skin"] = M["scales"]
V, E, J = humanoid(w=1.22, h=1.08, belly=1.12, chest=1.08)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.27)
BAND = 0.062
flat = lambda v: int(math.floor(v / BAND)) % 2 == 0


def zone(x, y, z):
    if is_arm(x, y, z, 1.25):
        t = arm_at(x, y, z)[0]
        if t > 1.95:
            return "scales"
        return "pipe" if t > 1.78 else "stripe" if int(t / 0.325) % 2 else "cloth"
    if y > 0.62:
        return "belly" if z > 0.02 else "scales"
    if y < 0.1 and z > 0.36:
        return "scales"
    if y < 0.2 and z > 0.1:
        return "pipe" if z > 0.335 else "stripe" if int((z - 0.1) / 0.06) % 2 else "cloth"
    return "stripe" if flat(y - 0.012) else "cloth"


cuts(body, ys=(0.62,))
cuts(body, ys=[0.012 + BAND * i for i in range(1, 10)], where=lambda x, y, z: not is_arm(x, y, z, 1.25) and y < 0.62 and (z < 0.12 or y > 0.18))
cuts(body, zs=[0.1 + 0.06 * i for i in range(5)], where=lambda x, y, z: y < 0.2 and z > 0.08)
cuts(body, zs=(0.335, 0.36), where=lambda x, y, z: y < 0.2 and z > 0.3)
arm_cuts(body, (0.325, 0.65, 0.975, 1.3, 1.625, 1.78, 1.95), 1.25)
paint(body, {k: M[k] for k in ("cloth", "stripe", "pipe", "scales", "belly")}, zone)
# le col à revers, le passepoil, les boutons, la poche à étoile
on = tree(body)
for s in (-1, 1):
    cp("collar", plate([(0, 0), (s * 0.12, 0.035), (s * 0.13, -0.045), (s * 0.055, -0.115)], 0.018), M["pipe"], g(s * 0.012, 0.605, 0.145), rot=(-0.6, 0, s * 0.42), smooth=False)
cp("collarBack", torus(0.118, 0.026, 18, 5), M["pipe"], g(0, 0.612, 0.005), scale=(1.1, 0.98, 0.9))
decal(on, [(-0.008, -0.17), (0.008, -0.17), (0.008, 0.17), (-0.008, 0.17)][::-1], g(0, 0.4, 0.23), (0, -1, 0), M["pipe"], lift=0.005)
for k in range(3):
    cp("button", sphere(0.018, 8, 5), M["star"], g(0, 0.29 + k * 0.1, 0.225 - (0.022 * (k - 1) ** 2 if k != 1 else -0.006)), "spine" if k == 0 else "chest", scale=(1, 0.5, 1))
# les orteils
for s in (-1, 1):
    for i in range(3):
        cp("toe", sphere(0.026, 7, 5), M["scales"], joint("toe", s) + Vector(((i - 1) * 0.042, 0.004, -0.008)), "foot." + side(s))
        aim(cp("toeClaw", cyl(0.013, 0.0, 0.036, 5), M["tooth"], joint("toe", s) + Vector(((i - 1) * 0.044, -0.03, -0.01)), "foot." + side(s)), (0, -1, -0.15))

original("rex_rumble.py", "# claws on the hands", "# the helmet: a full")
# les paupières lourdes
def lid(bm):
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.0625)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0.006), plane_no=(0, 0, 1), clear_inner=True)


for o in [o for o in col.objects if o.name.startswith("ridge")]:
    bpy.data.objects.remove(o)
for s in (-1, 1):  # (l'air endormi : le bord de la paupière à plat, les arcades qui tombent)
    hp("lid", lid, M["lid"], (s * 0.36 * r, -r * 0.93 + 0.008, 0.038), rot=(0, 0, s * 0.1), scale=(0.88, 0.54, 1.16))
    hp("ridge", sphere(0.046, 10, 6), M["ridge"], (s * 0.088, -r * 0.84, 0.112), rot=(0, s * 0.34, s * 0.1), scale=(1.4, 0.55, 0.36))
# une petite crête sur la nuque, sous le bonnet
for i in range(3):
    a = math.radians(158 + i * 22)
    d = Vector((0, -math.cos(a), math.sin(a)))
    aim(hp("spine", cyl(0.036, 0.0, 0.07, 5), M["ridge"], d * r * 1.08, scale=(0.5, 1, 1)), d)

# ---- le bonnet : un bord de peluche, un long cône qui retombe à gauche, le pompon
hp("capRim", torus(0.188, 0.036, 20, 6), M["fluff"], (0, 0.022, 0.1), rot=(-0.22, 0, 0), scale=(1.03, 1.03, 1.05))
path = [(0, 0.02, 0.085), (0.002, 0.036, 0.16), (0.012, 0.055, 0.235), (0.05, 0.085, 0.295), (0.125, 0.125, 0.3), (0.2, 0.165, 0.235), (0.242, 0.19, 0.14), (0.252, 0.2, 0.05)]
capo = hp("nightcap", tube(path, [0.186, 0.176, 0.142, 0.108, 0.08, 0.058, 0.038, 0.02], 12), M["cap"], (0, 0, 0))
hp("pompom", sphere(0.06, 10, 7), M["fluff"], (0.254, 0.203, 0.01))
on = tree(capo)
for a, z, size, turn in ((0.35, 0.18, 0.03, 0.2), (-0.7, 0.2, 0.026, 0.5), (3.3, 0.17, 0.034, 0.1), (2.35, 0.2, 0.026, 0.7), (-2.0, 0.17, 0.028, 0.3)):
    d = Vector((math.sin(a), -math.cos(a), 0.45)).normalized()
    p = Vector((0.004, 0.045, z)) + Vector((math.sin(a), -math.cos(a), 0)) * 0.16
    decal(on, star(5, size, size * 0.45)[::-1], HC + p, d, M["star"], lift=0.005, turn=turn, bone="head")

# ---- le doudou volcan, dans le dos (au-dessus du dossier) : il sourit à qui suit
C = g(0, 0.425, -0.285)
SQ = (1.0, 0.82, 1)
cp("volcano", rev([(0.0, 0.0), (0.105, 0.002), (0.128, 0.03), (0.112, 0.085), (0.082, 0.14), (0.062, 0.18), (0.05, 0.186), (0.0, 0.17)], 14), M["rock"], C, scale=SQ)


def drip(a, i):
    k = [1.0, 0.25, 0.75, 0.1, 0.9, 0.35, 0.6][int(round(a / (2 * math.pi) * 14)) % 7]
    return (0.032 * k, -0.062 * k) if i == 2 else (0, 0)


cp("lava", rev([(0.0, 0.2), (0.045, 0.2), (0.071, 0.17)], 14, wave=drip), M["lava"], C, scale=SQ)
for x, y, z, k in ((0, 0, 0.215, 0.036), (0.022, 0.01, 0.245, 0.024), (-0.02, 0.0, 0.25, 0.018)):
    cp("puff", sphere(k, 8, 6), M["lavaLight" if k < 0.03 else "lava"], C + Vector((x, y, z)))
plush = tree(bpy.data.objects["volcano"])
for s in (-1, 1):
    decal(plush, disc(0.0135, 8, 0.85), C + Vector((s * 0.034, 0.1, 0.078)), (0, 1, 0.3), M["eye"], lift=0.004, bone="chest")
    decal(plush, disc(0.011, 6, 1.3), C + Vector((s * 0.062, 0.1, 0.055)), (s * 0.3, 1, 0.3), M["strap"], lift=0.004, bone="chest")
    cp("plushArm", sphere(0.026, 7, 5), M["rock"], C + Vector((s * 0.125, 0.0, 0.075)), scale=(1.35, 0.9, 0.85), rot=(0, s * -0.5, 0))
    cp("strap", tube([C + Vector((s * 0.09, 0.03, 0.03)), C + Vector((s * 0.15, -0.06, 0.05)), g(s * 0.175, 0.56, -0.135), g(s * 0.165, 0.62, -0.04), g(s * 0.16, 0.585, 0.1), g(s * 0.165, 0.47, 0.185)], 0.017, 5), M["strap"])
decal(plush, [(-0.022, 0.004), (-0.012, -0.012), (0, -0.017), (0.012, -0.012), (0.022, 0.004), (0, -0.006)][::-1], C + Vector((0, 0.1, 0.06)), (0, 1, 0.3), M["eye"], lift=0.004, bone="chest")

finish_tenue(chain_bones(spine, parent="spine"))
