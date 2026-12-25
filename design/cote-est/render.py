"""Rendus provisoires de la côte est (carnet), comme design/golf.

1. export.spec.ts (copié un instant dans src/app/engine/hub/eastcoast/, lancé par
   `npx ng test --include`) écrit <lieu>.json, les vraies géométries, dans $S ;
2. sol.py : le relief et les décors proches ($S/<lieu>-sol.json) ;
3. S=<dossier> Blender --background --python render.py -- photos.json [un nom]
"""
import bpy, json, math, sys, os
from mathutils import Vector
S = os.environ['S']; args = sys.argv[sys.argv.index('--') + 1:]
def mesh(name, p, c):
    m = bpy.data.meshes.new(name); n = len(p) // 3
    m.from_pydata([tuple(p[i*3:i*3+3]) for i in range(n)], [], [(i, i+1, i+2) for i in range(0, n, 3)])
    a = m.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for i in range(n):
        r, g, b = c[i*3:i*3+3]
        if r > 1.5: r -= 2
        a.data[i].color = (r**2.2, g**2.2, b**2.2, 1)
    m.color_attributes.active_color = a
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
    return o
def scene(place, o):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'VERTEX'; sh.show_shadows = True
    sh.shadow_intensity = .38; sh.show_cavity = True
    sc.display.light_direction = (-0.45, 0.62, 0.64)
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); sc.world = w; w.color = tuple(o.get('sky', (.27, .47, .70))); sh.background_type = 'WORLD'
    d = json.load(open(f'{S}/{place}.json')); mesh('lieu', d['p'], d['c'])
    t = json.load(open(f'{S}/{place}-sol.json'))
    x0, y0, k, h, col = t['x0'], t['y0'], t['cell'], t['h'], t['c']
    p = []; c = []
    for j in range(len(h) - 1):
        for i in range(len(h[0]) - 1):
            V = lambda a, e: (x0 + a*k, -(y0 + e*k), h[e][a])
            for tri in (((i, j), (i, j+1), (i+1, j+1)), ((i, j), (i+1, j+1), (i+1, j))):
                for q in tri: p += V(*q); c += [v/255 for v in col[j][i]]
    mesh('sol', p, c)
    # Les décors, en gros : le tronc, le feuillage, des touffes (couleur, haut, rayon, tronc)
    LOOK = {'jungletree': ((.2,.5,.25), 62, 20, 34), 'palm': ((.35,.6,.25), 34, 10, 24), 'bamboo': ((.5,.65,.3), 30, 4, 0), 'undergrowth': ((.25,.5,.25), 9, 8, 0), 'basaltprop': ((.3,.28,.3), 16, 7, 0), 'puffin': ((.95,.9,.9), 5, 2, 0), 'seal': ((.5,.5,.55), 5, 6, 0), 'salamander': ((.95,.5,.2), 3, 4, 0), 'driftwood': ((.6,.5,.4), 3, 7, 0), 'oak': ((.33,.55,.25), 34, 11, 12), 'birch': ((.5,.66,.3), 32, 7, 13), 'woodland': ((.6,.5,.25), 30, 8, 12), 'pine': ((.2,.42,.28), 36, 8, 8), 'hedge': ((.28,.5,.25), 9, 7, 0), 'haystack': ((.88,.74,.35), 9, 7, 0), 'livestock': ((.95,.93,.88), 14, 9, 0), 'flowers': ((.95,.6,.7), 3, 3, 0), 'cottage': ((.85,.75,.6), 22, 12, 0), 'barn': ((.7,.3,.25), 26, 15, 0), 'fence': ((.6,.45,.3), 7, 4, 0), 'rock': ((.55,.55,.55), 6, 5, 0), 'boulder': ((.55,.55,.55), 12, 9, 0), 'sakura': ((.95,.7,.8), 28, 10, 9),'swamptree': ((.30,.42,.24), 46, 17, 24), 'deadtree': ((.45,.34,.25), 30, 1.6, 0), 'reeds': ((.62,.62,.3), 11, 1.6, 0),
            'glowreed': ((.4,.75,.6), 10, 1.2, 0), 'reed': ((.6,.62,.3), 9, 1.4, 0), 'fishhut': ((.55,.5,.45), 27, 13, 0), 'wreck': ((.4,.3,.2), 16, 18, 0),
            'log': ((.42,.32,.22), 4, 6, 0), 'fern': ((.33,.55,.27), 5, 5, 0), 'bush': ((.33,.5,.27), 8, 7, 0), 'lilypads': ((.35,.6,.3), .8, 9, 0),
            'crate': ((.6,.45,.28), 9, 5, 0), 'barrel': ((.5,.35,.22), 9, 4, 0), 'roadlight': ((.9,.75,.4), 26, .9, 0), 'flamingo': ((.95,.6,.65), 11, 3, 0),
            'glowshroom': ((.4,.8,.75), 6, 3, 0), 'frog': ((.45,.75,.3), 3, 2, 0), 'tundraprop': ((.55,.42,.3), 6, 6, 0), 'sandstoneprop': ((.25,.42,.27), 30, 9, 14), 'alpinesite': ((.6,.58,.54), 6, 5, 0), 'ibex': ((.5,.38,.26), 9, 4, 0)}
    p = []; c = []
    def cone(x, y, z0, z1, r0, r1, col, n=7):
        for i in range(n):
            a, b = 2*math.pi*i/n, 2*math.pi*(i+1)/n
            P = lambda t, r, z: (x + math.cos(t)*r, y + math.sin(t)*r, z)
            f = .82 + .3*((i*5) % n)/n
            for tri in ((P(a, r0, z0), P(b, r0, z0), P(b, r1, z1)), (P(a, r0, z0), P(b, r1, z1), P(a, r1, z1)), (P(a, r1, z1), P(b, r1, z1), (x, y, z1 + r1*.3))):
                for q in tri: p.extend(q); c.extend([v*f for v in col])
    for q in t['props']:
        if q[0] not in LOOK: continue
        col, tall, r, trunk = LOOK[q[0]]; s = q[3]/100
        x, y, g = q[1], -q[2], q[4]
        if trunk:
            cone(x, y, g - 2, g + trunk*s, 5*s, 2.2*s, (.36,.29,.22), 6)
            cone(x, y, g + trunk*s*.8, g + tall*s*.86, r*s, r*s*.8, col); cone(x + 5*s, y + 3*s, g + tall*s*.8, g + tall*s*1.1, r*s*.66, r*s*.3, [v*1.15 for v in col])
        else: cone(x, y, g - 1, g + tall*s, r*s, r*s*.45, col, 6)
    mesh('decors', p, c)
    return sc
last = None
for o in json.load(open(args[0])):
    if len(args) > 1 and args[1] not in o['out']: continue
    if o['place'] != last: sc = scene(o['place'], o); last = o['place']
    cam = bpy.data.cameras.new('c'); cam.angle = math.radians(o.get('fov', 60)); cam.clip_end = 9000; cam.clip_start = .5
    c = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(c)
    W = lambda v: Vector((v[0], -v[1], v[2]))
    c.location = W(o['eye']); c.rotation_euler = (W(o['look']) - W(o['eye'])).to_track_quat('-Z', 'Y').to_euler(); sc.camera = c
    sc.render.resolution_x, sc.render.resolution_y = o.get('res', (900, 506)); sc.render.filepath = f"{S}/{o['out']}"
    sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
