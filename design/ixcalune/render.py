"""Rendus de contrôle d'Ixcalune et du sous-bois (carnet compris).

1. export.spec.ts (copié un instant dans src/app/engine/hub/ixcalune/, @@DIR@@ remplacé par
   le dossier) écrit $S/cite.json, $S/bois.json et $S/loin.json ;
2. S=<dossier> Blender --background --python render.py -- photos.json [un nom]
"""
import bpy, json, math, os, sys
from mathutils import Vector
S = os.environ['S']; args = sys.argv[sys.argv.index('--') + 1:]
def mesh(name, p, c, night):
    n = len(p) // 3; m = bpy.data.meshes.new(name)
    m.vertices.add(n); m.vertices.foreach_set('co', p)
    m.loops.add(n); m.loops.foreach_set('vertex_index', range(n))
    m.polygons.add(n // 3); m.polygons.foreach_set('loop_start', range(0, n, 3)); m.update()
    a = m.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); out = []
    for i in range(n):
        r, g, b = c[i*3:i*3+3]; k = .2 if night else 1
        if r > 1.5: r, k = r - 2, 1
        out += [max(0, r)*k, g*k, b*(k if k == 1 else k*1.7), 1]
    a.data.foreach_set('color', out); m.color_attributes.active_color = a
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
def scene(what, night):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading
    sh.color_type = 'VERTEX'; sh.light = 'FLAT' if night else 'STUDIO'; sh.show_shadows = not night
    sh.shadow_intensity = .38; sh.show_cavity = not night; sc.display.light_direction = (-0.45, 0.62, 0.64)
    sc.view_settings.view_transform = 'Standard'; w = bpy.data.worlds.new('w'); sc.world = w
    w.color = (.012, .018, .05) if night else (.27, .47, .70); sh.background_type = 'WORLD'
    d = json.load(open(f'{S}/{what}.json')); mesh(what, d['p'], d['c'], night)
    return sc
last = None
for o in json.load(open(args[0])):
    if len(args) > 1 and args[1] not in o['out']: continue
    key = (o.get('in', 'cite'), o.get('night', False))
    if key != last: sc = scene(*key); last = key
    cam = bpy.data.cameras.new('c'); cam.angle = math.radians(o.get('fov', 75)); cam.clip_end = 9000; cam.clip_start = .5
    c = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(c); W = lambda v: Vector((v[0], -v[1], v[2]))
    c.location = W(o['eye']); c.rotation_euler = (W(o['look']) - W(o['eye'])).to_track_quat('-Z', 'Y').to_euler(); sc.camera = c
    sc.render.resolution_x, sc.render.resolution_y = o.get('res', (900, 506)); sc.render.filepath = f"{S}/{o['out']}"
    sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
