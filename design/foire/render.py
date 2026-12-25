"""Rendus provisoires de la Foire aux Mille Ampoules (carnet).

1. export.spec.ts (copié un instant dans src/app/engine/hub/fair/) écrit $S/foire.json ;
2. sol.py écrit $S/sol.json ;
3. S=<dossier> Blender --background --python render.py -- photos.json [un nom]
"""
import bpy, json, math, os, sys
from mathutils import Vector
S = os.environ['S']; args = sys.argv[sys.argv.index('--') + 1:]
def mesh(name, p, c, night=False):
    n = len(p) // 3; m = bpy.data.meshes.new(name)
    m.from_pydata([tuple(p[i*3:i*3+3]) for i in range(n)], [], [(i, i+1, i+2) for i in range(0, n, 3)])
    a = m.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for i in range(n):
        r, g, b = c[i*3:i*3+3]; k = .22 if night else 1
        if r > 1.5: r, k = r - 2, 1
        a.data[i].color = (max(0, r)**2.2*k, g**2.2*k, b**2.2*(k if k == 1 else k*1.6), 1)
    m.color_attributes.active_color = a
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
SHAPE = {'oak': (12, 26, (.32,.55,.22)), 'birch': (8, 26, (.5,.68,.3)), 'bush': (5, 6, (.35,.55,.25)), 'rock': (5, 6, (.6,.6,.58)), 'boulder': (9, 11, (.6,.6,.58)), 'haystack': (9, 11, (.87,.73,.35)), 'windmill': (12, 60, (.93,.9,.84)), 'barn': (27, 38, (.66,.2,.16)), 'house': (20, 30, (.8,.5,.35)), 'cottage': (18, 28, (.9,.85,.7)), 'livestock': (2, 4, (.95,.95,.92)), 'flowers': (1.6, 5, (.95,.6,.7)), 'roadlight': (.8, 16, (.4,.3,.2)), 'log': (6, 3, (.45,.33,.2))}
def scene(night):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading
    sh.color_type = 'VERTEX'; sh.light = 'FLAT' if night else 'STUDIO'; sh.show_shadows = not night
    sh.shadow_intensity = .38; sh.show_cavity = not night; sc.display.light_direction = (-0.45, 0.62, 0.64)
    sc.view_settings.view_transform = 'Standard'; w = bpy.data.worlds.new('w'); sc.world = w
    w.color = (.012, .018, .05) if night else (.27, .47, .70); sh.background_type = 'WORLD'
    d = json.load(open(f'{S}/foire.json')); mesh('lieu', d['p'], d['c'], night)
    t = json.load(open(f'{S}/sol.json')); x0, y0, k, h, col = t['x0'], t['y0'], t['cell'], t['h'], t['c']
    p = []; c = []
    for j in range(len(h) - 1):
        for i in range(len(h[0]) - 1):
            for tri in (((i, j), (i, j+1), (i+1, j+1)), ((i, j), (i+1, j+1), (i+1, j))):
                for a, e in tri: p += (x0 + a*k, -(y0 + e*k), h[e][a]); c += [v/255 for v in col[j][i]]
    mesh('sol', p, c, night)
    p = []; c = []
    for q in t['props']:
        if q[0] not in SHAPE: continue
        r, tall, cc = SHAPE[q[0]]; s = q[3]/100; r *= s; tall *= s
        ring = [(q[1] + math.cos(a*1.047)*r, -q[2] + math.sin(a*1.047)*r) for a in range(6)]
        for a in range(6):
            u, v = ring[a], ring[(a+1) % 6]; f = .5
            U, V = [(q[1] + (e[0]-q[1])*f, -q[2] + (e[1]+q[2])*f) for e in (u, v)]
            for tri in ((u+(q[4],), v+(q[4],), V+(q[4]+tall,)), (u+(q[4],), V+(q[4]+tall,), U+(q[4]+tall,)), (U+(q[4]+tall,), V+(q[4]+tall,), (q[1], -q[2], q[4]+tall))):
                for w in tri: p += w; c += [e*(.85 + .15*(a % 2)) for e in cc]
    mesh('decors', p, c, night)
    return sc
last = None
for o in json.load(open(args[0])):
    if len(args) > 1 and args[1] not in o['out']: continue
    night = o.get('night', False)
    if night != last: sc = scene(night); last = night
    cam = bpy.data.cameras.new('c'); cam.angle = math.radians(o.get('fov', 75)); cam.clip_end = 9000; cam.clip_start = .5
    c = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(c); W = lambda v: Vector((v[0], -v[1], v[2]))
    c.location = W(o['eye']); c.rotation_euler = (W(o['look']) - W(o['eye'])).to_track_quat('-Z', 'Y').to_euler(); sc.camera = c
    sc.render.resolution_x, sc.render.resolution_y = o.get('res', (900, 506)); sc.render.filepath = f"{S}/{o['out']}"
    sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
