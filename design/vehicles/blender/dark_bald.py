"""
Dark Bald (medium): black carbon armour, a dark chest plate, a belt
with a red gem, a high collar, pauldrons, a black cape lined in
crimson; a pale, shiny bald head with a crown of white hair round the back, stern brows, red eyes, a smirk.
"""
import math
from mathutils import Vector

ID, NAME = "dark-bald", "DarkBald"
col = fresh(NAME)
M = palette(ID, {
    "armor": "#24242c", "plate": "#3e3e4c", "light": "#ff3a30", "glove": "#121216", "boot": "#121216",
    "cape": "#1a1418", "lining": "#9a1428", "shine": "#c8c6cc", "red": "#c81818", "eye": "#1c1420",
    "white": "#ffffff", "mouth": "#5a2030", "teeth": "#f4f2ee", "line": "#8a8692", "hair": "#ffffff",
}, metals=("plate", "shine"))
M["skin"] = M["shine"]  # the bald head shines (a third light step)
V, E, J = humanoid(w=1.12, h=1.08, belly=0.95, chest=1.12)
short_neck(V, J, 0.66, 0.082)
body = skin_body(NAME, V, E, col, sub=2, decimate=0.4)


def zone(x, y, z):
    arm = y > 0.26 and (abs(x) > 0.19 or (z > 0.13 and abs(x) > 0.035 and (z > 0.26 or abs(x) > 0.07)))
    if arm:
        return "glove" if z > 0.29 else "armor"
    if y > 0.6:
        return "shine"
    if y < 0.06 and z > 0.36:
        return "boot"
    if 0.17 < y < 0.22:
        return "plate"  # the belt
    if 0.32 < y < 0.52 and abs(x) < 0.13 and z > 0:
        return "plate"  # the chest plate
    return "armor"


cuts(body, xs=(-0.13, 0.13), ys=(0.06, 0.17, 0.22, 0.32, 0.52, 0.6), zs=(0.29,))
paint(body, {k: M[k] for k in ("armor", "plate", "glove", "boot", "shine")}, zone)
# the belt's gem
mesh_obj("gem", sphere(0.026, 8, 6), M["red"], col, loc=g(0, 0.195, 0.2), scale=(1, 0.6, 1.2))["bone"] = "spine"
# the high collar, open in front
def collar(bm):
    bmesh.ops.create_cone(bm, cap_ends=False, segments=20, radius1=0.1, radius2=0.15, depth=0.13)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y < -0.07], context="FACES")
c = mesh_obj("collar", collar, M["armor"], col, loc=g(0, 0.6, 0.0))
c.data.materials.append(M["lining"])
c.modifiers.new("thick", "SOLIDIFY").thickness = 0.015
c["bone"] = "chest"
# pauldrons
for s in (-1, 1):
    def dome(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=0.1)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.01], context="VERTS")
    p = mesh_obj("pauldron", dome, M["plate"], col, loc=g(s * 0.24, 0.53, 0.0), rot=(0, s * 0.45, 0), scale=(1.1, 1.0, 0.75))
    p.modifiers.new("thick", "SOLIDIFY").thickness = 0.015
    p["bone"] = "chest"

# the cape, from the shoulders back over the seat, flying a little
spine = [g(0, 0.56, -0.14), g(0, 0.4, -0.3), g(0, 0.32, -0.48), g(0, 0.32, -0.66), g(0, 0.36, -0.82)]
cape = chain_strip("cape", spine, [0.22, 0.27, 0.31, 0.34, 0.36], col, mats=[M["cape"], M["lining"]], nu=10, thick=0.012)
outward(cape, M["cape"], M["lining"], Vector((0, 0.7, 0.7)))

