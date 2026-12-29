"""Run with Blender --background --python tools/bake_occlusion.py from the project root."""
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin, cos, sqrt
from pathlib import Path
from struct import unpack_from
import json
import numpy as np

raw=Path('assets/svj.glb').read_bytes()
length=unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:20+length])
def get(k,n):
    acc=doc['accessors'][k]
    view=doc['bufferViews'][acc['bufferView']]
    start=28+length+view.get('byteOffset',0)+acc.get('byteOffset',0)
    dtype={5126:'<f4',5123:'<u2',5125:'<u4'}[acc['componentType']]
    return np.frombuffer(raw,dtype,acc['count']*n,start).reshape(-1,n)

vertices=[];triangles=[];parts=[]
for i in doc['scenes'][0]['nodes']:
    node=doc['nodes'][i]
    p=doc['meshes'][node['mesh']]['primitives'][0]
    v=get(p['attributes']['POSITION'],3)
    normal=get(p['attributes']['NORMAL'],3)
    faces=get(p['indices'],1).reshape(-1,3).astype(np.int32)
    if 'GlassLights' not in node['name']:
        triangles.extend((faces+len(vertices)).tolist())
    vertices.extend(v.tolist())
    parts.append((node['name'],v,normal,faces))
bvh=BVHTree.FromPolygons(vertices,triangles,all_triangles=True)
rays=[]
for i in range(48):
    r=sqrt((i+.5)/48)
    rays.append(Vector((cos(i*2.399963)*r,sin(i*2.399963)*r,sqrt(1-r*r))))
up=Vector((0,0,1))
result=bytearray()
for name,v,n,faces in parts:
    weights=[]
    for xyz,normal in zip(v.tolist(),n.tolist()):
        axis=Vector(normal).normalized()
        rot=up.rotation_difference(axis)
        origin=Vector(xyz)+axis*.0018
        ao=0
        for direction in rays:
            hit=bvh.ray_cast(origin,rot@direction,.39)[3]
            if hit is not None:ao+=1/(1+hit*9)
        weights.append(1-ao/len(rays))
    w=np.array(weights)
    i=faces.flatten()
    j=np.roll(faces,1,axis=1).flatten()
    for _ in range(2):
        w=(np.bincount(i,w[j],minlength=len(w))+w*6)/(np.bincount(i,minlength=len(w))+6)
    result.extend(np.uint8(np.clip(w,0,1)*255).tobytes())
    print(name,round(w.mean(),3),flush=True)
Path('assets/svj-occlusion.bin').write_bytes(result)
print(len(result),'baked vertices')
