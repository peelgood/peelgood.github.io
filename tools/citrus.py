import bpy, sys, math, random, bmesh
name,peel,pulp,deep,n,out,res,samples = sys.argv[sys.argv.index('--')+1:]
n=int(n);res=int(res)
def col(h): 
    c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(((x+.055)/1.055)**2.4 if x>.04 else x/12.92 for x in c)+(1,)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; S.render.engine='CYCLES'
try:
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
    for d in p.devices: d.use=True
    S.cycles.device='GPU'
except Exception as e: print(e)
S.cycles.samples=int(samples); S.cycles.use_denoising=True; S.cycles.max_bounces=5; S.cycles.use_adaptive_sampling=True; S.cycles.adaptive_threshold=.03; S.render.threads_mode='AUTO'
print('DEV',S.cycles.device,[(d.name,d.use) for d in bpy.context.preferences.addons['cycles'].preferences.devices])
S.render.resolution_x=S.render.resolution_y=res; S.render.film_transparent=True
S.render.image_settings.file_format='WEBP'; S.render.image_settings.color_mode='RGBA'; S.render.image_settings.quality=86
S.view_settings.view_transform='Standard'
def mat(nm,c,rough=.4,sss=0,coat=0):
    m=bpy.data.materials.new(nm); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=c; b.inputs['Roughness'].default_value=rough
    b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.1,.05,.02); b.inputs['Subsurface Scale'].default_value=.5
    b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.12
    return m,b
def disc(r,z0,z1,bev,m):
    bpy.ops.mesh.primitive_cylinder_add(vertices=256,radius=r,depth=z1-z0,location=(0,0,(z0+z1)/2)); o=bpy.context.object
    b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=8; b.limit_method='ANGLE'
    o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def noise(m,b,scale,dist,strength=.4):
    t=m.node_tree; N=t.nodes.new('ShaderNodeTexNoise'); N.inputs['Scale'].default_value=scale; N.inputs['Detail'].default_value=3
    B=t.nodes.new('ShaderNodeBump'); B.inputs['Strength'].default_value=strength; B.inputs['Distance'].default_value=dist
    C=t.nodes.new('ShaderNodeTexCoord'); t.links.new(C.outputs['Object'],N.inputs['Vector']); t.links.new(N.outputs['Fac'],B.inputs['Height']); t.links.new(B.outputs['Normal'],b.inputs['Normal'])
pm,pb=mat('peel',col(peel),.35,.1,.4); noise(pm,pb,38,.02,.6)
wm,wb=mat('pith',col('fff3da'),.6,.3); noise(wm,wb,22,.015,.4)
disc(1.0,-.2,.04,.05,pm); disc(.965,-.1,.06,.02,wm)
# pulp: juice sacs are a voronoi stretched along the radius
fm,fb=mat('pulp',col(pulp),.2,.12,.6); t=fm.node_tree; L=t.links.new; new=t.nodes.new
C=new('ShaderNodeTexCoord'); X=new('ShaderNodeSeparateXYZ'); L(C.outputs['Object'],X.inputs[0])
def M(op,a,b=None):
    q=new('ShaderNodeMath'); q.operation=op
    for i,v in enumerate((a,b)):
        if v is None: continue
        if isinstance(v,(int,float)): q.inputs[i].default_value=v
        else: L(v,q.inputs[i])
    return q.outputs[0]
