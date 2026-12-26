"""
Luna Star (medium): a puffy white spacesuit with orange bands, grey boots, a yellow star, a
chest unit with three buttons, a life-support backpack with two teal hoses, a teal neck ring;
a lilac bob with a straight fringe, blue eyes, under a glass bubble.
"""
import math
from mathutils import Vector

ID, NAME = "luna-star", "LunaStar"
col = fresh(NAME)
M = palette(ID, {
    "suit": "#f4f4f0", "band": "#f08a24", "boot": "#5a5e68", "steel": "#c8ced6", "teal": "#20b0b0",
    "star": "#f6c33a", "skin": "#f7d0b4", "hair": "#b48ad8", "eye": "#1c1420", "white": "#ffffff",
    "mouth": "#b04a5e", "cheek": "#f4a0a4", "red": "#e04848", "iris": "#4474c0", "brow": "#8a5cb4", "dark": "#3a4256",
})
M["glass"] = toon_glass(ID + "_glass", "#c4ecf8", alpha=0.2)
V, E, J = humanoid(w=1.05, h=1.06, belly=1.0, chest=1.02)
short_neck(V, J, 0.655, 0.066)

# ---- the body: a padded suit, an orange belt
T = Torso([
    (-0.06, 0.0, 0.06, 0.06, 0.06), (-0.047, 0.0, 0.13, 0.11, 0.12), (0.01, 0.0, 0.166, 0.136, 0.142), (0.09, 0.0, 0.168, 0.138, 0.142),
    (0.18, 0.004, 0.147, 0.122, 0.12), (0.27, 0.008, 0.16, 0.134, 0.12), (0.37, 0.01, 0.172, 0.14, 0.124), (0.445, 0.004, 0.17, 0.126, 0.12),
    (0.505, 0.0, 0.145, 0.1, 0.106), (0.55, 0.004, 0.102, 0.084, 0.09), (0.59, 0.01, 0.07, 0.066, 0.068), (0.68, 0.02, 0.062, 0.06, 0.062),
], J)
body = T.build(NAME, col, {k: M[k] for k in ("suit", "skin")}, lambda y, a: "skin" if y > 0.59 else "suit",
               (-0.06, -0.047, -0.015, 0.03, 0.09, 0.14, 0.18, 0.225, 0.28, 0.33, 0.38, 0.425, 0.465, 0.505, 0.55, 0.59, 0.68))
torso_panel(T, "belt", M["band"], col, 0, 360, 0.16, 0.2, 0.007, na=24, ny=4)
# the star; the chest unit, its buttons
torso_patch(T, "badge", M["star"], col, STAR, 0, 0.468, lift=0.006, size=0.78)
torso_panel(T, "unit", M["steel"], col, -33, 33, 0.292, 0.39, 0.03, na=6, ny=4)
torso_panel(T, "unitFace", M["dark"], col, -23, 23, 0.32, 0.364, 0.034, na=5, ny=3)
for a, c in ((-13, "red"), (0, "star"), (13, "teal")):
    pad("btn", M[c], col, T.at(0.342, a, 0.036), (0.013, 0.013, 0.013), "chest", seg=8)
# the backpack: a rounded case, two bottles, the hoses round to the chest
for name, size, at_, m in (("pack", (0.25, 0.1, 0.25), (0, 0.405, -0.185), "steel"), ("packTop", (0.17, 0.085, 0.05), (0, 0.55, -0.175), "band"), ("packLight", (0.11, 0.02, 0.07), (0, 0.42, -0.237), "dark")):
    mesh_obj(name, soft_box(size, 0.008 if name == "packLight" else 0.02), M[m], col, loc=g(*at_))["bone"] = "chest"
for k, c in enumerate(("teal", "star", "red")):
    pad("packBtn", M[c], col, g(-0.03 + 0.03 * k, 0.42, -0.249), (0.01, 0.006, 0.01), "chest", seg=6)
for s in (-1, 1):
    Q = {"a": (g(s * 0.118, 0.45, -0.17), 0.017, 0.017), "b": (g(s * 0.2, 0.33, -0.08), 0.017, 0.017), "c": (g(s * 0.196, 0.292, 0.05), 0.017, 0.017), "d": (g(s * 0.085, 0.325, 0.165), 0.017, 0.017)}
    h = skin_body("hose", Q, [("a", "b"), ("b", "c"), ("c", "d")], col, sub=1, decimate=0.75)
    h.data.materials.append(M["teal"])
    h["bone"] = "chest"

