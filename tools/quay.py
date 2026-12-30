"""Run blender --background --factory-startup --python tools/quay.py from the project root.
Bake two original harbor modules into indexed, vertex-lit meshes. Units are meters.
"""
import bpy, math, random, struct
from mathutils import Vector, Matrix
from pathlib import Path
from math import sin,cos,pi
bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(225)
steel=0x405775
black=0x192638
stone=0xa48470
red=0xd85024
gold=0xff9345
teal=0x20e6ff
verts,faces,paints=[],[],[]
def put(v,f,color,power=1):
    first=len(verts)
    verts.extend(v)
    for face in f:
        faces.append(tuple(i+first for i in face))
        paints.append((color,power))
def box(x,y,z,w,d,h,c,power=1,rot=None):
    pts=[Vector((i*w/2,j*d/2,k*h/2)) for k in (-1,1) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
    off=Vector((x,y,z))
    put([off+(rot@v if rot else v) for v in pts],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],c,power)
def beam(a,b,r,c,power=1):
    delta=Vector(b)-Vector(a)
    box(*((Vector(a)+Vector(b))*.5),r,r,delta.length,c,power,delta.to_track_quat('Z','Y'))
def text(title,x,y,z,size,color):
    font=bpy.data.curves.new(title,'FONT')
    font.body=title
    font.size=size
    font.align_x='CENTER'
    font.align_y='CENTER'
    font.space_character=1.24
    font.resolution_u=3
    obj=bpy.data.objects.new(title,font)
    bpy.context.collection.objects.link(obj)
    mesh=obj.to_mesh()
    put([(x+v.co.x,y,z+v.co.y) for v in mesh.vertices],[tuple(p.vertices) for p in mesh.polygons],color,3)
    obj.to_mesh_clear()
    bpy.data.objects.remove(obj,do_unlink=True)