x,y=X.outputs[0],X.outputs[1]
r=M('SQRT',M('ADD',M('MULTIPLY',x,x),M('MULTIPLY',y,y))); ang=M('ARCTAN2',y,x)
W=new('ShaderNodeTexNoise'); W.inputs['Scale'].default_value=5; L(C.outputs['Object'],W.inputs['Vector'])
wob=M('MULTIPLY',M('SUBTRACT',W.outputs['Fac'],.5),.9)
V=new('ShaderNodeCombineXYZ'); L(M('MULTIPLY',ang,11),V.inputs[0]); L(M('ADD',M('MULTIPLY',r,4.6),wob),V.inputs[1])
vo=new('ShaderNodeTexVoronoi'); vo.feature='SMOOTH_F1'; vo.inputs['Smoothness'].default_value=.25; vo.inputs['Scale'].default_value=1; L(V.outputs[0],vo.inputs['Vector'])
ed=new('ShaderNodeTexVoronoi'); ed.feature='DISTANCE_TO_EDGE'; ed.inputs['Scale'].default_value=1; L(V.outputs[0],ed.inputs['Vector'])
R=new('ShaderNodeValToRGB'); R.color_ramp.elements[0].position=.0; R.color_ramp.elements[1].position=.28
lt=[c+(1-c)*.08 for c in col(pulp)[:3]]+[1]
R.color_ramp.elements[0].color=lt; R.color_ramp.elements[1].color=col(pulp); e=R.color_ramp.elements.new(.6); e.color=col(deep)
L(ed.outputs['Distance'],R.inputs['Fac'])
MX=new('ShaderNodeMix'); MX.data_type='RGBA'; L(R.outputs[0],MX.inputs[6]); MX.inputs[7].default_value=col(deep)
n2=new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=2.4; L(C.outputs['Object'],n2.inputs['Vector']); L(M('MULTIPLY',n2.outputs['Fac'],.55),MX.inputs[0])
L(MX.outputs[2],fb.inputs['Base Color'])
B=new('ShaderNodeBump'); B.inputs['Strength'].default_value=.75; B.inputs['Distance'].default_value=.035; B.invert=True
L(vo.outputs['Distance'],B.inputs['Height']); L(B.outputs['Normal'],fb.inputs['Normal'])
L(MX.outputs[2],fb.inputs['Emission Color']); fb.inputs['Emission Strength'].default_value=.24
random.seed(name)
step=2*math.pi/n
def wedge(a0,a1,r0,r1,rad):
    # rounded wedge: inset polygon, corners rounded by a bevel on its vertices
    pts=[]; k=22
    for i in range(k+1):
        a=a0+(a1-a0)*i/k; pts.append((r1*math.cos(a),r1*math.sin(a)))
    mid=(a0+a1)/2; pts.append((r0*math.cos(mid),r0*math.sin(mid)))
    return pts
for i in range(n):
    j=random.uniform(-.03,.03); a0=i*step+j*.4; a1=(i+1)*step+j*.4
    gap=.018
    mid=(a0+a1)/2; off=gap/math.sin(step/2)
    pts=[(px+off*math.cos(mid)*.0,py) for px,py in wedge(a0,a1,0,.89+random.uniform(-.012,.008),0)]
    me=bpy.data.meshes.new('w'); bm=bmesh.new()
    # move the wedge outward so the membranes have an even width
    ox,oy=off*math.cos(mid),off*math.sin(mid)
    lim=.9
    vs=[]
    for px,py in pts:
        qx,qy=px+ox,py+oy; d=math.hypot(qx,qy)
        if d>lim: qx*=lim/d; qy*=lim/d
        vs.append(bm.verts.new((qx,qy,0)))
    f=bm.faces.new(vs)
    corners=[vs[0],vs[22]]
    bmesh.ops.bevel(bm,geom=corners,offset=.075,segments=8,affect='VERTICES',profile=.5)
    bm.verts.ensure_lookup_table()
    tip=min(bm.verts,key=lambda v:v.co.length); bmesh.ops.bevel(bm,geom=[tip],offset=.05,segments=6,affect='VERTICES',profile=.5)
    ex=bmesh.ops.extrude_face_region(bm,geom=bm.faces[:]); 
    for v in ex['geom']:
        if isinstance(v,bmesh.types.BMVert): v.co.z+=.09
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); o=bpy.data.objects.new('w',me); o.location.z=.0; S.collection.objects.link(o)
    b=o.modifiers.new('b','BEVEL'); b.width=.022; b.segments=6; b.limit_method='ANGLE'; b.angle_limit=math.radians(50)
    for p_ in me.polygons: p_.use_smooth=True
    me.materials.append(fm)
cd=bpy.data.cameras.new('c'); cd.type='ORTHO'; cd.ortho_scale=2.03; c=bpy.data.objects.new('c',cd); c.location=(0,0,5); S.collection.objects.link(c); S.camera=c
def area(loc,e,s,colr=(1,1,1)):
    l=bpy.data.lights.new('l','AREA'); l.energy=e; l.size=s; l.color=colr; o=bpy.data.objects.new('l',l); o.location=loc
    from mathutils import Vector
    o.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler(); S.collection.objects.link(o)
area((-2.2,2.4,2.2),95,1.2); area((2.5,-1.5,3),40,2.5); area((0,0,-3),60,3)
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
S.render.filepath=out; bpy.ops.render.render(write_still=True)
