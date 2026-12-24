"""Rend les photos provisoires du carnet pour les lieux à grimper (climb-sites.ts).

1. export.spec.ts, copié un instant dans src/app/engine/hub/progression/ et lancé par
   `npx ng test --include`, écrit sites.json (les vraies géométries du jeu) dans $S ;
2. un terrain.json dans $S : par lieu, le relief et les couleurs autour (h, b, i0, j0, n)
   et les décors proches (props), tirés de src/assets/hub/island1 ;
3. S=<dossier> Blender --background --python render.py -- photos.json
"""
import bpy,json,math,sys,os
from mathutils import Vector
S=os.environ['S']; args=sys.argv[sys.argv.index('--')+1:]
d=json.load(open(S+'/sites.json')); T=json.load(open(S+'/terrain.json'))
def srgb(c): return c
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene; sc.render.engine='BLENDER_WORKBENCH'
    sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='VERTEX'; sh.show_shadows=True; sh.shadow_intensity=.35; sh.show_cavity=True
    sc.view_settings.view_transform='Standard'
    w=bpy.data.worlds.new('w'); sc.world=w; w.color=(.45,.68,.9); sh.background_type='WORLD'
    return sc
def mesh(name,p,c,loc=(0,0,0),rz=0,parent=None,scale=1):
    m=bpy.data.meshes.new(name); n=len(p)//3
    m.from_pydata([tuple(p[i*3:i*3+3]) for i in range(n)],[],[(i,i+1,i+2) for i in range(0,n,3)])
    a=m.color_attributes.new('Col','FLOAT_COLOR','CORNER')
    for i in range(n):
        r,g,b=c[i*3:i*3+3]
        if r>1.5: r-=2
        a.data[i].color=((r)**2.2,g**2.2,b**2.2,1)
    m.color_attributes.active_color=a
    o=bpy.data.objects.new(name,m); o.location=loc; o.rotation_euler[2]=rz; o.scale=(scale,)*3
    bpy.context.collection.objects.link(o)
    if parent: o.parent=parent
    return o
def scene(id,far=False):
    sc=reset(); s=next(o for o in d['out'] if o['id']==id); t=T[id]
    ox,oy=s['x'],s['y']
    p=[];c=[]; h=t['h']; b=t['b']
    for j in range(t['n']):
        for i in range(t['n']):
            V=lambda a,e:((t['i0']+a)*16-ox,-((t['j0']+e)*16-oy),h[e][a])
            for tri in (((i,j),(i+1,j),(i+1,j+1)),((i,j),(i+1,j+1),(i,j+1))):
                k=[v/255 for v in b[j][i]]
                for q in tri: p+=V(*q); c+=k
    mesh('sol',p,c)
    g=s['far' if far else 'near']; mesh('site',g['p'],g['c'],(0,0,s['z']),math.radians(s['turn']))
    for w in s['walls']:
        mesh('w',w['g']['p'],w['g']['c'],(w['x']-ox,-(w['y']-oy),w['z']),math.radians(w['turn']))
        if w['chest'] and not far:
            e=bpy.data.objects.new('e',None); bpy.context.collection.objects.link(e); e.location=(w['chest']['x']-ox,-(w['chest']['y']-oy),w['chest']['z']); e.rotation_euler[2]=math.radians(w['turn'])+math.pi/2; e.scale=(.62,)*3
            mesh('b',d['chest'][0]['p'],d['chest'][0]['c'],parent=e); mesh('l',d['chest'][1]['p'],d['chest'][1]['c'],(6.5,0,8),parent=e)
    COL={'sakura':(.95,.6,.75),'pine':(.2,.4,.3),'snowpine':(.75,.85,.85),'rock':(.5,.48,.47),'boulder':(.5,.48,.47),'hoodoo':(.75,.42,.3)}
    for q in t['props']:
        x,y=q[1]-ox,-(q[2]-oy); k=q[3]/100
        hh=h[int(q[2]/16)-t['j0']][int(q[1]/16)-t['i0']]
        tall={'rock':8,'boulder':18,'hoodoo':60,'castle':50,'bush':8}.get(q[0],38)*k; r={'castle':40,'rock':6,'boulder':14,'hoodoo':7}.get(q[0],9)*k
        bpy.ops.mesh.primitive_cone_add(vertices=6,radius1=r,radius2=r*.3 if q[0] in('rock','boulder','hoodoo','castle') else .5,depth=tall,location=(x,y,hh+tall/2))
        o=bpy.context.object; a=o.data.color_attributes.new('Col','FLOAT_COLOR','CORNER'); cc=COL.get(q[0],(.4,.5,.3))
        for v in a.data: v.color=(cc[0]**2.2,cc[1]**2.2,cc[2]**2.2,1)
    # kart témoin
    return sc,s
def shot(sc,s,eye,look,out,res=(960,540),lens=60):
    a=math.radians(s['turn'])
    def W(v): return Vector((v[0]*math.cos(a)-v[1]*math.sin(a),v[0]*math.sin(a)+v[1]*math.cos(a),s['z']+v[2]))
    cam=bpy.data.cameras.new('c'); cam.angle=math.radians(lens); cam.clip_end=6000; cam.clip_start=.5; o=bpy.data.objects.new('c',cam); bpy.context.collection.objects.link(o)
    o.location=W(eye); o.rotation_euler=(W(look)-W(eye)).to_track_quat('-Z','Y').to_euler(); sc.camera=o
    sc.render.resolution_x,sc.render.resolution_y=res; sc.render.filepath=out; sc.render.image_settings.file_format='PNG'; bpy.ops.render.render(write_still=True)
SH=json.load(open(args[0]))
last=None
for one in SH:
    key=(one['site'],one.get('far',False))
    if key!=last: sc,s=scene(*key); last=key
    shot(sc,s,one['eye'],one['look'],S+'/'+one['out'],tuple(one.get('res',(800,450))),one.get('fov',60))