# ---- the head: bald and long, a heavy brow, a hooked nose, a strong chin
r = 0.185
HC = g(0, 0.815, 0.03)
head, hp = sculpt_head(col, HC, M["shine"], [
    ball((0, 0.02, 0.055), (0.158, 0.168, 0.148)),
    ball((0, -0.02, -0.05), (0.11, 0.126, 0.132), 0.06),
    *both(ball, (0.084, -0.074, -0.03), (0.044, 0.05, 0.036), 0.05),  # cheekbones
    *both(ball, (0.07, -0.012, -0.112), (0.034, 0.05, 0.042), 0.06),  # the jaw's corners
    ball((0, -0.094, -0.163), (0.043, 0.042, 0.034), 0.055),  # the chin
    *both(ball, (0.056, -0.128, 0.056), (0.058, 0.032, 0.02), 0.035),  # the brow
    stick((0, -0.14, 0.03), (0, -0.196, -0.045), 0.013, 0.021, 0.022),  # the nose
    *both(ball, (0.02, -0.168, -0.052), (0.014, 0.018, 0.012), 0.014),
], subs=[
    *both(ball, (0.06, -0.158, 0.012), (0.042, 0.034, 0.03), 0.02),  # the sockets
], budget=1700)
for s in (-1, 1):
    eye(s, (0.06, -0.112, 0.01), 0.046, (0.98, 0.78, 0.86), HC, col, M, M["red"], open_=(0.9, 0.62, 0.56), slant=(0.34, 0.42), yaw=0.3,
        look=(-0.05, 0.0), size=0.5, pupil=0.42, lash=0.15, glint=0.13)
    # brows: black, thick, dropping towards the nose
    skin_patch("brow", [(s * 0.016, 0.052), (s * 0.05, 0.08), (s * 0.092, 0.104), (s * 0.132, 0.092)], [(s * 0.02, 0.028), (s * 0.055, 0.053), (s * 0.092, 0.078), (s * 0.132, 0.088)], M["eye"], HC, col, lift=0.003, n=11, rows=4, puff=0.008)
    # the ears
    hp("ear", sphere(0.041, 10, 8, fine=True), M["shine"], (s * 0.163, 0.008, -0.012), rot=(0.12, s * 0.12, s * -0.35), scale=(0.42, 0.78, 1.2))
    hp("earIn", sphere(0.024, 8, 6, fine=True), M["line"], (s * 0.176, -0.004, -0.008), rot=(0.12, s * 0.12, s * -0.35), scale=(0.34, 0.7, 1.2))
    # old age: folds beside the smile, bags, crow's feet, a frown
    skin_line([(s * 0.03, -0.05), (s * 0.056, -0.07), (s * 0.071, -0.1)], M["line"], HC, col, w=0.0036)
    skin_line([(s * 0.034, -0.026), (s * 0.06, -0.036), (s * 0.086, -0.026)], M["line"], HC, col, w=0.0028)
    skin_line([(s * 0.108, 0.012), (s * 0.122, 0.018), (s * 0.132, 0.03)], M["line"], HC, col, w=0.0026)
    skin_line([(s * 0.011, 0.078), (s * 0.014, 0.064), (s * 0.011, 0.05)], M["line"], HC, col, w=0.0026, n=5)
# a villain's grin, higher on one side, all teeth
skin_patch("mouth", [(-0.05, -0.094), (0, -0.103), (0.036, -0.094), (0.06, -0.078)], [(-0.05, -0.096), (-0.028, -0.121), (0.006, -0.128), (0.04, -0.113), (0.06, -0.08)], M["mouth"], HC, col, lift=0.003, n=13, rows=4)
skin_patch("teeth", [(-0.044, -0.0965), (0, -0.1055), (0.034, -0.0965), (0.054, -0.0835)], [(-0.04, -0.103), (0, -0.117), (0.034, -0.1085), (0.052, -0.088)], M["teeth"], HC, col, lift=0.0055, n=13, rows=3)
for zz, w in ((0.118, 0.062), (0.138, 0.054), (0.157, 0.04)):
    skin_line([(-w, zz - 0.004), (-w * 0.4, zz + 0.002), (0, zz + 0.001), (w * 0.4, zz + 0.002), (w, zz - 0.004)], M["line"], HC, col, w=0.0026, n=11)
# a crown of white hair from one temple round the back to the other; the top stays bald
tuft = lambda a: abs(math.sin(math.radians(a * 4.5)))
head_shell("crown", M["hair"], HC, col, 82, 278, lambda a: -26 - 14 * math.sin(math.radians((a - 82) / 196 * 180)) + 4 * tuft(a), lambda a: 17 + 5 * tuft(a + 11), lambda a, f: 0.014 + 0.009 * tuft(a + 40 * f), na=44, ne=5, fade=0.25)

finish(NAME, col, body, J, extra=chain_bones(spine))