def bake(name,out):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    mesh.calc_loop_triangles()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    points={}
    indices=[]
    for t in mesh.loop_triangles:
        color,power=paints[t.polygon_index]
        key=max(0,Vector((.3,-.45,.76)).dot(t.normal))
        light=power if power>1 else (.16+.59*key)
        rgb=[round(255*min(1,(color>>i&255)/255*math.sqrt(light/4))) for i in (16,8,0)]
        for index in t.vertices:
            x,y,z=verts[index]
            vertex=struct.pack('<3h3Bx',round(x*512),round(z*512),round(-y*512),*rgb)
            indices.append(points.setdefault(vertex,len(points)))
    print(name,len(points),'vertices',len(indices)//3,'triangles')
    out.write(struct.pack('<II',len(points),len(indices)))
    out.write(b''.join(points))
    out.write(struct.pack('<%dH'%len(indices),*indices))
    verts.clear();faces.clear();paints.clear()

with Path('assets/quay.bin').open('wb') as out:
    # Ferry hall, glazed bays, copper arches, light coves and a rooftop clock.
    box(0,6,-.35,39,22,1.2,steel)
    box(0,6,5,34,12,9.5,black)
    box(0,6,10,35,13,.55,stone)
    for x in (-12,-6,0,6,12):
        for j in range(4):
            for i in range(4):
                box(x-2.12+i*1.414,-.09,1.65+j*2.18,1.29,.15,2.05,
                    rng.choice([0xffad58,0xf49552,0x60bfff,0xffde9f]),rng.choice([1.1,1.3,.5]))
        for k in range(13):
            a,b=pi*k/13,pi*(k+1)/13
            beam((x+2.85*cos(a),-.42,6.3+2.9*sin(a)),(x+2.85*cos(b),-.42,6.3+2.9*sin(b)),.26,stone)
        box(x,-.36,5.96,5.85,.33,.32,black)
    for x in range(-15,16,6):
        box(x,-.4,5,.62,.9,9.7,stone)
        box(x,-.87,6.5,.06,.05,5.8,gold,2.5)
        beam((x,-.36,2.25),(x,-3,3.8),.13,steel)
    for h in (3.91,4.26):
        box(0,-1.6,h,34.4,3.7,.22,steel)
        box(0,-3.49,h,34.45,.05,.08,teal,3.4)
    box(0,-.21,10,35.1,.68,1.91,black)
    text('NORTH    QUAY     /     FERRIES',0,-.58,10,1.46,teal)
    for x in (-15.9,15.9):
        box(x,3,7,2.2,8,14,stone)
        for u in [-.54,0,.54]:box(x+u,-1.06,8.5,.086,.08,10,gold,2.4)
    for side in (-1,1):
        # Side entrances and service windows facing approaching drivers.
        for i in range(6):
            y=.36+i*2.05
            box(side*17.1,y,5,.3,.26,10,steel)
            box(side*17.28,y,5.3,.07,.066,8.2,gold,1.8)
            for level in range(3):
                box(side*17.04,y+.98,1.94+level*2.91,.12,1.53,2.56,black)
                for row in range(3):
                    box(side*17.13,y+.98,1.23+level*2.91+row*.77,.09,1.43,.66,rng.choice([0x825f40,0xe5af71,0x357eb2]),1.12)
        for z in (3.28,9.87):
            box(side*17.47,5.6,z,1.1,13.6,.21,steel)
            box(side*18.04,5.6,z,.05,13.6,.068,teal,2)
    box(0,4,13,7.15,7.15,7.6,steel)
    for i in range(4):box(0,4,17+i*.52,8-1.21*i,8-1.21*i,.39,stone if i%2 else gold,1 if i%2 else 2)
    for k in range(48):
        a,b=k*pi/24,(k+1)*pi/24
        beam((2.58*cos(a),.25,13.9+2.58*sin(a)),(2.58*cos(b),.25,13.9+2.58*sin(b)),.09,gold,3)
        if k%4==0:beam((2*cos(a),.19,13.9+2*sin(a)),(2.34*cos(a),.19,13.9+2.34*sin(a)),.11,0xffeecc,2)
    for a,l in [(1.06,1.85),(2.48,1.33)]:beam((0,.11,13.9),(l*cos(a),.11,13.9+l*sin(a)),.12,0xfffadd,2)
    for i in range(4):
        box(-7+i*4.6,7,11,3,3,1.4,steel)
        for j in range(5):box(-7+i*4.6,5.39,10.6+j*.16,2.66,.15,.077,black)
    bake('North Quay',out)

    # Dockside gantry with a trussed boom and suspended spreader.
    box(0,5,-.4,36,24,1.45,black)
    for y in (0,7):
        for s in (-1,1):
            beam((7*s,y,0),(4*s,y,16),.91,red)
            beam((7*s,y,1),(-4*s,y,16),.31,steel)
            box(6.8*s,y,.94,4.5,1.6,1.7,steel)
        box(0,y,16.2,17,.94,1.28,red)
        beam((4,y,16),(-3,y,32),.53,red)
        beam((-5,y,16),(-3,y,32),.53,red)
        for x in (-15,9,21):beam((-3,y,32),(x,y,20.6),.083,stone)
        for z in (18.4,20.6):box(3,y,z,36,.38,.32,red)
        for i in range(18):
            beam((-15+2*i,y,18.4+2.2*(i%2)),(-13+2*i,y,20.6-2.2*(i%2)),.15,stone)
        for x in (-15,21):box(x,y,20.9,.25,.26,.24,0xff2518,4)
    box(-3,3.5,32,.67,8,.58,red)
    box(-3,3.5,32.61,.4,.4,.6,0xff1608,4)
    box(0,3.5,17.9,34,8,.44,red)
    box(0,-.53,17.9,34,.12,.085,gold,3)
    box(-10,3.5,20,6,7.2,3.7,black)
    text('ASTRA',-10,-.16,20,1.3,gold)
    for x in (11,15):
        for y in (2,5):beam((x,y,18),(x,y,9.4),.08,steel)
    box(13,3.5,9.5,5.8,3.6,.51,gold)
    for i in range(5):
        for j in range(1+i%3):
            x=i*6.5-13
            box(x,-3,1.61+2.55*j,6.26,2.75,2.47,rng.choice([steel,red,0x368c88,0x914852]))
            for u in range(14):box(x-2.9+u*.44,-4.4,1.61+2.55*j,.07,.08,2.32,black)
    bake('Gantry',out)
