"""Generate a periodic 10 x 24 m section of packed snow and studded-tire ruts."""
import numpy as np
from scipy.ndimage import map_coordinates
from PIL import Image
rng=np.random.default_rng(4311)
h,w=2048,1024
y,x=np.mgrid[:h,:w].astype('f')
def noise(a,b):
    n=rng.standard_normal((b,a),dtype='f')
    return map_coordinates(n,[y*(b/h),x*(a/w)],mode='grid-wrap',order=1)
def sat(x):
    return np.clip(x,0,1)

fine=noise(w,h)
grain=noise(430,800)
chunks=noise(100,200)
cloud=noise(16,27)
frost=noise(47,116)
base=.25*cloud+.28*frost+.23*chunks+.2*grain+.13*fine
lateral=x*(10/w)-5
uneven=lateral+.11*noise(1,2)+.039*noise(3,4)+.01*noise(13,12)
gouges=noise(560,10)*.45+noise(290,38)*.3+noise(180,6)*.22
wear=sat((4.5-abs(uneven)+.34*base)*1.4)
dirt=(.48+.08*cloud+.09*gouges+.08*noise(62,7))*wear
depth=np.zeros_like(x)
tread=np.zeros_like(x)
for i,c in enumerate([-2.35,-2.02,-1.62,-1.94,-.1,.19,1.91,2.21,1.75,1.59]):
    lane=uneven-c+.082*noise(1,3)+.028*noise(2,7)
    u=abs(lane)-.825
    radius=.143+.024*noise(1,4)
    r=abs(u)+.024*base
    intensity=sat((radius+.052-r)*13)
    dirt+=intensity*(.122+.05*base+.025*noise(3,10))
    depth+=.32*intensity-.16*sat(1-abs(r-radius-.05)*17)
    pat=np.cos((y*(2*np.pi*(170+i)/h))+abs(u)*42+i)
    tread+=sat(pat*3)*sat((radius-r)*32)*sat((abs(u)-.015)*100)*(.7+.23*cloud)
ice=sat(dirt-.03*base+.06*gouges)
height=(.26*base+.04*grain+.02*fine+.12*gouges*wear)*(1-.46*ice)-depth-.044*tread
dx=np.roll(height,1,axis=1)-np.roll(height,-1,axis=1)
dy=np.roll(height,1,axis=0)-np.roll(height,-1,axis=0)
albedo=sat(.985-.76*ice+.077*base-.037*tread+.03*fine+.052*gouges*wear)
rough=sat(.98-ice*.89+.14*base+.06*grain+.05*tread)
# Pack normals as RGB with roughness stored separately from alpha to avoid browser premultiplication.
Image.fromarray((255*np.stack([albedo,sat(.5+dx*.78),sat(.5+dy*.72)],axis=2)).astype('uint8')).save('assets/track.webp',quality=97,method=5)
Image.fromarray((255*rough).astype('uint8')).save('assets/ice.webp',quality=90)

