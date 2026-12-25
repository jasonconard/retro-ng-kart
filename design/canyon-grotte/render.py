"""Rendus provisoires du Grand Canyon des Vents et de la Grotte engloutie (carnet).

1. export.spec.ts (copié un instant dans src/app/engine/hub/canyon/, lancé par
   `npx ng test --include`) écrit <lieu>.json, les vraies géométries, dans $S ;
2. $S/<lieu>-sol.json : le relief (x0, y0, cell, h, c) et les décors proches (props) ;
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
    COL = {'rock': (.68,.36,.25), 'boulder': (.68,.36,.25), 'hoodoo': (.78,.45,.3), 'cactus': (.3,.5,.25), 'bush': (.45,.5,.25), 'deadtree': (.45,.34,.25), 'palm': (.3,.6,.3)}
    for q in t['props']:
        s = q[3]/100; g = q[4]
        tall = {'rock': 8, 'boulder': 16, 'hoodoo': 52, 'bush': 7, 'deadtree': 26, 'cactus': 24}.get(q[0], 30)*s
        r = {'rock': 6, 'boulder': 12, 'hoodoo': 7, 'bush': 6, 'deadtree': 1.6, 'cactus': 2.6}.get(q[0], 9)*s
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=r, radius2=r*(.8 if q[0] in ('hoodoo','cactus','deadtree') else .4), depth=tall, location=(q[1], -q[2], g + tall/2 - 1))
        ob = bpy.context.object; a = ob.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); cc = COL.get(q[0], (.4,.55,.3))
        for v in a.data: v.color = (cc[0]**2.2, cc[1]**2.2, cc[2]**2.2, 1)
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