for s in (-1, 1):
    # padded sleeves, two orange bands, thick gloves
    def sleeve(t, a):
        return "band" if 0.36 < t < 0.56 or 1.66 < t < 1.8 else "suit"
    arm(s, J, col, {k: M[k] for k in ("suit", "band")},
        [(-0.6, 0.05), (-0.2, 0.075), (0.1, 0.079), (0.355, 0.073), (0.46, 0.077), (0.565, 0.07), (0.8, 0.069), (1.0, 0.058), (1.2, 0.064), (1.5, 0.058), (1.656, 0.05), (1.664, 0.063), (1.796, 0.063), (1.804, 0.042), (2.1, 0.03)],
        ring_steps(0.36, 0.56, 1.66, 1.8, extra=(-0.6, -0.3, -0.1, 0.12, 0.8, 1.0, 1.2, 1.45, 2.0, 2.1)), sleeve)
    hand(s, J, col, M["suit"], k=1.05)

    def trouser(t, a):
        return "band" if 0.66 < t < 0.86 else "boot" if t > 1.4 else "suit"
    leg(s, J, col, {k: M[k] for k in ("suit", "band", "boot")},
        [(-0.5, 0.065), (0.0, 0.088), (0.5, 0.085), (0.76, 0.081), (1.0, 0.069), (1.2, 0.071), (1.396, 0.062), (1.404, 0.073), (1.52, 0.071), (1.8, 0.057), (2.05, 0.052)],
        ring_steps(0.66, 0.86, 1.4, extra=(-0.5, -0.2, 0.1, 0.45, 1.0, 1.2, 1.55, 1.8, 2.05)), trouser)
    shoe(s, J, col, M["boot"], M["steel"], k=1.1)
# the neck ring: teal between two dark lips
turned("ring", [(0.1, -0.034), (0.148, -0.034), (0.156, -0.026), (0.156, -0.018), (0.162, -0.015), (0.162, 0.011), (0.156, 0.014), (0.156, 0.024), (0.148, 0.032), (0.12, 0.03), (0.1, 0.0)],
       {k: M[k] for k in ("dark", "teal")}, col, g(0, 0.578, 0.02), "chest", key=lambda i: "teal" if 3 <= i <= 5 else "dark", seg=24)

# ---- the head: round and young, a small smile
r = 0.18
HC = g(0, 0.785, 0.03)
head, hp = sculpt_head(col, HC, M["skin"], [
    ball((0, 0.012, 0.035), (0.168, 0.168, 0.16)),
    ball((0, -0.03, -0.068), (0.122, 0.118, 0.094), 0.05),
    *both(ball, (0.078, -0.08, -0.062), (0.05, 0.05, 0.045), 0.045),
    ball((0, -0.1, -0.138), (0.034, 0.033, 0.025), 0.05),
    stick((0, -0.146, 0.0), (0, -0.164, -0.034), 0.0075, 0.0125, 0.028),
], subs=both(ball, (0.064, -0.152, 0.01), (0.049, 0.036, 0.057), 0.018), budget=1100, hidden=lambda x, y, z: z > 0.1 or y > 0.05 and z > -0.07)
for s in (-1, 1):
    eye(s, (0.064, -0.113, 0.01), 0.051, (0.92, 0.78, 1.16), HC, col, M, M["iris"], open_=(0.8, 0.74, 0.64), yaw=0.3,
        look=(-0.06, 0.0), size=0.6, pupil=0.55, lash=0.18, glint=0.2, tip=0.26, soft=True)
    skin_disc("cheek", s * 0.101, -0.06, 0.024, 0.015, M["cheek"], HC, col)
    skin_patch("brow", [(s * 0.034, 0.081), (s * 0.066, 0.09), (s * 0.1, 0.076)], [(s * 0.034, 0.073), (s * 0.066, 0.08), (s * 0.1, 0.073)], M["brow"], HC, col, lift=0.003, n=7, rows=3, puff=0.004)
skin_line([(-0.034, -0.084), (-0.018, -0.094), (0.004, -0.097), (0.026, -0.09), (0.038, -0.079)], M["mouth"], HC, col, w=0.0048, lift=0.003, n=11, name="smile")
# the bob: the fringe cut straight over the brows, the sides at the jaw
bc = bob("bowl", M["hair"], HC, col, (0.199, 0.197, 0.186), lambda a: 0.082 if abs(a) < 55 else -0.088 if abs(a) < 120 else -0.11, off=(0, 0.014, 0.034), na=30, extra=(-57, -52, 52, 57))


def bubble(bm):  # a glass sphere sitting in the neck ring (open at the bottom)
    bmesh.ops.create_uvsphere(bm, u_segments=eco(24, 14), v_segments=eco(14, 9), radius=0.272)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.24], context="VERTS")


hp("bubble", bubble, M["glass"], (0, 0.004, 0.042))

finish(NAME, col, body, J, ready=True)
