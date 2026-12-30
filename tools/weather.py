"""Bake seamless storm density and pavement masks with NumPy and SciPy."""
import numpy as np
from scipy.ndimage import map_coordinates
from pathlib import Path
import subprocess
rng=np.random.default_rng(81)
def noise(shape, lattice):
    coords=np.indices(shape,dtype=np.float32)
    for a,n,m in zip(coords,lattice,shape):
        a*=n/m
    return map_coordinates(rng.standard_normal(lattice).astype('f'),coords,mode='grid-wrap',order=3)
def byte(x):
    return (np.clip(x,0,1)*255+.5).astype(np.uint8)

field=sum(w*noise((64,)*3,(n,)*3) for n,w in [(4,.72),(8,.44),(16,.25),(32,.14),(64,.075)])
byte(.5+.22*field).tofile('assets/cumulus.bin')

# One 14.4 x 42 m road tile, shared by four lanes. R = asphalt variation,
# G = sealant seams and fissures, B = fresh patches surrounded by old asphalt.
shape=(2048,1024)
y,x=np.indices(shape,dtype='f')
def n(a,b):return noise(shape,(a,b))
grain=n(170,110)*.4+n(47,31)*.38+n(13,8)*.35
streaks=n(12,150)*.52+n(30,450)*.25
dx=n(31,12)*3+n(230,126)*1.6+grain
dy=n(80,37)*2+grain
seam=np.zeros(shape,'f')
patch=np.zeros(shape,'f')
for i in range(25):
    cx,cy=rng.uniform([0,0],[1024,2048])
    w,h=rng.uniform([17,17],[92,130])
    u=np.abs((x-cx+dx+512)%1024-512)-w
    v=np.abs((y-cy+dy+1024)%2048-1024)-h
    edge=np.maximum(u,v)
    seam=np.maximum(seam,np.clip(1-np.abs(edge)*.5,0,1))
    patch=np.maximum(patch,(edge<0)*rng.uniform(.25,1))
for a in range(5):
    r=(x+dx*1.7+24*n(15,1)+a*211)%1024
    seam=np.maximum(seam,np.clip(1-np.minimum(r,1024-r)*.47,0,1)*np.clip(n(8,4),0,1))
raw=byte(np.stack([.51+grain*.22+streaks*.15,seam,patch],2))
subprocess.run(['node','-e',"""const sharp=require('sharp');const chunks=[];
process.stdin.on('data',c=>chunks.push(c)).on('end',()=>sharp(Buffer.concat(chunks),
{raw:{width:1024,height:2048,channels:3}}).webp({quality:86}).toFile('assets/repairs.webp'))"""],input=raw.tobytes(),check=True)
