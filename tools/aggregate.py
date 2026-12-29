"""Seamless asphalt aggregate, height slopes and salt grains."""
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree
n=1024
rng=np.random.default_rng(83)
y,x=np.mgrid[:n,:n].astype('f')
def noise(f):
    return map_coordinates(rng.standard_normal((f,f)),[y*f/n,x*f/n],mode="grid-wrap",order=1)
def sat(x):
    return np.clip(x,0,1)
fine=noise(n)
rough=noise(353)
coarse=noise(115)
field=noise(52)*.43+noise(9)*.48+coarse*.41
query=np.column_stack([(x+rough*.62).ravel(),(y+fine*.52).ravel()])
dist,idx=cKDTree(rng.uniform(0,n,(56000,2)),boxsize=n).query(query,k=2)
idx=idx[:,0].reshape(n,n)
shape=sat(((dist[:,1]-dist[:,0])*.63).reshape(n,n))
stone=rng.uniform(0,1,56000)[idx]
micro=rough*.07+.03*fine+.065*coarse
height=shape*(.21+stone*.46)+.091*field+micro
weight=sat(noise(200)*.85+field*.52-1.63)
tone=sat(.13+height*.61+micro+.68*weight+.28*(stone>.961))
dx,dy=[gaussian_filter(np.roll(height,1,i)-np.roll(height,-1,i),.52,mode='wrap') for i in [1,0]]
Image.fromarray((255*np.stack([tone,sat(.5+.65*dx),sat(.5+.65*dy)],2)).astype('uint8')).save('assets/grit.webp',quality=98)

